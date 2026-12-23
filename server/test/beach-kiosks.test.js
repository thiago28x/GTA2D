import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { buildingCatalogCategory } from "../../buildings3d/recipes.js";
import { buildIslandStaticLayout, getAssetApproxSize } from "../../shared/island-layout.js";

mock.module("three", () => THREE);
const { buildProceduralHouse, PRESETS } = await import("../../buildings3d/generator.js");

const keys = ["badCoconut", "burnNotice", "lastResort"];
for (const key of keys) {
  test(key + " is a ground-level, pier-scale Props mesh", () => {
    const recipe = PRESETS[key];
    expect(buildingCatalogCategory(recipe)).toBe("props");
    const model = buildProceduralHouse(recipe);
    const size = getAssetApproxSize("house:" + key);
    try {
      const bounds = new THREE.Box3().setFromObject(model.group);
      const span = bounds.getSize(new THREE.Vector3());
      expect(bounds.min.y).toBeCloseTo(0, 2);
      const modelScale = recipe.modelScale ?? 1;
      expect(span.y / modelScale).toBeGreaterThan(1.8);
      expect(span.y / modelScale).toBeLessThan(3.0);
      expect(span.x).toBeLessThanOrEqual(size.w + .015);
      expect(span.z).toBeLessThanOrEqual(size.d + .015);
      expect(size.body.halfW * 2).toBeCloseTo(recipe.beachKiosk.bodyWidth * modelScale);
      expect(size.shopDriveShape).toEqual(size.body);
    } finally { model.dispose(); }
  });
}

test("placed kiosks keep their scaled colliders and don't create driveway cars", () => {
  const empty = { regionId: "vice-key-1", terrain: {authoredOnly:true}, objects: [] };
  const base = buildIslandStaticLayout({ seed: 7777, map: empty });
  const objects = keys.map((key, i) => ({
    id: "added-" + key, source: "added", category: "building", assetType: "house:" + key,
    pos: [15 + i * 8, 0, 10], rotY: Math.PI / 5, scale: 1.25,
  }));
  const preview = buildIslandStaticLayout({ seed: 7777, map: { ...empty, objects } });
  for (const object of objects) {
    const anchor = preview.buildingAnchors.find(x => x.id === object.id);
    const collider = preview.colliders.find(x => x.ownerId === object.id);
    const bounds = getAssetApproxSize(object.assetType, 1, object.scale);
    expect(anchor.category).toBe("props");
    expect(collider.rotY).toBeCloseTo(object.rotY);
    expect(collider.drivingFootprint.halfW).toBeCloseTo(bounds.body.halfW);
  }
  expect(preview.initialParkedVehicles).toEqual(base.initialParkedVehicles);
});
