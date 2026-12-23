import { grantWeapon } from "../../shared/weapons.js";
import { unpackPedestrian, unpackUnit } from "../../shared/police-wire.js";
import { RESPONSE, WANTED_POINTS } from "../../shared/police.js";
import { test, expect } from "bun:test";
import { createStore } from "../db/store.js";
import { GameRoom } from "../world/room.js";
import { getMainRoadZ } from "../../shared/island-math.js";
import { NetClient } from "../../game3d/net.js";
import { connectSolo } from "../../game3d/solo.js";
import { VEHICLE_STATE } from "../../shared/protocol.js";
import { resprayGarage } from "../../shared/pay-n-spray-location.js";
import { extractGaragesFromMap } from "../../shared/vehicle-ownership.js";
import { loadRegionMap } from "../world/map-loader.js";

const start = { x: 0, z: getMainRoadZ(0), heading: Math.PI / 2 };
async function setup(options = {}) {
  const store = createStore();
  const room = new GameRoom({ store, trafficCount: 0, ...options });
  const { player: p } = await room.addPlayer({ id: "p", username: "Driver" });
  Object.assign(p, start);
  room.police.people.npcs.length = 0;
  return { room, p, store };
}
function advance(room, ticks) {
  for (let i = 0; i < ticks; i++) room.step(0.05);
}

test("solo loopback sends attacks and snapshots without an account; harmless shots are not crimes", async () => {
  const net = new NetClient();
  const room = await connectSolo(net, null, "vice-key-1");
  try {
    const player = room.players.get("solo");
    room.police.people.npcs.length = 0;
    const mag = player.loadout.weapons.pistol.mag;
    net.sendAttack("pistol", 0);
    advance(room, 2);
    expect(player.loadout.weapons.pistol.mag).toBe(mag - 1);
    expect(room.buildSnapshotFor("solo").snapshot.police.stars).toBe(0);
    expect(room.vehicles.vehicles.size).toBeGreaterThan(0);
  } finally {
    await room.stop();
  }
});

test("gunfire is rate limited and the room determines all hits", async () => {
  const { room, p } = await setup();
  const n = room.police.people.spawnNpc({ x: 3, z: start.z, routineId: "stroll" });
  p.law.points = RESPONSE[0][0] - WANTED_POINTS.pedKill;
  const shot = { weaponId: "pistol", heading: p.heading, stars: 5, damage: 5000 };
  expect(room.handleAttack(p.id, { ...shot, heading: NaN })).toBe(false);
  expect(room.handleAttack(p.id, shot)).toBe(true);
  expect(room.handleAttack(p.id, shot)).toBe(false);
  expect(n.hp).toBe(0);
  expect(n.dead).toBe(true);
  expect(p.kills).toBe(1);
  expect(p.law.stars).toBe(1);
  room.step(0.05);
  expect(room.police.units.length).toBe(1);
  expect(room.police.units[0].car).toBe(true);
});

test("civilian gunshots are fatal while officer wounds, melee and explosions keep their behavior", async () => {
  for (const [weaponId, routineId, hp, fatal, shotDown] of [
    ["pistol", "stroll", 100, true, true], ["pistol", "police_patrol", 100, false, false],
    ["pistol", "police_patrol", 1, true, true], ["fists", "police_patrol", 1, true, false],
    ["fists", "stroll", 100, false, false], ["fists", "stroll", 1, true, false], ["rpg", "stroll", 1, true, false],
  ]) {
    const { room, p } = await setup();
    grantWeapon(p.loadout, weaponId);
    const n = room.police.people.spawnNpc({ x: 1.7, z: p.z, routineId });
    n.hp = hp;
    expect(room.handleAttack(p.id, { weaponId, heading: p.heading })).toBe(true);
    if (weaponId === "rpg") room.combat.step(0.2);
    const row = room.buildSnapshotFor(p.id).snapshot.police.people.find(([id]) => id === n.id);
    expect(row).toHaveLength(9);
    const actor = unpackPedestrian(JSON.parse(JSON.stringify(row)));
    expect(actor.dead).toBe(fatal);
    expect(actor.shotDown).toBe(shotDown);
    expect(row[8]).toBe(shotDown ? 2 : fatal ? 1 : 0);
  }
});

