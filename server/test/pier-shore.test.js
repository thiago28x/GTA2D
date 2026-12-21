import { expect, test } from "bun:test";
import { getPierDefs, onCustomLand } from "../../shared/island-math.js";
import { addAuthoredPierParking, pierParkingPose } from "../../shared/pier-parking.js";
import { alignNewPierToShore, faceBerthOffshore, nearestPierShore, pierSeawardSign } from "../../shared/pier-shore.js";

const map = {
  terrain: { authoredOnly: true, polygon: [[-30, -20], [30, -20], [30, 20], [-30, 20]],
    holes: [[[-8, -8], [8, -8], [8, 8], [-8, 8]]],
    islets: [[[[45, -10], [65, -10], [65, 10], [45, 10]]]] },
  roads: { paths: [] },
  objects: [],
};
const dims = { width: 2.6, length: 11.5 };
const forwardDot = (h, x, z) => Math.sin(h) * x + Math.cos(h) * z;

test("new piers square up to the real shoreline from either side, with a dry heel", () => {
  for (const [x, z, nx, nz] of [[2, 22, 0, 1], [2, -24, 0, -1], [33, -3, 1, 0], [-33, 5, -1, 0],
    [51, 12, 0, 1], [0, 5, 0, -1], [2, 19.5, 0, 1]]) {
    const pier = alignNewPierToShore(x, z, dims, map);
    expect(pier).not.toBeNull();
    expect(forwardDot(pier.rotY, nx, nz)).toBeCloseTo(1, 8);
    expect(onCustomLand(pier.x - nx * 5.7, pier.z - nz * 5.7, 0, map.terrain)).toBe(true);
    expect(onCustomLand(pier.x + nx * 5.7, pier.z + nz * 5.7, 0, map.terrain)).toBe(false);
  }
  expect(alignNewPierToShore(0, 12, dims, map)).toBeNull();
  expect(alignNewPierToShore(90, -20, dims, map)).toBeNull();
  expect(alignNewPierToShore(0, 0, dims, { terrain: { polygon: [] } })).toBeNull();
});

test("oblique coast uses the segment normal, independently of polygon winding", () => {
  const ring = [[-30, -30], [30, -30], [30, 15], [-30, -15]];
  for (const polygon of [ring, [...ring].reverse()]) {
    const pier = alignNewPierToShore(-1, 3, dims, { terrain: { polygon } });
    expect(pier).not.toBeNull();
    expect(forwardDot(pier.rotY, -1 / Math.sqrt(5), 2 / Math.sqrt(5))).toBeCloseTo(1, 8);
  }
});

test("a backwards saved pier's arrow points offshore without rewriting its transform", () => {
  const pier = { x: 10, zCenter: 24.9, rotY: Math.PI, ...dims };
  expect(pierSeawardSign(pier, map)).toBe(-1);
  expect(pierSeawardSign({ ...pier, rotY: 0 }, map)).toBe(1);
  expect(pier.rotY).toBe(Math.PI);
});

test("old inward berths turn in place, and their editor and runtime headings agree", () => {
  const spot = { id: "backwards", offset: [-6, -1], headingOffset: 0, allowedModels: ["pierPressure"],
    allowedCategories: [], spawnChance: 1, respawnDelay: 0 };
  const entry = { id: "reversed", source: "added", category: "pier", assetType: "pier:long",
    pos: [10, 0, 28], scale: 1, rotY: Math.PI, parkingSpots: [spot] };
  map.objects = [entry];
  try {
    const pose = pierParkingPose(entry, spot, map);
    expect(pose.x).toBeCloseTo(16, 8);
    expect(pose.z).toBeCloseTo(29, 8);
    expect(pose.heading).toBeCloseTo(0, 8);
    const spawns = [];
    expect(addAuthoredPierParking(spawns, map, () => .1).has(entry.id)).toBe(true);
    expect(spawns).toHaveLength(1);
    expect(spawns[0]).toMatchObject({ x: 16, z: 29, modelId: "pierPressure" });
    expect(spawns[0].heading).toBeCloseTo(0, 8);
    expect(getPierDefs(map)[0].rotY).toBe(Math.PI);
    expect(spot.headingOffset).toBe(0);
  } finally {
    map.objects = [];
  }
});

test("tangent berths bias offshore and no shore keeps the original heading", () => {
  const pose = { x: 9, z: 25, heading: Math.PI / 2 };
  const shore = nearestPierShore(pose.x, pose.z, map, 50);
  const corrected = faceBerthOffshore(pose, map);
  expect(forwardDot(corrected.heading, shore.nx, shore.nz)).toBeGreaterThan(.1);
  expect(corrected.x).toBe(pose.x);
  expect(corrected.z).toBe(pose.z);
  expect(faceBerthOffshore({ ...pose, z: 300 }, map).heading).toBe(pose.heading);
});
