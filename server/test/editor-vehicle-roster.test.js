import { expect, test } from "bun:test";
import { mapVehicleRoster } from "../../game3d/editor-vehicle-roster.js";

test("map roster combines generated bays, authored placements, clones, and current traffic by model", () => {
  const car = (id, extra = {}) => ({
    name: "Not the catalog name", category: "car",
    obj: { visible: true, userData: { carMeta: { id } } }, ...extra,
  });
  const records = new Map([
    ["generated", car("redHatchback")],
    ["placed", car(undefined, { assetType: "car:yellowTaxiCab" })],
    ["clone", car("yellowTaxiCab", { source: "clone" })],
    ["deleted", car("mustang", { deleted: true })],
    ["hidden", car("seaplane", { obj: { visible: false } })],
    ["prop", car("tank", { category: "prop" })],
  ]);
  const fleet = [{ carId: "redHatchback" }, { carId: "tanCompactSedan" }, { modelId: "redHatchback" }];
  expect(mapVehicleRoster(records.values(), fleet)).toEqual({
    totals: { parked: 3, traffic: 3 },
    models: [
      { id: "yellowTaxiCab", name: "Fjord Crown Victorious", parked: 2, traffic: 0 },
      { id: "redHatchback", name: "Folkswagen Gulf", parked: 1, traffic: 2 },
      { id: "tanCompactSedan", name: "Toyoda Corrala", parked: 0, traffic: 1 },
    ],
  });
});

test("empty islands and stopped traffic don't pull in unused catalog models", () => {
  expect(mapVehicleRoster([], null)).toEqual({ totals: { parked: 0, traffic: 0 }, models: [] });
});
