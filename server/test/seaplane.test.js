import { describe, expect, it } from "bun:test";
import fs from "fs";
import path from "path";
import { buildIslandStaticLayout, findMarinaPierSeaplaneSpawn } from "../../shared/island-layout.js";
import { isOnLandOrBridge } from "../../shared/island-math.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { stepVehicle } from "../../shared/vehicle-physics.js";
import {
  SEAPLANE_CRUISE_ALTITUDE,
  SEAPLANE_LANDING_SPEED,
  SEAPLANE_RESPAWN_DELAY,
  SEAPLANE_TAKEOFF_SPEED,
} from "../../shared/seaplane-physics.js";
import { PLAYER_MODE, VEHICLE_STATE } from "../../shared/protocol.js";
import { GameRoom } from "../world/room.js";
import { createStore } from "../db/store.js";

const VICE_KEY_MAP = JSON.parse(
  fs.readFileSync(path.resolve("data/island-maps/vice-key-1.json"), "utf8")
);

describe("Seaplane driving module & marina pier spawn", () => {
  it("takes off from water when accelerating, holds steady cruise altitude, steers with A/D, and lands on water with S/down", () => {
    const spec = getVehicleSpec("seaplane");
    const state = {
      x: 41.8,
      z: 95,
      heading: 0,
      speed: 0,
      altitude: 0,
      flightPhase: "water",
      bumpVx: 0,
      bumpVz: 0,
    };

    // Accelerate on water until takeoff and cruise
    for (let i = 0; i < 120; i++) {
      stepVehicle(state, { up: true }, 0.05, [], spec, VICE_KEY_MAP);
    }
    expect(state.speed).toBeGreaterThanOrEqual(SEAPLANE_TAKEOFF_SPEED);
    expect(state.flightPhase).toBe("cruise");
    expect(state.altitude).toBeCloseTo(SEAPLANE_CRUISE_ALTITUDE, 4);

    // Steady height during air travel with no vertical controls (neutral input)
    for (let i = 0; i < 40; i++) {
      stepVehicle(state, {}, 0.05, [], spec, VICE_KEY_MAP);
    }
    expect(state.flightPhase).toBe("cruise");
    expect(state.altitude).toBeCloseTo(SEAPLANE_CRUISE_ALTITUDE, 4);

    // A / D sideways steering changes heading in air
    const startHeading = state.heading;
    for (let i = 0; i < 10; i++) {
      stepVehicle(state, { left: true }, 0.05, [], spec, VICE_KEY_MAP);
    }
    expect(state.heading).toBeGreaterThan(startHeading + 0.3);
    const turnedLeftHeading = state.heading;
    for (let i = 0; i < 10; i++) {
      stepVehicle(state, { right: true }, 0.05, [], spec, VICE_KEY_MAP);
    }
    expect(state.heading).toBeLessThan(turnedLeftHeading - 0.3);

    // Keep heading pointing over open south ocean (z > 90) and hold S/down to slow & land on water
    state.heading = 0;
    state.x = 41.8;
    state.z = 110;
    let landed = false;
    for (let i = 0; i < 140; i++) {
      const res = stepVehicle(state, { down: true }, 0.05, [], spec, VICE_KEY_MAP);
      if (res.landed) {
        landed = true;
        break;
      }
      expect(res.crashed).toBe(false);
    }
    expect(landed).toBe(true);
    expect(state.flightPhase).toBe("water");
    expect(state.altitude).toBe(0);
    expect(state.speed).toBeLessThanOrEqual(SEAPLANE_LANDING_SPEED);
  });

  it("braking from cruise decelerates at full brakeDecel and lands promptly", () => {
    const spec = getVehicleSpec("seaplane");
    const state = {
      x: 0, z: 500, heading: 0, speed: 48,
      altitude: SEAPLANE_CRUISE_ALTITUDE, flightPhase: "cruise", bumpVx: 0, bumpVz: 0,
    };
    const dt = 1 / 60;
    // 0.5s of S/Down sheds at least ~12 m/s (full brakeDecel, not a fraction of it).
    for (let i = 0; i < 30; i++) stepVehicle(state, { down: true }, dt, [], spec, null);
    expect(state.speed).toBeLessThanOrEqual(48 - spec.brakeDecel * 0.5 + 0.5);
    expect(state.flightPhase).toBe("cruise");

    let landed = false;
    let steps = 30;
    for (; steps < 240 && !landed; steps++) {
      landed = stepVehicle(state, { down: true }, dt, [], spec, null).landed;
    }
    expect(landed).toBe(true);
    expect(steps * dt).toBeLessThan(3.2);
    expect(Math.hypot(state.x, state.z - 500)).toBeLessThan(65);
    expect(state.flightPhase).toBe("water");
    expect(state.speed).toBeLessThanOrEqual(SEAPLANE_LANDING_SPEED);
  });

  it("Space brake decelerates a cruising plane like S/Down instead of doing nothing airborne", () => {
    const spec = getVehicleSpec("seaplane");
    const state = {
      x: 0, z: 500, heading: 0, speed: 48,
      altitude: SEAPLANE_CRUISE_ALTITUDE, flightPhase: "cruise", bumpVx: 0, bumpVz: 0,
    };
    const dt = 1 / 60;
    for (let i = 0; i < 60; i++) stepVehicle(state, { brake: true }, dt, [], spec, null);
    expect(state.speed).toBeLessThan(40);

    let landed = false;
    for (let i = 0; i < 240 && !landed; i++) {
      landed = stepVehicle(state, { brake: true }, dt, [], spec, null).landed;
    }
    expect(landed).toBe(true);
    expect(state.flightPhase).toBe("water");
    expect(state.altitude).toBe(0);
  });

  it("coasting in the landing descent slows promptly instead of creeping down in speed", () => {
    const spec = getVehicleSpec("seaplane");
    const state = {
      x: 0, z: 500, heading: 0, speed: SEAPLANE_LANDING_SPEED,
      altitude: SEAPLANE_CRUISE_ALTITUDE, flightPhase: "landing", bumpVx: 0, bumpVz: 0,
    };
    const dt = 1 / 60;
    // After 1s with no input the plane is at the touchdown floor, not still near 13 m/s.
    for (let i = 0; i < 60; i++) stepVehicle(state, {}, dt, [], spec, null);
    expect(state.speed).toBeLessThanOrEqual(8.5);
    expect(state.flightPhase).toBe("landing");

    let landed = false;
    for (let i = 0; i < 180 && !landed; i++) {
      landed = stepVehicle(state, {}, dt, [], spec, null).landed;
    }
    expect(landed).toBe(true);
    expect(state.speed).toBeLessThanOrEqual(8.5);
  });

  it("crashes and explodes when landing on or colliding with land", () => {
    const spec = getVehicleSpec("seaplane");
    const state = {
      x: 0,
      z: 0,
      heading: 0,
      speed: SEAPLANE_LANDING_SPEED - 1,
      altitude: 0.4,
      flightPhase: "landing",
      bumpVx: 0,
      bumpVz: 0,
    };

    // Over center of Vice Key island (land)
    expect(isOnLandOrBridge(state.x, state.z, 1, VICE_KEY_MAP)).toBe(true);

    let crashed = false;
    for (let i = 0; i < 10; i++) {
      const res = stepVehicle(state, { down: true }, 0.05, [], spec, VICE_KEY_MAP);
      if (res.crashed) {
        crashed = true;
        break;
      }
    }
    expect(crashed).toBe(true);
    expect(state.speed).toBe(0);
    expect(state.altitude).toBe(0);
  });

  it("legacy fallback spawns a seaplane at the marina, and skips if no marina pier exists", () => {
    const authored = buildIslandStaticLayout({map:VICE_KEY_MAP}).initialParkedVehicles.filter(v=>v.modelId==="seaplane");
    expect(authored.length).toBeGreaterThanOrEqual(1);
    expect(authored.every(v=>!isOnLandOrBridge(v.x,v.z,0,VICE_KEY_MAP))).toBe(true);
    const legacy = {...VICE_KEY_MAP, terrain:{...VICE_KEY_MAP.terrain,noParkedVehicles:false}, objects:VICE_KEY_MAP.objects.map(o=>o.category==="pier"?{...o,parkingSpots:undefined}:o)};
    const spawn = findMarinaPierSeaplaneSpawn(legacy);
    expect(spawn).not.toBeNull();
    expect(isOnLandOrBridge(spawn.x, spawn.z, 2.0, VICE_KEY_MAP)).toBe(false);

    const layout = buildIslandStaticLayout({ map: legacy });
    const seaplanes = layout.initialParkedVehicles.filter((v) => v.modelId === "seaplane");
    expect(seaplanes.length).toBe(1);
    expect(seaplanes[0].x).toBe(spawn.x);
    expect(seaplanes[0].z).toBe(spawn.z);
    expect(seaplanes[0].respawnDelay).toBe(SEAPLANE_RESPAWN_DELAY);

    // If marina building is deleted, no seaplane spawns
    const noMarinaMap = {
      ...legacy,
      objects: legacy.objects.map((o) =>
        (o.assetType === "house:redban" || ((o.category==="building"||o.assetType?.startsWith("house:")) && /marina/i.test(o.name+" "+o.id))) ? { ...o, deleted: true } : o
      ),
    };
    expect(findMarinaPierSeaplaneSpawn(noMarinaMap)).toBeNull();
    const noMarinaLayout = buildIslandStaticLayout({ map: noMarinaMap });
    expect(noMarinaLayout.initialParkedVehicles.some((v) => v.modelId === "seaplane")).toBe(false);

    // If all piers are deleted, no seaplane spawns
    const noPierMap = {
      ...legacy,
      objects: legacy.objects.map((o) =>
        o.category === "pier" ? { ...o, deleted: true } : o
      ),
    };
    // Also mark remaining base piers deleted
    for (let i = 1; i <= 14; i++) {
      noPierMap.objects.push({ id: `pier-south-${i}`, source: "default", category: "pier", deleted: true });
    }
    for (let i = 1; i <= 5; i++) {
      noPierMap.objects.push({ id: `pier-nw-${i}`, source: "default", category: "pier", deleted: true });
    }
    for (let i = 1; i <= 3; i++) {
      noPierMap.objects.push({ id: `pier-ne-${i}`, source: "default", category: "pier", deleted: true });
    }
    expect(findMarinaPierSeaplaneSpawn(noPierMap)).toBeNull();

    // Non-map-1 region does not spawn the map 1 marina seaplane
    const map2 = { ...VICE_KEY_MAP, regionId: "mangrove-bay-2" };
    expect(findMarinaPierSeaplaneSpawn(map2)).toBeNull();
  });

  it("does not sink in water and respawns a destroyed seaplane after a 20 second delay", async () => {
    const map = {...VICE_KEY_MAP,objects:VICE_KEY_MAP.objects.map(o=>o.category==="pier"&&o.parkingSpots?{...o,parkingSpots:o.parkingSpots.map(s=>s.allowedModels?.includes("seaplane")?{...s,respawnDelay:SEAPLANE_RESPAWN_DELAY}:s)}:o)};
    const layout = buildIslandStaticLayout({ map });
    const seaplaneSpot = layout.initialParkedVehicles.find((v) => v.modelId === "seaplane");
    expect(seaplaneSpot).toBeDefined();
    expect(seaplaneSpot.respawnDelay).toBe(SEAPLANE_RESPAWN_DELAY);

    const store = await createStore({ memory: true });
    const room = new GameRoom({
      roomId: "vice-key-1",
      regionId: "vice-key-1",
      store,
      colliders: layout.colliders,
      parkedVehicles: [seaplaneSpot],
      trafficCount: 0,
      map: VICE_KEY_MAP,
    });

    const seaplane = Array.from(room.vehicles.vehicles.values())[0];
    expect(seaplane.modelId).toBe("seaplane");
    expect(seaplane.state).toBe(VEHICLE_STATE.PARKED);

    // Stepping room for 2 seconds in water should NOT sink the seaplane
    for (let i = 0; i < 40; i++) {
      room.step(0.05);
    }
    expect(seaplane.state).toBe(VEHICLE_STATE.PARKED);
    expect(seaplane.sinking).toBe(false);

    // Join a player near the seaplane, board it, and crash into land
    const joined = await room.addPlayer({
      id: "pilot1",
      username: "Pilot",
      sendFn: () => {},
      closeFn: () => {},
    });
    expect(joined.ok).toBe(true);
    const pilot = joined.player;
    pilot.x = seaplane.x;
    pilot.z = seaplane.z;
    const enterRes = room.vehicles.enterVehicle(seaplane.netId, pilot, room.tickCount);
    expect(enterRes.ok).toBe(true);
    expect(pilot.mode).toBe(PLAYER_MODE.IN_VEHICLE);

    // Simulate crashing on land
    seaplane.x = 0;
    seaplane.z = 0;
    seaplane.altitude = 0.1;
    seaplane.flightPhase = "landing";
    seaplane.speed = 12;
    pilot.inputQueue.push({ seq: 1, dt: 0.05, down: true });
    room.step(0.05);

    expect(seaplane.state).toBe(VEHICLE_STATE.WRECKED);
    expect(seaplane.damage?.exploded).toBe(true);
    expect(pilot.mode).not.toBe(PLAYER_MODE.IN_VEHICLE);

    // Advance 19.5 seconds: still waiting, not respawned yet
    for (let i = 0; i < 390; i++) {
      room.step(0.05);
    }
    expect(room.vehicles.pendingRespawns.length).toBe(1);
    expect(Array.from(room.vehicles.vehicles.values()).filter((v) => v.state === VEHICLE_STATE.PARKED).length).toBe(0);

    // Advance another 1.0 second (total 20.5s): new seaplane spawned at marina pier
    for (let i = 0; i < 20; i++) {
      room.step(0.05);
    }
    expect(room.vehicles.pendingRespawns.length).toBe(0);
    const activePlanes = Array.from(room.vehicles.vehicles.values()).filter(
      (v) => v.modelId === "seaplane" && v.state === VEHICLE_STATE.PARKED
    );
    expect(activePlanes.length).toBe(1);
    expect(activePlanes[0].netId).not.toBe(seaplane.netId);
    expect(activePlanes[0].x).toBe(seaplaneSpot.x);
    expect(activePlanes[0].z).toBe(seaplaneSpot.z);
  });
});
