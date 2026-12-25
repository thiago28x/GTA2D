import { expect, test } from "bun:test";
import { buildTouchRoadAssist, readRoadAssist, touchRoadSteer, writeRoadAssist } from "./touch-road-assist.js";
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
  for (const opts of [{ enabled: false }, { intentional: true }, { braking: true }]) {
    expect(touchRoadSteer(index, car, opts)).toBe(0);
  }
  for (const pose of [{ speed: -5 }, { speed: 0 }, { x: 2.35 }, { x: 4 }, { heading: 0.7 }, { z: 23 }]) {
    expect(touchRoadSteer(index, { ...car, ...pose })).toBe(0);
  }
  const junction = buildTouchRoadAssist({ sampledRoads: [road], junctions: [{x:0, z:-9, radius:3.1}] });
  expect(touchRoadSteer(junction, car)).toBe(0);
  const divided = buildTouchRoadAssist({ sampledRoads: [{ ...road, spec: { ...road.spec, hasMedian: true } }], junctions: [] });
  expect(touchRoadSteer(divided, car)).toBe(0);
});

test("Road Assist defaults on and stores the device's choice", () => {
  const vals = new Map(), storage = {getItem: key => vals.get(key), setItem: (key, val) => vals.set(key, val)};
  expect(readRoadAssist(storage)).toBe(true);
  writeRoadAssist(storage, false);
  expect(readRoadAssist(storage)).toBe(false);
  writeRoadAssist(storage, true);
  expect(readRoadAssist(storage)).toBe(true);
});
