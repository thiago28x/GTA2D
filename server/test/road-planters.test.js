import { expect, test } from "bun:test";
import { createRoadPath, normalizeRoadPath, validateRoadPaths, getRoadTypeSpec } from "../../shared/road-network.js";
import { roadsidePlanterSpots } from "../../shared/road-planters.js";
import { createDefaultIslandMap, validateIslandMap } from "../../shared/island-map-schema.js";

const road = createRoadPath({ id: "planter-test", type: "residential", points: [[0, 0], [90, 0]] });
const width = getRoadTypeSpec(road.type).width;
const rows = [[[0, 0, 0, -1, 0], [90, 0, 0, -1, 0]]];
const spots = (density, opts = {}) => roadsidePlanterSpots({ road, width, rows, density, ...opts });

test("density is saved with the road and old maps stay bare by default", () => {
  expect(normalizeRoadPath(road).planterDensity).toBeUndefined();
  expect(spots(undefined)).toEqual([]);
  const map = createDefaultIslandMap("vice-key-1");
  map.roads.paths = [{ ...road, planterDensity: 65 }];
  expect(validateIslandMap(JSON.parse(JSON.stringify(map))).map.roads.paths[0].planterDensity).toBe(65);
  expect(validateRoadPaths([{ ...road, planterDensity: 101 }])).toHaveLength(1);
});

test("higher density adds stable spots, in three styles, without putting them on the travel lane", () => {
  const low = spots(25);
  const high = spots(100);
  expect(low.length).toBeGreaterThan(0);
  expect(high.length).toBeGreaterThan(low.length);
  expect(low.every(p => high.some(q => JSON.stringify(p) === JSON.stringify(q)))).toBe(true);
  expect(new Set(high.map(p => p.variant)).size).toBe(3);
  expect(high.every(p => Math.abs(p.z) > width / 2)).toBe(true);
  const shoulder = spots(100, { road: { ...road, sidewalk: "none" }, heightAt: () => 2 });
  expect(shoulder.length).toBe(high.length);
  expect(shoulder.every(p => Math.abs(p.z) >= width / 2 + 0.99 && p.y === 2)).toBe(true);
});

test("junctions, crossings, crossing roads, poles, and bridge spans do not receive planters", () => {
  const [p, q, r, s] = spots(100);
  const other = {};
  const candidates = spots(100, {
    junctions: [{ x: p.x, z: p.z, radius: 3 }],
    crosswalks: [{ x: q.x, z: q.z, radius: 0 }],
    pavement: [{ road: other, x: r.x - 4, z: r.z, u: 1, v: 0, len: 8, range: 12, half: 2 }],
    poles: [{ x: s.x, z: s.z }],
  });
  expect(candidates.length).toBeGreaterThan(0);
  for (const blocked of [p, q, r, s]) expect(candidates).not.toContainEqual(blocked);
  expect(spots(100, { profile: { wet: [true], heights: [0, 0] } })).toEqual([]);
});
