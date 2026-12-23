import { spatialCellKey } from "./spatial-cell-key.js";

// Exact authored road height narrow phase + conservative static broad phase.
// Keep joint polygons in the full scan: only a few exist on current maps, and
// their epsilon-inclusive convex containment must not be approximated.
const EPSILON = 1e-6;
const CELL_SIZE = 24;
const MIN_INDEX_SPANS = 96;
const NO_SPANS = Object.freeze([]);

export function createRoadSpanIndex(spans) {
  if (spans.length < MIN_INDEX_SPANS) return null;
  const buckets = new Map();
  let entries = 0;
  for (const s of spans) {
    const { x, z, ux, uz, len, half, pad, start, end } = s;
    if (![x,z,ux,uz,len,half,pad,start,end].every(Number.isFinite) ||
        Math.max(Math.abs(x), Math.abs(z), len, half) > 1e9) return null;
    // A raised span may have slanted ends; bound the maximum longitudinal
    // extension over its entire lateral width. Include the narrow-phase
    // epsilon and a small roundoff cushion at cell boundaries.
    const side = half + EPSILON;
    const extension = Math.max(Math.abs(pad), side * Math.abs(start), side * Math.abs(end)) + 1e-4;
    const x1 = x + ux * len, z1 = z + uz * len;
    const dx = extension * Math.abs(ux) + side * Math.abs(uz) + 1e-4;
    const dz = extension * Math.abs(uz) + side * Math.abs(ux) + 1e-4;
    const minX = Math.floor((Math.min(x,x1) - dx) / CELL_SIZE);
    const maxX = Math.floor((Math.max(x,x1) + dx) / CELL_SIZE);
    const minZ = Math.floor((Math.min(z,z1) - dz) / CELL_SIZE);
    const maxZ = Math.floor((Math.max(z,z1) + dz) / CELL_SIZE);
    const count = (1 + maxX - minX) * (1 + maxZ - minZ);
    if (![minX,maxX,minZ,maxZ].every(Number.isSafeInteger) || count > 4096 || count < 1 ||
        entries + count > 1000000) return null; // pathological custom maps retain the old scan
    entries += count;
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const key = spatialCellKey(cx, cz);
        let bucket = buckets.get(key);
        if (!bucket) buckets.set(key, bucket = []);
        bucket.push(s);
      }
    }
  }
  return (x, z) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return spans;
    return buckets.get(spatialCellKey(Math.floor(x / CELL_SIZE), Math.floor(z / CELL_SIZE))) ?? NO_SPANS;
  };
}

export function sampleRoadHeight(x, z, data, index = null) {
  let height = -1;
  for (const joint of data.joints) {
    // Inclusive convex containment also supports the exact seam and curb edges.
    const ring = joint.deck;
    let inside = true;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i+1) % ring.length];
      if ((b[0]-a[0])*(z-a[1]) - (b[1]-a[1])*(x-a[0]) < -EPSILON) {
        inside = false;
        break;
      }
    }
    if (inside) height = Math.max(height, joint.height);
  }
  for (const s of index ? index(x,z) : data.spans) {
    const dx = x-s.x, dz = z-s.z;
    const along = dx*s.ux+dz*s.uz;
    const lateral = dx*s.uz-dz*s.ux;
    if (Math.abs(lateral) > s.half+EPSILON) continue;
    const raised = s.heights[s.i] || s.heights[s.i+1];
    const start = raised ? -lateral*s.start : -s.pad;
    const end = s.len + (raised ? -lateral*s.end : s.pad);
    if (along < start-EPSILON || along > end+EPSILON) continue;
    const t = Math.max(0, Math.min(1, (along-start)/Math.max(EPSILON,end-start)));
    height = Math.max(height, s.heights[s.i]*(1-t)+s.heights[s.i+1]*t);
  }
  return height;
}
