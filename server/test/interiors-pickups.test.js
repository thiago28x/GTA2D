import { grantWeapon } from "../../shared/weapons.js";
import { describe, expect, test } from "bun:test";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { canPlayerMoveTo } from "../../shared/player-physics.js";
import { deriveDoors, interiorTypeForAnchor, interiorRoom, interiorColliders, INTERIOR_TYPES } from "../../shared/interiors.js";
import { GameRoom } from "../../shared/room.js";
import { createStore } from "../db/store.js";

function anchor(overrides = {}) {
  return {
    id: "b1",
    presetKey: "diner",
    category: "commercial",
    archetype: "commercialHall",
    signText: "DINER",
    x: 0,
    z: 0,
    rotY: 0,
    scale: 1,
    radiusX: 5,
    radiusZ: 3.4,
    bodyHalfW: 4.2, // commercialHall w 8.4: door mesh at -w*0.22
    bodyHalfD: 3.0,
    bodyOffsetZ: 0,
    ...overrides,
  };
}

async function makeRoom(anchors) {
  const store = createStore();
  await store.init();
  const room = new GameRoom({
    store,
    trafficCount: 0,
    buildingAnchors: anchors,
    colliders: [],
  });
  return { room, store };
}

async function addPlayer(room, id, at) {
  const sent = [];
  const { player, welcomePayload } = await room.addPlayer({
    id,
    username: id,
    sendFn: (raw) => sent.push(JSON.parse(raw)),
  });
  if (at) {
    player.x = at.x;
    player.z = at.z;
    room.grid.upsert(player.id, player.x, player.z);
  }
  return { player, sent, welcomePayload };
}

