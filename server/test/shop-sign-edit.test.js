
import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { lotRecipe, MAX_SHOP_SIGN_LENGTH, normalizeShopSignText } from "../../buildings3d/building-options.js";
import { normalizeIslandMap } from "../../shared/island-map-schema.js";
import { PRESETS } from "../../buildings3d/recipes.js";

mock.module("three", () => THREE);
const { createAssetObject } = await import("../../game3d/editor-assets.js");
const { buildProceduralHouse } = await import("../../buildings3d/generator.js");

function withCanvas(callback) {
  const old = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => (new Proxy({}, { get: (ctx, key) => ctx[key] ?? (() => {}) })) }) };
  try { callback(); } finally {
    if (old === undefined) delete globalThis.document;
    else globalThis.document = old;
  }
}
function build(key, seed, text) {
  return createAssetObject("house:" + key, seed, undefined, undefined, text).obj;
}

test("normalizes pixel lettering and saves it per building without touching mission identity", () => {
  const raw = { id: "original-shop", name: "Sundial Surf Repair", category: "building", source: "added",
    assetType: "house:surfShop", seed: 8632, pos: [4.13, 0, 59.37], shopSignText: "  Café’s &  Ice! 🌊 " };
  const map = normalizeIslandMap({ objects: [raw, {
    id: "a-prop", category: "prop", shopSignText: "NOT A SHOP",
  }] });
  const [entry, prop] = map.objects;
  expect(entry.shopSignText).toBe("CAFE'S & ICE!");
  expect(entry.name).toBe(raw.name);
  expect(entry.id).toBe(raw.id);
  expect(entry.assetType).toBe(raw.assetType);
  expect(entry.seed).toBe(raw.seed);
  expect(prop.shopSignText).toBeUndefined();
  expect(normalizeIslandMap(JSON.parse(JSON.stringify(map))).objects[0]).toEqual(entry);
  expect(normalizeShopSignText("Q".repeat(500))).toHaveLength(MAX_SHOP_SIGN_LENGTH);
  expect(normalizeShopSignText("🌊")).toBeUndefined();
  expect(normalizeShopSignText({ value: "BAD" })).toBeUndefined();
});

test("renders one overridden storefront, preserving the seeded default and sibling instances", () => withCanvas(() => {
  const original = build("surfShop", 8632), custom = build("surfShop", 8632, "Sundial Surf Repair");
  const sibling = build("surfShop", 8632);
  const stamp = original.userData.shopSign.text;
  expect(stamp).not.toBe("SUNDIAL SURF REPAIR");
  expect(custom.userData.shopSign).toEqual({ text: "SUNDIAL SURF REPAIR", defaultText: stamp });
  expect(custom.getObjectByName("WorldSign:SUNDIAL SURF REPAIR")).toBeDefined();
  expect(custom.getObjectByName("WorldSign:" + stamp)).toBeUndefined();
  expect(sibling.getObjectByName("WorldSign:" + stamp)).toBeDefined();
  expect(build("ref1", 1, "CUSTOM").userData.shopSign).toBeUndefined();
  expect(build("viceFishPacking", 1, "CUSTOM").userData.shopSign).toBeUndefined();
  expect(build("viceFishPacking", 1, "CUSTOM").getObjectByName("WorldSign:CUSTOM")).toBeUndefined();
}));

test("a map override on a default or cloned shop also reaches the actual roof", () => withCanvas(() => {
  const source = PRESETS.surfShop;
  for (const entry of [{ source: "default" }, { source: "clone", cloneFrom: "shop" }]) {
    const withSign = lotRecipe(source, { ...entry, shopSignText: "Sundial" });
    expect(buildProceduralHouse(withSign).group.getObjectByName("WorldSign:SUNDIAL")).toBeDefined();
  }
  expect(source.shopSignText).toBeUndefined();
}));