test("killed foot responders keep one render-only police body, including borrowed patrols", async () => {
  for (const borrowed of [false, true]) {
    const { room, p } = await setup();
    const position = { x: 2, z: p.z };
    const patrol = borrowed ? room.police.people.spawnNpc({ ...position, routineId: "police_patrol" }) : null;
    if (patrol) patrol.dispatched = true;
    const unit = { id: "dispatch_1", owner: p.netId, ...position, heading: 0, hp: 1, car: false, patrol };
    room.police.units.push(unit);
    expect(room.handleAttack(p.id, { weaponId: "pistol", heading: p.heading })).toBe(true);
    expect(unit.hp).toBe(0);
    room.police.retireWhere(u => u.hp <= 0);
    const snapshot = room.buildSnapshotFor(p.id).snapshot.police;
    const bodies = snapshot.people.map(unpackPedestrian).filter(n => n.dead);
    expect(snapshot.units).toEqual([]);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({ id: unit.id, routineId: "police_patrol" });
    expect(room.police.people.npcs).toHaveLength(borrowed ? 1 : 0);
    expect(room.combat.targets(p).some(t => t.type === "police" || t.type === "npc")).toBe(false);
  }
});

test("killed dismounted officers leave their original parked cruiser until normal cleanup", async () => {
  for (const heavy of [false, true]) {
    const { room, p } = await setup();
    const police = room.police;
    const unit = {
      id: "dispatch_1", owner: p.netId, x: 2, z: p.z, heading: 0, hp: 200,
      car: true, heavy, speed: 0, stuck: 0, age: 0, cooldown: 9, phase: 0, shot: 0,
    };
    police.units.push(unit);
    Object.assign(p.law, { stars: 2, points: RESPONSE[1][0], dispatch: 20, last: { x: p.x, z: p.z } });
    police.stepUnit(unit, p, 0, true);
    expect(unit.car).toBe(false);
    const cruiser = room.vehicles.get(unit.parkedVehicleId);
    expect(cruiser?.modelId).toBe(heavy ? "policeSUV" : "policeCruiser");
    const first = room.buildSnapshotFor(p.id);
    expect(first.newVehicleMetas.some(meta => meta.n === cruiser.netId)).toBe(true);
    expect(first.snapshot.police.units.map(unpackUnit)[0].parked).toBeUndefined();
    const probe = { heavy: false, heading: 0 };
    expect(police.carBlockedAt(probe, cruiser)).toBe(true);

    // The parked cruiser is now physical cover. Aim from the officer side.
    Object.assign(p, { x: unit.x + 2, z: unit.z });
    unit.hp = 1;
    p.heading = Math.atan2(unit.x - p.x, unit.z - p.z);
    expect(room.handleAttack(p.id, { weaponId: "pistol", heading: p.heading })).toBe(true);
    expect(unit.hp).toBe(0);
    room.step(0.05);
    p.nextPoliceTick = null;
    const after = room.buildSnapshotFor(p.id).snapshot.police;
    const body = after.people.map(unpackPedestrian).find(n => n.id === unit.id);
    expect(body).toMatchObject({ dead: true, routineId: "police_patrol" });
    expect(body.parked).toBeUndefined();
    expect(after.units.map(unpackUnit).some(u => u.id === unit.id)).toBe(false);
    expect(room.combat.targets(p).some(t => t.id === unit.id)).toBe(false);
    expect(police.carBlockedAt(probe, cruiser)).toBe(true);

    police.step(13);
    p.nextPoliceTick = null;
    expect(room.buildSnapshotFor(p.id).snapshot.police.people.map(unpackPedestrian)
      .some(n => n.id === unit.id)).toBe(false);
    expect(room.vehicles.get(cruiser.netId)).toBeNull();
    expect(police.carBlockedAt(probe, cruiser)).toBe(false);
  }
});