describe("interior doors", () => {
  test("grocery and diner map, trailer/mobileHome never map", () => {
    expect(interiorTypeForAnchor(anchor())).toBe("diner");
    expect(interiorTypeForAnchor(anchor({ presetKey: "groceryStore", signText: "GROCERY" }))).toBe("grocery");
    expect(interiorTypeForAnchor(anchor({ presetKey: null, signText: "MARKET" }))).toBe("grocery");
    expect(
      interiorTypeForAnchor(
        anchor({ presetKey: "trailer_single_wide", category: "trailer", archetype: "trailerHome", signText: null }),
      ),
    ).toBeNull();
    expect(
      interiorTypeForAnchor(
        anchor({ presetKey: "mobileHome", category: "trailer", archetype: "mobileHome", signText: null }),
      ),
    ).toBeNull();
    expect(interiorTypeForAnchor(anchor({ presetKey: "surfShop", signText: "SURF" }))).toBe("surf");
    expect(interiorTypeForAnchor(anchor({ presetKey: "donutShop", signText: "glazed" }))).toBe("donut");
    expect(interiorTypeForAnchor(anchor({ presetKey: "barberShop", signText: "BARBER" }))).toBe("barber");
    expect(interiorTypeForAnchor(anchor({ presetKey: "ammuNation", signText: "AMMU-NATION" }))).toBe("ammuNation");
  });

  test("door point sits on the mesh door (left of center) and follows rotY", () => {
    // commercialHall builder puts the door at local x = -w*0.22 = -1.848,
    // front wall at z = bodyHalfD; ring center pads 1.15 out from the wall.
    const [south] = deriveDoors([anchor({ rotY: 0 })]);
    expect(south.x).toBeCloseTo(-1.848);
    expect(south.z).toBeCloseTo(4.15);
    const [north] = deriveDoors([anchor({ rotY: Math.PI })]);
    expect(north.x).toBeCloseTo(1.848);
    expect(north.z).toBeCloseTo(-4.15);
    const [east] = deriveDoors([anchor({ rotY: Math.PI / 2 })]);
    expect(east.x).toBeCloseTo(4.15);
    expect(east.z).toBeCloseTo(1.848);
  });

  test("the three bar presets put street markers beyond their own door or porch", () => {
    const objects = ["tikiBar", "neonBar", "fishBar"].map((type, i) => ({
      id: type, assetType: "house:" + type, source: "added", seed: 6107 + i,
      pos: [30 * i, 0, 0], rotY: 0, scale: 1,
    }));
    const { buildingAnchors } = buildIslandStaticLayout({ map: { objects } });
    const doors = deriveDoors(buildingAnchors);
    const marker = (id) => doors.find(d => d.buildingId === id);
    expect(marker("tikiBar").z).toBeGreaterThan(1.9);
    expect(marker("neonBar").x).toBeCloseTo(30 - 1.6);
    expect(marker("fishBar").x).toBeCloseTo(60 - 1.9);
    expect(marker("fishBar").z).toBeCloseTo(1.8);
  });

  test("layout anchors respect deleted overrides and custom scale", () => {
    const base = buildIslandStaticLayout({ map: null });
    const market = base.buildingAnchors.find((a) => a.id === "lot-07-market-6101");
    expect(market.signText).toBe("MARKET");
    expect(deriveDoors(base.buildingAnchors).some((d) => d.buildingId === market.id)).toBe(true);
    const trailer = base.buildingAnchors.find((a) => a.id === "lot-04-mobile-3202");
    expect(deriveDoors(base.buildingAnchors).some((d) => d.buildingId === trailer.id)).toBe(false);

    const moved = buildIslandStaticLayout({
      map: {
        objects: [
          { id: "lot-07-market-6101", source: "default", deleted: true, pos: [69.5, 0, 18.5], rotY: Math.PI, scale: 1 },
          { id: "lot-16-diner-6102", source: "default", pos: [10, 0, 20], rotY: 0, scale: 2 },
          {
            id: "added-grocery",
            source: "added",
            assetType: "house:groceryStore",
            seed: 6101,
            pos: [-20, 0, 0],
            rotY: 0,
            scale: 1.5,
          },
          {
            id: "added-trailer",
            source: "added",
            assetType: "house:trailer_single_wide",
            seed: 1,
            pos: [-30, 0, 0],
            rotY: 0,
            scale: 1,
          },
        ],
      },
    });
    const doors = deriveDoors(moved.buildingAnchors);
    expect(doors.some((d) => d.buildingId === "lot-07-market-6101")).toBe(false);
    const dinerDoor = doors.find((d) => d.buildingId === "lot-16-diner-6102");
    const dinerAnchor = moved.buildingAnchors.find((a) => a.id === "lot-16-diner-6102");
    // Door lateral offset (-w*0.22) scales with the building, not centered.
    expect(dinerDoor.x).toBeCloseTo(10 - 0.44 * dinerAnchor.bodyHalfW);
    expect(dinerDoor.x).toBeLessThan(10 - 3);
    expect(dinerDoor.z).toBeGreaterThan(20 + 5); // custom scale 2 pushes door out
    expect(doors.some((d) => d.buildingId === "added-grocery" && d.type === "grocery")).toBe(true);
    expect(doors.some((d) => d.buildingId === "added-trailer")).toBe(false);
  });
});

