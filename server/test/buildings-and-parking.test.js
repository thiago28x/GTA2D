import { describe, expect, test } from "bun:test";
import { BUILDING_CATEGORIES, PRESETS } from "../../buildings3d/recipes.js";
import { pickWeightedVehicle } from "../../shared/vehicle-catalog.js";
import { buildIslandStaticLayout, getAssetApproxSize } from "../../shared/island-layout.js";

function seededRng(seed = 1234) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe("Building presets, categories & non-emergency shop parking", () => {
  test("emergency vehicles never spawn in commercial or roadside pools or at default shops", () => {
    const emergencyIds = new Set(["policeCruiser", "policeSUV", "ambulance", "swatVan", "fireTruck"]);

    for (const pool of ["commercial", "roadside"]) {
      const rng = seededRng(2026);
      for (let i = 0; i < 3000; i++) {
        const picked = pickWeightedVehicle(rng, { pool });
        expect(emergencyIds.has(picked.modelId)).toBe(false);
      }
    }

    const layout = buildIslandStaticLayout(7777);
    for (const v of layout.initialParkedVehicles) {
      expect(emergencyIds.has(v.modelId)).toBe(false);
    }
  });

  test("all building presets belong to valid categories with valid archetype configs", () => {
    const categoryIds = new Set(BUILDING_CATEGORIES.map((c) => c.id));
    expect(categoryIds).toEqual(new Set(["family", "stilt", "trailer", "rich", "hotels", "marina", "shops", "commercial", "landmarks", "props", "civic", "parking"]));

    const requiredPresets = [
      "policeStation",
      "hospital",
      "fireStation",
      "parkingSmall",
      "parkingMedium",
      "parkingBig",
      "barberShop",
      "groceryStore",
    ];
    for (const key of requiredPresets) {
      expect(PRESETS[key]).toBeDefined();
    }

    for (const [, preset] of Object.entries(PRESETS)) {
      expect(categoryIds.has(preset.category)).toBe(true);
      expect(typeof preset.archetype).toBe("string");
      expect(typeof preset.label).toBe("string");
      if (preset.archetype === "enclosedGarage") {
        expect(preset.variant).toBeDefined(); // this generator owns its fallback colors
      } else expect(preset.palette).toBeDefined();
    }
  });

  test("parking lots are marked flat and do not add blocking colliders", () => {
    const smallSize = getAssetApproxSize("house:parkingSmall");
    const medSize = getAssetApproxSize("house:parkingMedium");
    const bigSize = getAssetApproxSize("house:parkingBig");

    expect(smallSize.isFlat).toBe(true);
    expect(medSize.isFlat).toBe(true);
    expect(bigSize.isFlat).toBe(true);
    expect(bigSize.w).toBeGreaterThan(medSize.w);
    expect(medSize.w).toBeGreaterThan(smallSize.w);

    const baseLayout = buildIslandStaticLayout(7777);
    const withLotLayout = buildIslandStaticLayout({
      seed: 7777,
      map: {
        objects: [
          {
            id: "added-parking-1",
            source: "added",
            assetType: "house:parkingBig",
            pos: [0, 0, 18],
            rotY: 0,
            scale: 1,
          },
        ],
      },
    });
    expect(withLotLayout.colliders.length).toBe(baseLayout.colliders.length);
  });

  test("recipe model scale combines with map-instance scale for house footprints", () => {
    const defaultSize = getAssetApproxSize("house:colony_deco");
    const scaledSize = getAssetApproxSize("house:colony_deco", 1, 2);
    const oceanViewSize = getAssetApproxSize("house:ocean_view_hotel");

    expect(defaultSize.radiusX).toBeCloseTo((PRESETS.colony_deco.hotel.width * 0.5 + 2.75) * PRESETS.colony_deco.modelScale);
    expect(defaultSize.radiusZ).toBeCloseTo((PRESETS.colony_deco.hotel.depth * 0.5 + 3.85) * PRESETS.colony_deco.modelScale);
    expect(scaledSize.radiusX).toBeCloseTo(defaultSize.radiusX * 2);
    expect(scaledSize.radiusZ).toBeCloseTo(defaultSize.radiusZ * 2);
    expect(oceanViewSize.radiusX).toBeCloseTo(7.3 * PRESETS.ocean_view_hotel.modelScale);
    expect(oceanViewSize.radiusZ).toBeCloseTo(6.7 * PRESETS.ocean_view_hotel.modelScale);

    const layout = buildIslandStaticLayout({
      seed: 7777,
      map: {
        objects: [{
          id: "added-scaled-hotel",
          source: "added",
          assetType: "house:colony_deco",
          pos: [300, 0, 300],
          rotY: 0,
          scale: 2,
        }],
      },
    });
    const hotelCollider = layout.colliders.find((collider) => collider.x === 300 && collider.z === 300);
    expect(hotelCollider.radiusX).toBeCloseTo(defaultSize.radiusX * 2);
    expect(hotelCollider.radiusZ).toBeCloseTo(defaultSize.radiusZ * 2);
  });
});
