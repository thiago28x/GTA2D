import { BOARD_SEAT_MS, BOARD_SPRINT_SPEED } from "./boarding-timing.js";
import { evaluateNightWorkerApproach, isNightTime, NIGHT_WORKER_NAMES, NIGHT_WORKER_PRESET_IDS, NIGHT_WORKER_RADII } from "./night-workers.js";
import { isOnLandOrBridge } from "./island-math.js";
import { VEHICLE_SPECS } from "./vehicle-catalog.js";
import { NPC_PRESETS_BY_ID } from "../npcs3d/presets.js";
import { personalityForCompanion, personalityId } from "./date-social.js";
import { npcJobIdForActor } from "./npc-jobs.js";

export const COMPANION_EVENT = "companion";
export const COMPANION_REGION = "vice-key-1";
export const COMPANIONS = Object.freeze({
  "companion:kandy": Object.freeze({
    id: "companion:kandy", regionId: COMPANION_REGION, name: "Kandy", presetId: "diva_noite",
    jobId: npcJobIdForActor("diva_noite", "companion:kandy"),
    anchor: "added-12-house-midnightBar", favorite: "diner", preferred: "day", personality:"quiet",
  }),
  "companion:peaches": Object.freeze({
    id: "companion:peaches", regionId: COMPANION_REGION, name: "Peaches", presetId: "modelo_fashion",
    jobId: npcJobIdForActor("modelo_fashion", "companion:peaches"),
    anchor: "added-2-house-tikiBar", favorite: "bar", preferred: "joke", personality:"carnival",
  }),
});

export { COMPANION_VENUES } from "./date-venues.js";

// Keep hand-tuned seats for existing cars; these adjust visuals, not eligibility.
// Coordinates follow rider-config.js: +X forward, +Z right.
export const COMPANION_SEAT_OVERRIDES = Object.freeze({
  redHatchback: Object.freeze({x: .11, y: .48, z: .37}),
  tanCompactSedan: Object.freeze({x: .11, y: .49, z: .38}),
  slateBoxySedan: Object.freeze({x: .13, y: .52, z: .39}),
  elCamino: Object.freeze({x: .12, y: .54, z: .41}),
  redWedgeSuper: Object.freeze({x: -.25, y: .12, z: .31}),
  countachWing: Object.freeze({x: -.24, y: .11, z: .31}),
});

export const COMPANION_PICKUP = Object.freeze({
  radius: NIGHT_WORKER_RADII.pullUp, maxPickupSpeed: 2,
  minWalkMs: 90, maxWalkMs: 1500, seatMs: BOARD_SEAT_MS,
});

// +side is the model's +Z: the passenger side. At heading zero that is
// world -X, matching the door and seat in the +X-forward car model.
export function companionBoardingPoint(car, {side, along}) {
  const sin = Math.sin(car.heading), cos = Math.cos(car.heading);
  return {x:car.x-cos*side+sin*along, z:car.z+sin*side+cos*along};
}

const boardingSpec = car => car.spec ?? VEHICLE_SPECS[car.modelId ?? car.carId];
export function companionPassengerDoor(car) {
  const spec = boardingSpec(car);
  const radius = spec?.radius ?? 1.4;
  return {
    side:(spec?.width ? spec.width/2 : radius*.65)+.35,
    along:COMPANION_SEAT_OVERRIDES[car.modelId ?? car.carId]?.x ?? -.12,
  };
}

export function vehicleLocalPoint(npc, car) {
  const dx = npc.x-car.x, dz = npc.z-car.z;
  const sin = Math.sin(car.heading), cos = Math.cos(car.heading);
  return {side:-dx*cos+dz*sin, along:dx*sin+dz*cos};
}

export function companionBoardingPath(npc, car) {
  const initial = vehicleLocalPoint(npc,car);
  const spec = boardingSpec(car);
  const radius = spec?.radius ?? 1.4;
  const end = (spec?.length ? spec.length/2 : radius*1.46)+.33;
  const {side,along} = companionPassengerDoor(car);
  const route = [];
  if (initial.side < 0 && Math.abs(initial.along) < end) {
    // If she starts on the driver side, take the shorter end of this car
    // rather than walking through its hood. Other scenery never blocks it.
    const wrap = initial.along+along >= 0 ? end : -end;
    route.push({side:-side,along:wrap},{side,along:wrap});
  } else if (initial.side < 0 && Math.abs(initial.along) >= end) {
    route.push({side,along:initial.along});
  }
  route.push({side,along});
  return boardingRoute(initial,route);
}

