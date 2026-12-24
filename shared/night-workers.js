import { ROOFLESS_RIDE_COPY } from "./companion-copy.js";
import { HOLIDAY_CAR_MODELS } from "./holiday-car-models.js";
import { districtAt } from "./island-zones.js";
import { isOnLandOrBridge } from "./island-math.js";
import { encodeMessage, S2C } from "./protocol.js";
import { VEHICLE_SPECS, isPoliceVehicle } from "./vehicle-catalog.js";

/**
 * Shared day/night boundaries matching game3d/day-night.js.
 * World time is normalized in [0, 1).
 */
export const NIGHT_SUNRISE_TIME = (4 * 60 + 3) / (24 * 60);
export const NIGHT_SUNSET_TIME = (20 * 60 + 47) / (24 * 60);

export function isNightTime(worldTime) {
  if (!Number.isFinite(worldTime)) return false;
  const t = ((worldTime % 1) + 1) % 1;
  return t < NIGHT_SUNRISE_TIME || t > NIGHT_SUNSET_TIME;
}

/**
 * Fraction of the regular (non-night-worker) civilian population kept active
 * during night time.
 */
export const NIGHT_CROWD_RATIO = 0.3;

/**
 * Shady / late-night presets prioritized for regular pedestrians at night
 * instead of daytime/normal presets like `beach_aunt` or `grandma_hat`.
 */
export const SHADY_NIGHT_PRESET_IDS = Object.freeze([
  "biker_heavy",
  "retro_rocker",
  "night_clubber",
  "neon_club",
  "diva_noite",
  "modelo_fashion",
  "downtown_exec",
  "pawn_clerk",
  "trailer_jim",
  "dock_worker",
  "mechanic_bob",
  "skater_kid",
  "afro_groove",
  "jason_coastal",
]);

const SHADY_NIGHT_PRESET_SET = new Set(SHADY_NIGHT_PRESET_IDS);

export function isShadyNightPreset(presetId) {
  return typeof presetId === "string" && SHADY_NIGHT_PRESET_SET.has(presetId);
}

/**
 * Fun street names assigned to spawned night-worker NPCs so players can
 * immediately tell who they are in chat/reaction bubbles.
 */
export const NIGHT_WORKER_NAMES = Object.freeze([
  "Kandy",
  "Cherry",
  "Peaches",
  "Bambi",
  "Cinnamon",
  "Angel",
  "Luna",
  "Roxy",
  "Diamond",
  "Lola",
  "Trixie",
  "Velvet",
  "Sienna",
  "Scarlet",
  "Sugar",
  "Misty",
  "Jade",
  "Ruby",
]);

/**
 * Glam / fashion girl presets that always carry a purse (`handbagColor`)
 * and wear a dress or mini-skirt.
 */
export const NIGHT_WORKER_PRESET_IDS = Object.freeze([
  "diva_noite",
  "modelo_fashion",
  "garota_cidade",
]);

const CLUB_AND_BAR_ASSETS = new Set([
  "house:rh-club",
  "house:midnightBar",
  "house:neonBar",
  "house:tikiBar",
  "house:fishBar",
  "house:rh-taproom",
  "house:badCoconut",
  "house:gatorGals",
  "house:lastResort",
]);

const PARKING_ASSETS = new Set([
  "house:parkingSmall",
  "house:parkingLarge",
  "house:enclosedGaragePublic",
]);

const SUSPICIOUS_ASSETS = new Set([
  "house:rh-pawn",
  "house:afterhoursCustoms",
]);

const MIN_SPOT_SPACING = 8;
const MAX_VENUE_SPOTS = 10;
const MAX_POOR_AREA_SPOTS = 4;

export function classifyNightVenue(assetType) {
  if (typeof assetType !== "string") return null;
  if (CLUB_AND_BAR_ASSETS.has(assetType)) return "club";
  if (PARKING_ASSETS.has(assetType)) return "parking";
  if (SUSPICIOUS_ASSETS.has(assetType)) return "suspicious";
  return null;
}

export function isRichArea(map, x, z) {
  return districtAt(map?.zones, x, z) === "housing-rich";
}

export function isPoorArea(map, x, z) {
  return districtAt(map?.zones, x, z) === "housing-budget";
}

