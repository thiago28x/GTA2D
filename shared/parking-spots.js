/**
 * Pure-JS Parking Spot Schema, Categories, Presets & Vehicle Picker.
 * Shared by island-map-schema, island-layout, vice-key-locations, vehicle-registry,
 * and map-editor.html (zero Three.js / DOM dependencies).
 */

import { VEHICLE_IDS, VEHICLE_SPECS, isPremiumVehicle } from "./vehicle-catalog.js";
import { STORY_REGION, STORY_TAXI_DEPOT_ID } from "./story-anchors.js";
import { PRESETS } from "../buildings3d/recipes.js";

export const SPECIAL_PARKING_SPAWN_CHANCE = 0.8;
export const GENERIC_PARKING_SPAWN_CHANCE = 0.35;
export const SPECIAL_PARKING_RESPAWN_DELAY = 60;
export const MAX_PARKING_SPOTS_PER_OBJECT = 32;

const BEATER_IDS = new Set(["unoMille", "golQuadrado", "corsaWind", "brasilia", "chevette", "monza", "palio", "logan"]);

// Identifies the mission pickup site. All depots use normal parking rules.
export function isStoryTaxiDepot(map, entry) {
  return map?.regionId === STORY_REGION && entry?.id === STORY_TAXI_DEPOT_ID &&
    !entry.deleted && entry.assetType === "house:taxiDepot";
}

const round3 = (n) => Math.round(n * 1000) / 1000;
const clampNum = (v, fallback, min, max) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
};

/**
 * Canonical parking spot vehicle categories.
 * "service" categories are deliberate special spawns (police, ambulance, fire, taxi, etc.).
 * "general" categories match vehicle classes / ambient pools for houses, shops, and lots.
 */
