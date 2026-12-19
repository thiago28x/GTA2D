import { expect, test } from "bun:test";
import { buildingOptions, lotRecipe, withBuildingProps } from "../../buildings3d/building-options.js";
import { generateRecipeFromSeed, PRESETS } from "../../buildings3d/recipes.js";
import { normalizeIslandMap } from "../../shared/island-map-schema.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";

test("building edits stay local to the selected instance", () => {
  const base = generateRecipeFromSeed(4106, "bungalow");
  const edited = withBuildingProps(base, { sideWing: false, chimney: !base.features.chimney });
  expect(edited.sideWing.enabled).toBe(false);
  expect(edited.features.chimney).not.toBe(base.features.chimney);
  expect(buildingOptions(edited)).not.toHaveProperty("skylight");
  expect(base).toEqual(generateRecipeFromSeed(4106, "bungalow"));
  expect(buildingOptions(PRESETS.trailer_double_wide, { pool: false, dish: true }))
    .toEqual({ pool: false, dish: true });
});

test("saved building overrides only contain recognized booleans", () => {
  const [entry] = normalizeIslandMap({ objects: [{
    id: "test", source: "added", category: "building", assetType: "house:trailer_double_wide",
    pos: [0, 0, 0], buildingProps: { pool: false, mailbox: "yes", arbitrary: true },
  }] }).objects;
  expect(entry.buildingProps).toEqual({ pool: false });
});

test("moved props keep independent local offsets through save, hiding and replay", () => {
  const offsets = { "pool:0": [1.25, -0.5], "lawnChair:1": [-1, 0] };
  const [entry] = normalizeIslandMap({ objects: [{
    id: "trailer", source: "added", category: "building", assetType: "house:trailer_double_wide",
    pos: [10, 3, 8], rotY: 1, scale: 1.5, buildingProps: { pool: false },
    propOffsets: { ...offsets, invalid: [null, 1], bad: [0, 1, 2], "bad/id": [0, 1] },
  }] }).objects;
  expect(entry.propOffsets).toEqual(offsets);
  const base = PRESETS.trailer_double_wide;
  const hidden = withBuildingProps(base, entry.buildingProps, entry.propOffsets);
  expect(hidden.props.pool).toBe(false);
  expect(hidden.propOffsets).toEqual(offsets);
  expect(withBuildingProps(base, undefined, offsets).propOffsets).toEqual(offsets);
  expect(base.propOffsets).toBeUndefined();
});

test("Random Any uses the same seeded recipe for default, cloned and added homes", () => {
  const id = "lot-13-bungalow-4106";
  const seed = 29947;
  const recipe = generateRecipeFromSeed(seed, null);
  const map = normalizeIslandMap({ objects: [
    { id, source: "default", randomBuildingSeed: seed },
    { id: "copy", source: "clone", cloneFrom: id, randomBuildingSeed: seed },
    { id: "added", source: "added", assetType: "house:randomAny", seed },
  ].map((entry, i) => ({ ...entry, pos: [15 * i, 0, 0], category: "building" })) });
  expect(lotRecipe(PRESETS.ref1, map.objects[0])).toEqual(recipe);
  const { buildingAnchors } = buildIslandStaticLayout({ map });
  for (const entry of map.objects) {
    const anchor = buildingAnchors.find(a => a.id === entry.id);
    expect(anchor.archetype).toBe(recipe.archetype);
  }
});
