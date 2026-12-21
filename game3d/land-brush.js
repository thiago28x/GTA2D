import clip from "./vendor/polygon-clipping.js";
import { landParts, MAX_COAST_EDGES } from "../shared/island-map-schema.js";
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

function cross(a, b, p) {
  return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
}

// Replacing a corner with a chord must not cross another bank or swallow a pond.
function clearCorner(a, b, c, rings) {
  const sign = Math.sign(cross(a, b, c));
  if (!sign) return true;
  for (const ring of rings) for (const p of ring) {
    if (p === a || p === b || p === c) continue;
    if (sign * cross(a, b, p) >= 0 && sign * cross(b, c, p) >= 0 && sign * cross(c, a, p) >= 0) return false;
  }
  return true;
}

// Share the renderer's edge budget across all rings. Recompute costs after
// each pass so adjacent samples aren't both removed using stale distances.
function fitCoastline(rings) {
  let excess = rings.reduce((n, ring) => n + ring.length, 0) - MAX_COAST_EDGES;
  while (excess > 0) {
    const candidates = [];
    for (const ring of rings) {
      if (ring.length <= 3) continue;
      ring.forEach((p, i) => {
        const a = ring.at(i - 1), b = ring[(i + 1) % ring.length];
        const { dist } = closestPointOnSegment2D(...p, ...a, ...b);
        candidates.push({ ring, p, a, b, dist });
      });
    }
    const removed = new Set();
    for (const { ring, p, a, b } of candidates.sort((u, v) => u.dist - v.dist)) {
      if (ring.length <= 3 || removed.has(a) || removed.has(b) || !clearCorner(a, p, b, rings)) continue;
      ring.splice(ring.indexOf(p), 1);
      removed.add(p);
      if (--excess === 0) return;
    }
    if (!removed.size) throw new Error("Too many separate shorelines. Join islands or fill a pond to free up edges.");
  }
}

function area(ring) {
  return Math.abs(ring.reduce((sum, p, i) => sum + cross(ring[0], ring.at(i - 1), p), 0)) / 2;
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
  if (water && !original.length) return null;
  const painted = (water ? clip.difference : clip.union)(original, sweep);
  let parts = blendJoins(painted, original, dabs[0].radius, water, joins);
  if (parts.some(part => part[0].some(([x, z]) => Math.abs(x) > 500 || Math.abs(z) > 500))) {
    parts = clip.intersection(parts, [[[-500, -500], [500, -500], [500, 500], [-500, 500]]]);
  }
  const result = parts
    .map(part => part.map(cleanRing).filter(ring => ring.length >= 3))
    .filter(part => part.length);
  if (!result.length) return water ? { polygon: [], holes: [], islets: [] } : null;
  // Keep the original island editable. If the brush cut away its first
  // vertex, use the largest remaining land mass as the new coastline.
  const anchor = terrain.polygon[0];
  let main = result.findIndex(([ring]) => anchor && (isPointInPolygon2D(...anchor, ring) ||
    distanceToPolygonEdges2D(...anchor, ring) < 0.002));
  if (main < 0) {
    const areas = result.map(([ring, ...holes]) => area(ring) - holes.reduce((n, h) => n + area(h), 0));
    main = areas.indexOf(Math.max(...areas));
  }
  fitCoastline(result.flat());
  const [[polygon, ...holes]] = result.splice(main, 1);
  return { polygon, holes, islets: result };
}