export const PARKING_CATEGORIES = Object.freeze([
  // --- Service & special utility ---
  Object.freeze({ id: "police", label: "Police", group: "service", color: "#3b82f6", sizeHint: [2.3, 4.9], match: (s) => s.pools?.includes("police") }),
  Object.freeze({ id: "medical", label: "Ambulance / Medical", group: "service", color: "#ef4444", sizeHint: [2.4, 5.4], match: (s) => s.pools?.includes("medical") }),
  Object.freeze({ id: "fire", label: "Fire Truck", group: "service", color: "#f97316", sizeHint: [2.6, 6.2], match: (s) => s.pools?.includes("fire") }),
  Object.freeze({ id: "lifeguard", label: "Lifeguard", group: "service", color: "#fb7185", sizeHint: [2.3, 4.9], match: (s) => s.id === "lifeguardTruck" }),
  Object.freeze({ id: "taxi", label: "Taxi", group: "service", color: "#facc15", sizeHint: [2.2, 4.7], match: (s) => s.id === "yellowTaxiCab" || s.pools?.includes("taxi") }),
  Object.freeze({ id: "iceCream", label: "Ice Cream Truck", group: "service", color: "#f472b6", sizeHint: [2.4, 5.3], match: (s) => s.id === "iceCreamTruck" || s.pools?.includes("iceCream") }),
  Object.freeze({ id: "foodTruck", label: "Food Trucks", group: "service", color: "#fb923c", sizeHint: [2.5, 5.6], match: (s) => s.id.startsWith("foodTruck") }),
  Object.freeze({ id: "tow", label: "Tow / Repo Trucks", group: "service", color: "#a3e635", sizeHint: [2.4, 5.6], match: (s) => s.id === "towTruck" || s.id === "repoTruck" || s.pools?.includes("repo") }),
  Object.freeze({ id: "transit", label: "City Bus", group: "service", color: "#38bdf8", sizeHint: [2.6, 6.8], match: (s) => s.id === "cityBus" }),
  Object.freeze({ id: "garbage", label: "Garbage Truck", group: "service", color: "#4ade80", sizeHint: [2.5, 6.0], match: (s) => s.id === "garbageTruck" }),
  Object.freeze({ id: "construction", label: "Construction", group: "service", color: "#eab308", sizeHint: [2.5, 5.8], match: (s) => ["dumpTruck", "cementMixer", "excavator", "forklift"].includes(s.id) }),
  Object.freeze({ id: "farm", label: "Farm", group: "service", color: "#84cc16", sizeHint: [2.3, 4.6], match: (s) => s.id === "tractor" }),
  Object.freeze({ id: "special", label: "Special / Icon", group: "service", color: "#c084fc", sizeHint: [2.3, 4.9], match: (s) => s.pools?.includes("special") }),

  // --- General / ambient classes ---
  Object.freeze({ id: "residential", label: "Residential Mix", group: "general", color: "#2dd4bf", sizeHint: [2.2, 4.6], match: (s) => s.pools?.includes("residential") }),
  Object.freeze({ id: "commercial", label: "Commercial Mix", group: "general", color: "#60a5fa", sizeHint: [2.2, 4.7], match: (s) => s.pools?.includes("commercial") }),
  Object.freeze({ id: "economy", label: "Economy", group: "general", color: "#94a3b8", sizeHint: [2.1, 4.2], match: (s) => s.category === "economy" }),
  Object.freeze({ id: "beater", label: "Beaters", group: "general", color: "#d6ab75", sizeHint: [2.1, 4.2], match: (s) => BEATER_IDS.has(s.id) }),
  Object.freeze({ id: "sedan", label: "Sedans", group: "general", color: "#cbd5e1", sizeHint: [2.2, 4.6], match: (s) => s.category === "sedan" }),
  Object.freeze({ id: "utility", label: "SUV / Van / Utility", group: "general", color: "#34d399", sizeHint: [2.3, 5.1], match: (s) => s.category === "utility" }),
  Object.freeze({ id: "offroad", label: "Offroad", group: "general", color: "#d97706", sizeHint: [2.2, 4.6], match: (s) => s.category === "offroad" }),
  Object.freeze({ id: "sports", label: "Sports / Muscle", group: "general", color: "#f43f5e", sizeHint: [2.2, 4.6], match: (s) => s.category === "sports" }),
  Object.freeze({ id: "classic", label: "Classic", group: "general", color: "#a78bfa", sizeHint: [2.2, 4.7], match: (s) => s.category === "classic" }),
  Object.freeze({ id: "exotic", label: "Exotic", group: "general", color: "#fb7185", sizeHint: [2.2, 4.7], match: (s) => s.category === "exotic" }),
  Object.freeze({ id: "hypercar", label: "Hypercar", group: "general", color: "#e879f9", sizeHint: [2.2, 4.7], match: (s) => s.category === "hypercar" }),
  Object.freeze({ id: "luxury", label: "Luxury", group: "general", color: "#e2e8f0", sizeHint: [2.3, 5.4], match: (s) => s.category === "luxury" }),
  Object.freeze({ id: "heavy", label: "Heavy Trucks", group: "general", color: "#f59e0b", sizeHint: [2.5, 6.0], match: (s) => s.category === "heavy" }),
  Object.freeze({ id: "motorcycle", label: "Motorcycles", group: "general", color: "#22d3ee", sizeHint: [1.1, 2.3], match: (s) => s.category === "motorcycle" }),
  Object.freeze({ id: "bicycle", label: "Bicycles", group: "general", color: "#6ee7b7", sizeHint: [0.9, 1.9], match: (s) => s.category === "bicycle" }),
  Object.freeze({ id: "watercraft", label: "Watercraft", group: "general", color: "#0ea5e9", sizeHint: [2.4, 5.5], match: (s) => s.category === "watercraft" && s.pools?.includes("water") }),
  Object.freeze({ id: "seaplane", label: "Seaplanes", group: "water", color: "#818cf8", sizeHint: [7.5, 7], match: isSeaplaneParkingModel }),
  Object.freeze({ id: "aircraft", label: "Aircraft", group: "general", color: "#818cf8", sizeHint: [3.2, 6.0], match: (s) => s.category === "aircraft" }),
  Object.freeze({ id: "any", label: "Any Land Vehicle", group: "general", color: "#9ca3af", sizeHint: [2.2, 4.7], match: (s) => s.pools?.includes("all") }),
]);

export const PARKING_CATEGORY_BY_ID = Object.freeze(
  Object.fromEntries(PARKING_CATEGORIES.map((c) => [c.id, c]))
);

export const PARKING_CATEGORY_IDS = Object.freeze(PARKING_CATEGORIES.map((c) => c.id));

export const PIER_PARKING_CATEGORY_IDS = Object.freeze(["watercraft", "seaplane"]);

export function isSeaplaneParkingModel(spec) {
  return spec?.category === "aircraft" && (spec.flight === "water" || spec.flight === "amphibian");
}

export function isPierParkingModel(id) {
  const spec = VEHICLE_SPECS[id];
  return !isPremiumVehicle(id) && (spec?.category === "watercraft" || isSeaplaneParkingModel(spec));
}

