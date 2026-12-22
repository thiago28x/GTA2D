import { expect, test } from "bun:test";
import { curatedHomePalettes, seedCuratedHome, withBuildingProps } from "../../buildings3d/building-options.js";
import { PRESETS } from "../../buildings3d/recipes.js";
import { getAssetApproxSize, getBuildingPartColliders } from "../../shared/island-layout.js";
import { suburbanDrive, suburbanGarageBays, suburbanLayout } from "../../shared/florida-suburban.js";

const newHomes = ["jacaranda_ranch", "cypress_screen_court", "kingfisher_split", "buttonwood_bend"];
const referenceHomes = ["biscayne_l_wing", "coral_split_level", "suncoast_lanai_court", "palm_bend_garage_house"];

for (const key of newHomes) {
  test(`${key}: two full bays, contained drive and matching rotated map collider`, () => {
    const recipe = PRESETS[key];
    expect(recipe.category).toBe("family");
    const layout = suburbanLayout(recipe);
    const garage = layout.parts.find(p => p.role === "garage");
    const bays = suburbanGarageBays(garage);
    expect(bays).toHaveLength(2);
    expect(bays.every(bay => bay.w >= 2.5 && bay.h >= 2.1)).toBe(true);
    expect(garage.d).toBeGreaterThanOrEqual(5.4);
    expect(bays[1].x - bays[0].x).toBeGreaterThan(bays[0].w);
    const drive = suburbanDrive(layout);
    expect(drive.halfW * 2).toBeGreaterThanOrEqual(bays[1].x - bays[0].x + bays[0].w);
    expect(drive.halfD).toBeGreaterThan(1);
    const cos = Math.cos(drive.heading), sin = Math.sin(drive.heading);
    expect(Math.abs(drive.x) + drive.halfW * cos + drive.halfD * Math.abs(sin)).toBeLessThan(layout.lot[0] / 2);
    expect(Math.abs(drive.z) + drive.halfW * Math.abs(sin) + drive.halfD * cos).toBeLessThan(layout.lot[1] / 2);
    const size = getAssetApproxSize(`house:${key}`, 1, 1);
    expect(size.bodyParts).toHaveLength(layout.parts.length);
    expect(size.bodyParts).toContainEqual({ x: garage.x, z: garage.z, halfW: garage.w / 2, halfD: garage.d / 2, heading: garage.heading ?? 0 });
    expect(getBuildingPartColliders(size, 32, 16, Math.PI / 3)).toHaveLength(size.bodyParts.length);
  });
  test(`${key}: four palette choices, stable seeds and optional explicit override`, () => {
    const recipe = PRESETS[key];
    const palettes = curatedHomePalettes(recipe);
    expect(palettes).toHaveLength(4);
    expect(new Set(palettes.map(p => p.name)).size).toBe(4);
    expect(new Set(palettes.map(p => p.wall)).size).toBe(4);
    for (const p of palettes) for (const field of ["wall", "wing", "roof", "trim", "door", "garage"])
      expect(p[field]).toMatch(/^#[0-9a-f]{6}$/i);
    expect(seedCuratedHome(recipe, 1).palette.name).toBe(palettes[0].name);
    expect(seedCuratedHome(recipe, 7)).toEqual(seedCuratedHome(recipe, 7));
    expect(new Set(Array.from({length: 250}, (_, i) => seedCuratedHome(recipe, i + 1).palette.name)).size).toBe(4);
    for (const [i, palette] of palettes.entries()) {
      const result = withBuildingProps(seedCuratedHome(recipe, 7), undefined, undefined, undefined, i);
      expect(result.palette).toMatchObject(palette);
      expect(suburbanLayout(result)).toBe(suburbanLayout(recipe));
    }
    expect(withBuildingProps(recipe, undefined, undefined, undefined, 13)).toBe(recipe);
    expect(recipe.palette.name).toBe(palettes[0].name);
  });
}

test("the original four suburban houses keep their single garage, driveway and original palette behavior", () => {
  for (const key of referenceHomes) {
    const recipe = PRESETS[key], layout = suburbanLayout(recipe);
    expect(suburbanGarageBays(layout.parts.find(p => p.role === "garage"))).toHaveLength(1);
    expect(suburbanDrive(layout).halfW).toBe(1.56);
    expect(curatedHomePalettes(recipe)).toBeUndefined();
    expect(seedCuratedHome(recipe, 999)).toBe(recipe);
  }
});
