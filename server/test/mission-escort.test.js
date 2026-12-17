import { expect, test } from "bun:test";
import { createMissionEscort, missionEscortArrived, stepMissionEscort } from "../../shared/mission-escort.js";

const clear = { canMoveTo: () => true };
const tick = (state, x, z = 0, ctx = clear) => stepMissionEscort(state, { x, z }, .05, ctx);

test("escort follows the route at a bounded speed and only its own arrival qualifies", () => {
  let car = createMissionEscort({ x: 0, z: 0 });
  const target = { x: 24, z: 8, radius: 4.5 };
  expect(missionEscortArrived(car, { x: 0, z: 0, radius: 5 })).toBe(false);
  // Drive an L: following the accepted corner is required to miss this lot.
  const road = { canMoveTo: (x, z) => z < 1.1 || x > 22.9 };
  for (let i = 0; i < 80; i++) {
    tick(car, 4 + i / 4, 0, road);
    expect(car.speed).toBeLessThanOrEqual(8.5 + 1e-9);
    expect(car.trail.length).toBeLessThanOrEqual(64);
  }
  expect(missionEscortArrived(car, target)).toBe(false);
  // Serialized replay/rejoin state can continue without teleporting.
  car = JSON.parse(JSON.stringify(car));
  for (let i = 0; i < 40; i++) tick(car, 24, i / 5, road);
  for (let i = 0; i < 30; i++) tick(car, 24, 8, road);
  expect(missionEscortArrived(car, target)).toBe(true);
  expect(car.failure).toBeNull();
  expect(car.x).toBeCloseTo(24, 0);
});

test("escort does not clip through a blockage and a retry creates a clean trail", () => {
  const car = createMissionEscort({ x: 0, z: 0, heading: .4 });
  const wall = { canMoveTo: (x) => x < 3 };
  for (let i = 0; i < 60; i++) tick(car, 4 + i / 4, 0, wall);
  for (let i = 0; i < 160; i++) tick(car, 19, 0, wall);
  expect(car.x).toBeLessThan(3);
  expect(car.failure).toBe("blocked");
  expect(missionEscortArrived(car, { x: 19, z: 0, radius: 5 })).toBe(false);
  const retry = createMissionEscort({ x: 0, z: 0, heading: .4 });
  expect(retry).toMatchObject({ x: 0, z: 0, heading: .4, failure: null, trail: [], traveled: 0 });
});

test("out-of-range or discontinuous leader updates cannot teleport the follower", () => {
  const car = createMissionEscort({ x: 0, z: 0 });
  tick(car, 4);
  for (let i = 0; i < 70; i++) tick(car, 20);
  expect(car.x).toBe(0);
  expect(car.failure).toBe("lost");
  expect(car.trail).toEqual([{ x: 4, z: 0 }]);
});