test("empty pursuit cruisers become ordinary vehicles and outlive the responder when taken", async () => {
  for (const heavy of [false, true]) {
    const { room, p } = await setup();
    const police = room.police;
    police.report(p, heavy ? RESPONSE[3][0] : RESPONSE[1][0]);
    police.dispatch(p, []);
    const [unit] = police.units;
    expect(unit).toMatchObject({ car: true, heavy });
    expect(room.vehicles.vehicles.size).toBe(0); // Occupied pursuit car is not enterable.
    Object.assign(unit, { x: start.x + 2, z: start.z, heading: 0, speed: 0 });
    police.stepUnit(unit, p, 0, true);
    const car = room.vehicles.get(unit.parkedVehicleId);
    expect(room.vehicles.vehicles.size).toBe(1);
    expect(car).toMatchObject({ modelId: heavy ? "policeSUV" : "policeCruiser",
      x: start.x + 2, z: start.z, heading: 0, state: VEHICLE_STATE.PARKED, respawnDelay: 0 });
    expect(car.ownedVehicleId).toBeNull();
    expect(unit.car).toBe(false);
    p.x = car.x - 10;
    expect(room.handleVehicleEnter(p.id, car.netId)).toMatchObject({ ok: false, code: "TOO_FAR" });
    p.x = car.x - 1;
    expect(room.handleVehicleEnter(p.id, car.netId).ok).toBe(true);
    expect(room.handleVehicleEnter(p.id, car.netId).ok).toBe(false);
    expect(p.vehicleId).toBe(car.netId);
    expect(p.law.stars).toBe(heavy ? 5 : 4); // Normal police-vehicle theft heat.
    police.clear(p, "ESCAPED");
    expect(police.units).toHaveLength(0);
    room.vehicles.step(.05, 10, room.players);
    expect(room.vehicles.get(car.netId)).toBe(car);
    expect(car.driverId).toBe(p.id);

    room.handleVehicleExit(p.id);
    room.vehicles.step(.05, 11, room.players);
    expect(room.vehicles.get(car.netId)).toBe(car); // Can get back in while nearby.
    p.x += 220;
    room.vehicles.step(.05, 12, room.players);
    expect(room.vehicles.get(car.netId)).toBeNull();
    expect(room.vehicles.pendingRespawns).toHaveLength(0);
  }
});

test("retiring a living responder removes their unclaimed cruiser", async () => {
  const { room, p } = await setup();
  const police = room.police;
  police.report(p, RESPONSE[1][0]);
  police.dispatch(p, []);
  const [unit] = police.units;
  Object.assign(unit, { x: start.x + 2, z: start.z, heading: 0, speed: 0 });
  police.stepUnit(unit, p, 0, true);
  expect(room.vehicles.get(unit.parkedVehicleId)?.driverId).toBeNull();
  police.clear(p, "ESCAPED");
  expect(room.vehicles.get(unit.parkedVehicleId)).toBeNull();
  expect(police.fallenResponders).toHaveLength(0);
});

test("alive retirement and closed cruisers produce no blue body, and render-only falls expire", async () => {
  const { room, p } = await setup();
  const base = { id: "dispatch_1", owner: p.netId, x: 2, z: p.z, heading: 0, hp: 0 };
  for (const unit of [
    { ...base, hp: 80, car: false },
    { ...base, id: "dispatch_2", killed: true, car: true },
  ]) {
    room.police.units.push(unit);
    room.police.retireWhere(() => true);
  }
  expect(room.police.fallenResponders).toHaveLength(0);
  room.police.units.push({ ...base, killed: true, car: false });
  room.police.retireWhere(() => true);
  expect(room.police.fallenResponders).toHaveLength(1);
  room.police.step(13);
  expect(room.police.fallenResponders).toHaveLength(0);
});

