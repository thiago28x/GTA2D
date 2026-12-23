// The ordinary gameplay/editor cell domain fits signed 15 bits per axis.
// Exact non-negative 30-bit integer keys avoid transient string allocations;
// unusual coordinates retain the original string form without collisions.
export function spatialCellKey(cx, cz) {
  if (Number.isInteger(cx) && Number.isInteger(cz) &&
      cx >= -16384 && cx < 16384 && cz >= -16384 && cz < 16384) {
    return ((cx + 16384) << 15) | (cz + 16384);
  }
  return `${cx},${cz}`;
}
