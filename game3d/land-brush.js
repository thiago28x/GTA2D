import clip from "./vendor/polygon-clipping.js";
import { landParts, MAX_COAST_EDGES, MAX_TERRAIN_POLYGON_VERTS } from "../shared/island-map-schema.js";
import { distanceToPolygonEdges2D, isPointInPolygon2D, onCustomLand } from "../shared/island-math.js";
import { closestPointOnSegment2D } from "../shared/road-network.js";

const round = n => Math.round(n * 1000) / 1000;

// Sweep the same regular polygon between samples. Matching caps avoid cracks at turns.
export function capsule(a, b, r) {
  const sides = 24;
  const points = [];
  for (let i = 0; i < sides; i++) {
    const angle = i * Math.PI * 2 / sides;
    const dx = Math.cos(angle) * r, dz = Math.sin(angle) * r;
    for (const [x, z] of [a, b]) points.push([round(x + dx), round(z + dz)]);
  }
  points.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  function half(list) {
    const hull = [];
    for (const p of list) {
      while (hull.length >= 2) {
        const q = hull.at(-2), t = hull.at(-1);
        if ((t[0] - q[0]) * (p[1] - q[1]) > (t[1] - q[1]) * (p[0] - q[0])) break;
        hull.pop();
      }
      hull.push(p);
    }
    return hull.slice(0, -1);
  }
  return half(points).concat(half(points.reverse()));
}

function cleanRing(closed) {
  const ring = [];
  for (const p of closed.slice(0, -1)) {
    const [x, z] = p.map(round);
    const prev = ring.at(-1);
    if (!prev || prev[0] !== x || prev[1] !== z) ring.push([x, z]);
  }
  if (ring.length && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1]) ring.pop();
  return ring;
}

// Follow a shoulder of the join across short coastline edges, stopping at
// the next corner so a small cove can't pull the curve around a bend.
function shoulder(ring, i, step, length, water) {
  const path = [];
  let prev = ring[i];
  for (let n = 1; n < ring.length; n++) {
    const next = ring[(i + step * n + ring.length) % ring.length];
    const dx = next[0] - prev[0], dz = next[1] - prev[1];
    const span = Math.hypot(dx, dz);
    if (path.length) {
      const ax = prev[0] - ring[i][0], az = prev[1] - ring[i][1];
      if (ax * dx + az * dz < 0.6 * Math.hypot(ax, az) * span) break;
    }
    if (span >= length) {
      // Overlap by 2 mm instead of clipping nearly coincident partial edges.
      const inset = step * (water ? -0.002 : 0.002);
      path.push([prev[0] + (dx * length - dz * inset) / span,
                 prev[1] + (dz * length + dx * inset) / span]);
      break;
    }
    path.push(next);
    length -= span;
    prev = next;
  }
  return path;
}