function pushOutOfColliders(x, z, colliders, radius = 0.6) {
  let rx = x;
  let rz = z;
  if (!colliders?.length) return { x: rx, z: rz };
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const hw = (c.halfW ?? 0.5) + radius;
    const hd = (c.halfD ?? 0.5) + radius;
    if (hw < 1.6 && hd < 1.6) continue;
    const dx = rx - c.x;
    const dz = rz - c.z;
    if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
      const ox = hw - Math.abs(dx);
      const oz = hd - Math.abs(dz);
      if (ox < oz) rx += dx >= 0 ? ox : -ox;
      else rz += dz >= 0 ? oz : -oz;
    }
  }
  return { x: rx, z: rz };
}

function hasMinSpacing(spots, x, z, minDist = MIN_SPOT_SPACING) {
  for (const s of spots) {
    if (Math.hypot(s.x - x, s.z - z) < minDist) return false;
  }
  return true;
}

export const NIGHT_WORKER_LINE_EVENT = "night_worker_line";
export const NIGHT_WORKER_LINE_RADIUS = 22;

export const NIGHT_WORKER_RADII = Object.freeze({
  pullUp: 10,
  rejectPullUp: 6.5,
  honk: 14,
  onFootReject: 5.5,
  ambient: 11,
  release: 13.5,
  dawnLine: 14,
  dawnDespawn: 48,
});

export const NIGHT_WORKER_TIMERS = Object.freeze({
  beckonHold: 4.0,
  rejectHold: 2.6,
  reactionLineCooldown: 8.5,
  rejectReactionLineCooldown: 24,
  rejectListenerCooldownSec: 20,
  ambientLineCooldown: 16,
  dawnMaxSeconds: 22,
  listenerCooldownSec: 3.5,
  idleMin: 2.5,
  idleMax: 5.8,
});

export const HEART_REACTION_PALETTES = Object.freeze({
  blue: Object.freeze(["#4da6ff", "#6ec1ff", "#2f86ff"]),
  pink: Object.freeze(["#ff4f8b", "#ff7aa8", "#ff2f73"]),
  exotic: Object.freeze(["#ff2f73", "#ff4f8b", "#ff7aa8", "#ff1464"]),
});

const PREMIUM_CATEGORY_PRICES = Object.freeze({
  hypercar: 2_000_000,
  exotic: 400_000,
  sports: 160_000,
  luxury: 120_000,
});

export function effectiveVehiclePrice(vehicle) {
  if (!vehicle) return null;
  const modelId = vehicle.carId ?? vehicle.modelId ?? vehicle.spec?.id ?? null;
  const catalogSpec = modelId ? VEHICLE_SPECS[modelId] : null;
  const spec = vehicle.spec ?? catalogSpec ?? null;
  const directPrice = Number(spec?.price ?? catalogSpec?.price);
  if (Number.isFinite(directPrice) && directPrice > 0) return directPrice;
  const donorId = modelId ? HOLIDAY_CAR_MODELS[modelId]?.donor : null;
  if (donorId) {
    const donorPrice = Number(VEHICLE_SPECS[donorId]?.price);
    if (Number.isFinite(donorPrice) && donorPrice > 0) return donorPrice;
  }
  const category = spec?.category ?? catalogSpec?.category ?? vehicle.category ?? "";
  if (spec?.acquisition === "premium" || catalogSpec?.acquisition === "premium") {
    return PREMIUM_CATEGORY_PRICES[category] ?? 35_000;
  }
  return null;
}

/**
 * Scales beckoning heart color & emission rate from the current driving car's
 * catalog price:
 * - Budget/everyday cars (< $25k, e.g. Folkswagen Gulf): 1 blue heart
 * - Fast mid-tier cars ($25k–$99k): 2–3 pink hearts
 * - High-end sports cars ($100k–$249k): 3–4 pink hearts
 * - Exotic supercars ($250k–$999k): lush fountain of pink hearts (~9–10)
 * - Hypercars ($1M+): overflowing shower of pink hearts (~14–15)
 */
