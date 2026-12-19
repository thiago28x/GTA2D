import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { buildingOptions } from "../../buildings3d/building-options.js";
import { PRESETS } from "../../buildings3d/recipes.js";
import { normalizeIslandMap } from "../../shared/island-map-schema.js";
import { impoundColliders, rearYardZ } from "../../shared/impound-yard.js";

mock.module("three", () => THREE);
const { createAssetObject, assetByType } = await import("../../game3d/editor-assets.js");
const { updatePads, padMeshes } = await import("../../game3d/ground-pads.js");

test("impound yard is opt-in, saved per precinct and accessible through its side gate", () => {
  expect(buildingOptions(PRESETS.policeStation).impoundYard).toBe(false);
  expect(buildingOptions(PRESETS.fireStation).impoundYard).toBeUndefined();
  const entry = { id: "pd", category: "building", source: "added", assetType: "house:policeStation",
    pos: [10,0,20], rotY: Math.PI/2, scale: 1.5, buildingProps: { impoundYard: true } };
  const saved = normalizeIslandMap({ objects: [entry] }).objects.find(o => o.id === entry.id);
  expect(saved.buildingProps.impoundYard).toBe(true);
  expect(impoundColliders({...entry,buildingProps:{}})).toHaveLength(0);
  const walls = impoundColliders(entry);
  function blocked(x,z) {
    return walls.some(w => Math.abs(10+(z+rearYardZ)*1.5-w.x) <= w.halfW+.001 &&
      Math.abs(20-x*1.5-w.z) <= w.halfD+.001);
  }
  expect(blocked(7,2.5)).toBe(false);
  expect(blocked(7,-2)).toBe(true);
  expect(blocked(5,-3)).toBe(true);
  expect(blocked(-3,-2)).toBe(false);
});

test("seeded stations keep their colors and aprons stop at the near curb", () => {
  const previous = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
  try {
    for (const key of ["policeStation","fireStation","hospital"]) {
      const type = "house:" + key;
      expect(assetByType.get(type).recipe(9001).palette).toEqual(PRESETS[key].palette);
      const { obj } = createAssetObject(type,9001);
      expect(obj.getObjectByName("Police impound yard")).toBeUndefined();
      const pads = padMeshes(obj);
      const strip = (a,b) => [[[-20,a],[20,a],[20,b],[-20,b]]];
      updatePads(pads,[strip(-10,6),strip(8,15)],{ mode:"hidden" });
      const bounds = new THREE.Box3().setFromObject(pads[0]);
      expect(bounds.min.z).toBeCloseTo(PRESETS[key].civic.depth / 2);
      if (key === "hospital") {
        expect(obj.getObjectByName("Hospital heart")).toBeDefined();
        expect(obj.getObjectByName("WorldSign:EMERGENCY")).toBeDefined();
        expect(pads).toHaveLength(3);
      }
      expect(bounds.max.z).toBeCloseTo(6);
      expect(new THREE.Box3().setFromObject(obj).max.y).toBeGreaterThan(6);
    }
    const station = createAssetObject("house:policeStation",9001,{impoundYard:true}).obj;
    expect(station.getObjectByName("Police impound yard").position.z).toBe(rearYardZ);
    expect(createAssetObject("house:impoundYard").def.category).toBe("flat");
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
});