export function isPierParkingTarget(entry) {
  return entry?.category === "pier" || entry?.assetType?.startsWith("pier:") ||
    entry?.assetType === "house:ferris_pier";
}

export function pierParkingSpot(spot) {
  return {
    ...spot,
    allowedCategories: (spot.allowedCategories || []).filter(id => PIER_PARKING_CATEGORY_IDS.includes(id)),
    allowedModels: (spot.allowedModels || []).filter(isPierParkingModel),
  };
}

export const PIER_PARKING_PRESETS = Object.freeze([
  { id: "pierBoat", label: "Boat Berth", allowedCategories: ["watercraft"], allowedModels: [], spawnChance: 0.5, respawnDelay: 0 },
  { id: "pierSeaplane", label: "Seaplane Berth", allowedCategories: ["seaplane"], allowedModels: [], spawnChance: 0.5, respawnDelay: 20 },
]);

/** Quick presets for adding common spots in map-editor.html. */
export const PARKING_SPOT_PRESETS = Object.freeze([
  Object.freeze({
    id: "police",
    label: "Police Bay",
    allowedCategories: Object.freeze(["police"]),
    allowedModels: Object.freeze([]),
    spawnChance: SPECIAL_PARKING_SPAWN_CHANCE,
    respawnDelay: SPECIAL_PARKING_RESPAWN_DELAY,
  }),
  Object.freeze({
    id: "medical",
    label: "Ambulance Bay",
    allowedCategories: Object.freeze(["medical"]),
    allowedModels: Object.freeze([]),
    spawnChance: SPECIAL_PARKING_SPAWN_CHANCE,
    respawnDelay: SPECIAL_PARKING_RESPAWN_DELAY,
  }),
  Object.freeze({
    id: "fire",
    label: "Fire Bay",
    allowedCategories: Object.freeze(["fire"]),
    allowedModels: Object.freeze([]),
    spawnChance: SPECIAL_PARKING_SPAWN_CHANCE,
    respawnDelay: SPECIAL_PARKING_RESPAWN_DELAY,
  }),
  Object.freeze({
    id: "taxi",
    label: "Taxi Stall",
    allowedCategories: Object.freeze(["taxi"]),
    allowedModels: Object.freeze([]),
    spawnChance: SPECIAL_PARKING_SPAWN_CHANCE,
    respawnDelay: SPECIAL_PARKING_RESPAWN_DELAY,
  }),
  Object.freeze({
    id: "iceCream",
    label: "Ice Cream Bay",
    allowedCategories: Object.freeze([]),
    allowedModels: Object.freeze(["iceCreamTruck"]),
    spawnChance: SPECIAL_PARKING_SPAWN_CHANCE,
    respawnDelay: SPECIAL_PARKING_RESPAWN_DELAY,
  }),
  Object.freeze({
    id: "foodTruck",
    label: "Food Truck Bay",
    allowedCategories: Object.freeze(["foodTruck"]),
    allowedModels: Object.freeze([]),
    spawnChance: SPECIAL_PARKING_SPAWN_CHANCE,
    respawnDelay: SPECIAL_PARKING_RESPAWN_DELAY,
  }),
  Object.freeze({
    id: "tow",
    label: "Tow / Impound Bay",
    allowedCategories: Object.freeze(["tow"]),
    allowedModels: Object.freeze([]),
    spawnChance: SPECIAL_PARKING_SPAWN_CHANCE,
    respawnDelay: SPECIAL_PARKING_RESPAWN_DELAY,
  }),
  Object.freeze({
    id: "shop",
    label: "Shop Stall (35%)",
    allowedCategories: Object.freeze(["commercial"]),
    allowedModels: Object.freeze([]),
    spawnChance: GENERIC_PARKING_SPAWN_CHANCE,
    respawnDelay: 0,
  }),
  Object.freeze({
    id: "driveway",
    label: "House Driveway (35%)",
    allowedCategories: Object.freeze(["residential"]),
    allowedModels: Object.freeze([]),
    spawnChance: GENERIC_PARKING_SPAWN_CHANCE,
    respawnDelay: 0,
  }),
]);