export function carReactionHeartProfile(vehicle) {
  const price = effectiveVehiclePrice(vehicle);
  if (price == null) {
    return Object.freeze({
      tier: "sport",
      price: null,
      colors: HEART_REACTION_PALETTES.pink,
      interval: 0.34,
      spreadX: 0.44,
      spreadZ: 0.34,
    });
  }
  if (price < 25_000) {
    return Object.freeze({
      tier: "budget",
      price,
      colors: HEART_REACTION_PALETTES.blue,
      interval: 1.5,
      spreadX: 0.32,
      spreadZ: 0.24,
    });
  }
  if (price < 100_000) {
    return Object.freeze({
      tier: "fast",
      price,
      colors: HEART_REACTION_PALETTES.pink,
      interval: 0.5,
      spreadX: 0.44,
      spreadZ: 0.34,
    });
  }
  if (price < 250_000) {
    return Object.freeze({
      tier: "sport",
      price,
      colors: HEART_REACTION_PALETTES.pink,
      interval: 0.34,
      spreadX: 0.48,
      spreadZ: 0.36,
    });
  }
  if (price < 1_000_000) {
    return Object.freeze({
      tier: "exotic",
      price,
      colors: HEART_REACTION_PALETTES.exotic,
      interval: 0.14,
      spreadX: 0.66,
      spreadZ: 0.48,
    });
  }
  return Object.freeze({
    tier: "hypercar",
    price,
    colors: HEART_REACTION_PALETTES.exotic,
    interval: 0.09,
    spreadX: 0.74,
    spreadZ: 0.54,
  });
}

const BIKE_VEHICLE_IDS = new Set([
  "bicycle", "bmxBike", "scooter", "harleyCruiser", "dirtBike", "sportBike", "quadBike",
]);

const BEATER_VEHICLE_IDS = new Set([
  "homerPinkSedan", "flintstoneCar", "chevette", "unoMille", "corsaWind",
  "palio", "golQuadrado", "monza", "brasilia", "fiorino", "logan", "saveiro",
  "kombi", "astroNah", "pityCruiser", "golfCart", "goKart", "beachBuggy",
  "tractor", "forklift", "garbageTruck",
]);

const LUXURY_CATEGORIES = new Set(["exotic", "hypercar", "luxury", "sports"]);
// Vans, transit and civic/commercial service vehicles are not date rides.
// Keep private SUVs, pickups and ordinary passenger cars eligible.
const SERVICE_VEHICLE_IDS = new Set([
  "cargoVan", "mysteryMachine", "aTeamVan", "hippieBus", "kombi", "fiorino", "astroNah",
  "yellowTaxiCab", "cityBus", "conchTrain", "iceCreamTruck", "repoTruck", "hoaEnforcer",
  "foodTruckBurger", "foodTruckTaco", "foodTruckSushi", "rvCamper",
]);

export const NIGHT_WORKER_LINES = Object.freeze({
  beckonLuxury: Object.freeze([
    "Ooh, nice ride, baby. Got room for me?",
    "Now *that's* my kind of car. Hop out?",
    "Fancy wheels tonight, darling. Want company?",
    "My heels look way better in that passenger seat.",
  ]),
  beckonStandard: Object.freeze([
    "Need some company tonight, honey?",
    "Pull over, sugar. I'm bored out here.",
    "Late night, huh? Wanna take a little break?",
    "Looking for a good time, baby?",
  ]),
  rejectOnFoot: Object.freeze([
    "No car, no ride, sweetie.",
    "Come back when you have wheels, broke boy.",
    "I don't do curb service for joggers.",
    "Keep walking, darling. Heels aren't free.",
  ]),
  rejectBike: Object.freeze([
    "A bike? Where am I supposed to put my purse?",
    "Not ruining my heels on that thing.",
    "Hard pass. Come back with four wheels.",
    "Cute bike. Wrong girl.",
  ]),
  rejectBeater: Object.freeze([
    "Honey, I can hear your muffler crying from here.",
    "Is that a car or a cry for help?",
    "Call a tow truck, not me.",
    "I have standards—and working AC.",
  ]),
  rejectUnusable: Object.freeze([
    "That car can't take us anywhere. Bring one that runs.",
  ]),
  rejectUnsupported: Object.freeze([
    "Not that ride, honey. Bring a car I can ride in.",
  ]),
  rejectService: Object.freeze([
    "No vans, buses or work vehicles, honey. Bring a regular car.",
  ]),
  rejectPolice: Object.freeze([
    "Uh-uh, officer. Just waiting for my ride.",
    "Wrong girl, badge. Keep rolling.",
    "Just getting fresh air, officer!",
  ]),
  ambient: Object.freeze({
    club: Object.freeze([
      "Rough night inside, honey?",
      "Skip the cover charge, talk to me.",
      "You smell like cheap rum and bad decisions.",
    ]),
    suspicious: Object.freeze([
      "Didn't see me here, okay?",
      "Don't mind the neon, sweetheart.",
      "Quiet street tonight. My favorite.",
    ]),
    parking: Object.freeze([
      "Nice headlights.",
      "Lost your keys or just lonely?",
      "Lot's pretty dark back there...",
    ]),
    poor_area: Object.freeze([
      "Wrong side of town to be daydreaming.",
      "Keep the engine running, baby.",
      "Hot night out here, huh?",
    ]),
  }),
  dawn: Object.freeze([
    "Shift's over, honey.",
    "Sun's up. Time for heels off.",
    "Later, darling. I need coffee.",
  ]),
});

