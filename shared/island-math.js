import { DEFAULT_TERRAIN, DEFAULT_ROADS } from "./island-map-schema.js";

export const ISLAND_HALF_LEN = DEFAULT_TERRAIN.halfLen; // X: -124 .. +124 (248m long)
export const BRIDGE_EXTENT = DEFAULT_TERRAIN.bridgeExtent; // Bridges extend out to +/-175

export const CROSS_STREETS_X = DEFAULT_ROADS.crossStreetsX;
export const NORTH_ROAD_Z = DEFAULT_ROADS.northRoadZ;
export const SOUTH_ROAD_Z = DEFAULT_ROADS.southRoadZ;

export function getTerrainConfig(map = null) {
  return map?.terrain || DEFAULT_TERRAIN;
}

export function getRoadConfig(map = null) {
  return map?.roads || DEFAULT_ROADS;
}

export function getIslandHalfLen(map = null) {
  return map?.terrain?.halfLen ?? ISLAND_HALF_LEN;
}

export function getBridgeExtent(map = null) {
  return map?.terrain?.bridgeExtent ?? BRIDGE_EXTENT;
}

export function getCrossStreetsX(map = null) {
  const xs = map?.roads?.crossStreetsX;
  return Array.isArray(xs) && xs.length > 0 ? xs : CROSS_STREETS_X;
}

export function getNorthRoadBaseZ(map = null) {
  return map?.roads?.northRoadZ ?? NORTH_ROAD_Z;
}

export function getSouthRoadZ(map = null) {
  return map?.roads?.southRoadZ ?? SOUTH_ROAD_Z;
}

/**
 * Returns the custom coastline polygon array `[[x, z], ...]` if defined on `map.terrain.polygon`,
 * otherwise null.
 */
export function getCustomIslandPolygon(map = null) {
  const poly = map?.terrain?.polygon;
  return Array.isArray(poly) && poly.length >= 3 ? poly : null;
}

/**
 * Analytical (parametric) coastal bounds at X, ignoring any custom polygon override.
 */
export function getAnalyticalIslandBoundsZ(x, map = null) {
  const tCfg = getTerrainConfig(map);
  const halfLen = tCfg.halfLen ?? ISLAND_HALF_LEN;
  if (Math.abs(x) > halfLen) return null;
  const t = x / halfLen; // -1 (West) .. +1 (East)

  // Smooth rounded end taper (wider/fuller in the middle, tapered to bridgeheads at ends)
  const taper = Math.pow(Math.max(0, 1 - t * t), tCfg.taperPow ?? DEFAULT_TERRAIN.taperPow);
  const halfWidth =
    (tCfg.halfWidth ?? DEFAULT_TERRAIN.halfWidth) * taper +
    (tCfg.tipHalfWidth ?? DEFAULT_TERRAIN.tipHalfWidth);

  // Gentle organic barrier-island S-curve + U-curve
  const centerShift =
    Math.sin(t * Math.PI) * (tCfg.curveAmp ?? DEFAULT_TERRAIN.curveAmp) +
    Math.cos(t * Math.PI * 0.5) * (tCfg.curveCosAmp ?? DEFAULT_TERRAIN.curveCosAmp) +
    t * (tCfg.curveTilt ?? DEFAULT_TERRAIN.curveTilt);

  return {
    northZ: centerShift - halfWidth * (tCfg.northFactor ?? DEFAULT_TERRAIN.northFactor),
    southZ: centerShift + halfWidth * (tCfg.southFactor ?? DEFAULT_TERRAIN.southFactor),
  };
}

/**
 * Samples a closed clockwise polygon `[[x, z], ...]` from the analytical island parameters.
 * `vertexCount` is the total number of border vertices (rounded to an even count >= 8).
 */
export function sampleAnalyticalIslandPolygon(map = null, vertexCount = 32) {
  const halfLen = getIslandHalfLen(map);
  const perSide = Math.max(4, Math.round(vertexCount / 2));
  const round2 = (n) => Math.round(n * 100) / 100;
  const north = [];
  const south = [];
  for (let i = 0; i < perSide; i++) {
    // Cosine-spaced X gives slightly denser vertices near the rounded west/east tips
    const u = i / (perSide - 1);
    const x = -Math.cos(u * Math.PI) * halfLen;
    const b = getAnalyticalIslandBoundsZ(x, map);
    if (!b) continue;
    north.push([round2(x), round2(b.northZ)]);
    south.push([round2(x), round2(b.southZ)]);
  }
  const poly = [...north];
  for (let i = south.length - 1; i >= 0; i--) {
    const pt = south[i];
    const prev = poly[poly.length - 1];
    if (prev && Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) < 0.05) continue;
    poly.push(pt);
  }
  if (poly.length > 3) {
    const first = poly[0];
    const last = poly[poly.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.05) {
      poly.pop();
    }
  }
  return poly;
}

