import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { buildTouchRoadAssist, createTouchRoadState, touchRoadControl } from "./touch-road-assist.js";
import { samplePathAt } from "../shared/traffic-ai.js";
import { DEFAULT_VEHICLE_SPEC, stepVehicle } from "../shared/vehicle-physics.js";
import { createTouchPedals, touchDriveInput } from "./touch-joystick.js";

const map = JSON.parse(readFileSync(new URL("../data/island-maps/vice-key-1.json", import.meta.url), "utf8"));
const index = buildTouchRoadAssist(map);
const DT = 1 / 60;
const carAt = (lane, s, speed = 9) => {
  const p = samplePathAt(lane, s);
  return { x: p.x, z: p.z, heading: p.heading, speed, spec: DEFAULT_VEHICLE_SPEC };
};
const tick = (car, state, axis = 0, opts = {}) => touchRoadControl(index, state, car, { dt: DT, axis, ...opts });
const lane = index.graph.lanes.filter(l => l.halfWidth === 2.05 && l.length > 24).sort((a, b) => b.length - a.length)[0];

test("a short correction does not break the lane; sustained full steering releases and gently reacquires", () => {
  const car = carAt(lane, 4), state = createTouchRoadState();
  for (let i = 0; i < 12; i++) expect(tick(car, state, 1)).not.toBeNull();
  expect(tick(car, state)).not.toBeNull();
  for (let i = 0; i < 32; i++) expect(tick(car, state, 1)).not.toBeNull();
  expect(tick(car, state, 1)).toBeNull();
  expect(state.free).toBe(true);
  const off = { ...car, x: car.x + 60, z: car.z + 60 };
  Object.assign(car, off);
  for (let i = 0; i < 40; i++) expect(tick(car, state)).toBeNull();
  Object.assign(car, carAt(lane, 5));
  for (let i = 0; i < 30; i++) expect(tick(car, state, 1)).toBeNull();
  for (let i = 0; i < 20; i++) expect(tick(car, state)).toBeNull();
  for (let i = 0; i < 12 && !state.path; i++) tick(car, state);
  expect(state.path).toBe(lane);
  expect(state.blend).toBeLessThan(0.25);
  expect(car).toEqual(carAt(lane, 5));
});

test("off, reverse, braking, sidewalk and wrong-way do not attract the car", () => {
  const car = carAt(lane, 6), p = samplePathAt(lane, 6);
  expect(tick(car, createTouchRoadState(), 0, { strength: 0 })).toBeNull();
  expect(tick(car, createTouchRoadState(), 0, { braking: true })).toBeNull();
  expect(tick({ ...car, speed: -4 }, createTouchRoadState())).toBeNull();
  expect(tick({ ...car, heading: car.heading + 1.57 }, createTouchRoadState())).toBeNull();
  const sidewalk = { ...car, x: car.x - p.dz * 1.3, z: car.z + p.dx * 1.3 };
  expect(tick(sidewalk, createTouchRoadState())).toBeNull();
});

test("maximum assist respects the same joystick escape without boost or a pose correction", () => {
  const car = carAt(lane, 4), state = createTouchRoadState(), before = { ...car };
  for (let i = 0; i < 32; i++) expect(tick(car, state, 1, { strength: 2 })).not.toBeNull();
  expect(tick(car, state, 1, { strength: 2 })).toBeNull();
  expect(car).toEqual(before);
});

test("real Vice Key turn connectors track a left flick, right flick and neutral straight at road speed", () => {
  const choices = [...index.turns.entries()].flatMap(([id, ts]) => {
    const approach = index.graph.pathsById[id];
    if (approach.length < 13 || !ts.some(t => t.type === "straight")) return [];
    return ts.slice(0).filter(t => ["left", "right", "straight"].includes(t.type))
      .map(turn => ({ turn, approach }));
  });
  for (const type of ["left", "right", "straight"]) {
    const { turn, approach } = choices.find(x => x.turn.type === type);
    for (const speed of [8, 14, 19]) {
      const car = carAt(approach, approach.length - 12, speed);
      const state = createTouchRoadState(), pedals = { ...createTouchPedals(), gas: true, gasTime: 2 };
      let exited = false;
      for (let i = 0; i < 360; i++) {
        const axis = i >= 5 && i < 12 ? (type === "left" ? 0.75 : type === "right" ? -0.75 : 0) : 0;
        const cmd = tick(car, state, axis);
        expect(cmd).not.toBeNull();
        expect([approach.id, turn.id, turn.toLane]).toContain(state.path.id);
        if (state.path.id === turn.toLane && state.s > 3) { exited = true; break; }
        stepVehicle(car, touchDriveInput({}, null, pedals, car.speed, DT, cmd), DT, [], car.spec, map);
      }
      expect(exited).toBe(true);
    }
  }
});

test("partial assist blends steering and full assist respects gas release, brake, and physical keyboard", () => {
  const car = carAt(lane, 6), state = createTouchRoadState();
  let cmd;
  for (let i = 0; i < 40; i++) cmd = tick(car, state, 0, { strength: 0.35 });
  expect(cmd.blend).toBeCloseTo(0.35);
  const idle = createTouchPedals();
  expect(touchDriveInput({}, null, idle, 8, DT, cmd).throttle).toBe(0);
  expect(touchDriveInput({}, null, { ...idle, brake: true }, 8, DT, cmd).serviceBrake).toBe(true);
  const keyboard = { up: true, left: true };
  expect(touchDriveInput(keyboard, null, idle, 8, DT, cmd)).toBe(keyboard);
});