export function pickNightWorkerLine(lines, rng = Math.random, lastLine = null) {
  if (!Array.isArray(lines) || lines.length === 0) return "";
  if (lines.length === 1) return lines[0];
  const pool = lastLine ? lines.filter((l) => l !== lastLine) : lines;
  const source = pool.length > 0 ? pool : lines;
  return source[Math.floor(rng() * source.length)];
}

export function lineBankForReaction(verdict, reason) {
  if (verdict === "accept") {
    return reason === "luxury" ? NIGHT_WORKER_LINES.beckonLuxury : NIGHT_WORKER_LINES.beckonStandard;
  }
  if (reason === "on_foot") return NIGHT_WORKER_LINES.rejectOnFoot;
  if (reason === "bike") return NIGHT_WORKER_LINES.rejectBike;
  if (reason === "police") return NIGHT_WORKER_LINES.rejectPolice;
  if (reason === "service") return NIGHT_WORKER_LINES.rejectService;
  if (reason === "unusable") return NIGHT_WORKER_LINES.rejectUnusable;
  if (reason === "unsupported_car") return NIGHT_WORKER_LINES.rejectUnsupported;
  if (reason === "roofless") return [ROOFLESS_RIDE_COPY[0]];
  return NIGHT_WORKER_LINES.rejectBeater;
}

export function classifyClientVehicle(vehicle) {
  if (!vehicle) return { class: "on_foot", modelId: null };
  const modelId = vehicle.modelId ?? vehicle.carId ?? vehicle.spec?.id ?? null;
  const catalogSpec = modelId ? VEHICLE_SPECS[modelId] : null;
  const spec = vehicle.spec ?? catalogSpec ?? null;
  const category = spec?.category ?? catalogSpec?.category ?? vehicle.category ?? "";
  const price = Number(spec?.price ?? catalogSpec?.price);

  const hp = vehicle.damage?.hp ?? vehicle.hp;
  // A driveable car can have dents, low health, or smoke without being a beater.
  if (vehicle.engineLocked || vehicle.sinking || vehicle.damage?.exploded ||
    ["wrecked", "sinking"].includes(vehicle.state) ||
    ["wrecked", "burning"].includes(vehicle.damage?.stage) ||
    (Number.isFinite(hp) && hp <= 0)) return { class: "unusable", modelId };

  if (isPoliceVehicle(modelId)) {
    return { class: "police", modelId };
  }
  if (category === "emergency" || category === "heavy" || SERVICE_VEHICLE_IDS.has(modelId)) {
    return { class: "service", modelId };
  }
  if (category === "bicycle" || category === "motorcycle" || BIKE_VEHICLE_IDS.has(modelId)) {
    return { class: "bike", modelId };
  }
  if (BEATER_VEHICLE_IDS.has(modelId) || (Number.isFinite(price) && price > 0 && price <= 2500)) {
    return { class: "beater", modelId };
  }
  if (LUXURY_CATEGORIES.has(category) || (Number.isFinite(price) && price >= 30000)) {
    return { class: "luxury", modelId };
  }
  return { class: "standard", modelId };
}

