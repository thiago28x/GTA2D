import { spatialCellKey } from "./spatial-cell-key.js";

// One authoritative traffic snapshot per NPC tick. Insert each vehicle into
// every cell its *existing* impact/dodge distance precheck could reach. Query
// order is original movingVehicles order (first hit and dodge RNG unchanged).
// Local drivable cars can move during NPC routines, so callers must explicitly
// opt in only while all indexed traffic positions remain fixed.
const CELL = 16;
const EMPTY = Object.freeze([]);
const MAX_COORD = 1e7;

export function createFixedNpcTrafficCandidates(vehicles, dodgeDistance) {
  if (vehicles.length < 16 || !(Number.isFinite(dodgeDistance) && dodgeDistance >= 0)) return null;
  const cells = new Map();
  for (const v of vehicles) {
    const radius = v.spec?.radius ?? 2.2;
    if (![v.x, v.z, radius].every(Number.isFinite) || Math.abs(v.x) > MAX_COORD || Math.abs(v.z) > MAX_COORD) return null;
    const reach = Math.max(dodgeDistance, Math.abs(radius + 1.5)) + 1e-6;
    const minX = Math.floor((v.x - reach) / CELL), maxX = Math.floor((v.x + reach) / CELL);
    const minZ = Math.floor((v.z - reach) / CELL), maxZ = Math.floor((v.z + reach) / CELL);
    if (![minX, maxX, minZ, maxZ].every(Number.isSafeInteger) ||
       (maxX - minX + 1) * (maxZ - minZ + 1) > 256) return null;
    for (let x = minX; x <= maxX; x++) for (let z = minZ; z <= maxZ; z++) {
      const key = spatialCellKey(x, z);
      let bucket = cells.get(key);
      if (!bucket) cells.set(key, bucket = []);
      bucket.push(v);
    }
  }
  return (x, z) => Number.isFinite(x) && Number.isFinite(z) && Math.abs(x) <= MAX_COORD && Math.abs(z) <= MAX_COORD
    ? cells.get(spatialCellKey(Math.floor(x / CELL), Math.floor(z / CELL))) ?? EMPTY : vehicles;
}
