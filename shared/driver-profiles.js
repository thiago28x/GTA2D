/**
 * Who drives what: simple driver-kind rules so the person you carjack
 * fits the vehicle. Most cars accept anyone (null pool); the fun cases
 * are pink cars (girls only), work trucks (worker guys), food trucks
 * (kitchen crew), and a few category vibes.
 *
 * Preset ids mirror npcs3d/presets.js civilian bodies:
 * woman/glam = female, regular/heavy = male (beach_aunt is heavy+female).
 */

export const FEMALE_PRESETS = [
  "lucia_casual", "resort_sunhat", "diner_waitress", "jogger_woman",
  "grandma_hat", "artist_bob", "barista_girl", "night_clubber",
  "yoga_maya", "sailor_girl", "coral_breeze", "beach_aunt",
];
export const GLAM_PRESETS = [
  "musa_dia", "garota_cidade", "diva_noite", "neon_club", "modelo_fashion",
  "shorts_casa", "bikini_coral", "bikini_turquesa", "bikini_vermelho", "bikini_lilas",
];
export const MALE_PRESETS = [
  "jason_coastal", "heavy_tourist", "beach_surfer", "marina_fisher",
  "downtown_exec", "skater_kid", "afro_groove", "biker_heavy",
  "mechanic_bob", "lifeguard_ray", "tropical_dad", "dock_worker",
  "golfer_pro", "postman_al", "chef_heavy", "retro_rocker",
  "trailer_jim", "pawn_clerk", "hiker_sam", "swimmer_max",
];

const WORKER = ["mechanic_bob", "dock_worker", "marina_fisher", "trailer_jim", "biker_heavy", "pawn_clerk"];
const BEACH = ["beach_surfer", "lifeguard_ray", "sailor_girl", "coral_breeze", "swimmer_max", "jason_coastal", "lucia_casual"];
const GIRLS = [...FEMALE_PRESETS, ...GLAM_PRESETS];
// Glam-heavy mix for pink cars: glam listed twice = double weight.
const PINK_DRIVERS = [...GLAM_PRESETS, ...GLAM_PRESETS, ...FEMALE_PRESETS.filter((id) => id !== "grandma_hat" && id !== "beach_aunt")];

/** Models that are pink even with no alt color applied. */
const PINK_MODELS = new Set(["homerPinkSedan", "wakeComplaint", "pityCruiser"]);

export function isPinkColor(hex) {
  if (typeof hex !== "string") return false;
  const m = hex.match(/^#([0-9a-f]{6})$/i);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return r > 170 && r > g + 45 && b > g + 15;
}

const BY_ID = {
  garbageTruck: WORKER, dumpTruck: WORKER, cementMixer: WORKER,
  towTruck: WORKER, repoTruck: WORKER, excavator: WORKER,
  forklift: WORKER, tractor: WORKER, semiTruck: WORKER,
  fireTruck: MALE_PRESETS, ambulance: MALE_PRESETS, swatVan: MALE_PRESETS,
  lifeguardTruck: ["lifeguard_ray"],
  tank: ["police_officer", "police_sgt"],
  monsterTruck: ["biker_heavy", "trailer_jim", "mechanic_bob"],
  iceCreamTruck: ["barista_girl", "diner_waitress", ...GLAM_PRESETS],
  foodTruckBurger: ["chef_heavy", "diner_waitress", "barista_girl"],
  foodTruckTaco: ["chef_heavy", "diner_waitress", "barista_girl"],
  foodTruckSushi: ["chef_heavy", "diner_waitress", "barista_girl"],
  yellowTaxiCab: ["tropical_dad", "trailer_jim", "afro_groove", "pawn_clerk", "marina_fisher"],
  cityBus: ["postman_al", "tropical_dad", "beach_aunt", "pawn_clerk"],
  conchTrain: ["postman_al", "tropical_dad", "beach_aunt", "grandma_hat"],
  limousine: ["downtown_exec", "golfer_pro", "diva_noite", "modelo_fashion"],
  hippieBus: ["artist_bob", "yoga_maya", "retro_rocker", "afro_groove"],
  mysteryMachine: ["artist_bob", "skater_kid", "retro_rocker", "yoga_maya"],
  golfCart: ["golfer_pro", "grandma_hat", "resort_sunhat", "beach_aunt"],
  harleyCruiser: ["biker_heavy", "retro_rocker", "trailer_jim"],
  sportBike: ["skater_kid", "afro_groove", "neon_club", "jason_coastal"],
  dirtBike: ["hiker_sam", "skater_kid", "beach_surfer"],
  scooter: GIRLS,
  bicycle: ["jogger_woman", "yoga_maya", "skater_kid", "barista_girl"],
  bmxBike: ["skater_kid", "afro_groove", "hiker_sam"],
  airboat: ["marina_fisher", "trailer_jim", "dock_worker"],
  jetSki: [...BEACH, ...GLAM_PRESETS],
  wakeComplaint: PINK_DRIVERS,
  speedboat: [...GLAM_PRESETS, "downtown_exec", "beach_surfer", "afro_groove"],
  sailboat: ["sailor_girl", "resort_sunhat", "golfer_pro", "downtown_exec", "beach_aunt"],
};

const BY_CATEGORY = {
  heavy: WORKER,
  emergency: MALE_PRESETS,
  exotic: [...GLAM_PRESETS, "downtown_exec", "night_clubber"],
  hypercar: [...GLAM_PRESETS, "downtown_exec"],
  sports: [...GLAM_PRESETS, "downtown_exec", "afro_groove", "night_clubber", "jason_coastal"],
  classic: ["retro_rocker", "afro_groove", "trailer_jim", "biker_heavy", "pawn_clerk"],
  offroad: ["hiker_sam", "lifeguard_ray", "beach_surfer", "sailor_girl", "trailer_jim"],
  luxury: ["downtown_exec", "golfer_pro", "diva_noite", "modelo_fashion"],
};

/**
 * Allowed driver presets for a vehicle, or null for "anyone".
 * Accepts the world-vehicle shape ({ carId, spec, colorHex }) or a
 * plain { id, category, colorHex }.
 */
export function driverPoolForVehicle(vehicle) {
  if (!vehicle) return null;
  const id = vehicle.carId ?? vehicle.spec?.id ?? vehicle.modelId ?? vehicle.id;
  const category = vehicle.spec?.category ?? vehicle.category;
  // Pink wins over everything: girls only.
  if (PINK_MODELS.has(id) || isPinkColor(vehicle.colorHex)) return PINK_DRIVERS;
  if (BY_ID[id]) return BY_ID[id];
  if (BY_CATEGORY[category]) return BY_CATEGORY[category];
  return null;
}

/** Pick a driver preset for a vehicle; falls back to any civilian. */
export function pickDriverPreset(vehicle, rng = Math.random, fallbackPool = null) {
  const pool = driverPoolForVehicle(vehicle) || fallbackPool;
  if (!pool?.length) return undefined;
  return pool[Math.floor(rng() * pool.length) % pool.length];
}