export function boardingRoute(initial,route) {
  let from = initial, length = 0;
  const segments = route.map(to => {
    const span = Math.hypot(to.side-from.side,to.along-from.along);
    from = to;
    const start = length;
    length += span;
    return {to,start,span};
  });
  const walkMs = Math.max(COMPANION_PICKUP.minWalkMs,
    Math.min(COMPANION_PICKUP.maxWalkMs,length/BOARD_SPRINT_SPEED*1000));
  return {segments,length,walkMs,door:route.at(-1)};
}

export const FOLLOW_GAP = 1.65;
// Once the leader stops, finish closing any remaining gap at a walk.
export function companionTravelDistance(leader,dt) {
  const speed = leader.speed;
  return dt * (Number.isFinite(speed) && speed>0 ? speed : 2.9);
}

export function followCompanionPoint(actor,target,travel,canStand,catchUp=null,gap=FOLLOW_GAP) {
  const dx=target.x-actor.x,dz=target.z-actor.z,d=Math.hypot(dx,dz);
  if(d<=gap)return false;
  if(d>12 && catchUp){Object.assign(actor,catchUp);return true;}
  const h=Math.atan2(dx,dz), stride=Math.min(d-gap,travel);
  for(const off of [0,.48,-.48,.95,-.95,1.5,-1.5]){
    const heading=h+off;
    const next={x:actor.x+Math.sin(heading)*stride,z:actor.z+Math.cos(heading)*stride};
    if(canStand(next)){Object.assign(actor,next,{heading});return true;}
  }
  return false;
}

export function sampleBoardingRoute(car,b,elapsed) {
  const progress=Math.max(0,elapsed/b.walkMs)*b.length;
  let i=b.segments.findIndex(seg=>seg.span>0 && progress<seg.start+seg.span);
  if(i<0)i=b.segments.length-1;
  const leg=b.segments[i];
  const from=i===0?b.start:companionBoardingPoint(car,b.segments[i-1].to);
  const to=companionBoardingPoint(car,leg.to);
  const t=leg.span>0?Math.min(1,(progress-leg.start)/leg.span):1;
  const x=from.x+(to.x-from.x)*t,z=from.z+(to.z-from.z)*t;
  return {x,z,heading:leg.span>0 ? Math.atan2(to.x-from.x,to.z-from.z) : null};
}

export function walkCompanionToDoor(n,car,b,elapsed,dt) {
  const {x,z,heading}=sampleBoardingRoute(car,b,elapsed);
  n.animPhase+=dt*7.6;
  n.x=x;n.z=z;
  if(heading!=null)n.heading=heading;
  n.pose="run";
}

// Drop-off still needs a safe position, but can use either side or the rear.
export function* companionExitPoints(car) {
  const sin = Math.sin(car.heading), cos = Math.cos(car.heading);
  for (const [side, along] of [[1.34,.22],[1.67,-.50],[1.26,-1.8],[-1.34,.22],[-1.67,-.50],[0,-2.2]]) {
    yield {x:car.x-cos*side+sin*along, z:car.z+sin*side+cos*along};
  }
}

// One contact per map spot rather than per spawn/order/name. Keep the two
// legacy keys so already-earned affection and memories still resolve.
const streetNames = NIGHT_WORKER_NAMES.filter(name=>!Object.values(COMPANIONS).some(profile=>profile.name===name));
const streetPrefix = "companion:street:";
const civilianPrefix = "companion:civilian:";
// Existing adult civilian looks only: no story cast, children or senior residents.
// Recognize swimwear by outfit style, not by the skin tone or color variant.
const SOCIAL_CIVILIAN_PRESETS = new Set([
  "lucia_casual", "resort_sunhat", "diner_waitress", "jogger_woman", "artist_bob",
  "barista_girl", "night_clubber", "yoga_maya", "sailor_girl", "coral_breeze",
  "musa_dia", "garota_cidade", "diva_noite", "neon_club", "modelo_fashion", "shorts_casa",
]);
const civilianNames = ["Luna", "Nina", "Jade", "Maya", "Lola", "Sofia", "Ruby", "Isla",
  "Cleo", "Vivi", "Hazel", "Tessa", "Nikki", "Skye", "Ivy", "Lia", "Mila", "Zoe", "Val", "Cami"];
