import { expect, test } from "bun:test";
import { buildShowroomLayout, showroomLotFor } from "../../cars3d/showroom-layout.js";
import { VEHICLE_SPECS } from "../../shared/vehicle-catalog.js";

test("the showroom puts each catalog entry in one matching display lot", () => {
  const roster = Object.values(VEHICLE_SPECS).map(spec => ({
    carId: spec.id, category: spec.category, meta: { length: 4.8, width: 2.2 },
  }));
  const lots = buildShowroomLayout(roster);
  expect(lots).toHaveLength(10);
  const parked = lots.flatMap(lot => lot.placements.map(p => p.entry.carId));
  expect(parked.toSorted()).toEqual(roster.map(e => e.carId).toSorted());
  for (const [carId, expected] of Object.entries({
    redHatchback: "economy", brownSUV: "offroad", silverLuxurySedan: "classics",
    tractor: "work", yellowTaxiCab: "service", tank: "special",
    speedboat: "watercraft", jetSki: "watercraft",
    skyhawk: "aircraft", helicopter: "aircraft", seaplane: "aircraft",
  })) {
    expect(showroomLotFor({ carId, category: VEHICLE_SPECS[carId].category })).toBe(expected);
  }
  expect(showroomLotFor({ carId: "futureCategory", category: "unknown" })).toBe("special");
});

test("lot outlines contain their cars and swatches without touching other lots", () => {
  const roster = Object.values(VEHICLE_SPECS).map((spec, i) => ({
    carId: spec.id, category: spec.category,
    meta: { length: 2 + (i % 7), width: 1 + (i % 4) },
  }));
  const lots = buildShowroomLayout(roster);
  for (const [index, lot] of lots.entries()) {
    for (const other of lots.slice(index + 1)) {
      expect(
        lot.minX + lot.depth < other.minX || other.minX + other.depth < lot.minX
        || lot.maxZ - lot.width > other.maxZ || other.maxZ - other.width > lot.maxZ
      ).toBe(true);
    }
    for (const { entry, x, z } of lot.placements) {
      expect(x - entry.meta.length / 2).toBeGreaterThan(lot.minX + 2.4);
      expect(x + entry.meta.length / 2 + 1.475).toBeLessThan(lot.minX + lot.depth);
      expect(z + entry.meta.width / 2).toBeLessThan(lot.maxZ);
      expect(z - entry.meta.width / 2).toBeGreaterThan(lot.maxZ - lot.width);
    }
  }
});

