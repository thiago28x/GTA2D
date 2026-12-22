import { ZONE_TYPES, zoneAt } from "./island-zones.js";
import { trafficOverride } from "./vehicle-traffic-overrides.js";

const budgetShops = "commercial-budget";
const highEnd = "commercial-premium";
const affordable = "housing-budget";
const middleClass = "housing-middle";
const rich = "housing-rich";
const industrial = "industry";
const farm = "farm";
const ALL = ZONE_TYPES.map(zone => zone.id);
const TOWN = [budgetShops, highEnd, affordable, rich];
const PREMIUM = [highEnd, rich];
const TOWN_AND_FARM = [...TOWN, farm];
const BUDGET_COMMUTERS = [budgetShops, affordable, industrial];
const WORK = [budgetShops, industrial];
const RURAL = [budgetShops, affordable, industrial, farm];
const ROAD_POOLS = ["traffic", "residential", "commercial", "roadside"];
const PREMIUM_CATEGORIES = new Set(["sports", "exotic", "hypercar", "luxury"]);

const overrides = {
  silverLuxurySedan: PREMIUM,
  yellowTaxiCab: [...TOWN, industrial], // A service car, not local household stock.
  opalaDiplomata: BUDGET_COMMUTERS,
  sportBike: PREMIUM,
  tractor: [farm],
  forklift: [industrial],
  excavator: [industrial],
  cementMixer: [industrial],
  dumpTruck: [industrial],
  semiTruck: WORK,
  towTruck: WORK,
  repoTruck: WORK,
  garbageTruck: [budgetShops, affordable, industrial],
  cityBus: [budgetShops, highEnd, affordable, industrial],
  pickupTruck: ALL,
  saveiro: RURAL,
  fiorino: RURAL,
  kombi: RURAL,
  cargoVan: [budgetShops, highEnd, industrial, farm],
  dirtBike: RURAL,
  quadBike: [affordable, farm],
  sandBuggy: [affordable, rich, farm],
  golfCart: [highEnd, rich],
  foodTruckBurger: [budgetShops, affordable, industrial],
  foodTruckTaco: [budgetShops, affordable, industrial],
  foodTruckSushi: [budgetShops, highEnd, rich],
};

/** The zone rules qualify existing ambient pavement pools, not special spawns. */
export function canVehicleSpawnInZone(spec, zoneId) {
  if (!zoneId) return true; // Unpainted streets keep their original vehicle mix.
  // Keep existing non-upscale residential traffic when housing palettes split.
  if (zoneId === middleClass) zoneId = affordable;
  if (!spec?.pools?.some(pool => ROAD_POOLS.includes(pool))
      && !trafficOverride(spec?.id)?.traffic) return false;
  if (spec.category === "emergency") return ALL.includes(zoneId);
  if (PREMIUM_CATEGORIES.has(spec.category)) return PREMIUM.includes(zoneId);
  return (Object.hasOwn(overrides, spec.id) ? overrides[spec.id] :
    spec.category === "offroad" ? TOWN_AND_FARM :
    spec.category === "economy" || spec.category === "sedan" ? BUDGET_COMMUTERS :
    TOWN).includes(zoneId);
}

export function vehicleSpawnZoneAt(zones, x, z) {
  if (!zones) return null;
  const id = zoneAt(zones, x, z);
  // Old maps already mark some working yards with a protected industrial mask.
  // Use its traffic profile without converting or removing the protection.
  return id === "industrial" ? industrial : ALL.includes(id) ? id : null;
}

export function vehicleDistricts(spec) {
  return ZONE_TYPES.filter(zone => canVehicleSpawnInZone(spec, zone.id));
}

export function vehicleZoneWeight(spec, zoneId) {
  if (!canVehicleSpawnInZone(spec, zoneId)) return 0;
  if (zoneId === industrial && ["heavy", "utility"].includes(spec.category)) return 2.5;
  if (zoneId === farm) return spec.id === "tractor" ? 5 : 1;
  return 1;
}