describe("interior enter/exit", () => {
  test("too far and in-vehicle enters are rejected", async () => {
    const { room } = await makeRoom([anchor()]);
    const { player } = await addPlayer(room, "far", { x: 30, z: 30 });
    expect(room.handleInteriorEnter("far", "door:b1")).toEqual({ ok: false, code: "TOO_FAR" });
    player.x = 0;
    player.z = 4.4;
    player.mode = "vehicle";
    player.vehicleId = 99;
    expect(room.handleInteriorEnter("far", "door:b1").code).toBe("NOT_ON_FOOT");
    expect(room.handleInteriorEnter("far", "door:nope").code).toBe("NOT_ON_FOOT");
    player.mode = "foot";
    player.vehicleId = null;
    expect(room.handleInteriorEnter("far", "door:nope").code).toBe("UNKNOWN_DOOR");
  });

  test("inside player vanishes from snapshots and police; exit returns to doorstep", async () => {
    const { room } = await makeRoom([anchor()]);
    const a = await addPlayer(room, "alice", { x: 0, z: 4.4 });
    const b = await addPlayer(room, "bob", { x: 2, z: 6 });
    a.player.law.points = 10;
    a.player.law.stars = 2;
    a.player.law.unseen = 0;

    expect(room.handleInteriorEnter("alice", "door:b1").ok).toBe(true);
    expect(a.player.interior.type).toBe("diner");
    expect(a.sent.some((m) => m.type === "interior_state" && m.inside)).toBe(true);

    // Bob no longer sees Alice; Alice gets no street snapshot at all.
    const bobSnap = room.buildSnapshotFor("bob").snapshot;
    expect(bobSnap.players.some((p) => p.id === "alice")).toBe(false);
    const aliceSentBefore = a.sent.length;
    room.broadcastSnapshots();
    expect(a.sent.length).toBe(aliceSentBefore);

    // Wanted frozen: stepping the room does not decay unseen/stars.
    for (let i = 0; i < 40; i++) room.step(0.05);
    expect(a.player.law.stars).toBe(2);
    expect(a.player.law.unseen).toBe(0);
    expect(a.player.x).toBeCloseTo(-1.848);
    expect(a.player.z).toBeCloseTo(4.15);

    // Attacks and vehicle enters are rejected indoors.
    expect(room.handleAttack("alice", { weaponId: "pistol", heading: 0 })).toBe(false);
    expect(room.handleVehicleEnter("alice", 1).code).toBe("IN_INTERIOR");

    expect(room.handleInteriorExit("alice",a.player.interior.visitId).ok).toBe(true);
    expect(a.player.interior).toBeNull();
    expect(a.player.x).toBeCloseTo(-1.848);
    expect(a.player.z).toBeCloseTo(4.15);
    const bobSnap2 = room.buildSnapshotFor("bob").snapshot;
    expect(bobSnap2.players.some((p) => p.id === "alice")).toBe(true);
    expect(b.player).toBeTruthy();
  });

  test("disconnect inside checkpoints the door, not pocket coords", async () => {
    const { room, store } = await makeRoom([anchor()]);
    await addPlayer(room, "carol", { x: 0, z: 4.4 });
    room.handleInteriorEnter("carol", "door:b1");
    await room.removePlayer("carol");
    const saved = await store.loadOrCreatePlayer({
      id: "carol",
      username: "carol",
      spawn: { x: 99, z: 99, heading: 0 },
      vehicleModel: "redHatchback",
      regionId: room.regionId,
    });
    expect(saved.x).toBeCloseTo(-1.848);
    expect(saved.z).toBeCloseTo(4.15);
  });
});

// Economy tests start in range. Movement and out-of-range requests are
// covered separately using actual input batches.
function checkout(room,id,message) {
  const visit = room.players.get(id).interior;
  return room.handleInteriorTransact(id,{...message,visitId:visit?.visitId,actorId:visit?.cast[0].id});
}

function atCounter(player) {
  const { x,z } = INTERIOR_TYPES[player.interior.type].counter;
  Object.assign(player.interior.position, { x,z:z+.6 });
}

