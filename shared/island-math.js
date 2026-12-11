export const ISLAND_HALF_LEN = 124; // X: -124 .. +124 (248m long)
export const BRIDGE_EXTENT = 175;   // Bridges extend out to +/-175

/**
 * Exact coastal contour of the 2x-wide elongated Key island (matching reference shape).
 * Returns { northZ, southZ } for any X in [-ISLAND_HALF_LEN, ISLAND_HALF_LEN], or null if in open ocean.
 */
export function getIslandBoundsZ(x) {
  if (Math.abs(x) > ISLAND_HALF_LEN) return null;
  const t = x / ISLAND_HALF_LEN; // -1 (West) .. +1 (East)

  // Smooth rounded end taper (wider/fuller in the middle, tapered to bridgeheads at ends)
  const taper = Math.pow(Math.max(0, 1 - t * t), 0.42);
  const halfWidth = 52 * taper + 9; // ~108m wide at center, ~18m at tips

  // Gentle organic barrier-island S-curve
  const centerShift = Math.sin(t * Math.PI) * 5.5 + t * 4.0;

  return {
    northZ: centerShift - halfWidth * 0.96,
    southZ: centerShift + halfWidth * 1.04,
  };
}

/**
 * Gentle S-curve centerline of the main east-west boulevard.
 */
export function getMainRoadZ(x) {
  const clamped = Math.max(-ISLAND_HALF_LEN, Math.min(ISLAND_HALF_LEN, x));
  const t = clamped / ISLAND_HALF_LEN;
  return Math.sin(t * Math.PI * 1.15) * 4.5 + t * 2.5;
}

export const CROSS_STREETS_X = [-82, -48, -14, 20, 54, 86];
export const NORTH_ROAD_Z = -27;
export const SOUTH_ROAD_Z = 31;

export function getNorthRoadZ(x) {
  if (x <= 20) return NORTH_ROAD_Z;
  if (x <= 54) return NORTH_ROAD_Z + ((x - 20) / 34) * 2;
  if (x <= 86) return NORTH_ROAD_Z + 2 + ((x - 54) / 32) * 6;
  return NORTH_ROAD_Z + 8;
}

/**
 * Returns the list of wooden boat docks / piers around the coastline.
 */
export function getPierDefs() {
  const piers = [];
  const southPierXs = [-96, -82, -65, -52, -38, -24, -10, 6, 22, 37, 56, 72, 88, 102];
  southPierXs.forEach((px, idx) => {
    const b = getIslandBoundsZ(px);
    if (!b) return;
    const len = idx % 3 === 0 ? 15.5 : idx % 2 === 0 ? 11.5 : 8.5;
    piers.push({ x: px, shoreZ: b.southZ, dirZ: 1, length: len, width: px === -65 || px === 37 ? 3.2 : 2.5 });
  });
  const nwPierXs = [-98, -84, -70, -56, -42];
  nwPierXs.forEach((px, idx) => {
    const b = getIslandBoundsZ(px);
    if (!b) return;
    piers.push({ x: px, shoreZ: b.northZ, dirZ: -1, length: idx % 2 === 0 ? 11.0 : 8.0, width: 2.4 });
  });
  for (const px of [12, 46, 76]) {
    const b = getIslandBoundsZ(px);
    if (!b) return;
    piers.push({ x: px, shoreZ: b.northZ, dirZ: -1, length: 14.5, width: 2.8 });
  }
  return piers;
}

const CACHED_PIERS = getPierDefs();

export function isOnPier(x, z, margin = 0.4) {
  for (let i = 0; i < CACHED_PIERS.length; i++) {
    const p = CACHED_PIERS[i];
    const halfW = Math.max(0.25, p.width * 0.5 - margin * 0.25);
    if (Math.abs(x - p.x) > halfW) continue;
    const zStart = p.shoreZ - p.dirZ * 1.0;
    const zEnd = p.shoreZ + p.dirZ * (p.length - 1.0 - margin * 0.3);
    const minZ = Math.min(zStart, zEnd);
    const maxZ = Math.max(zStart, zEnd);
    if (z >= minZ && z <= maxZ) return true;
  }
  return false;
}

/**
 * Returns true if (x, z) is on drivable land, on the West/East bridges, or on a pier.
 */
export function isOnLandOrBridge(x, z, margin = 1.6) {
  if (Math.abs(x) > ISLAND_HALF_LEN - 4 && Math.abs(x) <= BRIDGE_EXTENT - 4) {
    const bridgeZ = getMainRoadZ(x);
    return Math.abs(z - bridgeZ) < 6.2;
  }
  if (isOnPier(x, z, margin)) return true;
  const b = getIslandBoundsZ(x);
  if (!b) return false;
  return z >= b.northZ + margin && z <= b.southZ - margin;
}

/**
 * Picks a random spawn point alongside one of the island's paved roads/sidewalks.
 */
export function getRandomRoadsideSpawn(rng = Math.random) {
  for (let attempt = 0; attempt < 24; attempt++) {
    const side = rng() < 0.5 ? -1 : 1;
    const roadPick = rng();
    let x, z, heading;

    if (roadPick < 0.4) {
      // Main East-West Boulevard (sidewalk at +/- 5.3m)
      x = -108 + rng() * 216;
      z = getMainRoadZ(x) + side * 5.2;
      heading = rng() < 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5;
    } else if (roadPick < 0.65) {
      // North Road
      x = -90 + rng() * 180;
      z = getNorthRoadZ(x) + side * 4.7;
      heading = rng() < 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5;
    } else if (roadPick < 0.85) {
      // South Road
      x = -90 + rng() * 180;
      z = SOUTH_ROAD_Z + side * 4.7;
      heading = rng() < 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5;
    } else {
      // North-South Cross Streets
      const cx = CROSS_STREETS_X[Math.floor(rng() * CROSS_STREETS_X.length)];
      x = cx + side * 4.2;
      z = -24 + rng() * 52;
      heading = rng() < 0.5 ? 0 : Math.PI;
    }

    if (isOnLandOrBridge(x, z, 2.2)) {
      return {
        x: Math.round(x * 100) / 100,
        z: Math.round(z * 100) / 100,
        heading,
      };
    }
  }
  return { x: -6, z: getMainRoadZ(-6) + 5.2, heading: Math.PI * 0.5 };
}