// A look is not an identity. Keep the same name and tastes when this slot
// respawns, even if other NPCs with the same mesh or first name are nearby.
const companionSurnames = [
  "Alves", "Arden", "Banks", "Barros", "Bell", "Blake", "Bowie", "Cano", "Castro", "Chase",
  "Costa", "Crane", "Cruz", "Dale", "Diaz", "Ellis", "Faria", "Finch", "Flores", "Fox",
  "Gale", "Greer", "Hart", "Hayes", "Holt", "James", "Keyes", "Kim", "Lane", "Lima",
  "Lopez", "Lowe", "Luz", "Marin", "Melo", "Mora", "Moreau", "Nash", "Neves", "Park",
  "Pike", "Quinn", "Reed", "Reyes", "Rhodes", "Rios", "Rocha", "Rose", "Salas", "Santos",
  "Scott", "Shaw", "Silva", "Soto", "Vale", "Vega", "Voss", "West", "Wilde", "Wynn",
];
function companionName(first, key) {
  // Two short family names give a large, human-readable name pool without
  // making identity depend on the spawn order or the current room.
  const count = companionSurnames.length;
  let hash = profileHash(key + "|name:2");
  // Mix both halves so similar slot IDs don't produce similar surnames.
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  hash = (hash ^ (hash >>> 16)) >>> 0;
  const a = hash % count;
  const b = (a + 1 + Math.floor(hash / count) % (count - 1)) % count;
  return first + " " + companionSurnames[a] + " " + companionSurnames[b];
}
const EXCLUDED_COMPANION_PRESETS = new Set(["grandma_hat", "beach_aunt", "landmark_chapel_visitor"]);
export function isCivilianCompanionPreset(id) {
  const preset = NPC_PRESETS_BY_ID[id];
  if (!preset || preset.storyline || EXCLUDED_COMPANION_PRESETS.has(id)) return false;
  if (typeof id === "string" && id.startsWith("casino_staff_")) return false;
  return Boolean(SOCIAL_CIVILIAN_PRESETS.has(id) ||
    preset.body === "glam" ||
    (preset.body === "woman" && (preset.topStyle === "bikiniTop" || String(id).startsWith("landmark_") || String(id).startsWith("casino_"))));
}
export function companionForWorldNpc(map, npc, { interiorType = null } = {}) {
  if (!npc) return null;
  if (typeof npc.companionId === "string" && companionProfile(npc.companionId)) {
    return companionProfile(npc.companionId);
  }
  const presetId = npc.presetId ?? npc.bodyPreset;
  if (!isCivilianCompanionPreset(presetId)) return null;
  const rawId = String(npc.wireId ?? npc.id ?? "npc").replace(/^town_/, "");
  const slot = interiorType ? `${interiorType}_${rawId}` : rawId;
  return companionForCivilian(map, slot, presetId);
}
function profileHash(key) {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i),16777619);
  return hash >>> 0;
}
export function companionForCivilian(map, slot, presetId) {
  if (!slot || !isCivilianCompanionPreset(presetId)) return null;
  return companionProfile(civilianPrefix + [map?.regionId ?? COMPANION_REGION, slot, presetId].map(encodeURIComponent).join(":"));
}
export function companionProfile(key) {
  if (typeof key !== "string") return null;
  if (Object.hasOwn(COMPANIONS,key)) return COMPANIONS[key];
  if (key.startsWith(civilianPrefix)) {
    const encoded = key.slice(civilianPrefix.length).split(":");
    if (encoded.length !== 3 || encoded.some(value=>!value)) return null;
    let regionId, anchor, presetId;
    try { [regionId,anchor,presetId] = encoded.map(decodeURIComponent); }
    catch { return null; }
    if (!isCivilianCompanionPreset(presetId)) return null;
    const hash = profileHash(key),personality=personalityId(hash);
    return {id:key, regionId, anchor, presetId, jobId:npcJobIdForActor(presetId,key), civilian:true,personality,
      name:companionName(civilianNames[hash % civilianNames.length],key),
      favorite:(hash >>> 16) % 2 ? "bar" : "diner",
      preferred:personalityForCompanion({personality}).topic};
  }
  if (!key.startsWith(streetPrefix)) return null;
  const encoded = key.slice(streetPrefix.length).split(":");
  if (encoded.length !== 2 || !encoded[0] || !encoded[1]) return null;
  let regionId, anchor;
  try { [regionId,anchor] = encoded.map(decodeURIComponent); }
  catch { return null; }
  const hash = profileHash(key),personality=personalityId(hash);
  const presetId=NIGHT_WORKER_PRESET_IDS[(hash >>> 8) % NIGHT_WORKER_PRESET_IDS.length];
  return {
    id:key, regionId, anchor, personality,
    name:companionName(streetNames[hash % streetNames.length],key),
    presetId,
    jobId:npcJobIdForActor(presetId,key),
    favorite:(hash >>> 16) % 2 ? "bar" : "diner",
    preferred:personalityForCompanion({personality}).topic,
  };
}
export function companionForSpot(map, sourceId) {
  const regionId = map?.regionId ?? COMPANION_REGION;
  if (!sourceId) return null;
  const legacy = Object.values(COMPANIONS).find(p=>p.regionId===regionId && p.anchor===sourceId);
  return legacy ?? companionProfile(streetPrefix + encodeURIComponent(regionId) + ":" + encodeURIComponent(sourceId));
}
export const companionAvailable = (room, profile) => profile.civilian || isNightTime(room.getWorldTime());
// A passenger seat is standard on road cars. Do not gate on model, door count,
// price, or top speed. Only exclude classes without a road-car cabin, plus
// single-seat utility equipment that shares a road-vehicle category.
const CABIN_CATEGORIES = new Set(["economy", "sedan", "sports", "exotic", "hypercar", "luxury", "classic", "utility", "offroad", "heavy"]);
const NO_PASSENGER_CABIN = new Set(["quadBike", "forklift", "tractor", "excavator", "conchTrain"]);
export function hasCompanionSeat(id) {
  return Object.hasOwn(VEHICLE_SPECS, id) && CABIN_CATEGORIES.has(VEHICLE_SPECS[id].category) && !NO_PASSENGER_CABIN.has(id);
}

