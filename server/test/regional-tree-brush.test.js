import { expect, test } from "bun:test";
import { REGIONS } from "../../shared/regions.js";
import { REGION_TREE_BRUSHES, sampleFoliageBrush } from "../../shared/foliage-brush.js";
import { mapAssetCategory } from "../../shared/map-asset-catalog.js";
import { validateIslandMap } from "../../shared/island-map-schema.js";

test("each region's brush can save its foliage on another map", async () => {
  for (const {id} of REGIONS) {
    const palette = REGION_TREE_BRUSHES[id];
    expect(palette.length).toBeGreaterThan(0);
    const target = id === "vice-key-1" ? "mangrove-bay-2" : "vice-key-1";
    const map = await Bun.file(new URL(`../../data/island-maps/${target}.json`, import.meta.url)).json();
    const additions = palette.map((assetType, i) => {
      const {type, seed, rotY} = sampleFoliageBrush(0, 0, 0, {palette, random: () => (i+.5)/palette.length});
      expect(type).toBe(assetType);
      expect(mapAssetCategory(type)).toBe("foliage");
      return {id: "brush-"+i, source:"added", category:"foliage", name:type, assetType:type,
        pos:[i*5,0,0], scale:1, seed, rotY, deleted:false};
    });
    map.objects.push(...additions);
    const result = validateIslandMap(map, target);
    expect(result.ok, result.errors?.join(", ")).toBe(true);
    expect(result.map.objects.slice(-additions.length).map(o => o.assetType)).toEqual(palette);
  }
});