describe("interior transactions", () => {
  test("diner meal heals to full for $20, idempotent per txId", async () => {
    const { room } = await makeRoom([anchor()]);
    const { player, sent } = await addPlayer(room, "diner-guest", { x: 0, z: 4.4 });
    player.law.hp = 35;
    const moneyBefore = player.money;
    room.handleInteriorEnter("diner-guest", "door:b1");
    atCounter(player);

    const first = await checkout(room,"diner-guest", { action: "meal", txId: "tx-1" });
    expect(first.ok).toBe(true);
    expect(player.law.hp).toBe(100);
    expect(player.money).toBe(moneyBefore - 20);
    expect(sent.some((m) => m.type === "interior_result" && m.ok && m.hp === 100)).toBe(true);

    // Replay same txId after taking damage: no second charge, no re-heal.
    player.law.hp = 50;
    player.lastTransactAt = 0;
    const replay = await checkout(room,"diner-guest", { action: "meal", txId: "tx-1" });
    expect(replay.ok).toBe(true);
    expect(replay.idempotentReplay).toBe(true);
    expect(player.money).toBe(moneyBefore - 20);
    expect(player.law.hp).toBe(50);
  });

  test("full hp, wrong shop, and outside transactions are rejected without charge", async () => {
    const { room } = await makeRoom([anchor()]);
    const { player } = await addPlayer(room, "picky", { x: 0, z: 4.4 });
    const moneyBefore = player.money;
    expect((await checkout(room,"picky", { action: "meal", txId: "a" })).code).toBe("NOT_INSIDE");
    room.handleInteriorEnter("picky", "door:b1");
    atCounter(player);
    player.lastTransactAt = 0;
    expect((await checkout(room,"picky", { action: "meal", txId: "b" })).code).toBe("FULL_HP");
    player.law.hp = 10;
    player.lastTransactAt = 0;
    expect((await checkout(room,"picky", { action: "snack", txId: "c" })).code).toBe("UNKNOWN_TRANSACTION");
    expect(player.money).toBe(moneyBefore);
  });

  test("grocery snack heals 30 for $10; insufficient funds rejected", async () => {
    const grocery = anchor({ id: "g1", presetKey: "groceryStore", signText: "GROCERY" });
    const { room } = await makeRoom([grocery]);
    const { player } = await addPlayer(room, "shopper", { x: 0, z: 4.4 });
    player.law.hp = 40;
    room.handleInteriorEnter("shopper", "door:g1");
    atCounter(player);
    const res = await checkout(room,"shopper", { action: "snack", txId: "s1" });
    expect(res.ok).toBe(true);
    expect(player.law.hp).toBe(70);

    player.law.hp = 40;
    player.money = 5;
    player.lastTransactAt = 0;
    // Drain the store balance to match the room view.
    const storePlayer = room.store.players.get("shopper");
    if (storePlayer) storePlayer.money = 5;
    const broke = await checkout(room,"shopper", { action: "snack", txId: "s2" });
    expect(broke.ok).toBe(false);
    expect(player.law.hp).toBe(40);
  });
});