test("police entry adds two stars and only occupied cars eject an officer", async () => {
  const { room, p } = await setup({ parkedVehicles: [{ ...start, modelId: "policeCruiser" }] });
  for (const stars of [2, 4, 5]) {
    Object.assign(p, start);
    if (stars === 4) room.vehicles.get(1).state = VEHICLE_STATE.TRAFFIC;
    expect(room.handleVehicleEnter(p.id, 1).ok).toBe(true);
    expect(room.handleVehicleEnter(p.id, 1).ok).toBe(false);
    expect(p.law.stars).toBe(stars);
    expect(room.police.people.npcs.length).toBe(stars === 2 ? 0 : 1);
    room.handleVehicleExit(p.id);
  }
  const [driver] = room.police.people.npcs;
  expect(driver.ejection).toBeTruthy();
  expect(driver.routineId).toBe("police_patrol");
  expect(["police_officer", "police_sgt"]).toContain(driver.presetId);
});

test("ambient traffic leaves the starting Vice Key population unharmed", async () => {
  const room = new GameRoom({ store: createStore(), map: loadRegionMap("vice-key-1"), trafficCount: 32 });
  await room.addPlayer({ id: "p", username: "Observer" });
  const people = [...room.police.people.npcs];
  expect(people.length).toBeGreaterThan(0);
  advance(room, 400);
  for (const npc of people) {
    expect(npc.dead).toBeFalsy();
    expect(npc.hp ?? 100).toBe(100);
  }
});

test("a traffic car only damages pedestrians once a player takes control", async () => {
  const { room, p } = await setup({ parkedVehicles: [{ ...start, modelId: "redHatchback" }] });
  const car = room.vehicles.get(1);
  car.state = VEHICLE_STATE.TRAFFIC;
  car.speed = 9;
  const npc = room.police.people.spawnNpc({ ...start });
  room.police.step(0.05);
  expect(npc.dead).toBeFalsy();
  expect(npc.hp ?? 100).toBe(100);

  car.speed = 0;
  expect(room.handleVehicleEnter(p.id, 1).ok).toBe(true);
  car.speed = 9;
  room.police.step(0.05);
  expect(npc.dead).toBe(true);
  const body = room.buildSnapshotFor(p.id).snapshot.police.people.find(([id]) => id === npc.id);
  expect(unpackPedestrian(body)).toMatchObject({ dead: true, shotDown: false });
  expect(p.kills).toBe(1);
});

test("parked cars are free, traffic theft counts once, driver owns impacts", async () => {
  const { room, p } = await setup({ parkedVehicles: [{ ...start, modelId: "redHatchback" }] });
  const car = room.vehicles.get(1);
  expect(room.handleVehicleEnter(p.id, 1).ok).toBe(true);
  expect(p.law.stars).toBe(0);
  room.handleVehicleExit(p.id);
  car.state = VEHICLE_STATE.TRAFFIC;
  Object.assign(p, start);
  expect(room.handleVehicleEnter(p.id, 1).ok).toBe(true);
  expect(room.handleVehicleEnter(p.id, 1).ok).toBe(false);
  expect(p.law.points).toBe(WANTED_POINTS.carjack);
  expect(room.police.people.npcs[0].ejection).toBeDefined();
  car.speed = 9;
  room.police.people.spawnNpc({ ...start, routineId: "stroll" });
  room.step(0.05);
  expect(p.law.points).toBe(WANTED_POINTS.carjack + WANTED_POINTS.pedKill);
  expect(p.law.stars).toBe(0);
});

