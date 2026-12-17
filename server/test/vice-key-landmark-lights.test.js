import { expect, test } from "bun:test";
import map from "../../data/island-maps/vice-key-1.json";
import { withTravisOpeningAssets } from "../../shared/travis-opening-layout.js";
import { viceKeyLandmarkLights } from "../../shared/vice-key-landmark-lights.js";

test("Vice Key warm fixtures remain local, and the garage follows the story overlay", () => {
  const daylightMap = viceKeyLandmarkLights(map);
  const storyMap = viceKeyLandmarkLights(withTravisOpeningAssets(map));
  expect(daylightMap).toHaveLength(3);
  expect(storyMap).toHaveLength(5);
  expect(storyMap.slice(0, 3)).toEqual(daylightMap);
  expect(viceKeyLandmarkLights({ ...map, regionId: "other" })).toEqual([]);
  for (const light of storyMap) {
    expect([light.x, light.y, light.z].every(Number.isFinite)).toBeTrue();
    expect(light.range).toBeLessThan(9);
  }
});

test("fixtures follow an edited map object and disappear if it is deleted", () => {
  const original = viceKeyLandmarkLights(map).at(-1);
  const fish = map.objects.find(obj => obj.id === "seagrape-fish");
  const offsetMap = { ...map, objects: [{ ...fish, pos: [fish.pos[0] + 2, fish.pos[1], fish.pos[2]] }] };
  expect(viceKeyLandmarkLights(offsetMap)[0].x).toBeCloseTo(original.x + 2, 8);
  expect(viceKeyLandmarkLights({ ...map, objects: [{ ...fish, deleted: true }] })).toEqual([]);
});
