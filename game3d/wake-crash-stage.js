import { getAssetApproxSize } from "../shared/island-layout.js";
import { getRoadLayout } from "../shared/road-furniture.js";
import { WAKE_TRAILER_ID } from "../shared/wake-up-broke.js";

const NOSE = 1.59; // Corsa Wind model, center to front bumper.
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const APPROACH_SIDE_OFFSET = 11;

function roadPoint(target, roads) {
  let closest = null;
  for (const road of roads) {
    if (!road.spec.lanes || road.spec.hasMedian) continue;
    const points = road.samples;
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1];
      const dx = points[i][0] - ax, dz = points[i][1] - az;
      const length = Math.hypot(dx, dz);
      if (!length) continue;
      const t = clamp(((target.x - ax) * dx + (target.z - az) * dz) / (length * length), 0, 1);
      const x = ax + dx * t, z = az + dz * t;
      const distance = Math.hypot(x - target.x, z - target.z);
      if (!closest || distance < closest.distance) closest = { x, z, distance, dx: dx / length, dz: dz / length };
    }
  }
  return closest;
}

/** Real trailer placement; the story pin guides the approach, not the wall. */
export function wakeCrashStage(map, approach) {
  const trailer = map.objects.find(({ id, deleted }) => id === WAKE_TRAILER_ID && !deleted);
  if (!trailer) throw new Error("Opening cutscene needs Travis's trailer.");
  const [tx, , tz] = trailer.pos;
  const heading = trailer.rotY || 0;
  const sin = Math.sin(heading), cos = Math.cos(heading);
  const scale = trailer.scale || 1;
  const size = getAssetApproxSize(trailer.assetType, trailer.seed, scale);
  // The double-wide shell sits 0.8m back on its decorative lot pad.
  // Use its actual rear siding, not the noticeably larger lot bounds.
  const doubleWide = size.presetKey === "trailer_double_wide";
  const halfWidth = doubleWide ? 5.2 * scale : size.body?.halfW ?? size.radiusX;
  const rear = doubleWide ? -3.12 * scale : (size.body?.offsetZ ?? 0) - (size.body?.halfD ?? size.radiusZ);
  const trailerLocal = (side, fore) => ({
    x: tx + cos * side + sin * fore, z: tz - sin * side + cos * fore,
  });
  const approachSide = (approach.x - tx) * cos - (approach.z - tz) * sin;
  const approachFore = (approach.x - tx) * sin + (approach.z - tz) * cos;
  const impactSide = clamp(approachSide * .18, -halfWidth * .64, halfWidth * .64);
  const impact = trailerLocal(impactSide, rear);
  const stop = trailerLocal(impactSide, rear - NOSE);
  const point = (fore, left) => ({
    x: stop.x + sin * fore + cos * left, z: stop.z + cos * fore - sin * left,
  });

  const side = Math.sign(approachSide) || -1;
  const startTarget = trailerLocal(side * APPROACH_SIDE_OFFSET, Math.min(approachFore - 3.2, rear - 6));
  const road = roadPoint(startTarget, getRoadLayout(map).sampledRoads);
  const start = road && road.distance < 8 ? { x: road.x, z: road.z } : startTarget;
  const direction = road ? Math.sign((road.dx * cos - road.dz * sin) * -side) || 1 : 1;
  const startDx = road && road.distance < 8 ? road.dx * direction : -cos * side;
  const startDz = road && road.distance < 8 ? road.dz * direction : sin * side;
  const control1 = { x: start.x + startDx * 5.8, z: start.z + startDz * 5.8 };
  const control2 = point(-3.7, 0);

  return { heading, point, stop, impact, at(progress) {
    const t = clamp(progress, 0, 1);
    const s = 1 - t;
    const coord = (key) => s ** 3 * start[key] + 3 * s * s * t * control1[key]
      + 3 * s * t * t * control2[key] + t ** 3 * stop[key];
    const velocity = (key) => s * s * (control1[key] - start[key])
      + 2 * s * t * (control2[key] - control1[key]) + t * t * (stop[key] - control2[key]);
    return { x: coord("x"), z: coord("z"), heading: Math.atan2(velocity("x"), velocity("z")) };
  } };
}

// Mirrors game3d/player.js: +X is the left (driver) door when +Z is forward.
export const WAKE_SEAT_SIDE = Object.freeze({ "travis-philips": 1, "luana-caminos": -1 });
export function wakeLuanaLoop(t) {
  const phase = t * 1.65;
  return { fore: -.86 + Math.sin(phase) * 1.07, left: -3.15 + Math.cos(phase) * .8 };
}
