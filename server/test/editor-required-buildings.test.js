import { expect, test } from "bun:test";
import { missingRequiredBuildings } from "../../game3d/editor-required-buildings.js";
import { RESPRAY_DEFAULT_GARAGE } from "../../shared/pay-n-spray-location.js";

const building = (assetType, extra = {}) => ({ category: "building", assetType, ...extra });
const dealership = building("house:almost_new_auto", { dealership: { enabled: true } });
const services = [
  building("house:afterhoursCustoms"),
  building("house:hospital"),
  building("house:policeStation"),
  dealership,
  building("house:enclosedGaragePublic", { garage: { enabled: true, buyable: false } }),
  building("house:ammuNation"),
];

test("a complete map can use any building with vehicle sales enabled", () => {
  expect(missingRequiredBuildings({ regionId: "vice-key-1", objects: [...services, RESPRAY_DEFAULT_GARAGE] }))
    .toEqual([]);
});

test("deleted buildings and inactive service storefronts do not satisfy requirements", () => {
  const objects = services.map(obj => {
    if (obj === dealership) return { ...obj, dealership: { enabled: false } };
    if (obj.assetType === "house:hospital") return { ...obj, deleted: true };
    if (obj.assetType === "house:ammuNation") return { ...obj, interior: { enabled: false } };
    return obj;
  });
  objects.push(building("house:autoDealership"), building("house:hospital", { category: "prop" }));
  expect(missingRequiredBuildings({ regionId: "mangrove-bay-2", objects }))
    .toEqual(["Hospital", "Auto sales", "Gun shop"]);
});

test("requirements follow the supplied map and Pay ’n Spray is specific to Vice Key", () => {
  expect(missingRequiredBuildings({ regionId: "mangrove-bay-2", objects: services })).toEqual([]);
  expect(missingRequiredBuildings({ regionId: "vice-key-1", objects: services })).toEqual(["Pay ’n Spray"]);
  expect(missingRequiredBuildings({ regionId: "rust-harbor-3", objects: services.filter(obj => obj !== dealership) }))
    .toEqual(["Auto sales"]);
});
