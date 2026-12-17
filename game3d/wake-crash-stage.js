import { getAssetApproxSize } from "../shared/island-layout.js";
import { isOnLandOrBridge } from "../shared/island-math.js";
import { WAKE_TRAILER_ID } from "../shared/wake-up-broke.js";

const NOSE = 1.59; // Corsa Wind model, center to front bumper.
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const WAKE_CRASH_AT = 1.60;
export const WAKE_CRASH_SPEED = 34; // m/s; an abrupt, fast scripted run-in.

/** The trailer's saved transform owns the impact point, not a fake wall. */
export function wakeCrashStage(map, approach) {
  const trailer = map.objects.find(({ id, deleted }) => id === WAKE_TRAILER_ID && !deleted);
  if (!trailer) throw new Error("Opening cutscene needs Travis's trailer.");
  const [tx, , tz] = trailer.pos;
  const heading = trailer.rotY || 0;
  const sin = Math.sin(heading), cos = Math.cos(heading);
  const scale = trailer.scale || 1;
  const size = getAssetApproxSize(trailer.assetType, trailer.seed, scale);
  // Compatibility for pre-motorhome saves. The new motorhome's own collision
  // dimensions match the long side of its body, not a decorative lot pad.
  const doubleWide = size.presetKey === "trailer_double_wide";
  const halfWidth = doubleWide ? 5.2 * scale : size.body?.halfW ?? size.radiusX;
  const rear = doubleWide ? -3.12 * scale : (size.body?.offsetZ ?? 0) - (size.body?.halfD ?? size.radiusZ);
  const trailerLocal = (side, fore) => ({
    x: tx + cos * side + sin * fore, z: tz - sin * side + cos * fore,
  });
  const approachSide = (approach.x - tx) * cos - (approach.z - tz) * sin;
  const impactSide = clamp(approachSide * .18, -halfWidth * .64, halfWidth * .64);
  const impact = trailerLocal(impactSide, rear);
  const stop = trailerLocal(impactSide, rear - NOSE);
  const point = (fore, left) => ({
    x: stop.x + sin * fore + cos * left, z: stop.z + cos * fore - sin * left,
  });

  // Start on clear ground as far down this one line as the lot allows.
  // The Corsa's conservative circular footprint keeps the invisible start
  // from overlapping the neighboring home across the road.
  const nearbyBodies = map.objects.flatMap((obj) => {
    if (obj === trailer || obj.deleted || obj.category !== "building" ||
        Math.hypot(obj.pos[0] - stop.x, obj.pos[2] - stop.z) > 23) return [];
    const body = getAssetApproxSize(obj.assetType, obj.seed, obj.scale || 1).body;
    return body ? [{ body, x: obj.pos[0], z: obj.pos[2],
      sin: Math.sin(obj.rotY || 0), cos: Math.cos(obj.rotY || 0) }] : [];
  });
  const blocked = (x, z) => nearbyBodies.some((other) => {
    const dx = x - other.x, dz = z - other.z;
    const side = dx * other.cos - dz * other.sin;
    const fore = dx * other.sin + dz * other.cos - other.body.offsetZ;
    return Math.hypot(Math.max(0, Math.abs(side) - other.body.halfW),
      Math.max(0, Math.abs(fore) - other.body.halfD)) < 1.78;
  });
  let runIn = 13;
  for (let distance = .5; distance <= runIn; distance += .5) {
    const { x, z } = point(-distance, 0);
    if (!isOnLandOrBridge(x, z, .45, map) || blocked(x, z)) {
      runIn = Math.max(.25, distance - .5);
      break;
    }
  }
  const at = (progress) => ({ ...point(-runIn * (1 - clamp(progress, 0, 1)), 0), heading });
  return { heading, point, stop, impact, runIn, at, atTime(seconds) {
    const progress = 1 + (seconds - WAKE_CRASH_AT) * WAKE_CRASH_SPEED / runIn;
    return {
      ...at(progress), distanceTravelled: clamp(progress, 0, 1) * runIn,
      visible: progress >= 0, hit: seconds >= WAKE_CRASH_AT,
    };
  } };
}

// Mirrors game3d/player.js: +X is the left (driver) door when +Z is forward.
export const WAKE_SEAT_SIDE = Object.freeze({ "travis-philips": 1, "luana-caminos": -1 });
export function wakeLuanaLoop(t) {
  const phase = t * 1.65;
  return { fore: -.86 + Math.sin(phase) * 1.07, left: -3.15 + Math.cos(phase) * .8 };
}
