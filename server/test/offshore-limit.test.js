import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { AMBIENT_BOAT_ROUTES } from "../../shared/boat-traffic.js";
import { getBridgeExtent, getIslandPolygon, getPierDefs } from "../../shared/island-math.js";
import { createDefaultIslandMap } from "../../shared/island-map-schema.js";
import { getOffshoreBounds, limitOffshoreMove, nearOffshoreLimit, OFFSHORE_WARNING_DISTANCE } from "../../shared/offshore-limit.js";
import { stepPlayerOnFoot } from "../../shared/player-physics.js";
import { PLAYER_MODE } from "../../shared/protocol.js";
import { REGIONS } from "../../shared/regions.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { resolveVehiclePairCollision, stepVehicle } from "../../shared/vehicle-physics.js";
import { replayDriving } from "../../game3d/vehicle-prediction.js";
import { createStore } from "../db/store.js";
import { GameRoom } from "../world/room.js";

const viceKey = JSON.parse(readFileSync(new URL("../../data/island-maps/vice-key-1.json", import.meta.url)));
const dt = 0.05;

describe("offshore travel limits", () => {
  it("leaves an offshore buffer for all islands, including piers, bridges and existing boat routes", () => {
    for (const region of REGIONS) {
      const map = JSON.parse(readFileSync(new URL("../../data/island-maps/" + region.id + ".json", import.meta.url)));
      const { minX, minZ, maxX, maxZ } = getOffshoreBounds(map);
      const bridge = getBridgeExtent(map);
      const existingPoints = [
        ...getIslandPolygon(map),
        ...(map.terrain.islets ?? []).flatMap(([outer]) => outer),
        ...getPierDefs(map, true).map((p) => [p.x, p.zCenter]),
        ...(map.roads.paths ?? []).flatMap((road) => road.points),
        ...(AMBIENT_BOAT_ROUTES[region.id] ?? []).flatMap((route) => route.nodes),
        [-bridge, 0],
        [bridge, 0],
      ];
      for (const [x,z] of existingPoints) {
        expect(Math.min(x - minX, maxX - x, z - minZ, maxZ - z)).toBeGreaterThan(OFFSHORE_WARNING_DISTANCE + 35);
      }
      expect(Math.max(-minX, -minZ, maxX, maxZ)).toBeLessThan(1000);
      expect(getOffshoreBounds(map)).toBe(getOffshoreBounds(map));
    }
    const blank = createDefaultIslandMap();
    blank.terrain.polygon = [];
    expect(Object.values(getOffshoreBounds(blank)).every(Number.isFinite)).toBe(true);
  });

  it("warns ahead, preserves motion until the edge, and points old saves inward", () => {
    const { maxX: x, minZ, maxZ } = getOffshoreBounds(viceKey);
    const z = (minZ + maxZ) / 2;
    expect(nearOffshoreLimit(viceKey, x - OFFSHORE_WARNING_DISTANCE - 1, z)).toBe(false);
    expect(nearOffshoreLimit(viceKey, x - OFFSHORE_WARNING_DISTANCE, z)).toBe(true);
    expect(limitOffshoreMove(viceKey, x - 10, z, x - 8, z + 2)).toBeNull();
    expect(limitOffshoreMove(viceKey, x, z, x - 2, z)).toBeNull();
    expect(limitOffshoreMove(viceKey, x + 8, z, x + 5, z)).toBeNull();
    const outside = limitOffshoreMove(viceKey, x + 8, z, x + 9, z);
    expect(outside).toMatchObject({ x: x + 8, z });
    expect(Math.sin(outside.heading)).toBeLessThan(0);
    const corner = limitOffshoreMove(viceKey, x - 0.1, maxZ - 0.1, x + 4, maxZ + 4);
    expect(corner).toMatchObject({ x, z: maxZ });
    expect(Math.sin(corner.heading)).toBeLessThan(0);
    expect(Math.cos(corner.heading)).toBeLessThan(0);
  });

  for (const [model, altitude, phase] of [
    ["speedboat", 0, undefined],
    ["jetSki", 0, undefined],
    ["seaplane", 0, "water"],
    ["goose", 10.5, "cruise"],
    ["skyhawk", 10.5, "cruise"],
    ["helicopter", 26, "airborne"],
  ]) {
    it("turns " + model + " toward the island without an impact from " + (phase ?? "water"), () => {
      const { minZ: edge, minX, maxX, returnX, returnZ } = getOffshoreBounds(viceKey);
      const spec = getVehicleSpec(model);
      const state = {
        x: (minX + maxX) / 2 + 40, z: edge + 5, heading: -2.8, speed: altitude ? 34 : 10,
        altitude, flightPhase: phase, bumpVx: 0, bumpVz: 0,
      };
      const heldInput = phase === "water" ? {} : { up: true };
      let turnaround;
      let turns = 0;
      for (let i = 0; i < 60; i++) {
        const prevHeading = state.heading;
        const hit = stepVehicle(state, heldInput, dt, [], spec, viceKey);
        expect(state.z).toBeGreaterThanOrEqual(edge);
        expect(hit.collided).toBe(false);
        if (altitude) expect(state.altitude).toBe(altitude);
        if (Math.abs(state.heading - prevHeading) > 1e-4) {
          turnaround = { ...state };
          turns++;
        }
      }
      expect(turns).toBe(1);
      expect(turnaround.z).toBe(edge);
      expect(turnaround.heading).toBeCloseTo(Math.atan2(returnX - turnaround.x, returnZ - turnaround.z), 6);
      expect(turnaround.speed).toBeGreaterThan(4);
      expect(state.z).toBeGreaterThan(edge + 7);
      const prevHeading = state.heading;
      for (let i = 0; i < 20; i++) stepVehicle(state, { right: true, up: true }, dt, [], spec, viceKey);
      expect(state.heading).toBeLessThan(prevHeading);
    });
  }

  it("keeps a pair push-out inside the limit without pinning a swimmer near a boat", () => {
    const { maxX: edge } = getOffshoreBounds(viceKey);
    const spec = getVehicleSpec("speedboat");
    const a = { x: edge - 0.8, z: 0, spec, heading: Math.PI / 2, speed: 3 };
    const b = { x: edge, z: 0, spec, heading: Math.PI / 2, speed: 0 };
    expect(resolveVehiclePairCollision(a, b, viceKey).collided).toBe(true);
    expect(b.x).toBeLessThanOrEqual(edge);
    expect(a.x).toBeLessThan(edge - 0.8);
    const swimmer = { x: edge - 1, z: 0, vx: 0, vz: 0, heading: 0, mode: PLAYER_MODE.SWIMMING };
    for (let i = 0; i < 20; i++) stepPlayerOnFoot(swimmer, { right: true }, dt, { azimuth: 0, map: viceKey });
    expect(swimmer.x).toBeLessThanOrEqual(edge);
    for (let i = 0; i < 80; i++) stepPlayerOnFoot(swimmer, { left: true }, dt, { azimuth: 0, map: viceKey });
    expect(swimmer.x).toBeLessThan(edge - 3);
  });

  it("keeps authoritative driving and client replay at the same non-damaging limit", async () => {
    const map = createDefaultIslandMap();
    const { minZ: edge } = getOffshoreBounds(map);
    const store = await createStore({ memory: true });
    const room = new GameRoom({ store, map, trafficCount: 0 });
    const { player } = await room.addPlayer({ id: "limit", username: "Driver" });
    const boat = room.vehicles.spawnVehicle({ modelId: "speedboat", x: 0, z: edge + 2, heading: Math.PI });
    player.x = boat.x;
    player.z = boat.z;
    expect(room.handleVehicleEnter(player.id, boat.netId).ok).toBe(true);
    const snapshot = { x: boat.x, z: boat.z, h: boat.heading, s: 0 };
    const inputs = Array.from({ length: 90 }, () => ({ up: true, dt }));
    const replay = replayDriving(boat, snapshot, inputs, [], [], map);
    for (const [i, command] of inputs.entries()) {
      room.enqueueInput(player.id, { seq: i + 1, ...command, t: dt, azimuth: 0 });
      room.step(dt);
    }
    expect(boat.z).toBeGreaterThan(edge + 50);
    expect(Math.cos(boat.heading)).toBeGreaterThan(0.8);
    expect(boat.z).toBeCloseTo(replay.z, 6);
    expect(player.z).toBeCloseTo(boat.z, 6);
    expect(boat.damage.hp).toBe(boat.spec.maxHp);
    expect(room.handleVehicleExit(player.id).ok).toBe(true);
    expect(player.mode).toBe(PLAYER_MODE.SWIMMING);
  });
});
