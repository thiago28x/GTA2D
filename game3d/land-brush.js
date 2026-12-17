import clip from "./vendor/polygon-clipping.js";
import { landParts, MAX_COAST_EDGES, MAX_TERRAIN_POLYGON_VERTS } from "../shared/island-map-schema.js";
import { distanceToPolygonEdges2D, isPointInPolygon2D, onCustomLand } from "../shared/island-math.js";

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

export function growLand(terrain, a, b, radius) {
  const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (onCustomLand(...a, radius + span, terrain)) return null;
  const parts = landParts(terrain);
  const result = clip.union(parts, [capsule(a, b, radius)])
    .map(part => part.map(cleanRing).filter(ring => ring.length >= 3))
    .filter(part => part.length);
  // Keep the original island editable even when a new patch is farther west.
  const anchor = terrain.polygon[0];
  const main = result.findIndex(([ring]) => isPointInPolygon2D(...anchor, ring) ||
    distanceToPolygonEdges2D(...anchor, ring) < 0.002);
  if (main < 0) throw new Error("Could not resolve the coastline. Undo or try a shorter stroke.");
  const [[polygon, ...holes]] = result.splice(main, 1);
  const count = [polygon, ...holes, ...result.flat()].reduce((n, ring) => n + ring.length, 0);
  if (polygon.length > MAX_TERRAIN_POLYGON_VERTS || count > MAX_COAST_EDGES) {
    throw new Error("Coastline vertex limit reached. Undo or use a larger brush.");
  }
  return { polygon, holes, islets: result };
}

export function carveWater(terrain, a, b, radius) {
  const result = clip.difference(landParts(terrain), [capsule(a, b, radius)])
    .map(part => part.map(cleanRing).filter(ring => ring.length >= 3))
    .filter(part => part.length);
  const anchor = terrain.polygon[0];
  const main = result.findIndex(([ring]) => isPointInPolygon2D(...anchor, ring) ||
    distanceToPolygonEdges2D(...anchor, ring) < 0.002);
  if (main < 0) throw new Error("Water brush would remove the whole island. Undo or use a smaller brush.");
  const [[polygon, ...holes]] = result.splice(main, 1);
  const count = [polygon, ...holes, ...result.flat()].reduce((n, ring) => n + ring.length, 0);
  if (polygon.length > MAX_TERRAIN_POLYGON_VERTS || count > MAX_COAST_EDGES) {
    throw new Error("Coastline vertex limit reached. Undo or use a larger brush.");
  }
  return { polygon, holes, islets: result };
}
