import { describe, expect, test } from "bun:test";
import { quickParkingModelAllowed, quickParkingModelChoice } from "../../game3d/editor-parking-quick.js";

const pier = { category: "pier" };
const land = { category: "building", assetType: "house:detailed_trailer_gulfstream" };
const spot = { id: "old-bay", label: "Driveway", offset: [2, 6], headingOffset: 0.25,
  spawnChance: 0, respawnDelay: 23, allowedCategories: ["commercial"], allowedModels: [] };

describe("quick parking model picker", () => {
  test("exact model replaces category choices and keeps spot position and respawn", () => {
    expect(quickParkingModelChoice(land, spot, "redHatchback")).toEqual({
      ...spot, spawnChance: 1, allowedCategories: [], allowedModels: ["redHatchback"],
    });
    expect(spot.spawnChance).toBe(0);
    expect(spot.allowedCategories).toEqual(["commercial"]);
  });

  test("only floating craft can use pier berths; only land vehicles use the quick house picker", () => {
    for (const id of ["sailboat", "goose", "seaplane"]) {
      expect(quickParkingModelAllowed(pier, id)).toBe(true);
      expect(quickParkingModelAllowed(land, id)).toBe(false);
    }
    for (const id of ["redHatchback", "skyhawk", "helicopter", "moonlight", "not-a-vehicle"]) {
      expect(quickParkingModelChoice(pier, spot, id)).toBeNull();
    }
    for (const id of ["skyhawk", "helicopter", "moonlight", "not-a-vehicle"]) {
      expect(quickParkingModelChoice(land, spot, id)).toBeNull();
    }
  });

  test("automatic mode restores a water category compatible with the exact model", () => {
    const plane = quickParkingModelChoice(pier, spot, "goose");
    const unset = quickParkingModelChoice(pier, plane, null);
    expect(unset.allowedCategories).toEqual(["seaplane"]);
    expect(unset.allowedModels).toEqual([]);
    expect(unset.spawnChance).toBe(0.5);
    const boat = quickParkingModelChoice(pier, quickParkingModelChoice(pier, spot, "sailboat"), null);
    expect(boat.allowedCategories).toEqual(["watercraft"]);
    expect(boat.spawnChance).toBe(0.9);
  });
});