describe("new shop interiors", () => {
  async function enterShop(presetKey, signText, id) {
    const shop = anchor({ id: "shop1", presetKey, signText });
    const { room } = await makeRoom([shop]);
    const { player, sent } = await addPlayer(room, id, { x: 0, z: 4.4 });
    room.handleInteriorEnter(id, "door:shop1");
    atCounter(player);
    return { room, player, sent };
  }

  for (const [type, sign] of [
    ["tikiBar", "SALTY PARROT"], ["neonBar", "RUSTY ANCHOR"], ["fishBar", "SNAPPER JACK"],
  ]) {
    test(type + " routes by preset and sign, has a walkable entrance and serves drinks", async () => {
      expect(interiorTypeForAnchor(anchor({ presetKey: null, signText: sign }))).toBe(type);
      const { room, player } = await enterShop(type, sign, type);
      expect(player.interior.type).toBe(type);
      const { exit, spawn, walls } = interiorRoom(type);
      const obstacles = interiorColliders(type);
      const free = (x, z) => canPlayerMoveTo(x, z, obstacles, [], undefined, undefined, { interior: true });
      expect(free(exit.x, exit.z)).toBe(true);
      expect(free(spawn.x, spawn.z)).toBe(true);
      for (const wall of walls) expect(free(wall.x, wall.z)).toBe(false);
      const { counter } = INTERIOR_TYPES[type];
      let z = exit.z;
      while (z > -8 && free(exit.x, z - .05)) z -= .05;
      expect(Math.hypot(exit.x - counter.x, z - counter.z)).toBeLessThan(counter.radius);
      player.law.hp = 40;
      const result = await checkout(room,type, { action: "beer", txId: "drink" });
      expect(result.ok).toBe(true);
      expect(player.law.hp).toBe(55);
      Object.assign(player.interior.position,exit);
      expect(room.handleInteriorExit(type,player.interior.visitId).ok).toBe(true);
    });
  }

  test("donut heals, surf kit heals more", async () => {
    const d = await enterShop("donutShop", "glazed", "donut-fan");
    d.player.law.hp = 50;
    expect((await checkout(d.room,"donut-fan", { action: "glazedDonut", txId: "d1" })).ok).toBe(true);
    expect(d.player.law.hp).toBe(75);
    const s = await enterShop("surfShop", "SURF", "surfer");
    s.player.law.hp = 30;
    expect((await checkout(s.room,"surfer", { action: "beachKit", txId: "s1" })).ok).toBe(true);
    expect(s.player.law.hp).toBe(80);
  });

  test("ammu-nation sells armor and ammo, rejects when full", async () => {
    const { room, player } = await enterShop("ammuNation", "AMMU-NATION", "gunner");
    player.money = 1000;
    room.store.players.get("gunner").money = 1000;
    expect((await checkout(room,"gunner", { action: "armor", txId: "a1" })).ok).toBe(true);
    expect(player.armor).toBe(100);
    player.lastTransactAt = 0;
    expect((await checkout(room,"gunner", { action: "armor", txId: "a2" })).code).toBe("FULL_ARMOR");
    player.loadout = undefined;
    player.lastTransactAt = 0;
    const ammo = await checkout(room,"gunner", { action: "ammo9mm", txId: "a3" });
    expect(ammo.ok).toBe(true);
    expect(player.loadout.weapons.pistol.reserve).toBeGreaterThan(0);
    expect(ammo.reserves.pistol).toBe(player.loadout.weapons.pistol.reserve);
  });

  test("barber applies the chosen hair to the same body and persists it", async () => {
    const { room, player, sent } = await enterShop("barberShop", "BARBER", "styled");
    player.playerMesh = "jason_coastal";
    const first = await checkout(room,"styled",
      { action: "haircut", txId: "b1", hair: "afro", hairColor: "#d95b8f" });
    expect(first.ok).toBe(true);
    // Same preset body, hair overrides encoded — no whole-body swap.
    expect(first.playerMesh).toBe("look1:jason_coastal:-:6:-:-:3:-");
    expect(player.playerMesh).toBe(first.playerMesh);
    expect(room.store.players.get("styled").playerMesh).toBe(first.playerMesh);
    expect(sent.some((m) => m.type === "interior_result" && m.playerMesh === first.playerMesh)).toBe(true);
    player.lastTransactAt = 0;
    const second = await checkout(room,"styled",
      { action: "haircut", txId: "b2", hair: "bun" });
    // Color override from the first cut survives a style-only change.
    expect(second.playerMesh).toBe("look1:jason_coastal:-:6:-:-:4:-");
    player.lastTransactAt = 0;
    const bad = await checkout(room,"styled",
      { action: "haircut", txId: "b3", hair: "mohawk" });
    expect(bad.ok).toBe(false);
    expect(player.playerMesh).toBe(second.playerMesh);
  });
});

import { derivePickups } from "../../shared/pickups.js";