test("small crimes like running over peds scale leniently and cool off below one star", async () => {
  const { room, p } = await setup({ parkedVehicles: [{ ...start, modelId: "redHatchback" }] });
  const car = room.vehicles.get(1);
  expect(room.handleVehicleEnter(p.id, 1).ok).toBe(true);
  car.speed = 9;

  // Running over a couple of peds stays below 1 star.
  for (let i = 0; i < 3; i++) {
    car.speed = 9;
    room.police.people.spawnNpc({ x: car.x, z: car.z, routineId: "stroll" });
    room.step(0.05);
  }
  expect(p.law.stars).toBe(0);
  expect(p.law.points).toBe(WANTED_POINTS.pedKill * 3);

  // Staying out of trouble clears sub-star heat back to 0.
  advance(room, 400); // 20s
  expect(p.law.points).toBe(0);
  expect(p.law.stars).toBe(0);

  // Sustained spree eventually triggers 1 star, not 2+ right away.
  const neededForOneStar = Math.ceil(RESPONSE[0][0] / WANTED_POINTS.pedKill);
  for (let i = 0; i < neededForOneStar; i++) {
    car.speed = 9;
    room.police.people.spawnNpc({ x: car.x, z: car.z, routineId: "stroll" });
    room.step(0.05);
  }
  expect(p.law.stars).toBe(1);
});

test("one star closes on a stationary suspect, arrests once and charges the ledger", async () => {
  const { room, p, store } = await setup();
  room.police.report(p, RESPONSE[0][0]);
  advance(room, 180);
  await p.finePending;
  expect(p.law.outcome).toBe("BUSTED");
  expect(p.law.stars).toBe(0);
  expect(p.law.respawns).toBe(1);
  expect(p.money).toBe(475);
  expect(store.ledger.size).toBe(1);
  expect(room.police.units.length).toBe(0);
});

test("the Pay 'n Spray bay, paint apron, and Afterhours service area reset arrest progress", async () => {
  const map = loadRegionMap("vice-key-1");
  const { room, p } = await setup({ map });
  const respray = resprayGarage(map);
  const afterhours = extractGaragesFromMap(map).find(({ id }) => id === "vk-public-garage-1");

  room.police.report(p, RESPONSE[0][0]);
  advance(room, 1);
  // Simulate an officer already in arrest range regardless of collision geometry.
  room.police.stepUnit = () => { p.law.near = true; };
  for (const location of [respray.bay, respray.apron, afterhours]) {
    Object.assign(p, { x: location.x, z: location.z });
    Object.assign(room.police.units[0], { x: p.x, z: p.z });
    p.law.arrest = 1.49;
    advance(room, 1);
    expect(p.law.arrest).toBe(0);
    expect(p.law.outcome).toBe("");
  }

  Object.assign(p, start);
  Object.assign(room.police.units[0], start);
  advance(room, 1);
  expect(p.law.arrest).toBeGreaterThan(0);
});

for (const outcome of ["WASTED", "BUSTED"]) {
  test(`${outcome} holds the scene for three seconds before respawning once`, async () => {
    const { room, p } = await setup();
    if (outcome === "WASTED") {
      p.law.hp = 0;
    } else {
      room.police.report(p, RESPONSE[0][0]);
      advance(room, 1);
      room.police.stepUnit = () => { p.law.near = true; };
      p.law.arrest = 1.49;
    }
    advance(room, 1);
    const snapshot = () => room.buildSnapshotFor(p.id).snapshot.police;
    expect(snapshot()).toMatchObject({ outcome, respawns: 1, respawning: true });
    const destination = p.pendingRespawn.spawn;
    advance(room, 59);
    expect(p).toMatchObject({ x: start.x, z: start.z });
    expect(snapshot().respawning).toBe(true);
    advance(room, 1);
    expect(p).toMatchObject({ x: destination.x, z: destination.z });
    expect(snapshot()).toMatchObject({ respawns: 1, respawning: false, hp: 100 });
  });
}

test("five stars are escapable, reacquisition restarts search and escape costs nothing", async () => {
  const { room, p } = await setup();
  room.police.report(p, 99);
  expect(p.law.stars).toBe(5);
  room.step(0.05);
  const u = room.police.units[0];
  Object.assign(u, { x: p.x + 10, z: p.z });
  p.law.unseen = 12;
  room.step(0.05);
  expect(p.law.unseen).toBe(0);
  p.x += 125;
  advance(room, 100);
  expect(room.buildSnapshotFor(p.id).snapshot.police.search).toBeGreaterThan(0);
  advance(room, 205);
  expect(p.law.outcome).toBe("ESCAPED");
  expect(p.money).toBe(500);
  expect(p.law.respawns).toBe(0);
});

