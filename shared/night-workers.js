import { districtAt } from "./island-zones.js";
import { isOnLandOrBridge } from "./island-math.js";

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
      sourceId: obj.id ?? obj.assetType,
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
        sourceId: `poor_${node.id ?? i}`,
      });
      added++;
    }
  }

  return spots;
}