describe("pickups", () => {
  const anchors = [
    anchor({ id: "hosp", presetKey: "hospital", signText: "HOSPITAL", category: "civic", archetype: "civicStation", x: 0, z: 0 }),
    anchor({ id: "cop", presetKey: "policeStation", signText: "POLICE", category: "civic", archetype: "civicStation", x: 30, z: 0 }),
    anchor({ id: "marina", presetKey: "redban", signText: "REDBAN", category: "marina", archetype: "redbanMarina", x: -30, z: 0 }),
    anchor({ id: "house", presetKey: "ref6", signText: null, category: "family", archetype: "bungalow", x: 0, z: 40 }),
    anchor({ id: "diner1", x: 60, z: 0 }),
  ];

  test("spawns derive deterministically from anchors", () => {
    const a = derivePickups(anchors);
    const b = derivePickups([...anchors].reverse());
    expect(a).toEqual(b);
    expect(a.some((p) => p.id === "pickup:hosp:health")).toBe(true);
    expect(a.some((p) => p.id === "pickup:diner1:health")).toBe(true);
    expect(a.some((p) => p.id === "pickup:cop:armor")).toBe(true);
    const ammo = a.find((p) => p.id === "pickup:marina:ammo");
    expect(ammo.weaponId).toBeTruthy();
    expect(ammo.z).toBeLessThan(0); // behind the marina (rotY 0 front is +Z)
    const money = a.find((p) => p.id === "pickup:house:money");
    expect(money.amount).toBeGreaterThanOrEqual(50);
    expect(money.amount).toBeLessThanOrEqual(100);
  });

  test("claim validates distance, not-full, respawn; grants health/armor/ammo/money", async () => {
    const { room } = await makeRoom(anchors);
    const health = room.pickupsById.get("pickup:hosp:health");
    const { player, sent } = await addPlayer(room, "claimer", { x: health.x + 20, z: health.z });
    player.law.hp = 40;
    expect((await room.handlePickupClaim("claimer", health.id)).code).toBe("TOO_FAR");

    player.x = health.x;
    player.z = health.z;
    player.lastPickupClaimAt = 0;
    const got = await room.handlePickupClaim("claimer", health.id);
    expect(got.ok).toBe(true);
    expect(player.law.hp).toBe(90);
    expect(sent.some((m) => m.type === "pickup_result" && m.ok)).toBe(true);

    player.lastPickupClaimAt = 0;
    const again = await room.handlePickupClaim("claimer", health.id);
    expect(again.code).toBe("RESPAWNING");
    expect(again.respawnAt).toBeGreaterThan(Date.now());

    const armor = room.pickupsById.get("pickup:cop:armor");
    player.x = armor.x;
    player.z = armor.z;
    player.lastPickupClaimAt = 0;
    expect((await room.handlePickupClaim("claimer", armor.id)).ok).toBe(true);
    expect(player.armor).toBe(50);
    const snap = room.buildSnapshotFor("claimer").snapshot;
    expect(snap.self.armor).toBe(50);

    const ammo = room.pickupsById.get("pickup:marina:ammo");
    player.x = ammo.x;
    player.z = ammo.z;
    player.lastPickupClaimAt = 0;
    if (!player.loadout.weapons[ammo.weaponId]) {
      expect((await room.handlePickupClaim("claimer",ammo.id)).code).toBe("NEED_WEAPON");
      grantWeapon(player.loadout,ammo.weaponId);
      player.lastPickupClaimAt = 0;
    }
    const ammoRes = await room.handlePickupClaim("claimer", ammo.id);
    expect(ammoRes.ok).toBe(true);
    expect(ammoRes.reserve).toBe(player.loadout.weapons[ammo.weaponId].reserve);

    const money = room.pickupsById.get("pickup:house:money");
    const before = player.money;
    player.x = money.x;
    player.z = money.z;
    player.lastPickupClaimAt = 0;
    expect((await room.handlePickupClaim("claimer", money.id)).ok).toBe(true);
    expect(player.money).toBe(before + money.amount);
  });

  test("overworld weapon pickup spawns deterministically and grants pistol or ammo", async () => {
    const layout = buildIslandStaticLayout({ map: null });
    const worldWeapon = derivePickups(layout.buildingAnchors).find((p) => p.type === "weapon");
    expect(worldWeapon).toBeTruthy();
    expect(worldWeapon.weaponId).toBe("pistol");

    const withShops = [
      ...anchors,
      anchor({ id: "shop1", presetKey: "shop", signText: "SHOP", category: "commercial", archetype: "commercialHall", x: 90, z: 0 }),
      anchor({ id: "shop2", presetKey: "shop", signText: "SHOP", category: "commercial", archetype: "commercialHall", x: 120, z: 0 }),
    ];
    const derived = derivePickups(withShops);
    const weapon = derived.find((p) => p.type === "weapon");
    expect(weapon).toBeTruthy();
    expect(weapon.weaponId).toBe("pistol");

    const { room } = await makeRoom(withShops);
    const { player } = await addPlayer(room, "gunner", { x: weapon.x, z: weapon.z });
    delete player.loadout.weapons.pistol;
    const got = await room.handlePickupClaim("gunner", weapon.id);
    expect(got).toMatchObject({ ok: true, grantedWeapon: true, mag: 12, reserve: 0 });
    expect(player.loadout.weapons.pistol).toMatchObject({ mag: 12, reserve: 0 });
  });

  test("full hp claim is rejected and pickup stays available", async () => {
    const { room } = await makeRoom(anchors);
    const health = room.pickupsById.get("pickup:hosp:health");
    const { player } = await addPlayer(room, "healthy", { x: health.x, z: health.z });
    expect(player.law.hp).toBe(100);
    expect((await room.handlePickupClaim("healthy", health.id)).code).toBe("FULL_HP");
    expect(room.pickupState.has(health.id)).toBe(false);
  });

  test("taken notice goes only to nearby players", async () => {
    const { room } = await makeRoom(anchors);
    const money = room.pickupsById.get("pickup:house:money");
    await addPlayer(room, "taker", { x: money.x, z: money.z });
    const near = await addPlayer(room, "nearby", { x: money.x + 5, z: money.z });
    const far = await addPlayer(room, "faraway", { x: money.x + 500, z: money.z });
    await room.handlePickupClaim("taker", money.id);
    expect(near.sent.some((m) => m.type === "pickup_taken")).toBe(true);
    expect(far.sent.some((m) => m.type === "pickup_taken")).toBe(false);
  });
});

