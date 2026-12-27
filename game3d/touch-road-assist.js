// Client-only steering input, not a position correction. The exact applied
// steer is sent through the normal car simulation and prediction packet.
import { MOBILE_DRIVE_TUNING } from "../shared/mobile-drive-tuning.js";
const CELL = 12;
const KEY = "turboViceRoadAssistV1";
const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));

export function readRoadAssist(storage) {
  try { return storage.getItem(KEY) !== "off"; } catch { return true; }
}

export function buildTouchRoadAssist({ sampledRoads, junctions }) {
  const cells = new Map();
  for (const entry of sampledRoads) {
    const { id, samples, spec, width } = entry;
    // No attraction to sand, single-lane paths, or across a divided median.
    if (spec.surface !== "asphalt" || spec.lanes !== 2 || spec.hasMedian) continue;
    let total = 0;
    const segments = [];
    for (let i = 1; i < samples.length; i++) {
      const [ax, az] = samples[i - 1], [bx, bz] = samples[i];
      const length = Math.hypot(bx - ax, bz - az);
      if (!length) continue;
      segments.push({ id, ax, az, bx, bz, length, start: total, width, road: segments,
        dx: (bx - ax) / length, dz: (bz - az) / length });
      total += length;
    }
    for (const s of segments) {
      s.total = total;
      const pad = width * 0.5;
      for (let cx = Math.floor((Math.min(s.ax, s.bx) - pad) / CELL); cx <= Math.floor((Math.max(s.ax, s.bx) + pad) / CELL); cx++) {
        for (let cz = Math.floor((Math.min(s.az, s.bz) - pad) / CELL); cz <= Math.floor((Math.max(s.az, s.bz) + pad) / CELL); cz++) {
          const key = cx + ":" + cz;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(s);
        }
      }
    }
  }
  return { cells, junctions };
}

function aheadOnRoad(road, arc) {
  for (const s of road) {
    if (arc > s.start + s.length) continue;
    const d = clamp(arc - s.start, 0, s.length);
    return { x: s.ax + s.dx * d, z: s.az + s.dz * d };
  }
  return null;
}

export function touchRoadSteer(index, car, { enabled = true, intentional = false, braking = false, strength = 1 } = {}) {
  if (!index || !enabled || !Number.isFinite(strength) || strength <= 0 || intentional || braking || car.speed < 2.4 || car.speed > 23 ||
      car.engineLocked || car.sinking || car.damage?.exploded) return 0;
  const { x, z, heading, speed } = car;
  const look = clamp(speed * 0.38, 2.5, 6.5);
  const fx = Math.sin(heading), fz = Math.cos(heading);
  // Release before the nose reaches a junction. Reacquire only once
  // fully established on the new road, without choosing a turn.
  for (const j of index.junctions) {
    const r = j.radius + 1.6;
    if ((x - j.x) ** 2 + (z - j.z) ** 2 <= r * r ||
        (x + fx * look - j.x) ** 2 + (z + fz * look - j.z) ** 2 <= r * r) return 0;
  }
  const candidates = index.cells.get(Math.floor(x / CELL) + ":" + Math.floor(z / CELL)) ?? [];
  let best, along, d2 = Infinity;
  for (const s of candidates) {
    const d = clamp((x - s.ax) * s.dx + (z - s.az) * s.dz, 0, s.length);
    const dist = (x - s.ax - s.dx * d) ** 2 + (z - s.az - s.dz * d) ** 2;
    if (dist < d2) { best = s; along = d; d2 = dist; }
  }
  // The car must already be on asphalt, not alongside it or in a driveway.
  if (!best || d2 >= (best.width * 0.5 - 0.50) ** 2) return 0;
  const forward = best.dx * fx + best.dz * fz >= 0 ? 1 : -1;
  const roadHeading = Math.atan2(best.dx * forward, best.dz * forward);
  if (Math.abs(angleDelta(roadHeading, heading)) > 0.36) return 0;
  const arc = best.start + along;
  if (arc < 1.2 || best.total - arc < 1.2 ||
      arc + forward * look < 1.2 || arc + forward * look > best.total - 1.2) return 0;
  const next = aheadOnRoad(best.road, arc + forward * look);
  if (!next) return 0;
  const cx = best.ax + best.dx * along, cz = best.az + best.dz * along;
  const tangent = Math.atan2(next.x - cx, next.z - cz);
  if (Math.abs(angleDelta(tangent, heading)) > 0.48) return 0;
  const lateral = ((x - cx) * best.dz - (z - cz) * best.dx) * forward;
  // Ease away from the curb without pulling across the central divider or
  // picking a neighbouring lane. A car already near the middle gets no pull.
  const edge = Math.max(0, Math.abs(lateral) - best.width * 0.25);
  const correction = clamp(edge * Math.sign(lateral) * 0.21, -0.13, 0.13);
  return clamp(angleDelta(tangent - correction, heading) * 0.58, -0.13, 0.13)
    * Math.min(MOBILE_DRIVE_TUNING.roadAssist.max / 100, strength);
}