test("buildings break sight and stop return fire", async () => {
  const { room, p } = await setup({ colliders: [{ x: 4, z: start.z, halfW: 1, halfD: 6 }] });
  room.police.report(p, RESPONSE[1][0]);
  room.step(0.05);
  const u = room.police.units[0];
  Object.assign(u, { x: 9, z: p.z, car: false, cooldown: 0 });
  room.step(0.05);
  expect(u.shot).toBe(0);
  u.x = p.x + 2.5;
  room.step(0.05);
  expect(u.shot).toBe(1);
});

test("shared responders only harm their suspect, release driven vehicle and cap fines at cash", async () => {
  const { room, p, store } = await setup({ parkedVehicles: [{ ...start, modelId: "redHatchback" }] });
  const { player: other } = await room.addPlayer({ id: "other", username: "Other" });
  Object.assign(other, start);
  room.handleVehicleEnter(p.id, 1);
  p.money = store.players.get(p.id).money = 13;
  room.police.report(p, RESPONSE[3][0]);
  advance(room, 2);
  expect(unpackUnit(room.buildSnapshotFor(other.id).snapshot.police.units[0]).owner).toBe(p.netId);
  p.law.hp = 0;
  room.step(0.05);
  await p.finePending;
  expect(p.money).toBe(0);
  expect(p.vehicleId).toBeNull();
  expect(room.vehicles.get(1).driverId).toBeNull();
  expect(p.law.outcome).toBe("WASTED");
  expect(other.law.hp).toBe(100);
  expect(other.law.stars).toBe(0);
  room.police.report(other, RESPONSE[0][0]);
  room.step(0.05);
  await room.removePlayer(other.id);
  expect(room.police.units.length).toBe(0);
});

test("assaulting a patrol escalates, the officer responds and can be defeated", async () => {
  const { room, p } = await setup();
  const officer = room.police.people.spawnNpc({
    x: 3,
    z: p.z,
    routineId: "police_patrol",
    presetId: "police_officer",
  });
  room.handleAttack(p.id, { weaponId: "pistol", heading: p.heading });
  room.step(0.05);
  expect(p.law.stars).toBe(1);
  expect(officer.dispatched).toBe(true);
  expect(room.police.units[0].hp).toBe(74);
  grantWeapon(p.loadout, "sniper");
  room.handleAttack(p.id, { weaponId: "sniper", heading: p.heading });
  room.step(0.05);
  expect(officer.dead).toBe(true);
  expect(p.kills).toBe(1);
  expect(p.law.stars).toBe(2);
});

test("armed response deals damage, with recovery and one fine on death", async () => {
  const { room, p } = await setup();
  room.police.report(p, RESPONSE[4][0]);
  room.step(0.05);
  const u = room.police.units[0];
  Object.assign(u, { x: 4, z: p.z, car: false, cooldown: 0 });
  p.law.hp = 1;
  room.police.random = () => 0;
  room.step(0.05);
  await p.finePending;
  expect(p.law.outcome).toBe("WASTED");
  expect(p.money).toBe(375);
  expect(p.law.hp).toBe(100);
});

test("a roadblock slows the suspect and a moving getaway cancels arrest", async () => {
  const { room, p } = await setup({ parkedVehicles: [{ ...start, modelId: "redHatchback" }] });
  room.handleVehicleEnter(p.id, 1);
  room.police.report(p, RESPONSE[3][0]);
  for (let i = 0; i < 3; i++) room.police.dispatch(p, room.police.units);
  const block = room.police.units.find((u) => u.block);
  expect(block.heavy).toBe(true);
  const v = room.vehicles.get(1);
  Object.assign(p, { x: block.x, z: block.z, speed: 20 });
  Object.assign(v, { x: block.x, z: block.z, speed: 20 });
  p.law.arrest = 1.25;
  room.police.step(0.05);
  expect(v.speed).toBeCloseTo(4.4);
  expect(p.law.arrest).toBe(0);
});