// Only blend corners where one edge follows the old shore and the other
// follows the brush. Keep detached strokes and pre-existing bays intact.
function blendJoins(parts, original, radius, water, joins) {
  const shores = original.flat(), patches = [];
  const onShore = (a, b) => shores.some(ring =>
    distanceToPolygonEdges2D((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, ring) < 0.002);
  for (const closed of parts.flat()) {
    const ring = closed.slice(0, -1);
    ring.forEach((p, i) => {
      const prev = ring.at(i - 1), next = ring[(i + 1) % ring.length];
      const ax = prev[0] - p[0], az = prev[1] - p[1];
      const bx = next[0] - p[0], bz = next[1] - p[1];
      const cross = ax * bz - az * bx;
      if ((water ? -cross : cross) <= 0.5 * Math.hypot(ax, az) * Math.hypot(bx, bz)) return;
      const prevOnShore = onShore(p, prev);
      if (prevOnShore === onShore(p, next)) return;
      const side = prevOnShore ? -1 : 1;
      const shore = shoulder(ring, i, side, radius * 1.25, water);
      const brush = shoulder(ring, i, -side, radius * 0.85, water);
      const a = shore.at(-1), b = brush.at(-1);
      // Pull the quadratic control point back along the shore so the
      // other end meets the rounded brush flank without a second kink.
      const control = p.map((x, k) => x + (a[k] - x) * 0.18);
      const curve = [];
      for (let j = 1; j < 6; j++) {
        const t = j / 6, u = 1 - t;
        curve.push(a.map((x, k) => u * u * x + 2 * u * t * control[k] + t * t * b[k]));
      }
      patches.push([[p, ...shore, ...curve, ...brush.reverse()]]);
      if (!water) {
        // Start just offshore so the sand tapers out where the curve begins.
        const width = Math.max(1, radius * 0.32);
        const dx = a[0] - p[0], dz = a[1] - p[1];
        const offset = side * width / Math.hypot(dx, dz);
        const start = [a[0] + dz * offset, a[1] - dx * offset];
        joins.push({ radius: width, points: [...start, ...p, ...b].map(round) });
      }
    });
  }
  if (!patches.length) return parts;
  return (water ? clip.difference : clip.union)(parts, patches);
}

// If a stroke would exceed the save limit, drop the straightest samples first.
// Skip neighbors of removed points so the 5 cm tolerance cannot accumulate.
function fitCoastline(ring, limit) {
  if (ring.length <= limit) return ring;
  const candidates = ring.map((p, i) => {
    const prev = ring.at(i - 1), next = ring[(i + 1) % ring.length];
    const { dist, t } = closestPointOnSegment2D(...p, ...prev, ...next);
    return { i, dist, t };
  }).filter(({ dist, t }) => dist <= 0.05 && t > 0 && t < 1);
  const removed = new Set();
  for (const { i } of candidates.sort((a, b) => a.dist - b.dist)) {
    if (removed.has((i + ring.length - 1) % ring.length) || removed.has((i + 1) % ring.length)) continue;
    removed.add(i);
    if (ring.length - removed.size <= limit) break;
  }
  return ring.filter((_, i) => !removed.has(i));
}

export function growLand(terrain, a, b, radius) {
  return applyLandStroke(terrain, [{ a, b, radius }], false);
}

export function carveWater(terrain, a, b, radius) {
  return applyLandStroke(terrain, [{ a, b, radius }], true);
}

// Clip the whole swept area against the island once, including disconnected runs.
export function applyLandStroke(terrain, dabs, water, joins = []) {
  const sweep = [];
  for (const { a, b, radius } of dabs) {
    const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!water && onCustomLand(...a, radius + span, terrain)) continue;
    sweep.push([capsule(a, b, radius)]);
  }
  if (!sweep.length) return null;
  const original = landParts(terrain);
  const painted = (water ? clip.difference : clip.union)(original, sweep);
  const result = blendJoins(painted, original, dabs[0].radius, water, joins)
    .map(part => part.map(cleanRing).filter(ring => ring.length >= 3))
    .filter(part => part.length);
  // Keep the original island editable even when a new patch is farther west.
  const anchor = terrain.polygon[0];
  const main = result.findIndex(([ring]) => isPointInPolygon2D(...anchor, ring) ||
    distanceToPolygonEdges2D(...anchor, ring) < 0.002);
  if (main < 0) throw new Error(water ? "Water brush would remove the whole island. Undo or use a smaller brush." :
    "Could not resolve the coastline. Undo or try a shorter stroke.");
  const [[outer, ...holes]] = result.splice(main, 1);
  const otherEdges = [...holes, ...result.flat()].reduce((n, ring) => n + ring.length, 0);
  const limit = Math.min(MAX_TERRAIN_POLYGON_VERTS, MAX_COAST_EDGES - otherEdges);
  const polygon = fitCoastline(outer, limit);
  if (polygon.length < 3 || polygon.length > limit) {
    throw new Error("Coastline vertex limit reached. Undo or use a larger brush.");
  }
  return { polygon, holes, islets: result };
}
