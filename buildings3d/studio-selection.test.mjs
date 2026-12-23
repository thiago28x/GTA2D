import { describe, expect, test } from "bun:test";
import { BuildingStudioSelection, buildingStudioKind, editableBuildingSign } from "./studio-selection.js";

describe("building studio displayed identity", () => {
  test("named recipe preserves its exact scale and parking identity across temporary prop browsing", () => {
    const s = new BuildingStudioSelection("detailed:home42");
    expect(s.canSaveScale).toBe(true);
    expect(s.recipeKey).toBe("detailed:home42");
    expect(s.parkingKey).toBe("home42");
    s.showProp("beachUmbrellaSet");
    expect(s.kind).toBe("prop");
    expect(s.baseKey).toBe("detailed:home42");
    expect(s.recipeKey).toBeNull();
    expect(s.canSaveScale).toBe(false);
    expect(s.canExportRecipe).toBe(false);
    s.clearProp();
    expect(s.recipeKey).toBe("detailed:home42");
    expect(s.canSaveScale).toBe(true);
  });

  test("temporary prop restores original harbor or dock, never a stale previous house", () => {
    const s = new BuildingStudioSelection("rh:pierWarehouse");
    expect(s.kind).toBe("harbor");
    expect(s.canExportRecipe).toBe(true);
    s.showProp("palm");
    s.showProp("bench");
    expect(s.baseKind).toBe("harbor");
    expect(s.canExportRecipe).toBe(false);
    s.clearProp();
    expect(s.kind).toBe("harbor");
    expect(s.baseKey).toBe("rh:pierWarehouse");
    s.selectPreset("dock:boatRamp");
    expect(s.kind).toBe("dock");
    expect(s.canExportRecipe).toBe(false);
    s.showProp("beachUmbrellaSet");
    s.clearProp();
    expect(s.baseKey).toBe("dock:boatRamp");
    expect(buildingStudioKind("pier:wood")).toBe("dock");
    expect(buildingStudioKind("mb:warehouse")).toBe("harbor");
  });

  test("Random Any cannot overwrite selected preset scale or link its home", () => {
    const s = new BuildingStudioSelection("home42");
    s.selectRandom();
    expect(s.kind).toBe("recipe");
    expect(s.baseKey).toBeNull();
    expect(s.recipeKey).toBeNull();
    expect(s.parkingKey).toBeNull();
    expect(s.canSaveScale).toBe(false);
    expect(s.canExportRecipe).toBe(true);
    s.showProp("bench");
    s.clearProp();
    expect(s.canSaveScale).toBe(false);
    s.selectPreset("home43");
    expect(s.recipeKey).toBe("home43");
  });

  test("editable sign controls point to actual stand, marina, hall or hospital recipe properties", () => {
    for (const [archetype, field, extra] of [
      ["roadsideStand", "stand", {}], ["redbanMarina", "marina", {}],
      ["commercialHall", "commercial", {}], ["civicStation", "civic", { variant: "hospital" }],
    ]) {
      const recipe = { archetype, [field]: { signText: "OLD", ...extra } };
      editableBuildingSign(recipe).target.signText = "NEW";
      expect(recipe[field].signText).toBe("NEW");
    }
    expect(editableBuildingSign({ archetype: "civicStation", civic: { variant: "police", signText: "POLICE" } })).toBeNull();
    expect(editableBuildingSign({ archetype: "civicStation", civic: { variant: "fire" } })).toBeNull();
    expect(editableBuildingSign({ archetype: "other" })).toBeNull();
  });
});
