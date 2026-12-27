import { expect, test } from "bun:test";
import { buildTouchRoadAssist, touchRoadSteer } from "./touch-road-assist.js";
import { stepVehicle } from "../shared/vehicle-physics.js";

const road = { id: "narrow", width: 4.1, spec: { lanes: 2, surface: "asphalt" },
  samples: Array.from({ length: 13 }, (_, i) => [0, 4 * i - 24]) };
const index = buildTouchRoadAssist({ sampledRoads: [road], junctions: [] });
const car = { x: 1.15, z: -14, heading: 0.12, speed: 8 };

test("assist gently corrects drift in either direction without teleporting or crossing lanes", () => {
  const a = { ...car }, b = { ...car };
  expect(touchRoadSteer(index, a)).toBeLessThan(0);
  expect(touchRoadSteer(index, { ...a, heading: Math.PI - 0.12 })).toBeGreaterThan(0);
  expect(a).toEqual(car);
  for (let i = 0; i < 24; i++) {
    stepVehicle(a, { throttle: 0.32, steer: touchRoadSteer(index, a) }, 0.05);
    stepVehicle(b, { throttle: 0.32, steer: 0 }, 0.05);
  }
  expect(a.x).toBeGreaterThan(0.5);
  expect(a.x).toBeLessThan(1.7);
  expect(a.x).toBeLessThan(b.x - 0.4);
});

test("disengages on deliberate steering, Off, braking, reverse, turns, driveways and junctions", () => {
  for (const opts of [{ enabled: false, strength: 2 }, { intentional: true, strength: 2 }, { braking: true, strength: 2 }]) {
    expect(touchRoadSteer(index, car, opts)).toBe(0);
  }
  for (const pose of [{ speed: -5 }, { speed: 0 }, { x: 2.35 }, { x: 4 }, { heading: 0.7 }, { z: 23 }]) {
    expect(touchRoadSteer(index, { ...car, ...pose }, { strength: 2 })).toBe(0);
  }
  const junction = buildTouchRoadAssist({ sampledRoads: [road], junctions: [{x:0, z:-9, radius:3.1}] });
  expect(touchRoadSteer(junction, car, { strength: 2 })).toBe(0);
  const divided = buildTouchRoadAssist({ sampledRoads: [{ ...road, spec: { ...road.spec, hasMedian: true } }], junctions: [] });
  expect(touchRoadSteer(divided, car)).toBe(0);
});

test("Road Assist strength has a true off, original 100%, and a safe 200% cap", () => {
  const normal = touchRoadSteer(index, car);
  expect(touchRoadSteer(index, car, { strength: 0 })).toBe(0);
  expect(touchRoadSteer(index, car, { strength: 0.35 })).toBeCloseTo(normal * 0.35);
  expect(touchRoadSteer(index, car, { strength: 1 })).toBe(normal);
  expect(touchRoadSteer(index, car, { strength: 2 })).toBeCloseTo(normal * 2);
  expect(Math.abs(touchRoadSteer(index, { ...car, heading: 0.3 }, { strength: 9 }))).toBeLessThanOrEqual(0.26);
});