/**
 * Returns the active island outline polygon: custom `terrain.polygon` if present,
 * otherwise sampled from the analytical curve.
 */
export function getIslandPolygon(map = null, analyticalVertexCount = 72) {
  const custom = getCustomIslandPolygon(map);
  if (custom) return custom;
  return sampleAnalyticalIslandPolygon(map, analyticalVertexCount);
}

/**
 * 2D point-in-polygon test (even-odd ray casting) on `[[x, z], ...]`.
 */
export function isPointInPolygon2D(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersects = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/**
 * Minimum Euclidean distance from (x, z) to any edge of the closed polygon `[[x, z], ...]`.
 */
export function distanceToPolygonEdges2D(x, z, poly) {
  let minDistSq = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const ax = poly[j][0];
    const az = poly[j][1];
    const bx = poly[i][0];
    const bz = poly[i][1];
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    const t = lenSq > 1e-12 ? Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / lenSq)) : 0;
    const dx = x - (ax + t * abx);
    const dz = z - (az + t * abz);
    const dSq = dx * dx + dz * dz;
    if (dSq < minDistSq) minDistSq = dSq;
  }
  return Math.sqrt(minDistSq);
}

/**
 * Exact coastal contour of the elongated Key island (parameterized per region map or custom polygon).
 * Returns { northZ, southZ } for any X overlapping the island, or null if in open ocean.
 */
export function getIslandBoundsZ(x, map = null) {
  const poly = getCustomIslandPolygon(map);
  if (poly) {
    let minZ = Infinity;
    let maxZ = -Infinity;
    let hits = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const ax = poly[j][0];
      const az = poly[j][1];
      const bx = poly[i][0];
      const bz = poly[i][1];
      if ((ax <= x && bx >= x) || (bx <= x && ax >= x)) {
        const dx = bx - ax;
        if (Math.abs(dx) < 1e-9) {
          if (Math.abs(x - ax) < 1e-6) {
            minZ = Math.min(minZ, az, bz);
            maxZ = Math.max(maxZ, az, bz);
            hits++;
          }
        } else {
          const t = (x - ax) / dx;
          if (t >= 0 && t <= 1) {
            const z = az + t * (bz - az);
            if (z < minZ) minZ = z;
            if (z > maxZ) maxZ = z;
            hits++;
          }
        }
      }
    }
    if (hits === 0 || !Number.isFinite(minZ) || !Number.isFinite(maxZ)) return null;
    return { northZ: minZ, southZ: maxZ };
  }
  return getAnalyticalIslandBoundsZ(x, map);
}

/**
 * Gentle S-curve centerline of the main east-west boulevard.
 */
export function getMainRoadZ(x, map = null) {
  const halfLen = getIslandHalfLen(map);
  const rCfg = getRoadConfig(map);
  const clamped = Math.max(-halfLen, Math.min(halfLen, x));
  const t = clamped / halfLen;
  const freq = rCfg.mainCurveFreq ?? DEFAULT_ROADS.mainCurveFreq;
  const amp = rCfg.mainCurveAmp ?? DEFAULT_ROADS.mainCurveAmp;
  const tilt = rCfg.mainCurveTilt ?? DEFAULT_ROADS.mainCurveTilt;
  return Math.sin(t * Math.PI * freq) * amp + t * tilt;
}

export function getNorthRoadZ(x, map = null) {
  const halfLen = getIslandHalfLen(map);
  const scale = halfLen / ISLAND_HALF_LEN;
  const baseZ = getNorthRoadBaseZ(map);
  const x1 = 20 * scale;
  const x2 = 54 * scale;
  const x3 = 86 * scale;
  if (x <= x1) return baseZ;
  if (x <= x2) return baseZ + ((x - x1) / Math.max(1, x2 - x1)) * 2;
  if (x <= x3) return baseZ + 2 + ((x - x2) / Math.max(1, x3 - x2)) * 6;
  return baseZ + 8;
}

const PIER_CACHE = new WeakMap();

/**
 * Returns the list of wooden boat docks / piers around the coastline.
 */
