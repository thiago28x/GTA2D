import { listProperties, isPropertyPlacement } from "./property-catalog.js";
import { VEHICLE_SPECS } from "./vehicle-catalog.js";
import { vehicleRetailPrice } from "./economy-balance.js";
import { MOONLIGHT, MOONLIGHT_WING, MOONLIGHT_WING_UPGRADE } from "./moonlight.js";
import { AFTERHOURS_STREET_PARTS } from "./afterhours-street-parts.js";
import { AFTERHOURS_DECALS, NO_AFTERHOURS_DECAL } from "./afterhours-decals.js";

export const VEHICLE_KINDS = Object.freeze([
  "car",
  "bike",
  "truck",
  "boat",
  "helicopter",
  "seaplane",
]);

// v1 proves the road-car loop; water/air kinds remain editor-only until
// water/air acquisition and water/air-safe spawns are implemented.
export const V1_LIVE_VEHICLE_KINDS = Object.freeze(["car"]);
export const EDITOR_ONLY_VEHICLE_KINDS = Object.freeze(VEHICLE_KINDS.filter((kind) => !V1_LIVE_VEHICLE_KINDS.includes(kind)));

export const VEHICLE_KIND_LABELS = Object.freeze({
  car: "Cars",
  bike: "Bikes & Motorcycles (Editor Only)",
  truck: "Trucks & SUVs (Editor Only)",
  boat: "Boats & Watercraft (Editor Only)",
  helicopter: "Helicopters (Editor Only)",
  seaplane: "Seaplanes (Editor Only)",
});

export const DEFAULT_GARAGE_ALLOWED_KINDS = Object.freeze(["car"]);

export const ENCLOSED_GARAGE_DIMS = Object.freeze({
  single: Object.freeze({ w: 8.4, h: 3.8, d: 7.4, bays: 2, bayW: 3.2, bayH: 2.75 }),
  multiBay: Object.freeze({ w: 15.5, h: 4.4, d: 8.5, bays: 3, bayW: 3.7, bayH: 3.1 }),
  boatHangar: Object.freeze({ w: 10.5, h: 5.4, d: 13.0, bays: 1, bayW: 6.2, bayH: 4.2 }),
  helipadGarage: Object.freeze({ w: 12.0, h: 4.6, d: 11.0, bays: 2, bayW: 4.0, bayH: 3.1 }),
});

export const DEALERSHIP_INTERACT_RADIUS = 10;
export const GARAGE_INTERACT_RADIUS = 10;
export const GARAGE_STORE_VEHICLE_RADIUS = 12;

export function getVehicleKind(modelId) {
  const spec = VEHICLE_SPECS[modelId];
  if (!spec) return "car";
  const cat = String(spec.category || "").toLowerCase();
  const id = String(modelId || "").toLowerCase();
  if (spec.isHelicopter || cat.includes("heli") || id.includes("heli") || id.includes("chopper")) {
    return "helicopter";
  }
  if (spec.isSeaplane || cat.includes("plane") || cat.includes("air") || id.includes("seaplane") || id.includes("dodo")) {
    return "seaplane";
  }
  if (spec.isBoat || cat.includes("boat") || cat.includes("water") || id.includes("boat") || id.includes("jetski") || id.includes("yacht")) {
    return "boat";
  }
  if (spec.isBike || cat.includes("bike") || cat.includes("moto") || cat.includes("scooter") || id.includes("moto") || id.includes("vespa") || id.includes("bike")) {
    return "bike";
  }
  if (cat.includes("truck") || cat.includes("pickup") || cat.includes("suv") || cat.includes("van") || cat.includes("utility")) {
    return "truck";
  }
  return "car";
}

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

