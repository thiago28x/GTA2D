import { expect, test } from "bun:test";
import { MissionNav } from "./mission-nav.js";
import { TurnGuidance } from "./turn-guidance.js";

const approach = (z, exit = 50) => [[0, z], [0, 0], [exit, 0]];

test("previews four seconds ahead on a straight and releases a distant turn after slowing", () => {
  const nav = new TurnGuidance();
  const route = approach(100);
  expect(nav.update(route, 0, 0, 100, 20, false, 0).turn).toBeNull();
  const cue = nav.update(route, 0, 0, 100, 25, false, 0);
  expect(cue.turn.outX).toBe(1);
  expect(cue.now).toBe(false);
  expect(nav.update(route, 0, 0, 98, 25, false, 0).distance).toBe(98);
  expect(nav.update(approach(65), 0, 0, 65, 16, false, 0).turn).toBe(cue.turn);
  expect(nav.update(approach(65), 0, 0, 65, 6, false, 0).turn).toBeNull();
  expect(nav.update(approach(28), 0, 0, 28, 10, false, 0).turn).not.toBeNull();
  expect(nav.update(approach(28), 0, 0, 28, 0, false, 0).turn).toBeNull();
  expect(nav.update(approach(11), 0, 0, 11, 0, false, 0).turn.outX).toBe(1);
  expect(nav.update(approach(5), 0, 0, 5, 6, false, 0).now).toBe(true);
});

test("follows the left bend before previewing a right turn, even at speed", () => {
  const route = [[0, 0], [0, -4], [-1, -8], [-3, -12], [-6, -15],
    [-10, -17], [-14, -18], [-24, -18], [-24, -35]];
  for (const speed of [0, 15, 25]) {
    const nav = new TurnGuidance();
    const bend = nav.update(route, 0, 0, 0, speed, false, 0);
    expect(bend.turn).toBeNull();
    expect(bend.angle).toBeLessThan(-0.1);
    const aligned = nav.update(route.slice(6), 0, -14, -18, speed, false, Math.PI / 2);
    expect(aligned.turn.outZ).toBe(-1);
    expect(aligned.now).toBe(false);
    const corner = nav.update([[-21, -18], ...route.slice(7)], 0, -21, -18, speed, false, Math.PI / 2);
    expect(corner.now).toBe(true);
    expect(corner.angle).toBeCloseTo(Math.PI / 2);
  }
});

test("an intervening S-bend takes priority even when the junction faces the same way", () => {
  const route = [[0, 0], [0, -4], [2, -8], [2, -12], [0, -16], [0, -24], [20, -24]];
  const nav = new TurnGuidance();
  const cue = nav.update(route, 0, 0, 0, 20, false, 0);
  expect(cue.turn).toBeNull();
  expect(cue.angle).toBeGreaterThan(0);
});

test("announces a real corner and ignores the snap to the road, including on a replan", () => {
  const roads = new MissionNav();
  roads.setMap({ terrain: { polygon: [[-60,-60],[60,-60],[60,60],[-60,60]] } },
    [{ width: 7, samples: [[0, 50], [0, 0], [-50, 0]] }], []);
  const nav = new TurnGuidance();
  for (const z of [24, 20, 5]) {
    const route = roads.route({ x: 2, z }, { x: -35, z: 0 });
    const cue = nav.update(route, roads.cached.roadStart, 2, z, 10, false, 0);
    expect(cue.turn.outX).toBe(-1);
    expect(cue.distance).toBe(z === 5 ? 0 : z);
  }
});

test("keeps the exit through a road snap, then advances to the next turn", () => {
  const nav = new TurnGuidance();
  const first = nav.update([[0, 4], [0, 0], [18, 0], [18, -25]], 0, 0, 4, 10, false, 0);
  expect(first.angle).toBeCloseTo(Math.PI / 2);
  const after = [[2, 0], [18, 0], [18, -25]];
  expect(nav.update(after, 0, 2, 0, 10, false, -1).turn).toBe(first.turn);
  const next = nav.update([[6, 0], [18, 0], [18, -25]], 0, 6, 0, 10, false, -Math.PI / 2);
  expect(next.turn.outZ).toBe(-1);
  expect(next.distance).toBe(12);
});

test("recovers from a missed turn and clears guidance on arrival or lost route", () => {
  const nav = new TurnGuidance();
  nav.update(approach(5), 0, 0, 5, 10, false, 0);
  const missed = nav.update(approach(-6), 0, 0, -6, 10, false, 0);
  expect(missed.turn).toBeNull();
  expect(Math.abs(missed.angle)).toBeCloseTo(Math.PI);
  expect(nav.update([[46, 0], [50, 0]], 0, 46, 0, 10, false, 0)).toBeNull();
  expect(nav.update(null, 0, 46, 0, 10, false, 0)).toBeNull();
});

test("ignores small bends and previews later on foot", () => {
  const nav = new TurnGuidance();
  const curve = [[0, 20], [0, 15], [1, 10], [3, 5], [6, 0]];
  expect(nav.update(curve, 0, 0, 20, 10, false, 0).turn).toBeNull();
  expect(nav.update(approach(20), 0, 0, 20, 4, true, 0).turn).toBeNull();
  expect(nav.update(approach(14), 0, 0, 14, 4, true, 0).turn.outX).toBe(1);
});

test("looks through short junction links and skips a tiny final hop to the pin", () => {
  const nav = new TurnGuidance();
  const route = [[0, 23], [0, 0], [0.4, 0.4], [3, 1], [6, 0], [25, 0], [25, -0.5]];
  const cue = nav.update(route, 0, 0, 23, 10, false, 0);
  expect(cue.turn.outX).toBeCloseTo(1);
  expect(cue.turn.outZ).toBeCloseTo(0);
  const after = nav.update(route.slice(4), 0, 6, 0, 10, false, -Math.PI / 2);
  expect(after.turn).toBeNull();
});
