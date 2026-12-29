import { describe, expect, test } from "bun:test";
import { canMoveTo, resolveVehiclePairCollision, stepVehicle } from "../../shared/vehicle-physics.js";
import { replayDriving } from "../../game3d/vehicle-prediction.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";

describe("player vehicle collision escape", () => {
  const spec = getVehicleSpec("blueSportGT");
  const wall = { x: 4, z: 2.2, halfW: 2, halfD: 4 };

  test("coincident cars clear the entire overlap in one contact", () => {
    const a = { x: 0, z: 0, speed: 0, spec };
    const b = { ...a };
    expect(resolveVehiclePairCollision(a, b).collided).toBe(true);
    expect(resolveVehiclePairCollision(a, b).collided).toBe(false);
  });

  test("steering lets a repeatedly blocked car peel along the wall", () => {
    const car = { x: 0.5, z: 2.2, heading: Math.PI * 0.5, speed: 0 };
    const startZ = car.z;

    for (let i = 0; i < 40; i++) {
      stepVehicle(car, { up: true, left: true }, 0.05, [wall], spec);
      expect(canMoveTo(car.x, car.z, [wall], spec.radius)).toBe(true);
    }

    expect(car.z - startZ).toBeGreaterThan(4);
  });

  test("a sustained reverse command backs away from a wall without crossing it", () => {
    const car = { x: 0.5, z: 2.2, heading: Math.PI * 0.5, speed: 12 };

    for (let i = 0; i < 12; i++) {
      stepVehicle(car, { down: true }, 0.05, [wall], spec);
      expect(canMoveTo(car.x, car.z, [wall], spec.radius)).toBe(true);
    }

    expect(car.speed).toBeLessThan(0);
    expect(car.x).toBeLessThan(0.5);
  });

  test("a truck pinning the player against walls is separated along a clear tangent", () => {
    const truckSpec = getVehicleSpec("cityBus");
    const player = { x: 0, z: 0, heading: Math.PI * 0.5, speed: 8, spec };
    const truck = { x: 2.1, z: 0, heading: 0, speed: 0, spec: truckSpec };
    const pinningWalls = [
      { x: -2, z: 0, halfW: 0.5, halfD: 10 },
      { x: 5.5, z: 0, halfW: 0.5, halfD: 10 },
    ];

    const result = resolveVehiclePairCollision(player, truck, null, pinningWalls, { up: true });

    expect(result.collided).toBe(true);
    expect(canMoveTo(player.x, player.z, pinningWalls, spec.radius)).toBe(true);
    expect(canMoveTo(truck.x, truck.z, pinningWalls, truckSpec.radius)).toBe(true);
    expect(Math.hypot(player.x - truck.x, player.z - truck.z)).toBeGreaterThan(
      (spec.radius + truckSpec.radius) * 0.88
    );
  });

  test("prediction replays a vehicle push without placing either car in a wall", () => {
    const truckSpec = getVehicleSpec("cityBus");
    const driver = { spec, damage: null, speedMultiplier: 1 };
    const truck = {
      spec: truckSpec,
      netState: "parked",
      targetX: 2.1,
      targetZ: 0,
      targetSpeed: 0,
      targetHeading: 0,
    };
    const pinningWalls = [
      { x: -2, z: 0, halfW: 0.5, halfD: 10 },
      { x: 5.5, z: 0, halfW: 0.5, halfD: 10 },
    ];

    const replay = replayDriving(
      driver,
      { x: 0, z: 0, h: Math.PI * 0.5, s: 8 },
      [{ up: true, dt: 0.05 }],
      [driver, truck],
      pinningWalls,
      null
    );

    expect(canMoveTo(replay.x, replay.z, pinningWalls, spec.radius)).toBe(true);
    expect(canMoveTo(truck.contactTarget.x, truck.contactTarget.z, pinningWalls, truckSpec.radius)).toBe(true);
  });
});

test("shallow scrapes preserve momentum and redirect the slide, square hits still stop the car", () => {
  const spec = getVehicleSpec("offroadJeep");
  const wall = { x: 3, z: 0, halfW: 1.5, halfD: 20 };
  for (const driftFactor of [0, 0.7]) {
    const car = { x: 0, z: 0, speed: 18, heading: 0.25 + driftFactor * 0.3,
      velHeading: 0.25, driftFactor, slipAngle: driftFactor * 0.3 };
    const hit = stepVehicle(car, { roadAssist: true, throttle: 1, steer: 0 }, 0.05, [wall], spec);
    expect(hit.glancing).toBe(true);
    expect(car.speed).toBeGreaterThan(17);
    expect(Math.abs(car.velHeading || 0)).toBeLessThan(0.02);
    expect(canMoveTo(car.x, car.z, [wall], spec.radius)).toBe(true);
  }
  const car = { x: 0, z: 0, heading: Math.PI / 2, speed: 18 };
  expect(stepVehicle(car, { up: true }, 0.05, [wall], spec).glancing).toBe(false);
  expect(car.speed).toBeLessThan(0);
});