function clampNum(v, fallback, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function normalizeOffsetPair(raw, fallback) {
  if (!Array.isArray(raw) || raw.length !== 2) return [...fallback];
  const x = clampNum(raw[0], fallback[0], -80, 80);
  const z = clampNum(raw[1], fallback[1], -80, 80);
  return [round3(x), round3(z)];
}

export function normalizeGarageConfig(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  if (!Boolean(raw.enabled)) return null;

  const buyable = raw.buyable !== undefined ? Boolean(raw.buyable) : true;
  const price = buyable ? Math.floor(clampNum(raw.price, 2500, 0, 10_000_000)) : 0;
  const capacity = Math.floor(clampNum(raw.capacity, 4, 1, 20));

  let allowedKinds = Array.isArray(raw.allowedKinds)
    ? raw.allowedKinds.filter((k) => typeof k === "string" && VEHICLE_KINDS.includes(k))
    : [...DEFAULT_GARAGE_ALLOWED_KINDS];
  allowedKinds = Array.from(new Set(allowedKinds));
  if (allowedKinds.length === 0) allowedKinds = ["car"];

  const label = typeof raw.label === "string" && raw.label.trim()
    ? raw.label.trim().slice(0, 60)
    : "Garage";

  return {
    enabled: true,
    buyable,
    price,
    capacity,
    allowedKinds,
    label,
    doorOffset: normalizeOffsetPair(raw.doorOffset, [0, 6.5]),
    spawnOffset: normalizeOffsetPair(raw.spawnOffset, [0, 10.5]),
    spawnHeadingOffset: round3(clampNum(raw.spawnHeadingOffset, 0, -Math.PI * 2, Math.PI * 2)),
  };
}

export function normalizeDealershipConfig(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  if (!Boolean(raw.enabled)) return null;

  const label = typeof raw.label === "string" && raw.label.trim()
    ? raw.label.trim().slice(0, 60)
    : "Auto Sales";

  return {
    enabled: true,
    label,
    doorOffset: normalizeOffsetPair(raw.doorOffset, [0, 5.5]),
    spawnOffset: normalizeOffsetPair(raw.spawnOffset, [0, 9.5]),
    spawnHeadingOffset: round3(clampNum(raw.spawnHeadingOffset, 0, -Math.PI * 2, Math.PI * 2)),
  };
}

export function canGarageStoreKind(garageConfig, kind) {
  if (!garageConfig || !garageConfig.enabled) return false;
  const allowed = Array.isArray(garageConfig.allowedKinds) ? garageConfig.allowedKinds : DEFAULT_GARAGE_ALLOWED_KINDS;
  return allowed.includes(kind);
}

const EXCLUDED_GARAGE_PARK_CATEGORIES = new Set(["watercraft", "aircraft", "heavy", "bicycle"]);
const EXCLUDED_GARAGE_PARK_MODELS = new Set([
  "bicycle", "bmxBike", "tractor", "tank", "excavator", "forklift", "cityBus", "garbageTruck", "fireTruck",
]);

/** Road vehicles (cars, SUVs/pickups, motorcycles) that fit in a land garage bay. */
export function isLandGarageStorableModel(modelId) {
  const spec = Object.hasOwn(VEHICLE_SPECS, modelId) ? VEHICLE_SPECS[modelId] : null;
  if (!spec || spec.premiumOnly || spec.heatPrice > 0) return false;
  if (EXCLUDED_GARAGE_PARK_CATEGORIES.has(spec.category) || EXCLUDED_GARAGE_PARK_MODELS.has(modelId)) return false;
  const kind = getVehicleKind(modelId);
  return kind === "car" || kind === "truck" || kind === "bike";
}

export function canGarageStoreSavedVehicle(garageConfig, modelId, kind) {
  if (canGarageStoreKind(garageConfig, kind)) return true;
  return Boolean(garageConfig?.enabled && garageConfig?.allowedKinds?.includes("car") && isLandGarageStorableModel(modelId));
}

export function isV1LiveVehicleKind(kind) {
  return V1_LIVE_VEHICLE_KINDS.includes(kind);
}

export const DEALERSHIP_CATALOG = Object.freeze([
  Object.freeze({
    modelId: "redHatchback",
    name: VEHICLE_SPECS.redHatchback?.name || "Folkswagen Gulf",
    price: vehicleRetailPrice(VEHICLE_SPECS.redHatchback.price),
    defaultPaint: "#161922",
    kind: "car",
    description: "Reliable Vice Key hatchback. Easy to park and cheap to insure.",
  }),
  Object.freeze({
    modelId: "classicMuscle",
    name: VEHICLE_SPECS.classicMuscle?.name || "Camero SS",
    price: vehicleRetailPrice(VEHICLE_SPECS.classicMuscle.price),
    defaultPaint: "#e77036",
    kind: "car",
    description: "Classic V8 muscle coupe ready for Afterhours upgrades.",
  }),
  Object.freeze({
    modelId: "r34Skyline",
    name: VEHICLE_SPECS.r34Skyline?.name || "Skyline R34",
    price: vehicleRetailPrice(VEHICLE_SPECS.r34Skyline.price),
    defaultPaint: "#35a4ef",
    kind: "car",
    description: "AWD street tuner with crisp handling.",
  }),
].filter(entry=>Number.isSafeInteger(entry.price)&&entry.price>0));

export const DEALERSHIP_BY_MODEL = Object.freeze(
  Object.fromEntries(DEALERSHIP_CATALOG.map((c) => [c.modelId, c]))
);

// Wire existing Afterhours catalog options directly without duplicating their prices/labels.
const AFTERHOURS_LIVE_SPECS = [
  { slot: "engine", tier: "street", perf: Object.freeze({ accelMult: 1.12, maxSpeedMult: 1.08 }) },
  { slot: "brakes", tier: "street", perf: Object.freeze({ brakeMult: 1.2 }) },
  { slot: "turbo", tier: "street", perf: Object.freeze({ accelMult: 1.18, maxSpeedMult: 1.12 }) },
];

export const AFTERHOURS_LIVE_UPGRADES = Object.freeze(
  [...AFTERHOURS_LIVE_SPECS.map(({ slot, tier, perf }) => {
    const [, label, price, description] = AFTERHOURS_STREET_PARTS[slot];
    return Object.freeze({
      id: `${slot}:${tier}`,
      slot,
      tier,
      label,
      price,
      description,
      perf,
    });
  }),
  ...AFTERHOURS_DECALS.filter(({premium}) => !premium).map(item=>Object.freeze({
    id:`decal:${item.id}`,slot:"decal",tier:item.id,label:item.label,price:0,
    description:item.description,sprite:item.id,
  })),
  Object.freeze({id:MOONLIGHT_WING_UPGRADE,slot:"wing",tier:MOONLIGHT_WING[0],label:MOONLIGHT_WING[1],
    price:MOONLIGHT_WING[2],description:MOONLIGHT_WING[3],modelId:MOONLIGHT.id}),
  Object.freeze({id:"wing:stock",slot:"wing",tier:"stock",label:"Factory aero",
    price:0,description:"Leave the original rear deck.",modelId:MOONLIGHT.id}),
  Object.freeze({id:"decal:stock",slot:"decal",tier:"stock",label:NO_AFTERHOURS_DECAL.label,price:0,
    description:NO_AFTERHOURS_DECAL.desc}),
  ]
);

export const AFTERHOURS_UPGRADE_BY_ID = Object.freeze(
  Object.fromEntries(AFTERHOURS_LIVE_UPGRADES.map((u) => [u.id, u]))
);

function localOffsetToWorld(obj, [lx, lz]) {
  const [ox, , oz] = Array.isArray(obj.pos) ? obj.pos : [0, 0, 0];
  const rotY = Number(obj.rotY) || 0;
  const scale = Number.isFinite(Number(obj.scale)) && Number(obj.scale) > 0 ? Number(obj.scale) : 1;
  const sx = lx * scale;
  const sz = lz * scale;
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  return {
    x: ox + sx * cos + sz * sin,
    z: oz - sx * sin + sz * cos,
  };
}

export function extractCustomsFromMap(map) {
  return (map?.objects || []).filter(o=>!o.deleted && o.assetType==="house:afterhoursCustoms").map(o=>{
    const {x,z}=localOffsetToWorld(o,[0,6]);
    return {id:o.id,x,z,label:"Afterhours Customs",radius:GARAGE_INTERACT_RADIUS};
  });
}

export function extractGaragesFromMap(map, { includeProperties = true } = {}) {
  // A residential driveway is an owner-only garage. Never expose an older
  // manual garage record on the same placement as a second route to access.
  const garages = [];
  const objects = Array.isArray(map?.objects) ? map.objects : [];
  for (const obj of objects) {
    if (!obj || obj.deleted || !obj.garage?.enabled || isPropertyPlacement(map.regionId, obj.id)) continue;
    const cfg = normalizeGarageConfig(obj.garage);
    if (!cfg) continue;
    const door = localOffsetToWorld(obj, cfg.doorOffset);
    const spawn = localOffsetToWorld(obj, cfg.spawnOffset);
    const rotY = Number(obj.rotY) || 0;
    garages.push({
      id: obj.id,
      label: cfg.label || obj.name || "Garage",
      x: door.x,
      z: door.z,
      radius: GARAGE_INTERACT_RADIUS,
      spawnX: spawn.x,
      spawnZ: spawn.z,
      spawnHeading: rotY + cfg.spawnHeadingOffset,
      garage: cfg,
    });
  }
  if (includeProperties) {
    for (const p of listProperties(map)) garages.push(p.garagePoint);
  }
  return garages;
}

export function extractDealershipsFromMap(map) {
  const dealerships = [];
  const objects = Array.isArray(map?.objects) ? map.objects : [];
  for (const obj of objects) {
    if (!obj || obj.deleted || !obj.dealership?.enabled) continue;
    const cfg = normalizeDealershipConfig(obj.dealership);
    if (!cfg) continue;
    const door = localOffsetToWorld(obj, cfg.doorOffset);
    const spawn = localOffsetToWorld(obj, cfg.spawnOffset);
    const rotY = Number(obj.rotY) || 0;
    dealerships.push({
      id: obj.id,
      label: cfg.label || obj.name || "Auto Sales",
      x: door.x,
      z: door.z,
      radius: DEALERSHIP_INTERACT_RADIUS,
      spawnX: spawn.x,
      spawnZ: spawn.z,
      spawnHeading: rotY + cfg.spawnHeadingOffset,
      dealership: cfg,
    });
  }
  return dealerships;
}
