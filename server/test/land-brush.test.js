import { expect, test } from "bun:test";
import { applyLandStroke, carveWater, growLand } from "../../game3d/land-brush.js";
import { coastlineVertexLimit, createDefaultIslandMap, landParts, MAX_COAST_EDGES, MAX_TERRAIN_POLYGON_VERTS, validateIslandMap } from "../../shared/island-map-schema.js";
import { getIslandPolygon, isOnLandOrBridge, onCustomLand } from "../../shared/island-math.js";

function fixture() {
  const map = createDefaultIslandMap("vice-key-1");
  map.terrain.polygon = [[-30, -30], [30, -30], [30, 30], [-30, 30]];
  return map;
}

test("blended land textures survive save and reload down to a 0.1 m radius", () => {
  const map = fixture();
  const dab = { radius: 0.1, points: [0, 0], blend: true, erase: false };
  map.terrain.beachStrokes = [
    dab, ...["turf-neat", "turf-worn", "turf-straw", "wet-sand", "concrete", "asphalt"]
      .map(surface => ({ ...dab, surface, opacity: 0.35 })),
    { ...dab, erase: true, opacity: 0.01 },
  ];
  const saved = validateIslandMap(JSON.parse(JSON.stringify(map)));
  expect(saved.ok).toBe(true);
  expect(saved.map.terrain.beachStrokes).toEqual(map.terrain.beachStrokes);
  for (const invalid of [
    { radius: 0.09 }, { blend: "true" }, { surface: "wet-sand", blend: undefined },
    { opacity: 0 }, { opacity: 1.1 }, { opacity: "0.5" }, { opacity: 0.5, blend: undefined },
  ]) {
    map.terrain.beachStrokes = [{ ...dab, ...invalid }];
    expect(validateIslandMap(map).ok).toBe(false);
  }
});

test("detached beach persists and merges with the mainland across a single fast drag", () => {
  const map = fixture(), t = map.terrain;
  Object.assign(t, growLand(t, [140, 90], [140, 90], 10));
  t.beachStrokes = [{ radius: 10, erase: false, points: [140, 90] }];
  const saved = validateIslandMap(JSON.parse(JSON.stringify(map))).map;
  expect(saved.terrain.islets).toHaveLength(1);
  expect(saved.terrain.beachStrokes).toEqual(t.beachStrokes);
  expect(isOnLandOrBridge(140, 90, 1, saved)).toBe(true);
  expect(isOnLandOrBridge(140, 110, 0, saved)).toBe(false);
  Object.assign(t, growLand(t, [140, 90], [0, 0], 6));
  expect(t.islets).toHaveLength(0);
  for (let i = 0; i <= 100; i++) expect(onCustomLand(1.4 * i, 0.9 * i, 1, t)).toBe(true);
});

test("a closed brush loop preserves the water inside it", () => {
  const map = fixture(), t = map.terrain;
  const path = [[-15, 10], [-15, 90], [15, 90], [15, 10]];
  for (let i = 1; i < path.length; i++) Object.assign(t, growLand(t, path[i - 1], path[i], 4));
  const saved = validateIslandMap(JSON.parse(JSON.stringify(map))).map;
  expect(saved.terrain.holes).toHaveLength(1);
  expect(onCustomLand(0, 60, 0, saved.terrain)).toBe(false);
  expect(onCustomLand(15, 60, 1, saved.terrain)).toBe(true);
});

test("a batched stroke joins turns and keeps disconnected clicks separate", () => {
  const t = fixture().terrain;
  const dabs = [
    { a: [-20, 0], b: [0, 0], radius: 3 },
    { a: [0, 0], b: [0, 20], radius: 3 },
    { a: [20, 0], b: [20, 0], radius: 3 },
  ];
  Object.assign(t, applyLandStroke(t, dabs, true));
  expect(t.holes).toHaveLength(2);
  expect(onCustomLand(0, 0, 0, t)).toBe(false);
  expect(onCustomLand(10, 10, 0, t)).toBe(true);
  Object.assign(t, applyLandStroke(t, dabs, false));
  expect(t.holes).toHaveLength(0);
  expect(onCustomLand(20, 0, 0, t)).toBe(true);
  expect(applyLandStroke(t, [dabs[2]], false)).toBeNull();
});

test("a water cut and land extension still save on a densely sampled coast", () => {
  const map = fixture(), t = map.terrain;
  t.polygon = Array.from({ length: MAX_TERRAIN_POLYGON_VERTS }, (_, i) => {
    const angle = i * 2 * Math.PI / MAX_TERRAIN_POLYGON_VERTS;
    return [100 * Math.cos(angle), 100 * Math.sin(angle)];
  });
  Object.assign(t, applyLandStroke(t, [{ a: [0, 110], b: [0, 85], radius: 6 }], true));
  Object.assign(t, growLand(t, [0, -90], [0, -113], 6));
  const saved = validateIslandMap(map);
  expect(saved.ok).toBe(true);
  expect(saved.map.terrain.polygon.length).toBeLessThanOrEqual(MAX_TERRAIN_POLYGON_VERTS);
  expect(onCustomLand(0, 90, 0, saved.map.terrain)).toBe(false);
  expect(onCustomLand(0, -112, 0, saved.map.terrain)).toBe(true);
});

