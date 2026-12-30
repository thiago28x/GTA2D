// Conservative, bake-local 16-pixel buckets. Keep input order: service
// finishes use the last overlapping zone, home finishes use the first, and
// light accumulation order is part of the original byte-level result.
export const FLOOR_RASTER_TILE = 16;

function axisTiles(samples) {
  return Array.from({ length: Math.ceil(samples.length / FLOOR_RASTER_TILE) }, (_, i) => {
    const a = samples[i * FLOOR_RASTER_TILE];
    const b = samples[Math.min((i + 1) * FLOOR_RASTER_TILE, samples.length) - 1];
    return [Math.min(a, b), Math.max(a, b)];
  });
}

export function floorRasterBuckets(xs, zs, entries, boundsOf) {
  const xTiles = axisTiles(xs), zTiles = axisTiles(zs);
  const rows = zTiles.map(() => xTiles.map(() => []));
  const guard = 1e-6; // Boundary roundoff from rotated half-extents.
  for (const entry of entries) {
    const bounds = boundsOf(entry);
    const bounded = bounds.length === 4 && bounds.every(Number.isFinite) &&
      bounds[0] <= bounds[2] && bounds[1] <= bounds[3];
    const [left, back, right, front] = bounds;
    for (const [j, [z0, z1]] of zTiles.entries()) {
      if (bounded && (z1 < back - guard || z0 > front + guard)) continue;
      const row = rows[j];
      for (const [i, [x0, x1]] of xTiles.entries()) {
        if (!bounded || !(x1 < left - guard || x0 > right + guard)) row[i].push(entry);
      }
    }
  }
  return rows;
}