test("room snapshots prioritize own responders and omit distant units", async () => {
  const { room, p } = await setup();
  const { player: other } = await room.addPlayer({ id: "observer", username: "Observer" });
  other.x = p.x + 150;
  other.z = p.z;
  room.police.report(p, RESPONSE[0][0]);
  advance(room, 1);
  expect(room.buildSnapshotFor(other.id).snapshot.police.units).toEqual([]);
  expect(room.buildSnapshotFor(p.id).snapshot.police.units).toHaveLength(1);
  expect(room.buildSnapshotFor(p.id).snapshot.police.units).toBeUndefined();
});

test("police cruisers separate from active and parked police cars without overlapping", async () => {
  const { room, p } = await setup();
  room.police.report(p, RESPONSE[1][0]);
  room.police.dispatch(p, room.police.units);
  room.police.dispatch(p, room.police.units);
  const [a, b] = room.police.units;
  expect(a.car && b.car).toBe(true);
  // Place two active cruisers directly overlapping nose-to-tail and step.
  Object.assign(a, { x: p.x + 12, z: p.z, heading: -Math.PI / 2, speed: 10 });
  Object.assign(b, { x: p.x + 13, z: p.z, heading: -Math.PI / 2, speed: 10 });
  advance(room, 6);
  expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(3.2);

  // Convert unit `a` into a parked cruiser and drive `b` toward it.
  Object.assign(a, { x: p.x + 10, z: p.z, heading: -Math.PI / 2, stuck: 2.5 });
  room.police.stepUnit(a, p, 0, false);
  const parked = room.vehicles.get(a.parkedVehicleId);
  Object.assign(b, { x: p.x + 11.2, z: p.z, heading: -Math.PI / 2, speed: 10 });
  advance(room, 6);
  expect(Math.hypot(parked.x - b.x, parked.z - b.z)).toBeGreaterThanOrEqual(3.2);
});

test("police cruisers drive along their heading without sideways teleporting", async () => {
  const { room, p } = await setup();
  room.police.report(p, RESPONSE[0][0]);
  room.step(0.05);
  const u = room.police.units[0];
  Object.assign(u, { x: p.x + 24, z: p.z, heading: -Math.PI / 2, speed: 6 });
  for (let i = 0; i < 20; i++) {
    const prevX = u.x;
    const prevZ = u.z;
    const prevH = u.heading;
    room.step(0.05);
    if (!u.car) break;
    const dx = u.x - prevX;
    const dz = u.z - prevZ;
    const moved = Math.hypot(dx, dz);
    if (moved > 0.05) {
      // Motion vector should align with the car's heading (forward or reverse), not crab sideways.
      const fx = Math.sin(u.heading);
      const fz = Math.cos(u.heading);
      const alignment = Math.abs((dx * fx + dz * fz) / moved);
      expect(alignment).toBeGreaterThan(0.92);
    }
    const dHeading = Math.abs(Math.atan2(Math.sin(u.heading - prevH), Math.cos(u.heading - prevH)));
    expect(dHeading).toBeLessThan(0.2);
  }
});

test("police cruisers collide and separate from world vehicles", async () => {
  const { room, p } = await setup({ parkedVehicles: [{ x: start.x + 12, z: start.z, modelId: "redHatchback" }] });
  const parked = room.vehicles.get(1);
  room.police.report(p, RESPONSE[0][0]);
  room.step(0.05);
  const u = room.police.units[0];
  Object.assign(u, { x: parked.x + 0.5, z: parked.z, heading: -Math.PI / 2, speed: 8 });
  room.police.step(0.05);
  expect(Math.hypot(u.x - parked.x, u.z - parked.z)).toBeGreaterThanOrEqual(2.5);
});
