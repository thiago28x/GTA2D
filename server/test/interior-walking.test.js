import { expect, test } from "bun:test";
import { canPlayerMoveTo, stepPlayerOnFoot } from "../../shared/player-physics.js";
import { serviceRoom, serviceProp } from "../../shared/service-room-layout.js";

function walk(colliders, x, hz = 60, input = { up: true }) {
  const p = { x, z: 2, vx: 0, vz: 0, heading: 0, animPhase: 0 };
  const opts = { interior: true, azimuth: 0, colliders };
  for (let i = 0; i < hz; i++) {
    stepPlayerOnFoot(p, input, 1 / hz, opts);
    expect(canPlayerMoveTo(p.x, p.z, colliders, [], undefined, 0, opts)).toBe(true);
  }
  return p;
}

test("lightweight decor cannot seal a one-person aisle", () => {
  for (const type of ["floorLamp", "aqTrailLantern", "plant", "parlorPalm", "nightMicStand"]) {
    const { colliders } = serviceRoom({ width: 1.1, depth: 20, props: [serviceProp(type, 0, 0)] });
    const end = walk(colliders, 0);
    expect(end.x).toBeCloseTo(0);
    expect(end.z).toBeLessThan(-2);
  }
});

test("walk past overhanging foliage while the planting bed stays solid", () => {
  const props = [serviceProp("aqFernGarden", -.89, 0), serviceProp("aqTrailLantern", .57, 0)];
  const { colliders } = serviceRoom({ width: 12, depth: 20, props });
  expect(canPlayerMoveTo(props[0].x, 0, colliders, [], undefined, 0, { interior: true })).toBe(false);
  const end = walk(colliders, 0);
  expect(end.x).toBeCloseTo(0);
  expect(end.z).toBeLessThan(-2);
});

test("holding forward clears either furniture edge and resumes straight travel", () => {
  const furniture = [{ x: 0, z: 0, halfW: .7, halfD: .4 }];
  for (const hz of [20, 60, 144]) {
    for (const sign of [-1, 1]) {
      const end = walk(furniture, sign * .8, hz, { up: true, sprint: true });
      expect(end.z).toBeLessThan(-2);
      expect(end.x * sign).toBeGreaterThan(1.1);
      expect(end.x * sign).toBeLessThan(1.3);
    }
  }
});

test("no sideways drift against a long wall or into a gap too narrow to enter", () => {
  const wall = { x: 0, z: 0, halfW: 3, halfD: .1 };
  for (const obstacles of [[wall], [{ ...wall, x: -3.35 }, { ...wall, x: 3.35 }]]) {
    const end = walk(obstacles, 0);
    expect(end.x).toBe(0);
    expect(end.z).toBeGreaterThan(0);
  }
});
