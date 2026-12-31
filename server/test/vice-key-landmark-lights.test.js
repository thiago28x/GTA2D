import { expect, test } from "bun:test";
import map from "../../data/island-maps/vice-key-1.json";
import { withTravisOpeningAssets } from "../../shared/travis-opening-layout.js";
import { CAMPFIRE, campfireLights, viceKeyLandmarkLights } from "../../shared/vice-key-landmark-lights.js";

test("Vice Key warm fixtures remain local, and the garage follows the story overlay", () => {
  const base = {...map,objects:map.objects.filter(o=>o.id !== "story-pay-n-spray")};
  const daylightMap = viceKeyLandmarkLights(base);
  const storyMap = viceKeyLandmarkLights(withTravisOpeningAssets(base));
  expect(viceKeyLandmarkLights(map)).toEqual(viceKeyLandmarkLights(withTravisOpeningAssets(map)));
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
  const fish = map.objects.find(obj => obj.id === "seagrape-fish");
  const [original] = viceKeyLandmarkLights({...map,objects:[fish]});
  const offsetMap = { ...map, objects: [{ ...fish, pos: [fish.pos[0] + 2, fish.pos[1], fish.pos[2]] }] };
  expect(viceKeyLandmarkLights(offsetMap)[0].x).toBeCloseTo(original.x + 2, 8);
  expect(viceKeyLandmarkLights({ ...map, objects: [{ ...fish, deleted: true }] })).toEqual([]);
});

test("campfire light follows a rotated and scaled camper on any island", () => {
  const camper = { assetType: "house:detailed_trailer_teardrop", pos: [3, 1, -2], rotY: Math.PI / 2, scale: 2 };
  const objects = [camper, { ...camper, deleted: true }, { ...camper, assetType: "house:fishStand" }];
  const lights = campfireLights({ objects });
  expect(lights).toHaveLength(1);
  const [light] = lights;
  expect(light.campfire).toBeTrue();
  expect(light.x).toBeCloseTo(3 + 2 * CAMPFIRE.z);
  expect(light.y).toBeCloseTo(1 + 2 * CAMPFIRE.y);
  expect(light.z).toBeCloseTo(-2 - 2 * CAMPFIRE.x);
});
