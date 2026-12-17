import { expect, test } from "bun:test";
import { growLand } from "../../game3d/land-brush.js";
import { createDefaultIslandMap, validateIslandMap } from "../../shared/island-map-schema.js";
import { isOnLandOrBridge, onCustomLand } from "../../shared/island-math.js";

function fixture() {
  const map = createDefaultIslandMap("vice-key-1");
  map.terrain.polygon = [[-30, -30], [30, -30], [30, 30], [-30, 30]];
  return map;
}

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