import { deriveCollectibles } from "../../shared/pickups.js";
import { getPierDefs } from "../../shared/island-math.js";

describe("golden flamingos", () => {
  test("derives six distinct spots from a built-up map, deterministic", () => {
    const layout = buildIslandStaticLayout({ map: null });
    const a = deriveCollectibles(layout.buildingAnchors, getPierDefs(null));
    const b = deriveCollectibles([...layout.buildingAnchors].reverse(), getPierDefs(null));
    expect(a.length).toBe(6);
    expect(new Set(a.map((c) => c.id)).size).toBe(6);
    expect(a.map((c) => c.id).sort()).toEqual(b.map((c) => c.id).sort());
    const all = [...derivePickups(layout.buildingAnchors), ...a];
    for (const [i, item] of all.entries()) {
      for (const other of all.slice(i + 1)) {
        expect(item.anchorId).not.toBe(other.anchorId);
        expect(Math.hypot(item.x - other.x, item.z - other.z)).toBeGreaterThanOrEqual(9);
      }
    }
  });

  test("claim pays $100 once, persists via player_flags, no double-claim", async () => {
    const anchors = [
      anchor({ id: "marina", presetKey: "redban", signText: "REDBAN", category: "marina", archetype: "redbanMarina", x: 0, z: 0 }),
    ];
    anchors.push(anchor({ id: "tower", presetKey: "key_lento_water_tower", archetype: "waterTower", x: 30, z: 0 }));
    const { room, store } = await makeRoom(anchors);
    expect(room.collectibles.length).toBeGreaterThan(0);
    const item = room.collectibles[0];
    const { player, welcomePayload } = await addPlayer(room, "hunter", { x: item.x, z: item.z });
    expect(welcomePayload.collectibles).toEqual([]);
    const before = player.money;
    const got = await room.handlePickupClaim("hunter", item.id);
    expect(got.ok).toBe(true);
    expect(player.money).toBe(before + 100);
    expect(await store.getPlayerFlags("hunter", "collectible:")).toEqual([item.id]);

    player.lastPickupClaimAt = 0;
    const again = await room.handlePickupClaim("hunter", item.id);
    expect(again.code).toBe("ALREADY_COLLECTED");
    expect(player.money).toBe(before + 100);

    // Rejoin: collected set comes back in welcome, still no double-claim.
    await room.removePlayer("hunter");
    const rejoined = await addPlayer(room, "hunter", { x: item.x, z: item.z });
    expect(rejoined.welcomePayload.collectibles).toEqual([item.id]);
    rejoined.player.lastPickupClaimAt = 0;
    expect((await room.handlePickupClaim("hunter", item.id)).code).toBe("ALREADY_COLLECTED");
  });

  test("milestone bonus at 5 collected", async () => {
    const layout = buildIslandStaticLayout({ map: null });
    const { room } = await makeRoom(layout.buildingAnchors);
    const { player } = await addPlayer(room, "collector", { x: 0, z: 0 });
    let paid = 0;
    for (const item of room.collectibles.slice(0, 5)) {
      player.x = item.x;
      player.z = item.z;
      player.lastPickupClaimAt = 0;
      const before = player.money;
      const res = await room.handlePickupClaim("collector", item.id);
      expect(res.ok).toBe(true);
      paid += player.money - before;
    }
    expect(paid).toBe(5 * 100 + 250);
  });
});
