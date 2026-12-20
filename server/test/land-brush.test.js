import { expect, test } from "bun:test";
import { applyLandStroke, growLand } from "../../game3d/land-brush.js";
import { createDefaultIslandMap, MAX_TERRAIN_POLYGON_VERTS, validateIslandMap } from "../../shared/island-map-schema.js";
import { isOnLandOrBridge, onCustomLand } from "../../shared/island-math.js";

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
