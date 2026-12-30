import { SATURATED_SHORE_DISTANCE, saturatedShoreBounds } from "./water-shore-bounds.js";

// One RGBA32F texture: one header texel per cell, then four packed edge IDs
// per texel. Kept under 1 MiB per map and within WebGL2's minimum max size.
export const SHORE_INDEX_TEXTURE_WIDTH = 512;
const MAX_TEXTURE_HEIGHT = 128;
const MAX_TEXELS = SHORE_INDEX_TEXTURE_WIDTH * MAX_TEXTURE_HEIGHT;
const CELL_SIZE = 16;
const MAX_AXIS_CELLS = 128;
// Conservative guard for Float32 reprojection, cell selection and x-at-z math.
const PAD = 2;
const nearestFlag = 1;
const parityFlag = 2;

function segmentDistSq(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  const t = lenSq > 1e-8
    ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq))
    : 0;
  return (x - (ax + t * dx)) ** 2 + (z - (az + t * dz)) ** 2;
}

export function buildShoreIndex(edgeData, count) {
  const bounds = saturatedShoreBounds(edgeData, count);
  if (!bounds || count < 32) return null;
  const ox = Math.floor((bounds[0] - PAD) / CELL_SIZE) * CELL_SIZE;
  const oz = Math.floor((bounds[1] - PAD) / CELL_SIZE) * CELL_SIZE;
  const nx = Math.ceil((bounds[2] + PAD - ox) / CELL_SIZE);
  const nz = Math.ceil((bounds[3] + PAD - oz) / CELL_SIZE);
  if (nx > MAX_AXIS_CELLS || nz > MAX_AXIS_CELLS) return null;
  const headerCount = nx * nz;
  const packed = new Float32Array(MAX_TEXELS * 4);
  let next = headerCount * 4;
  let maxCandidates = 0;
  const edges = Array.from({ length: count }, (_, i) => {
    const a = i * 4;
    const ax = edgeData[a], az = edgeData[a + 1], bx = edgeData[a + 2], bz = edgeData[a + 3];
    return { id: i, ax, az, bx, bz, x0: Math.min(ax, bx), z0: Math.min(az, bz),
      x1: Math.max(ax, bx), z1: Math.max(az, bz) };
  });

  for (let j = 0; j < nz; j++) {
    const z0 = oz + j * CELL_SIZE, z1 = z0 + CELL_SIZE;
    const row = edges.filter(e => e.z1 >= z0 - SATURATED_SHORE_DISTANCE - PAD &&
      e.z0 <= z1 + SATURATED_SHORE_DISTANCE + PAD);
    for (let i = 0; i < nx; i++) {
      const x0 = ox + i * CELL_SIZE, x1 = x0 + CELL_SIZE;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      let centerDistSq = SATURATED_SHORE_DISTANCE ** 2;
      for (const e of row) {
        const dx = Math.max(0, e.x0 - cx, cx - e.x1);
        const dz = Math.max(0, e.z0 - cz, cz - e.z1);
        if (dx * dx + dz * dz <= centerDistSq + PAD)
          centerDistSq = Math.min(centerDistSq, segmentDistSq(cx, cz, e.ax, e.az, e.bx, e.bz));
      }
      // The distance to a fixed segment is 1-Lipschitz. The nearest segment
      // at the cell center supplies an upper bound everywhere in the cell.
      const reach = Math.min(SATURATED_SHORE_DISTANCE,
        Math.sqrt(centerDistSq) + Math.SQRT2 * CELL_SIZE / 2) + PAD;
      const reachSq = reach * reach;
      const begin = next;
      let inside = false;
      for (const e of row) {
        const dx = Math.max(0, x0 - e.x1, e.x0 - x1);
        const dz = Math.max(0, z0 - e.z1, e.z0 - z1);
        let flags = dx * dx + dz * dz <= reachSq ? nearestFlag : 0;
        // Exact even/odd ray test, including all rings. Compress edges that
        // provably cross every right-going ray through the cell to one bit.
        if (e.z0 !== e.z1 && e.z1 >= z0 - PAD && e.z0 <= z1 + PAD && e.x1 >= x0 - PAD) {
          if (e.x0 > x1 + PAD && e.z0 < z0 - PAD && e.z1 > z1 + PAD) inside = !inside;
          else flags |= parityFlag;
        }
        if (flags) {
          if (next === packed.length) return null;
          packed[next++] = e.id * 4 + flags;
        }
      }
      const candidates = next - begin;
      maxCandidates = Math.max(maxCandidates, candidates);
      const header = (j * nx + i) * 4;
      packed[header] = begin;
      packed[header + 1] = candidates;
      packed[header + 2] = +inside;
    }
  }

  // Skip a pathological index that adds bookkeeping with little filtering.
  if ((next - headerCount * 4) / headerCount >= count * .75) return null;
  const height = Math.ceil(next / (SHORE_INDEX_TEXTURE_WIDTH * 4));
  return { data: packed.slice(0, height * SHORE_INDEX_TEXTURE_WIDTH * 4),
    height, cellSize: CELL_SIZE, origin: [ox, oz], size: [nx, nz], maxCandidates };
}
