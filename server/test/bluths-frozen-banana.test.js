import { expect, test } from "bun:test";
import { PRESETS, buildingCatalogCategory } from "../../buildings3d/recipes.js";
import { buildIslandStaticLayout, getAssetApproxSize } from "../../shared/island-layout.js";

const type = "house:bluthsFrozenBanana";
const placement = {
  id: "added-banana-test", source: "added", assetType: type,
  pos: [12, 0, 18], rotY: Math.PI / 2, scale: 1.5,
};

test("the Bluth kiosk belongs to Props and keeps its real footprint when scaled", () => {
  const recipe = PRESETS.bluthsFrozenBanana;
  expect(buildingCatalogCategory(recipe)).toBe("props");
  const unit = getAssetApproxSize(type);
  const scaled = getAssetApproxSize(type, 18, placement.scale);
  expect(unit.w).toBeGreaterThan(unit.body.halfW * 2);
  expect(unit.d).toBeGreaterThan(unit.body.halfD * 2);
  expect(unit.w).toBeCloseTo(4.55 * recipe.modelScale);
  expect(unit.body.halfW * 2).toBeCloseTo(2.66 * recipe.modelScale);
  expect(unit.shopDriveShape.offsetZ + unit.shopDriveShape.halfD).toBeCloseTo(1.58 * recipe.modelScale);
  expect(scaled.body.halfW).toBeCloseTo(unit.body.halfW * placement.scale);
  expect(scaled.shopDriveShape.halfD).toBeCloseTo(unit.shopDriveShape.halfD * placement.scale);
});

test("a saved kiosk has its own oriented collider without spawning a parked car", () => {
  const without = buildIslandStaticLayout({ seed: 7777, map: { regionId: "vice-key-1", objects: [] } });
  expect(without.buildingAnchors.some(row => row.assetType === type)).toBe(false);
  const withKiosk = buildIslandStaticLayout({
    seed: 7777, map: { regionId: "vice-key-1", objects: [placement] },
  });
  const row = withKiosk.buildingAnchors.find(row => row.id === placement.id);
  expect(row).toMatchObject({ x:12, z:18, scale:1.5, presetKey:"bluthsFrozenBanana", category:"props" });
  const collider = withKiosk.colliders.find(value => value.ownerId === placement.id);
  expect(collider.rotY).toBeCloseTo(placement.rotY);
  expect(collider.drivingFootprint.halfW).toBeLessThan(collider.radiusX);
  expect(withKiosk.initialParkedVehicles).toEqual(without.initialParkedVehicles);
});