export function normalizeParkingSpot(raw, index = 0) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const id =
    typeof raw.id === "string" && raw.id.trim()
      ? raw.id.trim().slice(0, 64)
      : `spot-${index + 1}`;
  const off = Array.isArray(raw.offset) && raw.offset.length >= 2 ? raw.offset : [0, 6];
  const offset = [
    round3(clampNum(off[0], 0, -80, 80)),
    round3(clampNum(off[1], 6, -80, 80)),
  ];
  const headingOffset = round3(clampNum(raw.headingOffset, 0, -Math.PI * 2, Math.PI * 2));
  const label =
    typeof raw.label === "string" && raw.label.trim()
      ? raw.label.trim().slice(0, 60)
      : "";
  const allowedCategories = Array.isArray(raw.allowedCategories)
    ? [...new Set(raw.allowedCategories.filter((c) => typeof c === "string" && Object.hasOwn(PARKING_CATEGORY_BY_ID, c)))]
    : [];
  const allowedModels = Array.isArray(raw.allowedModels)
    ? [...new Set(raw.allowedModels.filter((m) => typeof m === "string" && Object.hasOwn(VEHICLE_SPECS, m) && !isPremiumVehicle(m)))]
    : [];
  const spawnChance = round3(clampNum(raw.spawnChance, GENERIC_PARKING_SPAWN_CHANCE, 0, 1));
  const respawnDelay = Math.round(clampNum(raw.respawnDelay, 0, 0, 600));

  return {
    id,
    offset,
    headingOffset,
    ...(label ? { label } : {}),
    allowedCategories,
    allowedModels,
    spawnChance,
    respawnDelay,
  };
}

/**
 * Returns:
 * - `null` when omitted/null (meaning: inherit recipe defaultParkingSpots if any)
 * - `[]` when explicitly empty array (meaning: author intentionally cleared all spots)
 * - normalized array otherwise
 */
export function normalizeParkingSpots(raw) {
  if (raw === undefined || raw === null) return null;
  if (!Array.isArray(raw)) return null;
  const out = [];
  const usedIds = new Set();
  for (let i = 0; i < Math.min(raw.length, MAX_PARKING_SPOTS_PER_OBJECT); i++) {
    const spot = normalizeParkingSpot(raw[i], i);
    if (!spot) continue;
    let sid = spot.id;
    let n = 2;
    while (usedIds.has(sid)) {
      sid = `${spot.id}-${n++}`.slice(0, 64);
    }
    spot.id = sid;
    usedIds.add(sid);
    out.push(spot);
  }
  return out;
}

export function validateParkingSpots(raw) {
  const errors = [];
  if (raw === undefined || raw === null) return errors;
  if (!Array.isArray(raw)) {
    errors.push("parkingSpots must be an array.");
    return errors;
  }
  if (raw.length > MAX_PARKING_SPOTS_PER_OBJECT) {
    errors.push(`parkingSpots cannot exceed ${MAX_PARKING_SPOTS_PER_OBJECT} spots per object.`);
  }
  for (let i = 0; i < raw.length; i++) {
    const s = raw[i];
    if (!s || typeof s !== "object" || Array.isArray(s)) {
      errors.push(`parkingSpots[${i}] must be an object.`);
      continue;
    }
    if (!Array.isArray(s.offset) || s.offset.length < 2 || !Number.isFinite(Number(s.offset[0])) || !Number.isFinite(Number(s.offset[1]))) {
      errors.push(`parkingSpots[${i}].offset must be [x, z] finite numbers.`);
    }
    if (s.headingOffset !== undefined && !Number.isFinite(Number(s.headingOffset))) {
      errors.push(`parkingSpots[${i}].headingOffset must be a finite number.`);
    }
    if (s.allowedCategories !== undefined && !Array.isArray(s.allowedCategories)) {
      errors.push(`parkingSpots[${i}].allowedCategories must be an array.`);
    }
    if (s.allowedModels !== undefined && !Array.isArray(s.allowedModels)) {
      errors.push(`parkingSpots[${i}].allowedModels must be an array.`);
    }
  }
  return errors;
}

/**
 * Converts a building-local parking spot into world pose { x, z, heading }.
 * Matches Three.js Y-rotation and vehicle-ownership.js localOffsetToWorld.
 */
export function localOffsetToWorldSpot(obj, spot) {
  const [ox, , oz] = Array.isArray(obj?.pos) ? obj.pos : [0, 0, 0];
  const rotY = Number(obj?.rotY) || 0;
  const scale = Number.isFinite(Number(obj?.scale)) && Number(obj.scale) > 0 ? Number(obj.scale) : 1;
  const [lx, lz] = Array.isArray(spot?.offset) ? spot.offset : [0, 0];
  const sx = lx * scale;
  const sz = lz * scale;
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  return {
    x: ox + sx * cos + sz * sin,
    z: oz - sx * sin + sz * cos,
    heading: rotY + (Number(spot?.headingOffset) || 0),
  };
}

