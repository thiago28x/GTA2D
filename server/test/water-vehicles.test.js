import { describe, expect, it } from "bun:test";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { getPierDefs, isOnLandOrBridge, isOnPier } from "../../shared/island-math.js";
import { stepPlayerOnFoot } from "../../shared/player-physics.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { stepVehicle } from "../../shared/vehicle-physics.js";
import { createStore } from "../db/store.js";
import { GameRoom } from "../world/room.js";

describe("Water vehicles: pier spawning & driving physics", () => {
  it("spawns random watercraft next to ~30% of piers in water", () => {
    const watercraftIds = new Set(["jetSki", "speedboat", "sailboat"]);
    let totalWatercraft = 0;
    const seeds = [101, 202, 303, 404, 505];

    for (const seed of seeds) {
      const { initialParkedVehicles } = buildIslandStaticLayout(seed);
      const boats = initialParkedVehicles.filter((v) => watercraftIds.has(v.modelId));
      totalWatercraft += boats.length;
      for (const b of boats) {
        expect(isOnLandOrBridge(b.x, b.z, 0.5)).toBe(false);
      }
    }

    // 22 piers * 5 seeds = 110 pier rolls; 30% ~= 33 (allow wide statistical margin)
    expect(totalWatercraft).toBeGreaterThan(10);
    expect(totalWatercraft).toBeLessThan(65);
  });

  it("jetSki and speedboat feel noticeably quicker to accelerate and turn than sailboat", () => {
    const dt = 1 / 60;
    const driveFor = (modelId, seconds) => {
      const spec = getVehicleSpec(modelId);
      const state = { x: 0, z: 120, heading: 0, speed: 0, bumpVx: 0, bumpVz: 0 };
      const steps = Math.round(seconds / dt);
      for (let i = 0; i < steps; i++) {
        stepVehicle(state, { up: true, left: true }, dt, [], spec);
      }
      return state;
    };

    const jetSki = driveFor("jetSki", 2.0);
    const speedboat = driveFor("speedboat", 2.0);
    const sailboat = driveFor("sailboat", 2.0);

    expect(jetSki.speed).toBeGreaterThan(sailboat.speed * 1.8);
    expect(speedboat.speed).toBeGreaterThan(sailboat.speed * 1.8);
    expect(Math.abs(jetSki.heading)).toBeGreaterThan(Math.abs(sailboat.heading) * 1.5);
    expect(Math.abs(speedboat.heading)).toBeGreaterThan(Math.abs(sailboat.heading) * 1.2);
  });

  it("keeps watercraft off land and bridges", () => {
    const spec = getVehicleSpec("jetSki");
    // Start in water just south of the island, drive north toward land
    const state = { x: 0, z: 75, heading: Math.PI, speed: 15, bumpVx: 0, bumpVz: 0 };
    let hitLand = false;
    for (let i = 0; i < 240; i++) {
      const res = stepVehicle(state, { up: true }, 1 / 60, [], spec);
      if (res.collided) {
        hitLand = true;
        break;
      }
    }
    expect(hitLand).toBe(true);
    expect(isOnLandOrBridge(state.x, state.z, 0.5)).toBe(false);
  });

  it("allows players to walk onto every pier, stop without snapping back, and board moored boats", async () => {
    const { colliders, initialParkedVehicles } = buildIslandStaticLayout(7777);
    const store = await createStore({ memory: true });
    const room = new GameRoom({
      store,
      colliders,
      parkedVehicles: initialParkedVehicles,
      trafficCount: 0,
    });

    // 1. Verify walking from land out onto every single pier and idling stays on the pier
    const piers = getPierDefs();
    for (const pier of piers) {
      const startZ = pier.shoreZ - pier.dirZ * 0.9;
      const playerState = {
        x: pier.x,
        z: startZ,
        vx: 0,
        vz: 0,
        heading: 0,
        speed: 0,
        animState: "idle",
        animPhase: 0,
      };
      // azimuth = 0 -> up moves -Z (north), down moves +Z (south)
      const moveInput = pier.dirZ > 0 ? { down: true } : { up: true };
      for (let i = 0; i < 16; i++) {
        stepPlayerOnFoot(playerState, moveInput, 0.05, { azimuth: 0, colliders });
      }
      const zOnPier = playerState.z;
      expect(isOnPier(playerState.x, zOnPier, 0.7)).toBe(true);

      // Let go of keys and verify player stays on the pier
      for (let i = 0; i < 20; i++) {
        stepPlayerOnFoot(playerState, {}, 0.05, { azimuth: 0, colliders });
      }
      expect(isOnPier(playerState.x, playerState.z, 0.7)).toBe(true);
      expect(Math.abs(playerState.z - zOnPier)).toBeLessThan(1.5);
    }

    // 2. Verify GameRoom server accepts walking onto pier, idling, and boarding a moored boat
    const boatVehicle = Array.from(room.vehicles.vehicles.values()).find(
      (v) => v.spec?.category === "watercraft"
    );
    expect(boatVehicle).toBeDefined();

    // Find the pier adjacent to this boat
    const nearestPier = piers.reduce((best, p) =>
      Math.hypot(p.x - boatVehicle.x, p.shoreZ + p.dirZ * (p.length * 0.65) - boatVehicle.z) <
      Math.hypot(best.x - boatVehicle.x, best.shoreZ + best.dirZ * (best.length * 0.65) - boatVehicle.z)
        ? p
        : best
    );

    const joined = await room.addPlayer({
      account: {
        id: "pier_tester",
        username: "pier_tester",
        level: 10,
        avatar: 0,
        money: 0,
      },
    });
    expect(joined.ok).toBe(true);
    joined.player.x = nearestPier.x;
    joined.player.z = nearestPier.shoreZ - nearestPier.dirZ * 0.9;
    room.grid.upsert(joined.player.id, joined.player.x, joined.player.z);

    // Walk onto the pier via queued server inputs (azimuth = 0)
    let seq = 1;
    for (let i = 0; i < 25; i++) {
      room.enqueueInput(joined.player.id, {
        seq: seq++,
        dt: 0.05,
        up: nearestPier.dirZ < 0,
        down: nearestPier.dirZ > 0,
        azimuth: 0,
      });
      room.step(0.05);
    }
    const afterWalkZ = joined.player.z;
    expect(isOnPier(joined.player.x, afterWalkZ, 0.7)).toBe(true);

    // Release keys: run 20 idle server ticks and confirm player is NOT pushed back to land
    for (let i = 0; i < 20; i++) {
      room.step(0.05);
    }
    expect(isOnPier(joined.player.x, joined.player.z, 0.7)).toBe(true);
    expect(Math.abs(joined.player.z - afterWalkZ)).toBeLessThan(1.5);

    // Board the moored boat from the pier
    const enterRes = room.handleVehicleEnter(joined.player.id, boatVehicle.netId);
    expect(enterRes.ok).toBe(true);

    // Drive boat out into water
    for (let i = 0; i < 15; i++) {
      room.enqueueInput(joined.player.id, {
        seq: seq++,
        dt: 0.05,
        up: true,
        azimuth: 0,
      });
      room.step(0.05);
    }
    expect(Math.abs(boatVehicle.speed)).toBeGreaterThan(0.5);
    expect(isOnLandOrBridge(boatVehicle.x, boatVehicle.z, 0.5)).toBe(false);

    // 3. Move boat into open water away from pier -> exiting enters swimming mode; re-boarding works
    boatVehicle.z += nearestPier.dirZ > 0 ? 18 : -18;
    const exitRes = room.vehicles.exitVehicle(joined.player, room.tickCount);
    expect(exitRes.ok).toBe(true);
    expect(joined.player.mode).toBe("swim");
    expect(joined.player.animState).toBe("swim_idle");

    const reboardRes = room.handleVehicleEnter(joined.player.id, boatVehicle.netId);
    expect(reboardRes.ok).toBe(true);
    expect(joined.player.mode).toBe("vehicle");
  });
});
