import { describe, expect, test } from "bun:test";
import { getIslandBoundsZ, getMainRoadZ } from "../../shared/island-math.js";
import {
  DEFAULT_PLAYER_SPEC,
  canPlayerMoveTo,
  findSafeVehicleExitPoint,
  getCameraRelativeMoveDir,
  stepPlayerOnFoot,
} from "../../shared/player-physics.js";

describe("On-foot player physics", () => {
  test("getCameraRelativeMoveDir maps WASD intuitively for isometric and cardinal camera azimuths", () => {
    const north = getCameraRelativeMoveDir({ up: true }, 0);
    expect(north.moving).toBe(true);
    expect(north.x).toBeCloseTo(0, 5);
    expect(north.z).toBeCloseTo(-1, 5);

    const east = getCameraRelativeMoveDir({ right: true }, 0);
    expect(east.x).toBeCloseTo(1, 5);
    expect(east.z).toBeCloseTo(0, 5);

    const isoUp = getCameraRelativeMoveDir({ up: true }, Math.PI * 0.25);
    expect(Math.hypot(isoUp.x, isoUp.z)).toBeCloseTo(1, 5);
    expect(isoUp.x).toBeLessThan(0);
    expect(isoUp.z).toBeLessThan(0);

    const idle = getCameraRelativeMoveDir({}, Math.PI * 0.25);
    expect(idle.moving).toBe(false);
  });

  test("stepPlayerOnFoot walks, sprints, rotates smoothly, and returns to idle", () => {
    const state = {
      x: -6,
      z: getMainRoadZ(-6),
      vx: 0,
      vz: 0,
      heading: 0,
      speed: 0,
      animState: "idle",
      animPhase: 0,
    };

    for (let i = 0; i < 20; i++) {
      stepPlayerOnFoot(state, { up: true }, 0.05, { azimuth: 0 });
    }
    expect(state.z).toBeLessThan(getMainRoadZ(-6) - 2);
    expect(state.animState).toBe("walk");
    expect(state.speed).toBeGreaterThan(DEFAULT_PLAYER_SPEC.walkSpeed * 0.9);
    expect(state.animPhase).toBeGreaterThan(0);

    const walkSpeed = state.speed;
    for (let i = 0; i < 20; i++) {
      stepPlayerOnFoot(state, { up: true, sprint: true }, 0.05, { azimuth: 0 });
    }
    expect(state.animState).toBe("run");
    expect(state.speed).toBeGreaterThan(walkSpeed + 2);

    for (let i = 0; i < 25; i++) {
      stepPlayerOnFoot(state, {}, 0.05, { azimuth: 0 });
    }
    expect(state.animState).toBe("idle");
    expect(state.speed).toBe(0);
  });

  test("stepPlayerOnFoot respects building AABBs and oriented parked vehicle obstacles", () => {
    const baseZ = getMainRoadZ(-6);
    const vehicle = { x: -6, z: baseZ + 2.2, heading: Math.PI * 0.5, halfW: 0.82, halfD: 1.62 };
    const building = { x: -6, z: baseZ - 4, halfW: 2, halfD: 1 };

    // Inside parked vehicle should be blocked
    expect(canPlayerMoveTo(vehicle.x, vehicle.z, [], [vehicle])).toBe(false);
    // Beside parked vehicle should be clear
    expect(canPlayerMoveTo(vehicle.x, vehicle.z - 1.65, [], [vehicle])).toBe(true);
    // Inside building should be blocked
    expect(canPlayerMoveTo(building.x, building.z, [building], [])).toBe(false);

    const state = {
      x: -6,
      z: baseZ - 2.2,
      vx: 0,
      vz: 0,
      heading: Math.PI,
      speed: 0,
      animState: "idle",
      animPhase: 0,
    };
    let hitBuilding = false;
    for (let i = 0; i < 20; i++) {
      const res = stepPlayerOnFoot(state, { up: true }, 0.05, {
        azimuth: 0,
        colliders: [building],
      });
      if (res.collided) hitBuilding = true;
    }
    expect(hitBuilding).toBe(true);
    expect(state.z).toBeGreaterThanOrEqual(building.z + building.halfD + DEFAULT_PLAYER_SPEC.radius - 0.05);
  });

  test("findSafeVehicleExitPoint places player beside door and avoids blocked side", () => {
    const vehicle = { x: -6, z: getMainRoadZ(-6) + 2.2, heading: Math.PI * 0.5, halfW: 0.82, halfD: 1.62 };
    const openExit = findSafeVehicleExitPoint(vehicle, []);
    expect(canPlayerMoveTo(openExit.x, openExit.z, [], [vehicle])).toBe(true);
    expect(Math.hypot(openExit.x - vehicle.x, openExit.z - vehicle.z)).toBeGreaterThan(1.4);

    // Block driver side (north of east-facing car) with a wall collider -> should pick passenger side (south)
    const northBlocker = { x: vehicle.x, z: vehicle.z - 1.65, halfW: 2.5, halfD: 0.8 };
    const altExit = findSafeVehicleExitPoint(vehicle, [northBlocker]);
    expect(canPlayerMoveTo(altExit.x, altExit.z, [northBlocker], [vehicle])).toBe(true);
    expect(altExit.z).toBeGreaterThan(vehicle.z);

    // Block driver side with another parked car -> should also pick a clear side
    const neighborCar = { x: vehicle.x, z: vehicle.z - 1.9, heading: Math.PI * 0.5, halfW: 0.82, halfD: 1.62 };
    const crowdExit = findSafeVehicleExitPoint(vehicle, [], DEFAULT_PLAYER_SPEC, [vehicle, neighborCar]);
    expect(canPlayerMoveTo(crowdExit.x, crowdExit.z, [], [vehicle, neighborCar])).toBe(true);
    expect(crowdExit.z).toBeGreaterThan(vehicle.z);
  });

  test("swimming transitions seamlessly between land, water, and piers at sprint speed", () => {
    const southShoreZ = getIslandBoundsZ(0).southZ;
    const state = {
      mode: "foot",
      x: 0,
      z: southShoreZ - 3.0,
      vx: 0,
      vz: 0,
      heading: 0,
      speed: 0,
      animState: "idle",
      animPhase: 0,
    };

    // Walk south (+Z, azimuth 0 -> down) off the south shore into water
    for (let i = 0; i < 40; i++) {
      stepPlayerOnFoot(state, { down: true }, 0.05, { azimuth: 0 });
    }
    expect(state.mode).toBe("swim");
    expect(state.animState).toBe("swim");
    expect(state.speed).toBeCloseTo(DEFAULT_PLAYER_SPEC.runSpeed, 1);

    // Stop moving in water -> treading water
    for (let i = 0; i < 20; i++) {
      stepPlayerOnFoot(state, {}, 0.05, { azimuth: 0 });
    }
    expect(state.mode).toBe("swim");
    expect(state.animState).toBe("swim_idle");

    // Swim north (-Z, azimuth 0 -> up) back onto land
    for (let i = 0; i < 40; i++) {
      stepPlayerOnFoot(state, { up: true }, 0.05, { azimuth: 0 });
    }
    expect(state.mode).toBe("foot");

    // Swim onto a south pier (x = 6) from the side
    const pier6ShoreZ = getIslandBoundsZ(6).southZ;
    const pierWaterState = {
      mode: "swim",
      x: 9.0,
      z: pier6ShoreZ + 4.0,
      vx: 0,
      vz: 0,
      heading: 0,
      speed: 0,
      animState: "swim_idle",
      animPhase: 0,
    };
    for (let i = 0; i < 20; i++) {
      stepPlayerOnFoot(pierWaterState, { left: true }, 0.05, { azimuth: 0 });
      if (pierWaterState.mode === "foot") break;
    }
    expect(pierWaterState.mode).toBe("foot");
  });
});
