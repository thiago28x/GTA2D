import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { generateRecipeFromSeed, PRESETS } from "../../buildings3d/recipes.js";
import map from "../../data/island-maps/vice-key-1.json" with { type: "json" };

mock.module("three", () => THREE);
const { placedAssetRecipe, createAssetObject } = await import("../../game3d/editor-assets.js");

test("placement seeds preserve Aqua Paradise's authored facade in game and preview", () => {
  const preset = PRESETS.tidal_wave_mall;
  const type = "house:tidal_wave_mall";
  const site = map.objects.find(o => !o.deleted && o.assetType === type);
  expect(site).toBeDefined();
  const placement = { regionId: "vice-key-1", stableId: site.id };
  const { wall, roof, door } = preset.palette;
  for (const seed of [site.seed, 2, 42]) {
    const recipe = placedAssetRecipe(type, seed, undefined, undefined, undefined, undefined, placement);
    expect(recipe.palette).toMatchObject({ wall, roof, door });
    expect(generateRecipeFromSeed(seed, preset.archetype).palette).toMatchObject({ wall, roof, door });
  }
  const { obj } = createAssetObject(type, site.seed, undefined, undefined, undefined, undefined, placement);
  const colors = new Set();
  obj.traverse(mesh => {
    if (mesh.material?.color) colors.add("#" + mesh.material.color.getHexString());
  });
  for (const color of [wall, roof, door]) expect(colors.has(color)).toBe(true);
});
