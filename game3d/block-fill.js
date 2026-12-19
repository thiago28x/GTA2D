import clip from "./vendor/polygon-clipping.js";
import { capsule } from "./land-brush.js";
import { getRoadLayout } from "../shared/road-furniture.js";
import { landParts } from "../shared/island-map-schema.js";
import { isPointInPolygon2D } from "../shared/island-math.js";

function round2(n) {
  return Math.round(n * 100) / 100;
}

function closedRing(ring) {
  if (!ring || ring.length < 3) return [];
  const last = ring[ring.length - 1];
  const first = ring[0];
  const pts = Math.hypot(last[0] - first[0], last[1] - first[1]) < 1e-6 ? ring.slice(0, -1) : ring.slice();
  return pts.length >= 3 ? pts : [];
}

function perpendicularDistance(pt, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const len = Math.hypot(dx, dz);
  if (len < 1e-8) return Math.hypot(pt[0] - a[0], pt[1] - a[1]);
  return Math.abs((pt[0] - a[0]) * dz - (pt[1] - a[1]) * dx) / len;
}

function dpSimplify(pts, eps) {
  if (pts.length <= 2) return pts;
  let maxDist = 0, index = 0;
  const end = pts.length - 1;
  for (let i = 1; i < end; i++) {
    const d = perpendicularDistance(pts[i], pts[0], pts[end]);
    if (d > maxDist) { maxDist = d; index = i; }
  }
  if (maxDist <= eps) return [pts[0], pts[end]];
  const left = dpSimplify(pts.slice(0, index + 1), eps);
  const right = dpSimplify(pts.slice(index), eps);
  return left.slice(0, -1).concat(right);
}

export function simplifyClosedRing(ring, epsilon = 0.12, maxVerts = 512) {
  const pts = closedRing(ring);
  if (pts.length <= 3) return pts.map(([x, z]) => [round2(x), round2(z)]);
  let eps = epsilon;
  let simplified = pts;
  for (let pass = 0; pass < 6; pass++) {
    const open = [...pts, pts[0]];
    const res = dpSimplify(open, eps);
    simplified = res.slice(0, -1);
    if (simplified.length <= maxVerts) break;
    eps *= 1.8;
  }
  if (simplified.length < 3) simplified = pts.slice(0, 3);
  return simplified.map(([x, z]) => [round2(x), round2(z)]);
}

function ringBBox(ring) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minZ, maxZ };
}

let cachedKey = null;
let cachedBlocks = null;

function buildCacheKey(map) {
  const t = map?.terrain;
  const r = map?.roads;
  const poly = t?.polygon;
  const paths = r?.paths;
  const polySig = poly ? `${poly.length}:${poly[0]?.[0]},${poly[0]?.[1]}:${poly[poly.length - 1]?.[0]},${poly[poly.length - 1]?.[1]}` : "0";
  const pathSig = paths
    ? paths.map(p => `${p.id}:${p.type}:${p.points?.length || 0}:${p.points?.[0]?.[0] ?? 0},${p.points?.[0]?.[1] ?? 0}`).join("|")
    : "legacy";
  const bwSig = t?.beachWidths ? t.beachWidths.length : 0;
  return `${map?.regionId || ""}|${polySig}|${bwSig}|${pathSig}`;
}

/**
 * Partition the island land polygon into road-bounded city blocks (also keeping
 * coastal beach strips uncut so Fill Block never paves over sandy beaches).
 */
export function computeIslandBlocks(map) {
  const terrain = map?.terrain;
  if (!terrain?.polygon || terrain.polygon.length < 3) return [];
  const key = buildCacheKey(map);
  if (key === cachedKey && cachedBlocks) return cachedBlocks;

  const land = landParts(terrain).map(part =>
    part.map(ring => {
      const pts = closedRing(ring);
      return pts.length >= 3 ? [...pts, pts[0]] : null;
    }).filter(Boolean)
  ).filter(part => part.length > 0);
  if (!land.length) return [];

  const cutters = [];
  const { sampledRoads } = getRoadLayout(map);
  for (const { samples, width } of sampledRoads) {
    // Cut at the asphalt edge (half road width) so paved plazas tuck cleanly under sidewalks.
    const halfW = Math.max(1.2, (Number(width) || 6) * 0.5);
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1], b = samples[i];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.05) continue;
      cutters.push([capsule(a, b, halfW, 6)]);
    }
  }

  // Keep coastal beach rims sandy so Fill Block stops cleanly at the beach edge.
  const poly = terrain.polygon;
  const widths = terrain.beachWidths;
  if (Array.isArray(widths) && widths.length === poly.length) {
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      const w = Math.max(widths[i] || 0, widths[j] || 0);
      if (w <= 0.5) continue;
      cutters.push([capsule(poly[i], poly[j], w, 6)]);
    }
  }

  let pieces = land;
  if (cutters.length) {
    try {
      pieces = clip.difference(land, ...cutters);
    } catch {
      pieces = land;
    }
  }

  const blocks = [];
  for (const part of pieces) {
    const outer = simplifyClosedRing(part[0], 0.12, 512);
    if (outer.length < 3) continue;
    const holes = part.slice(1).map(h => closedRing(h)).filter(h => h.length >= 3);
    blocks.push({ outer, holes, bbox: ringBBox(outer) });
  }

  cachedKey = key;
  cachedBlocks = blocks;
  return blocks;
}

export function clearBlockCache() {
  cachedKey = null;
  cachedBlocks = null;
}

/** Find the road-bounded city block outer ring containing (x, z), or null. */
export function findBlockAt(x, z, map) {
  const blocks = computeIslandBlocks(map);
  for (const block of blocks) {
    const { minX, maxX, minZ, maxZ } = block.bbox;
    if (x < minX || x > maxX || z < minZ || z > maxZ) continue;
    if (!isPointInPolygon2D(x, z, block.outer)) continue;
    if (block.holes.some(h => isPointInPolygon2D(x, z, h))) continue;
    return block.outer;
  }
  return null;
}