export function evaluateNightWorkerApproach(observer) {
  const vehicle = observer?.vehicle ?? null;
  if (!vehicle) return { verdict: "reject", reason: "on_foot" };
  const { class: vehicleClass } = classifyClientVehicle(vehicle);
  if (vehicleClass === "bike" || vehicleClass === "beater" || vehicleClass === "police" ||
    vehicleClass === "service" || vehicleClass === "unusable") {
    return { verdict: "reject", reason: vehicleClass };
  }
  if (vehicleClass === "luxury") return { verdict: "accept", reason: "luxury" };
  return { verdict: "accept", reason: "standard" };
}

/**
 * Room-side emitter for night-worker ambient / beckon / reject / dawn lines.
 * Uses the same S2C.PLAYER_EVENT envelope as npc-traffic-voice.
 */
export function createNightWorkerLineEmitter(room) {
  const speakerCooldowns = new WeakMap();
  const rejectCooldowns = new WeakMap();
  const maxLinesPerTick = 5;
  const candidates = [];

  function queue(npc, kind, text, reason) {
    if (!npc || !text) return;
    candidates.push({ npc, kind, text, reason, x: npc.x, z: npc.z });
  }

  function flush() {
    if (!candidates.length) return;
    const now = room.tickCount;
    const priority = { ambient: 0, dawn: 1, beckon: 2, reject: 3 };
    const chosenByListener = new Map();
    const cooldownTicks = Math.ceil((room.tickRate || 20) * NIGHT_WORKER_TIMERS.listenerCooldownSec);
    const rejectListenerCooldownTicks = Math.ceil((room.tickRate || 20) * NIGHT_WORKER_TIMERS.rejectListenerCooldownSec);

    for (const item of candidates) {
      for (const id of room.grid.queryRadius(item.x, item.z, NIGHT_WORKER_LINE_RADIUS)) {
        const listener = room.players.get(id);
        if (!listener?.sendFn || listener.interior || listener.pendingRespawn ||
          room.companions?.suppressStreetTalk(listener)) continue;
        const d = (listener.x - item.x) ** 2 + (listener.z - item.z) ** 2;
        if (d > NIGHT_WORKER_LINE_RADIUS ** 2) continue;
        if (item.kind === "reject" && now < (rejectCooldowns.get(listener) ?? 0)) continue;
        // Honk reactions can interrupt the same speaker's ambient chatter.
        const isDirect = item.kind === "beckon" || item.kind === "reject";
        const speaker = item.npc.id;
        const previous = speakerCooldowns.get(listener)?.get(speaker);
        if (previous && (isDirect ? now < previous.directUntil : now < previous.until)) continue;
        let chosen = chosenByListener.get(listener);
        if (!chosen) chosenByListener.set(listener, chosen = new Map());
        const prev = chosen.get(speaker);
        if (!prev || (priority[item.kind] ?? 0) >= (priority[prev.item.kind] ?? 0)) {
          chosen.set(speaker, { item, d, isDirect });
        }
      }
    }

    for (const [listener, chosen] of chosenByListener) {
      let cooldowns = speakerCooldowns.get(listener);
      if (!cooldowns) speakerCooldowns.set(listener, cooldowns = new Map());
      for (const [speaker, times] of cooldowns) if (times.until <= now) cooldowns.delete(speaker);
      const nearest = [...chosen.values()].sort((a,b) => a.d-b.d).slice(0,maxLinesPerTick);
      let sentReject = false;
      for (const {item, isDirect} of nearest) {
        if (item.kind === "reject" && sentReject) continue;
        item.payload ??= encodeMessage({
          type: S2C.PLAYER_EVENT,
          event: NIGHT_WORKER_LINE_EVENT,
          npcId: item.npc.id,
          name: item.npc.displayName || undefined,
          presetId: item.npc.presetId,
          kind: item.kind,
          ...(item.kind === "reject" && item.reason ? {reason:item.reason} : {}),
          text: item.text,
          x: Math.round(item.x * 100) / 100,
          z: Math.round(item.z * 100) / 100,
        });
        try { listener.sendFn(item.payload); } catch { break; }
        if (item.kind === "reject") {
          sentReject = true;
          rejectCooldowns.set(listener, now + rejectListenerCooldownTicks);
        }
        cooldowns.set(item.npc.id, {
          until: now + cooldownTicks,
          directUntil: isDirect ? now + Math.ceil((room.tickRate || 20) * .35) : now,
        });
      }
    }
    candidates.length = 0;
  }

  return { queue, flush };
}

