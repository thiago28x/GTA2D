import { expect, test } from "bun:test";
import { getMainRoadZ } from "../../shared/island-math.js";
import { POLICE_SIDEARM_DROP as dropSpec } from "../../shared/pickups.js";
import { PLAYER_MODE, S2C } from "../../shared/protocol.js";
import { WEAPONS_BY_ID } from "../../shared/weapons.js";
import { createStore } from "../db/store.js";
import { GameRoom } from "../world/room.js";

const ground = (x = 0) => ({ x, z: getMainRoadZ(x) });
async function setup() {
  const room = new GameRoom({ store: createStore(), trafficCount: 0 });
  const wire = [];
  const add = async (id) => {
    const { player } = await room.addPlayer({ id, username: id, sendFn: (data) => wire.push({ id, ...JSON.parse(data) }) });
    Object.assign(player, ground());
    return player;
  };
  const a = await add("Alice");
  const b = await add("Bobby");
  room.police.people.npcs.length = 0;
  room.police.sidearmDropRandom = () => 0;
  return { room, a, b, wire };
}
function defeat(room, player, { targetType = "police", car = false, routineId, x = 1.8 } = {}) {
  const officer = { ...ground(x), car, routineId, hp: 1, dead: false };
  room.combat.apply(player, [{ targetType, ref: officer, damage: 25 }], true);
  return officer;
}

test("only defeats of exposed police can roll a small ground sidearm drop", async () => {
  const { room, a } = await setup();
  defeat(room, a, { targetType: "npc", routineId: "stroll" });
  defeat(room, a, { car: true });
  room.police.sidearmDropRandom = () => 0.4;
  defeat(room, a);
  expect(room.police.sidearmDrops.size).toBe(0);
  room.police.sidearmDropRandom = () => 0;
  const unit = defeat(room, a, { targetType: "npc", routineId: "police_patrol" });
  room.combat.apply(a, [{ targetType: "npc", ref: unit, damage: 25 }], true);
  expect(room.police.sidearmDrops.size).toBe(1);
  expect([...room.police.sidearmDrops.values()][0]).toMatchObject({ type: "sidearm_drop", weaponId: "pistol", amount: 6 });
});

test("nearby players race for a single sidearm drop and only one receives capped ammo", async () => {
  const { room, a, b, wire } = await setup();
  const initialMag = a.loadout.weapons.pistol.mag;
  const reserveMax = WEAPONS_BY_ID.pistol.reserveMax;
  a.loadout.weapons.pistol.reserve = reserveMax - 2;
  const oldReserve = b.loadout.weapons.pistol.reserve;
  defeat(room, a);
  const [drop] = room.police.sidearmDrops.values();
  const seen = room.buildSnapshotFor(a.id).snapshot.police.sidearmDrops[0];
  expect(seen[0]).toBe(drop.id);
  Object.assign(b, ground(130));
  expect(room.buildSnapshotFor(b.id).snapshot.police.sidearmDrops).toBeUndefined();
  expect((await room.handlePickupClaim(b.id, drop.id)).code).toBe("TOO_FAR");
  Object.assign(b, ground());
  b.lastPickupClaimAt = 0;
  const results = await Promise.all([room.handlePickupClaim(a.id, drop.id), room.handlePickupClaim(b.id, drop.id)]);
  expect(results).toEqual([
    expect.objectContaining({ ok: true, amount: 2, reserve: reserveMax }),
    { ok: false, code: "UNKNOWN_PICKUP" },
  ]);
  expect(a.loadout.weapons.pistol.mag).toBe(initialMag);
  expect(b.loadout.weapons.pistol.reserve).toBe(oldReserve);
  expect(wire.filter(m => m.type === S2C.PICKUP_RESULT && m.ok)).toEqual([
    expect.objectContaining({ id: a.id, pickupType: dropSpec.type, reserve: reserveMax, amount: 2 }),
  ]);
  a.nextPoliceTick = null;
  expect(room.buildSnapshotFor(a.id).snapshot.police.sidearmDrops).toEqual([]);
});

test("full-ammo and vehicle players leave the drop; an unarmed collector gets one loaded 9mm", async () => {
  const { room, a, b } = await setup();
  defeat(room, a);
  const [id] = room.police.sidearmDrops.keys();
  a.loadout.weapons.pistol.reserve = WEAPONS_BY_ID.pistol.reserveMax;
  expect((await room.handlePickupClaim(a.id, id)).code).toBe("FULL_AMMO");
  b.mode = PLAYER_MODE.IN_VEHICLE;
  expect((await room.handlePickupClaim(b.id, id)).code).toBe("NOT_ON_FOOT");
  b.mode = PLAYER_MODE.ON_FOOT;
  b.lastPickupClaimAt = 0;
  delete b.loadout.weapons.pistol;
  expect(await room.handlePickupClaim(b.id, id)).toMatchObject({ ok: true, grantedWeapon: true, mag: 6, reserve: 0 });
  expect(b.loadout.weapons.pistol).toMatchObject({ mag: 6, reserve: 0 });
  expect(room.police.sidearmDrops.size).toBe(0);
});

test("sidearm drops time out without respawning and cannot be farmed by trading kills at one spot", async () => {
  const { room, a, b } = await setup();
  defeat(room, a);
  const [drop] = room.police.sidearmDrops.values();
  defeat(room, a, { x: 25 });
  defeat(room, b);
  expect(room.police.sidearmDrops.size).toBe(1);
  room.tickCount = drop.expiresTick;
  expect((await room.handlePickupClaim(a.id, drop.id)).code).toBe("EXPIRED");
  room.police.step(0);
  expect(room.police.sidearmDrops.size).toBe(0);
  defeat(room, b);
  expect(room.police.sidearmDrops.size).toBe(0);
  room.tickCount += dropSpec.cooldownSec * room.tickRate;
  defeat(room, b);
  expect([...room.police.sidearmDrops.keys()]).toEqual(["police-drop:2"]);
});