test("water can cut the first vertex and promote a surviving islet", () => {
  const map = fixture(), t = map.terrain;
  Object.assign(t, growLand(t, [90, 0], [90, 0], 7));
  Object.assign(t, carveWater(t, [-30, -30], [-20, -20], 6));
  expect(onCustomLand(-30, -30, 0, t)).toBe(false);
  expect(onCustomLand(0, 0, 0, t)).toBe(true);
  expect(t.islets).toHaveLength(1);
  Object.assign(t, carveWater(t, [0, 0], [0, 0], 50));
  expect(t.islets).toHaveLength(0);
  expect(onCustomLand(90, 0, 0, t)).toBe(true);
  expect(validateIslandMap(map).ok).toBe(true);
});

test("an all-water map survives reload and accepts new beach at the map edge", () => {
  const map = fixture();
  Object.assign(map.terrain, carveWater(map.terrain, [0, 0], [0, 0], 50));
  const saved = validateIslandMap(JSON.parse(JSON.stringify(map)));
  expect(saved.ok).toBe(true);
  const t = saved.map.terrain;
  expect(getIslandPolygon(saved.map)).toEqual([]);
  expect(landParts(t)).toEqual([]);
  expect(isOnLandOrBridge(10, 10, 0, saved.map)).toBe(false);
  expect(carveWater(t, [0, 0], [0, 0], 1)).toBeNull();
  Object.assign(t, growLand(t, [490, -499], [500, -499], 6));
  expect(onCustomLand(499, -499, 0, t)).toBe(true);
  expect(t.polygon.flat().every(n => Math.abs(n) <= 500)).toBe(true);
  expect(validateIslandMap(saved.map).ok).toBe(true);
});

test("a full coastline with no straight samples still accepts beach and water", () => {
  const map = fixture(), t = map.terrain;
  t.polygon = Array.from({ length: MAX_COAST_EDGES }, (_, i) => {
    const angle = 2 * Math.PI * i / MAX_COAST_EDGES;
    const r = 150 + (i % 2) * 0.2;
    return [r * Math.cos(angle), r * Math.sin(angle)];
  });
  Object.assign(t, growLand(t, [145, 0], [165, 0], 8));
  expect(onCustomLand(165, 0, 0, t)).toBe(true);
  Object.assign(t, carveWater(t, [0, 0], [0, 0], 6));
  Object.assign(t, growLand(t, [0, 0], [0, 0], 2));
  expect(t.polygon.length).toBeLessThanOrEqual(coastlineVertexLimit(t));
  const saved = validateIslandMap(map);
  expect(saved.ok).toBe(true);
  expect(onCustomLand(0, 0, 0, saved.map.terrain)).toBe(true);
  expect(onCustomLand(4, 0, 0, saved.map.terrain)).toBe(false);
  expect(onCustomLand(165, 0, 0, saved.map.terrain)).toBe(true);
});

test("many detached beaches share the edge budget without losing islands", () => {
  const map = fixture(), t = map.terrain;
  const dabs = Array.from({ length: 48 }, (_, i) => {
    const a = [60 + 8 * i, 65];
    return { a, b: a, radius: 3 };
  });
  Object.assign(t, applyLandStroke(t, dabs, false));
  expect(t.islets).toHaveLength(dabs.length);
  expect(dabs.every(({ a }) => onCustomLand(...a, 0, t))).toBe(true);
  expect(validateIslandMap(map).ok).toBe(true);
});

test("both ends of a beach taper into the shore, with sand on the added land", () => {
  const map = fixture(), joins = [];
  const dab = { a: [-10, 32], b: [10, 32], radius: 6 };
  Object.assign(map.terrain, applyLandStroke(map.terrain, [dab], false, joins));
  map.terrain.beachStrokes = [{ radius: 6, points: [...dab.a, ...dab.b] }, ...joins]
    .map(s => ({ ...s, erase: false }));
  const saved = validateIslandMap(map);
  expect(saved.ok).toBe(true);
  const t = saved.map.terrain;
  expect(t.beachStrokes).toHaveLength(3);
  for (const x of [-18, 18]) {
    expect(onCustomLand(x, 30.8, 0, t)).toBe(true);
    expect(onCustomLand(x, 32, 0, t)).toBe(false);
  }
  expect(onCustomLand(0, 37.9, 0, t)).toBe(true);
  expect(onCustomLand(0, 38.1, 0, t)).toBe(false);
});

test("water blends at both banks and detached strokes have no joins", () => {
  const t = fixture().terrain, joins = [];
  const cut = applyLandStroke(t, [{ a: [-10, 28], b: [10, 28], radius: 6 }], true, joins);
  for (const x of [-18, 18]) {
    expect(onCustomLand(x, 29.2, 0, cut)).toBe(false);
    expect(onCustomLand(x, 28, 0, cut)).toBe(true);
  }
  const island = applyLandStroke(t, [{ a: [-10, 40], b: [10, 40], radius: 6 }], false, joins);
  expect(island.islets).toHaveLength(1);
  expect(joins).toHaveLength(0);
});