/**
 * Computes valid spawn spots for night-only glam NPCs on `map`:
 * - Near clubs/bars, parking lots, and suspicious venues (pawn shops, afterhours)
 * - Some along sidewalks inside the `housing-budget` ("Poors") district
 * - NEVER inside `housing-rich`
 */
export function collectNightWorkerSpots({
  map = null,
  colliders = [],
  sidewalkNodes = [],
  maxVenues = MAX_VENUE_SPOTS,
  maxPoorArea = MAX_POOR_AREA_SPOTS,
} = {}) {
  const spots = [];
  if (!map) return spots;

  // 1) Venue-based spots (clubs, parking lots, suspicious places)
  const objects = Array.isArray(map.objects) ? map.objects : [];
  const venues = [];
  for (const obj of objects) {
    if (!obj || obj.deleted || !Array.isArray(obj.pos)) continue;
    const kind = classifyNightVenue(obj.assetType);
    if (!kind) continue;
    const [bx, , bz] = obj.pos;
    if (!Number.isFinite(bx) || !Number.isFinite(bz)) continue;
    if (isRichArea(map, bx, bz)) continue;
    venues.push({ obj, kind, bx, bz });
  }

  // Prefer clubs first, then suspicious spots, then parking lots.
  const priority = { club: 0, suspicious: 1, parking: 2 };
  venues.sort((a, b) => priority[a.kind] - priority[b.kind]);

  for (const { obj, kind, bx, bz } of venues) {
    if (spots.length >= maxVenues) break;
    const rotY = Number.isFinite(obj.rotY) ? obj.rotY : 0;
    const offset = kind === "parking" ? 4.5 : 7.5;
    let sx = bx + Math.sin(rotY) * offset;
    let sz = bz + Math.cos(rotY) * offset;

    // Snap to a nearby sidewalk node if one exists outside rich areas
    let bestNode = null;
    let bestDist = 14;
    for (const node of sidewalkNodes) {
      if (isRichArea(map, node.x, node.z)) continue;
      const d = Math.hypot(node.x - sx, node.z - sz);
      if (d < bestDist) {
        bestDist = d;
        bestNode = node;
      }
    }
    if (bestNode) {
      sx = bestNode.x;
      sz = bestNode.z;
    } else {
      const pushed = pushOutOfColliders(sx, sz, colliders, 0.7);
      sx = pushed.x;
      sz = pushed.z;
    }

    if (isRichArea(map, sx, sz)) continue;
    if (!isOnLandOrBridge(sx, sz, 0.6, map)) continue;
    if (!hasMinSpacing(spots, sx, sz)) continue;

    spots.push({
      x: sx,
      z: sz,
      heading: rotY,
      kind,
      sourceId: obj.id ?? ("venue:" + obj.assetType + ":" + bx + ":" + bz),
    });
  }

  // 2) Poor area (`housing-budget`) sidewalk spots
  const poorNodes = sidewalkNodes.filter(
    (n) => isPoorArea(map, n.x, n.z) && !isRichArea(map, n.x, n.z) && isOnLandOrBridge(n.x, n.z, 0.6, map),
  );
  if (poorNodes.length > 0 && maxPoorArea > 0) {
    const step = Math.max(1, Math.floor(poorNodes.length / maxPoorArea));
    let added = 0;
    for (let i = 0; i < poorNodes.length && added < maxPoorArea; i += step) {
      const node = poorNodes[i];
      if (!hasMinSpacing(spots, node.x, node.z, MIN_SPOT_SPACING * 1.5)) continue;
      spots.push({
        x: node.x,
        z: node.z,
        heading: 0,
        kind: "poor_area",
        sourceId: "poor:" + (node.roadId ?? node.road) + ":" + node.x.toFixed(1) + ":" + node.z.toFixed(1),
      });
      added++;
    }
  }

  return spots;
}