/** Returns the color & approximate bay size [width, length] for editor preview. */
export function parkingSpotStyle(spot) {
  const catId = spot?.allowedCategories?.[0];
  if (catId && PARKING_CATEGORY_BY_ID[catId]) {
    const cat = PARKING_CATEGORY_BY_ID[catId];
    return { color: cat.color, width: cat.sizeHint[0], length: cat.sizeHint[1] };
  }
  const modelId = spot?.allowedModels?.[0];
  if (modelId && VEHICLE_SPECS[modelId]) {
    const spec = VEHICLE_SPECS[modelId];
    const r = spec.radius || 1.44;
    if (spec.id === "iceCreamTruck") return { color: "#f472b6", width: 2.4, length: 5.3 };
    return { color: "#f59e0b", width: Math.max(1.0, r * 1.45), length: Math.max(2.0, r * 3.1) };
  }
  return { color: "#94a3b8", width: 2.2, length: 4.7 };
}

/** Returns deduplicated allowed vehicle IDs for a parking spot (categories ∪ models). */
export function getAllowedVehicleIdsForSpot(spot) {
  const cats = Array.isArray(spot?.allowedCategories) ? spot.allowedCategories : [];
  const models = Array.isArray(spot?.allowedModels) ? spot.allowedModels : [];
  const out = new Set();

  for (const m of models) {
    if (Object.hasOwn(VEHICLE_SPECS, m) && !isPremiumVehicle(m)) out.add(m);
  }
  for (const catId of cats) {
    const cat = PARKING_CATEGORY_BY_ID[catId];
    if (!cat) continue;
    for (const id of VEHICLE_IDS) {
      if (!isPremiumVehicle(id) && cat.match(VEHICLE_SPECS[id])) out.add(id);
    }
  }
  return Array.from(out);
}

/**
 * Picks a weighted vehicle matching a parking spot's allowedCategories ∪ allowedModels.
 * Deliberate parking spot spawns intentionally ignore painted district zoning.
 */
export function pickVehicleForParkingSpot(rng = Math.random, spot) {
  const random = typeof rng === "function" ? rng : Math.random;
  const ids = getAllowedVehicleIdsForSpot(spot);
  if (ids.length === 0) return null;

  const candidates = [];
  let totalWeight = 0;
  for (const id of ids) {
    const spec = VEHICLE_SPECS[id];
    const w = Math.max(0.01, Number(spec.rarityWeight) || 1);
    candidates.push({ spec, weight: w });
    totalWeight += w;
  }

  let roll = random() * totalWeight;
  let chosen = candidates[candidates.length - 1].spec;
  for (const c of candidates) {
    roll -= c.weight;
    if (roll <= 0) {
      chosen = c.spec;
      break;
    }
  }

  const palettes = chosen.palettes && chosen.palettes.length > 0 ? chosen.palettes : [null];
  const colorHex =
    palettes.length === 1 || random() < 0.55
      ? palettes[0]
      : palettes[Math.floor(random() * palettes.length) % palettes.length];

  return { modelId: chosen.id, colorHex, spec: chosen };
}

/** Resolves the base preset recipe for a `house:*` map object (if any). */
export function getPresetRecipeForAssetType(assetType) {
  if (typeof assetType !== "string" || !assetType.startsWith("house:")) return null;
  const key = assetType.slice("house:".length).replace(/^detailed_/, "");
  return PRESETS[key] || null;
}

/** Returns a deep-cloned copy of a building's recipe defaultParkingSpots, or null. */
export function getDefaultParkingSpotsForAssetType(assetType) {
  const recipe = getPresetRecipeForAssetType(assetType);
  if (!Array.isArray(recipe?.defaultParkingSpots) || recipe.defaultParkingSpots.length === 0) {
    return null;
  }
  return normalizeParkingSpots(recipe.defaultParkingSpots);
}

/**
 * Effective parking spots for a map object:
 * - Explicit `entry.parkingSpots` array (including `[]`) always wins.
 * - Otherwise inherits `recipe.defaultParkingSpots` if defined.
 */
export function getEffectiveParkingSpots(entry) {
  if (!entry || entry.deleted) return [];
  if (Array.isArray(entry.parkingSpots)) return entry.parkingSpots;
  const defaults = getDefaultParkingSpotsForAssetType(entry.assetType);
  return defaults || [];
}
