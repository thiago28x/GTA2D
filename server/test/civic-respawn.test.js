import { expect, test } from "bun:test";
import { findCivicRespawn } from "../../shared/civic-respawn.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { canPlayerMoveTo, isPlayerInWater } from "../../shared/player-physics.js";
import { NET_DEFAULTS, VEHICLE_STATE } from "../../shared/protocol.js";
import { RESPONSE } from "../../shared/police.js";
import { isRoadPavement } from "../../shared/road-furniture.js";
import { createStore } from "../db/store.js";
import { GameRoom } from "../world/room.js";
import { loadRegionMap } from "../world/map-loader.js";

function createRoom(regionId, map = loadRegionMap(regionId)) {
  const { colliders, buildingAnchors, initialParkedVehicles } = buildIslandStaticLayout({ map });
  return new GameRoom({
    regionId, map, colliders, buildingAnchors, parkedVehicles: initialParkedVehicles,
    store: createStore(), trafficCount: 0,
  });
}

function verifyFrontage(room, spawn, id) {
  expect(spawn).not.toBeNull();
  const anchor = room.buildingAnchors.find(b => b.id === id);
  expect(anchor).toBeDefined();
  const dx = spawn.x - anchor.x, dz = spawn.z - anchor.z;
  const c = Math.cos(anchor.rotY), s = Math.sin(anchor.rotY);
  expect(dx * s + dz * c).toBeGreaterThan(anchor.bodyHalfD + 0.5);
  expect(Math.abs(dx * c - dz * s)).toBeLessThan(anchor.bodyHalfW);
  expect(spawn.heading).toBe(anchor.rotY);
  expect(isRoadPavement(spawn.x, spawn.z, room.map, .55)).toBe(false);
  expect(isPlayerInWater(spawn.x, spawn.z, .55, room.map)).toBe(false);
  expect(canPlayerMoveTo(spawn.x, spawn.z, room.colliderGrid.query(spawn.x, spawn.z, 3),
    room.vehicles.getNearbyObstacles(spawn.x, spawn.z, 8), .55, .55, { map: room.map })).toBe(true);
}

test("Wasted and Busted select safe public frontage and use the normal timed capture", async () => {
  const room = createRoom("vice-key-1");
  const { player } = await room.addPlayer({ id: "driver", username: "Driver" });
  const fines = [];
  room.issueFine = (_p, fine, result) => fines.push([fine, result]);
  for (const [outcome, id] of [
    ["WASTED", "civic-vice-key-1-hospital"],
    ["BUSTED", "added-3-house-policeStation"],
  ]) {
    const before = { x: player.x, z: player.z };
    const priorCaptures = player.law.respawns;
    room.police.report(player, RESPONSE[0][0]);
    room.police.clear(player, outcome);
    expect(player.law).toMatchObject({ outcome, hp: 100, stars: 0, respawns: priorCaptures + 1, grace: 3 });
    const { spawn, remaining } = player.pendingRespawn;
    expect(remaining).toBe(NET_DEFAULTS.RESPAWN_DELAY_SECONDS);
    verifyFrontage(room, spawn, id);
    expect(player).toMatchObject(before);
    for (let frame = 0; frame < 100 && player.pendingRespawn; frame++) room.step(.05);
    expect(player.pendingRespawn).toBeNull();
    expect(player.x).toBeCloseTo(spawn.x, 6);
    expect(player.z).toBeCloseTo(spawn.z, 6);
    expect(player.vehicleId).toBeNull();
  }
  expect(fines).toEqual([[25, "WASTED"], [25, "BUSTED"]]);
});

test("Busted uses Morrow public intake near the prison and the precinct near central Rust Harbor", () => {
  const room = createRoom("rust-harbor-3");
  verifyFrontage(room, findCivicRespawn(room, { x: -380, z: 363 }, "BUSTED"), "rh-morrow-intake");
  verifyFrontage(room, findCivicRespawn(room, { x: -35, z: 8 }, "BUSTED"), "rh-rust-harbor-police");
});

test("an occupied civic entrance selects another safe part of the frontage", () => {
  const room = createRoom("vice-key-1");
  const p = { x: 0, z: 0 };
  const first = findCivicRespawn(room, p, "WASTED");
  room.vehicles.spawnVehicle({ ...first, modelId: "policeCruiser", state: VEHICLE_STATE.PARKED, tick: 0 });
  const second = findCivicRespawn(room, p, "WASTED");
  expect(second).not.toEqual(first);
  verifyFrontage(room, second, "civic-vice-key-1-hospital");
});

test("deleted and absent buildings fall back without taking the player to another island", async () => {
  const vice = structuredClone(loadRegionMap("vice-key-1"));
  for (const building of vice.objects) if (building.assetType === "house:hospital") building.deleted = true;
  const modified = createRoom("vice-key-1", vice);
  expect(findCivicRespawn(modified, { x: 0, z: 0 }, "WASTED")).toBeNull();
  expect(findCivicRespawn(modified, { x: 0, z: 0 }, "BUSTED")).not.toBeNull();
  // Mangrove now has a civic campus; explicitly create the no-civic fixture.
  const mangrove = structuredClone(loadRegionMap("mangrove-bay-2"));
  mangrove.objects = [];
  const room = createRoom("mangrove-bay-2", mangrove);
  const { player } = await room.addPlayer({ id: "driver", username: "Driver" });
  expect(findCivicRespawn(room, player, "WASTED")).toBeNull();
  expect(findCivicRespawn(room, player, "BUSTED")).toBeNull();
  room.police.clear(player, "WASTED");
  const { spawn } = player.pendingRespawn;
  expect(room.police.valid(spawn, .55)).toBe(true);
  room.finishRespawn(player);
  expect(player).toMatchObject({ x: spawn.x, z: spawn.z, heading: spawn.heading });
  expect(player.pendingRespawn).toBeNull();
});
