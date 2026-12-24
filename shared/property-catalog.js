// A deed belongs to a placed address, not a model or its current coordinates.
// Keep retired IDs reserved; migrating a deed requires an explicit save migration.
import { FLORIDA_HOME_LAYOUTS, suburbanDrive, suburbanGarageBays } from "./florida-suburban.js";

import { trailerParkingLocal, homeStorageKind } from "./trailer-parking.js";
import { hasOpenableGarageDoor } from "./home-listings.js";
import { deriveDoors } from "./interiors.js";

const VICE_KEY = "vice-key-1";
const lots = new Map([
  ["vk-lot-15", ["trailer_gulfstream", "Oyster Mill Trailer", 0, 0, true]],
  ["vk-lot-78", ["trailer_gulfstream", "18 Juniper Cove Crescent", 7000, 0]],
  ["vk-lot-52", ["palm_bend_garage_house", "52 Aster Coast Road", 12000, 0]],
  ["added-1-house-coral-split-level", ["coral_split_level", "14 Inlet House Lane", 13500, 0]],
  ["added-12-house-biscayne-l-wing", ["biscayne_l_wing", "84 Aster Coast Road", 15000, 0]],
  ["vk-lot-178", ["suncoast_lanai_court", "28 Seagrape Crescent", 16500, 0]],
  ["added-1-house-jacaranda-ranch", ["jacaranda_ranch", "11 Frangipani Drive", 18000, 0]],
  ["added-2-house-cypress-screen-court", ["cypress_screen_court", "17 Frangipani Drive", 23000, 0]],
  ["added-3-house-kingfisher-split", ["kingfisher_split", "23 Frangipani Drive", 32000, 1200]],
  ["added-7-house-buttonwood-bend", ["buttonwood_bend", "96 Aster Coast Road", 42000, 1800]],
]);
const layouts = {palm_bend_garage_house:"palmBend", coral_split_level:"coral", biscayne_l_wing:"biscayne",
  suncoast_lanai_court:"suncoast", jacaranda_ranch:"jacarandaRanch", cypress_screen_court:"cypressCourt",
  kingfisher_split:"kingfisherSplit",buttonwood_bend:"buttonwoodBend"};

// Mirrors the built driveway at the front of each recipe, including splayed garages.
function driveway(model, entry) {
  if (model === "trailer_gulfstream") { const p=trailerParkingLocal(entry); if(!p)return null;
    return {capacity:1,doorOffset:[p.x,p.z],spawnOffset:[p.x,p.z],spawnHeadingOffset:p.heading}; }
  const layout = FLORIDA_HOME_LAYOUTS[layouts[model]];
  const drive = suburbanDrive(layout), g = layout.parts.find(p=>p.role==="garage");
  const along = d => [drive.x + Math.sin(drive.heading)*d, drive.z + Math.cos(drive.heading)*d];
  return {capacity:suburbanGarageBays(g).length,doorOffset:along(Math.max(-drive.halfD+.75,0)),
    spawnOffset:along(drive.halfD),spawnHeadingOffset:drive.heading};
}

function world(entry,[x,z]) {
  const c=Math.cos(entry.rotY??0),s=Math.sin(entry.rotY??0),k=entry.scale??1;
  return [entry.pos[0]+k*(c*x+s*z),entry.pos[2]+k*(-s*x+c*z)];
}
export function isPropertyPlacement(regionId, placementId) {
  return regionId===VICE_KEY && lots.has(placementId);
}
// Pricing overrides are supported only on known, non-story addresses. A map
// edit cannot convert a cash-only tier to HEAT, or sell a reserved story deed.
export function validPropertyPricing(regionId, placementId, pricing) {
  if (pricing == null) return true;
  const lot = isPropertyPlacement(regionId,placementId) && lots.get(placementId);
  return !!lot && !lot[4] && typeof pricing==="object" && !Array.isArray(pricing) &&
    Object.keys(pricing).every(k=>k==="cashPrice" || k==="heatPrice") &&
    Number.isSafeInteger(pricing.cashPrice) && pricing.cashPrice>0 && pricing.cashPrice<=10000000 &&
    Number.isSafeInteger(pricing.heatPrice) && pricing.heatPrice>=0 && pricing.heatPrice<=100000 &&
    (lot[3]>0)===(pricing.heatPrice>0);
}
export function propertyPlacementIds(regionId) { return regionId===VICE_KEY ? [...lots.keys()] : []; }
export function propertyForPlacement(entry,regionId) {
  if (!entry || !isPropertyPlacement(regionId,entry.id)) return null;
  const [modelId,defaultName,defaultCash,defaultHeat,storyOnly=false] = lots.get(entry.id);
  if (!validPropertyPricing(regionId,entry.id,entry.propertyPricing)) return null;
  if (entry.deleted || entry.category!=="building" || entry.source!=="added" ||
      String(entry.assetType).replace(/^house:(?:detailed_)?/,"")!==modelId ||
      !String(entry.assetType).startsWith("house:") ||
      !Array.isArray(entry.pos) || entry.pos.length!==3 || !entry.pos.every(Number.isFinite) ||
      !Number.isFinite(entry.rotY??0) || !Number.isFinite(entry.scale??1) || (entry.scale??1)<=0 ||
      entry.interior?.enabled===false || (entry.interior?.type && entry.interior.type!==modelId)) return null;
  const {id:placementId}=entry, id=regionId+":"+placementId, garageId=placementId;
  const parking=driveway(modelId,entry);
  if(!parking)return null;
  const {capacity,...geometry}=parking;
  const [door]=deriveDoors([{id:placementId,presetKey:modelId,rotY:entry.rotY,scale:entry.scale,x:entry.pos[0],z:entry.pos[2],interior:entry.interior}]);
  if (!door || door.type!==modelId) return null;
  const name=defaultName, cashPrice=entry.propertyPricing?.cashPrice??defaultCash, heatPrice=entry.propertyPricing?.heatPrice??defaultHeat;
  const storageKind=homeStorageKind(modelId);
  const openableGarageDoor=hasOpenableGarageDoor(modelId);
  const label=name+(storageKind==="outdoor"?" · Outdoor parking":" · Garage");
  const garage={enabled:true,buyable:true,price:0,label,capacity,storageKind,hasOpenableGarageDoor:openableGarageDoor,allowedKinds:["car"],propertyId:id,...geometry};
  const [x,z]=world(entry,garage.doorOffset),[spawnX,spawnZ]=world(entry,garage.spawnOffset);
  const garagePoint={id:garageId,label,x,z,spawnX,spawnZ,spawnHeading:(entry.rotY??0)+garage.spawnHeadingOffset,
    radius:10,propertyId:id,garage};
  return {id,regionId,placementId,modelId,name,cashPrice,heatPrice,capacity,storageKind,hasOpenableGarageDoor:openableGarageDoor,garageId,garage,garagePoint,storyOnly,doorId:door.doorId,x:door.x,z:door.z};
}
export function listProperties(map,regionId=map?.regionId) {
  if (regionId!==VICE_KEY || map?.regionId!==regionId || !Array.isArray(map.objects)) return [];
  const entries=new Map(), duplicate=new Set();
  for (const entry of map.objects) {
    if (!isPropertyPlacement(regionId,entry?.id)) continue;
    if (entries.has(entry.id)) duplicate.add(entry.id);
    entries.set(entry.id,entry);
  }
  return [...lots.keys()].filter(k=>!duplicate.has(k)).map(k=>propertyForPlacement(entries.get(k),regionId)).filter(Boolean);
}
export function getProperty(map,regionId,id) {
  return listProperties(map,regionId).find(p=>p.id===id)??null;
}
