import { expect, test } from "bun:test";
import { curatedHomePalettes, seedCuratedHome, withBuildingProps } from "../../buildings3d/building-options.js";
import { detailHouseRecipe } from "../../buildings3d/house-details.js";
import { HOME_LISTINGS } from "../../shared/home-listings.js";
import { mapAssetCategory } from "../../shared/map-asset-catalog.js";
import { PRESETS } from "../../buildings3d/recipes.js";
import { getAssetApproxSize, getBuildingPartColliders } from "../../shared/island-layout.js";
import { resolveMapGround } from "../../shared/ground-resolver.js";
import { normalizeIslandMap } from "../../shared/island-map-schema.js";
import { luxuryEstateFootprint, luxuryEstateSpec, luxuryGarageParts } from "../../shared/luxury-estates.js";

const estates = ["maravilla","magnolia","azulejo","tidelens","aurelia"];
const legacy = ["mediterranean","colonial","spanish","modern","mega"];

for (const id of estates) {
  test(`${id}: two separate garage doors and synchronized estate footprint`, () => {
    const key = `mansion_${id}`, recipe = PRESETS[key], spec = luxuryEstateSpec(recipe);
    const part = spec.parts.find(p=>p.role==="garage");
    expect(part.bays).toBe(2);
    expect(part.d).toBeGreaterThanOrEqual(5.7);
    const [left,right] = luxuryGarageParts(spec);
    expect(left.w).toBeGreaterThanOrEqual(2.7);
    expect(left.x+left.w/2).toBeLessThan(right.x-right.w/2);
    const expected = luxuryEstateFootprint(spec);
    const drive = expected.garageDrive;
    expect(drive.halfD).toBeGreaterThan(1);
    expect(Math.abs(drive.x) + drive.halfW).toBeLessThan(spec.lot[0]/2);
    expect(drive.z + drive.halfD).toBeLessThan(spec.lot[1]/2);
    expect(drive.z - drive.halfD).toBeCloseTo(part.z + part.d/2 + .015);
    const assetType = `house:${key}`, size = getAssetApproxSize(assetType);
    expect(size.category).toBe("rich");
    expect([size.w, size.d]).toEqual(spec.lot);
    expect(size.bodyParts).toEqual(expected.parts);
    expect(getBuildingPartColliders(size, 20, -10, Math.PI/3)).toHaveLength(expected.parts.length);

    const objectId = `estate-${id}`;
    const map = normalizeIslandMap({ regionId:"vice-key-1",
      terrain: { polygon:[[-100,-100],[100,-100],[100,100],[-100,100]] },
      objects:[{ id:objectId, source:"added", category:"building", assetType, pos:[10,0,2], rotY:.3, scale:1, seed:17 }],
    });
    const owner = resolveMapGround(map).getOwner(objectId);
    expect(owner.fp.garageDrive).toEqual(drive);
    expect(owner.fp.parts).toEqual(size.bodyParts);
  });

  test(`${id}: four named palettes roll deterministically and fixed choice overrides the seed`, () => {
    const recipe = PRESETS[`mansion_${id}`], palettes = curatedHomePalettes(recipe);
    expect(palettes).toHaveLength(4);
    expect(new Set(palettes.map(p=>p.name)).size).toBe(4);
    expect(new Set(palettes.map(p=>p.wall)).size).toBe(4);
    for (const p of palettes) for (const field of ["wall","wing","roof","trim","door","garage"])
      expect(p[field]).toMatch(/^#[a-f0-9]{6}$/i);
    expect(seedCuratedHome(recipe,1).palette.name).toBe(palettes[0].name);
    expect(new Set(Array.from({length:100},(_,i)=>seedCuratedHome(recipe,i+1).palette.name)).size).toBe(4);
    expect(seedCuratedHome(recipe,179)).toEqual(seedCuratedHome(recipe,179));
    expect(detailHouseRecipe(recipe,179).palette).toEqual(seedCuratedHome(recipe,179).palette);
    for (const [i,p] of palettes.entries())
      expect(withBuildingProps(seedCuratedHome(recipe,179),undefined,undefined,undefined,i).palette).toMatchObject(p);
    expect(recipe.palette.name).toBe(palettes[0].name);
  });
}

test("retired mansion models leave the catalogs while named luxury estates remain available", () => {
  for (const variant of legacy) {
    const id = `mansion_${variant}`;
    expect(PRESETS[id]).toBeUndefined();
    expect(mapAssetCategory(`house:${id}`)).toBeNull();
    expect(mapAssetCategory(`house:detailed_${id}`)).toBeNull();
    expect(HOME_LISTINGS.some(home => home.id === id)).toBe(false);
  }
  for (const design of estates) {
    const id = `mansion_${design}`;
    expect(luxuryEstateSpec(PRESETS[id])).toBeDefined();
    expect(mapAssetCategory(`house:${id}`)).toBe("building");
    expect(HOME_LISTINGS.some(home => home.id === id)).toBe(true);
  }
});