// Existing party members do not repeat the street introduction or car appraisal.
const soloAircraft = new Set(["mustang","cropDuster"]);
export function canCarryPartyMember(vehicle) {
  if (!vehicle || vehicle.damage?.exploded || vehicle.sunk || vehicle.sinking) return false;
  const id = vehicle.modelId ?? vehicle.carId ?? vehicle.spec?.id;
  const category = VEHICLE_SPECS[id]?.category;
  return hasCompanionSeat(id) || id==="quadBike" || category==="motorcycle" ||
    category==="watercraft" || category==="emergency" ||
    (category==="aircraft" && !soloAircraft.has(id));
}

// The authoritative model catalog marks the driver/passenger area, not
// exposed cargo beds, decorative roll bars, or vehicles with a real canopy.
export function isRooflessCompanionCar(car) {
  const id = car?.modelId ?? car?.carId ?? car?.spec?.id;
  return VEHICLE_SPECS[id]?.roofless === true;
}

export function companionVehicleApproach(observer, map) {
  const approach = evaluateNightWorkerApproach(observer);
  const car = observer?.vehicle;
  if ((approach.verdict === "accept" || approach.reason === "beater") && isRooflessCompanionCar(car))
    return {verdict:"reject",reason:"roofless"};
  if (approach.verdict !== "accept") return approach;
  if (!hasCompanionSeat(car.modelId ?? car.carId ?? car.spec?.id))
    return {verdict:"reject",reason:"unsupported_car"};
  if (!isOnLandOrBridge(car.x,car.z,0,map))
    return {verdict:"reject",reason:"unusable"};
  return approach;
}
export function companionCarProblem(car, map) {
  const {verdict,reason} = companionVehicleApproach({vehicle:car},map);
  if (verdict === "accept") return null;
  return reason === "unsupported_car" ? reason : "reject_" + reason;
}
