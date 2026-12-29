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
  for (let i = 0; i < 32; i++) expect(tick(car, state, 1, { strength: 1 })).not.toBeNull();
  expect(tick(car, state, 1, { strength: 1 })).toBeNull();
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
    for (const speed of [8, 14, 19, DEFAULT_VEHICLE_SPEC.maxSpeed]) {
      const car = carAt(approach, approach.length - 12, speed);
      const state = createTouchRoadState(), pedals = { ...createTouchPedals(), gas: true, gasTime: 2 };
      let exited = false, slid = false;
      for (let i = 0; i < 360; i++) {
        const axis = i >= 5 && i < 12 ? (type === "left" ? 0.75 : type === "right" ? -0.75 : 0) : 0;
        const cmd = tick(car, state, axis);
        expect(cmd).not.toBeNull();
        expect([approach.id, turn.id, turn.toLane]).toContain(state.path.id);
        if (state.path.id === turn.toLane && state.s > 3) { exited = true; break; }
        const controls = touchDriveInput({}, null, pedals, car.speed, DT, cmd);
        expect(controls.throttle).toBe(1);
        expect(controls.serviceBrake).toBe(false);
        stepVehicle(car, controls, DT, [], car.spec, map);
        expect(car.speed).toBeGreaterThanOrEqual(speed - 1e-6);
        if (car.drifting) slid = true;
      }
      expect(exited).toBe(true);
      if (speed >= 19 && type !== "straight") expect(slid).toBe(true);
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

test("holding gas links opposite bends, then the rear settles on the straight", () => {
  // A synthetic S at street speed, with a brief gap between the two arcs.
  const samples = [];
  let x = 0, z = 0, heading = 0;
  for (let s = 0; s <= 100; s += 0.25) {
    const dx = Math.sin(heading), dz = Math.cos(heading);
    samples.push({ x, z, s, heading, dx, dz });
    x += dx * 0.25;
    z += dz * 0.25;
    if (s >= 12 && s < 32) heading += 0.25 / 18;
    if (s >= 34 && s < 54) heading -= 0.25 / 18;
  }
  const path = { kind: "lane", samples, length: 100, id: "bend" };
  const car = carAt(path, 1, DEFAULT_VEHICLE_SPEC.maxSpeed);
  const state = { ...createTouchRoadState(), car, path };
  const pedals = { ...createTouchPedals(), gas: true, gasTime: 2 };
  const track = { turns: new Map() };
  let left = false, right = false, carried = false;
  for (let i = 0; i < 70; i++) {
    const cmd = touchRoadControl(track, state, car, { dt: 0.05 });
    expect(cmd).not.toBeNull();
    const controls = touchDriveInput({}, null, pedals, car.speed, 0.05, cmd);
    stepVehicle(car, controls, 0.05, [], car.spec);
    expect(car.speed).toBeCloseTo(car.spec.maxSpeed, 5);
    if (car.slipAngle > 0.2 && car.drifting) left = true;
    if (state.s > 31 && state.s < 33 && car.slipAngle > 0.06) carried = true;
    if (left && car.slipAngle < -0.2 && car.drifting) right = true;
  }
  expect(left && carried && right).toBe(true);
  expect(Math.abs(car.slipAngle)).toBeLessThan(0.02);
});

test("a fast right flick on a tight Rust Harbor turn holds the exit lane at 20 fps", () => {
  const harbor = JSON.parse(readFileSync(new URL("../data/island-maps/rust-harbor-3.json", import.meta.url), "utf8"));
  const roads = buildTouchRoadAssist(harbor);
  // Pick the tightest current right turn with enough room for approach and recovery.
  const turn = [...roads.turns.values()].filter(ts => ts.some(t => t.type === "straight"))
    .map(ts => ts.find(t => t.type === "right"))
    .filter(t => t && roads.graph.pathsById[t.fromLane].length > 13 && roads.graph.pathsById[t.toLane].length > 11)
    .sort((a, b) => a.length - b.length)[0];
  const approach = roads.graph.pathsById[turn.fromLane];
  const state = createTouchRoadState(), pedals = { ...createTouchPedals(), gas: true, gasTime: 2 };
  const car = carAt(approach, approach.length - 12, 41);
  car.spec = { ...car.spec, maxSpeed: 41 };
  const dt = 1 / 20;
  for (let i = 0; i < 20; i++) {
    const cmd = touchRoadControl(roads, state, car, { axis: i === 2 ? -0.75 : 0, dt });
    expect(cmd).not.toBeNull();
    if (state.path.id === turn.toLane && state.s > 10) break;
    const controls = touchDriveInput({}, null, pedals, car.speed, dt, cmd);
    stepVehicle(car, controls, dt, [], car.spec, harbor);
    expect(car.speed).toBeCloseTo(41);
  }
  expect(state.path.id).toBe(turn.toLane);
  expect(state.s).toBeGreaterThan(10);
});

function drivePastTraffic({ mobile, wall = false, hold = 0.35, axis = 1 }) {
  const path = { id: "pass", kind: "lane", halfWidth: 3, laneOffset: 1.5, length: 80,
    samples: [0, 80].map(s => ({ x: 0, z: s - 40, heading: 0, s, dx: 0, dz: 1 })) };
  const car = carAt(path, 5, 19);
  const state = { ...createTouchRoadState(), path, car, blend: 1, s: 5 };
  const colliders = wall ? [{ x: 3.3, z: -14, halfW: 0.9, halfD: 24 }] : [];
  const track = { turns: new Map(), colliders };
  const traffic = { state: "traffic", heading: 0, x: 0, z: -24, speed: 9 };
  const dt = 1 / 60;
  let clearance = Infinity, peak = 0, collided = false;
  for (let i = 0; i < 180; i++) {
    const cmd = touchRoadControl(track, state, car, {
      mobile, vehicles: [traffic], axis: i * dt < hold ? axis : 0, dt,
    });
    if (!cmd) return { released: true, time: i * dt };
    const hit = stepVehicle(car, { throttle: 1, steer: cmd.steer, roadAssist: true }, dt,
      colliders, { ...car.spec, maxSpeed: 19 });
    collided ||= hit.collided;
    traffic.z += traffic.speed * dt;
    if (Math.abs(traffic.z - car.z) < 2) clearance = Math.min(clearance, car.x);
    peak = Math.max(peak, Math.abs(car.x));
  }
  return { clearance, peak, collided, final: car.x, speed: car.speed };
}

test("a passing gesture holds a clear line, then eases back without lifting", () => {
  for (const mobile of [false, true]) {
    const run = drivePastTraffic({ mobile });
    expect(run.clearance).toBeGreaterThan(2.6);
    expect(Math.abs(run.final)).toBeLessThan(0.45);
    expect(run.speed).toBeCloseTo(19);
    const edge = drivePastTraffic({ mobile, wall: true });
    expect(edge.collided).toBe(false);
    expect(edge.peak).toBeLessThan(1);
  }
});

test("partial steering adjusts position and mobile gives the thumb longer before release", () => {
  const partial = drivePastTraffic({ mobile: true, axis: 0.52 });
  expect(partial.peak).toBeGreaterThan(0.65);
  expect(partial.peak).toBeLessThan(2);
  const desktop = drivePastTraffic({ mobile: false, hold: 1 });
  const mobile = drivePastTraffic({ mobile: true, hold: 1 });
  expect(desktop.released && mobile.released).toBe(true);
  expect(mobile.time).toBeGreaterThan(desktop.time);
});