export function getPierDefs(map = null) {
  if (map && typeof map === "object") {
    const cached = PIER_CACHE.get(map);
    if (cached) return cached;
  }

  const halfLen = getIslandHalfLen(map);
  const scale = halfLen / ISLAND_HALF_LEN;
  const piers = [];

  const southPierXs = [-96, -82, -65, -52, -38, -24, -10, 6, 22, 37, 56, 72, 88, 102];
  southPierXs.forEach((rawPx, idx) => {
    const px = Math.round(rawPx * scale * 100) / 100;
    const b = getIslandBoundsZ(px, map);
    if (!b) return;
    const len = idx % 3 === 0 ? 15.5 : idx % 2 === 0 ? 11.5 : 8.5;
    piers.push({ x: px, shoreZ: b.southZ, dirZ: 1, length: len, width: rawPx === -65 || rawPx === 37 ? 3.2 : 2.5 });
  });

  const nwPierXs = [-98, -84, -70, -56, -42];
  nwPierXs.forEach((rawPx, idx) => {
    const px = Math.round(rawPx * scale * 100) / 100;
    const b = getIslandBoundsZ(px, map);
    if (!b) return;
    piers.push({ x: px, shoreZ: b.northZ, dirZ: -1, length: idx % 2 === 0 ? 11.0 : 8.0, width: 2.4 });
  });

  for (const rawPx of [12, 46, 76]) {
    const px = Math.round(rawPx * scale * 100) / 100;
    const b = getIslandBoundsZ(px, map);
    if (!b) continue;
    piers.push({ x: px, shoreZ: b.northZ, dirZ: -1, length: 14.5, width: 2.8 });
  }

  if (map && typeof map === "object") {
    PIER_CACHE.set(map, piers);
  }
  return piers;
}

const CACHED_PIERS = getPierDefs();

export function isOnPier(x, z, margin = 0.4, map = null) {
  const piers = map ? getPierDefs(map) : CACHED_PIERS;
  for (let i = 0; i < piers.length; i++) {
    const p = piers[i];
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
export function isOnLandOrBridge(x, z, margin = 1.6, map = null) {
  const halfLen = getIslandHalfLen(map);
  const bridgeExtent = getBridgeExtent(map);
  if (Math.abs(x) > halfLen - 4 && Math.abs(x) <= bridgeExtent - 4) {
    const bridgeZ = getMainRoadZ(x, map);
    return Math.abs(z - bridgeZ) < 6.2;
  }
  if (isOnPier(x, z, margin, map)) return true;
  const poly = getCustomIslandPolygon(map);
  if (poly) {
    if (!isPointInPolygon2D(x, z, poly)) return false;
    if (margin <= 0) return true;
    return distanceToPolygonEdges2D(x, z, poly) >= margin;
  }
  const b = getIslandBoundsZ(x, map);
  if (!b) return false;
  return z >= b.northZ + margin && z <= b.southZ - margin;
}

/**
 * Picks a random spawn point alongside one of the island's paved roads/sidewalks.
 */
export function getRandomRoadsideSpawn(rng = Math.random, map = null) {
  const halfLen = getIslandHalfLen(map);
  const mainSpan = Math.max(40, halfLen - 16);
  const sideSpan = Math.max(30, halfLen - 34);
  const crossXs = getCrossStreetsX(map);
  const northBaseZ = getNorthRoadBaseZ(map);
  const southZ = getSouthRoadZ(map);
  const crossSpan = Math.max(12, southZ - northBaseZ - 6);

  for (let attempt = 0; attempt < 24; attempt++) {
    const side = rng() < 0.5 ? -1 : 1;
    const roadPick = rng();
    let x, z, heading;

    if (roadPick < 0.4) {
      // Main East-West Boulevard (sidewalk at +/- 5.3m)
      x = -mainSpan + rng() * (mainSpan * 2);
      z = getMainRoadZ(x, map) + side * 5.2;
      heading = rng() < 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5;
    } else if (roadPick < 0.65) {
      // North Road
      x = -sideSpan + rng() * (sideSpan * 2);
      z = getNorthRoadZ(x, map) + side * 4.7;
      heading = rng() < 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5;
    } else if (roadPick < 0.85) {
      // South Road
      x = -sideSpan + rng() * (sideSpan * 2);
      z = southZ + side * 4.7;
      heading = rng() < 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5;
    } else {
      // North-South Cross Streets
      const cx = crossXs[Math.floor(rng() * crossXs.length)];
      x = cx + side * 4.2;
      z = northBaseZ + 3 + rng() * crossSpan;
      heading = rng() < 0.5 ? 0 : Math.PI;
    }

    if (isOnLandOrBridge(x, z, 2.2, map)) {
      return {
        x: Math.round(x * 100) / 100,
        z: Math.round(z * 100) / 100,
        heading,
      };
    }
  }
  return { x: -6, z: getMainRoadZ(-6, map) + 5.2, heading: Math.PI * 0.5 };
}
