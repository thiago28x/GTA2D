import { authoredResprayGarage } from "../shared/pay-n-spray-location.js";
import { extractCustomsFromMap, extractDealershipsFromMap, extractGaragesFromMap } from "../shared/vehicle-ownership.js";

export function missingRequiredBuildings(map) {
  const buildings = (map.objects ?? []).filter(obj => !obj.deleted && obj.category === "building");
  const buildingMap = { regionId: map.regionId, objects: buildings };
  const assets = new Set(buildings.map(obj => obj.assetType));
  const missing = [];

  if (!extractCustomsFromMap(buildingMap).length) missing.push("Afterhours Customs (mod shop)");
  if (!assets.has("house:hospital")) missing.push("Hospital");
  if (!assets.has("house:policeStation")) missing.push("Police station");
  if (!extractDealershipsFromMap(buildingMap).length) missing.push("Auto sales");
  if (!extractGaragesFromMap(buildingMap, { includeProperties: false })
    .some(({ garage }) => !garage.buyable && garage.allowedKinds.includes("car"))) missing.push("Public garage");
  if (!buildings.some(obj => obj.assetType === "house:ammuNation" && obj.interior?.enabled !== false)) {
    missing.push("Gun shop");
  }
  if (map.regionId === "vice-key-1" && !authoredResprayGarage(buildingMap)) missing.push("Pay ’n Spray");
  return missing;
}
