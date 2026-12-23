import { coastMarginCandidates, coastRayCandidates, coastSculptDistanceCandidates, maySkipZeroSparseTerrain, staticTerrainHasEdits } from "./coastline-index.js";
import { boatRampAt, BOAT_RAMP_WATERLINE } from "./boat-ramp.js";
import { createRoadSpanIndex, sampleRoadHeight } from "./road-height-index.js";
import { RUST_HARBOR_ID } from "./rust-harbor.js";
import { DEFAULT_TERRAIN, DEFAULT_ROADS } from "./island-map-schema.js";
import { exposedRoadEnd, getRoadTypeSpec, getSidewalkSpec, sampleRoadCurve } from "./road-network.js";

export const OCEAN_SURFACE_Y = -0.74;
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
 * [] for an all-water map, otherwise null.
 */
export function getCustomIslandPolygon(map = null) {
  const poly = map?.terrain?.polygon;
  return Array.isArray(poly) && (poly.length === 0 || poly.length >= 3) ? poly : null;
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
  const candidates = coastRayCandidates(poly, z);
  if (!candidates) {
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
  for (const i of candidates) {
    const j = i === 0 ? poly.length - 1 : i - 1;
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

// The sculpt coast fade is saturated at 16m. On an explicitly opted-in
// editor snapshot, calculate the same minimum squared edge distance inside
// that support and return 16 for every farther point. The raw public
// distance function and all non-registered rings keep exact full distance.
function sculptShoreDistance(x,z,poly) {
  const candidates=coastSculptDistanceCandidates(poly,x,z);
  if(!candidates)return distanceToPolygonEdges2D(x,z,poly);
  let minDistSq=16**2;
  for(const i of candidates){
    const j=i===0?poly.length-1:i-1,ax=poly[j][0],az=poly[j][1],bx=poly[i][0],bz=poly[i][1];
    const abx=bx-ax,abz=bz-az,lenSq=abx*abx+abz*abz;
    const t=lenSq>1e-12?Math.max(0,Math.min(1,((x-ax)*abx+(z-az)*abz)/lenSq)):0;
    const dx=x-(ax+t*abx),dz=z-(az+t*abz),dSq=dx*dx+dz*dz;
    if(dSq<minDistSq)minDistSq=dSq;
  }
  return Math.sqrt(minDistSq);
}

// Margin checks only need to know whether any segment is within the radius.
// Preserve the original rounded sqrt comparison at tangencies.
function withinPolygonMargin(x, z, poly, margin) {
  const candidates = coastMarginCandidates(poly, x, z, margin);
  if (!candidates) return distanceToPolygonEdges2D(x, z, poly) < margin;
  for (const i of candidates) {
    const j = i === 0 ? poly.length - 1 : i - 1;
    const ax = poly[j][0], az = poly[j][1];
    const bx = poly[i][0], bz = poly[i][1];
    const abx = bx - ax, abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    const t = lenSq > 1e-12 ? Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / lenSq)) : 0;
    const dx = x - (ax + t * abx), dz = z - (az + t * abz);
    if (Math.sqrt(dx * dx + dz * dz) < margin) return true;
  }
  return false;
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

export const PIER_DECK_Y = -.06;
export const FERRIS_DECK = Object.freeze({
  width: 26, length: 9, centerX: -2.6, wheelX: -9, footX: 3.6, footZ: 2.2,
  fishingSpots: [[-2, 3.86], [4, 3.86]],
});
export const PIER_PRESETS = Object.freeze({
  "pier:short": { label: "Short Pier (8m)", length: 8.5, width: 2.5 },
  "pier:medium": { label: "Medium Pier (12m)", length: 11.5, width: 2.6 },
  "pier:long": { label: "Long Pier (16m)", length: 15.5, width: 2.8 },
  "pier:wide": { label: "Wide Marina Pier", length: 14.0, width: 3.6 },
});

/**
 * Generates the default coastline pier definitions (before map.objects overrides).
 * Each pier has a stable `id`, world center `(x, zCenter)`, `rotY`, `length`, `width`, `shoreZ`, `dirZ`.
 */
export function getBasePierDefs(map = null) {
  if (map?.regionId === RUST_HARBOR_ID || map?.terrain?.authoredOnly) return [];

  const halfLen = getIslandHalfLen(map);
  const scale = halfLen / ISLAND_HALF_LEN;
  const piers = [];

  const pushPier = (id, name, px, shoreZ, dirZ, length, width) => {
    const zCenter = Math.round((shoreZ + dirZ * (length * 0.5 - 1.0)) * 1000) / 1000;
    const rotY = dirZ >= 0 ? 0 : Math.PI;
    piers.push({ id, name, x: px, zCenter, shoreZ, dirZ, rotY, length, width });
  };

  const southPierXs = [-96, -82, -65, -52, -38, -24, -10, 6, 22, 37, 56, 72, 88, 102];
  southPierXs.forEach((rawPx, idx) => {
    const px = Math.round(rawPx * scale * 100) / 100;
    const b = getIslandBoundsZ(px, map);
    if (!b) return;
    const len = idx % 3 === 0 ? 15.5 : idx % 2 === 0 ? 11.5 : 8.5;
    const width = rawPx === -65 || rawPx === 37 ? 3.2 : 2.5;
    pushPier(`pier-south-${idx + 1}`, `South Pier ${idx + 1}`, px, b.southZ, 1, len, width);
  });

  const nwPierXs = [-98, -84, -70, -56, -42];
  nwPierXs.forEach((rawPx, idx) => {
    const px = Math.round(rawPx * scale * 100) / 100;
    const b = getIslandBoundsZ(px, map);
    if (!b) return;
    pushPier(`pier-nw-${idx + 1}`, `NW Pier ${idx + 1}`, px, b.northZ, -1, idx % 2 === 0 ? 11.0 : 8.0, 2.4);
  });

  const nePierXs = [12, 46, 76];
  nePierXs.forEach((rawPx, idx) => {
    const px = Math.round(rawPx * scale * 100) / 100;
    const b = getIslandBoundsZ(px, map);
    if (!b) return;
    pushPier(`pier-ne-${idx + 1}`, `NE Pier ${idx + 1}`, px, b.northZ, -1, 14.5, 2.8);
  });

  return piers;
}

const PIER_CACHE = new WeakMap();

/**
 * Returns the effective list of wooden boat docks / piers around the island,
 * applying any deleted, moved, rotated, scaled, cloned, or added piers from `map.objects`.
 */
export function getPierDefs(map = null, includeLandmarks = false) {
  const hasObjects = Array.isArray(map?.objects) && map.objects.length > 0;
  if (map && typeof map === "object" && !hasObjects) {
    const cached = PIER_CACHE.get(map);
    if (cached) return cached;
  }

  const basePiers = getBasePierDefs(map);
  if (!hasObjects) {
    if (map && typeof map === "object") PIER_CACHE.set(map, basePiers);
    return basePiers;
  }

  const baseById = new Map(basePiers.map((p) => [p.id, p]));
  const overridesById = new Map();
  const addedPiers = [];

  for (const entry of map.objects) {
    if (!entry || typeof entry !== "object") continue;
    if (includeLandmarks && !entry.deleted && entry.assetType === "house:ferris_pier") {
      const scale = Number(entry.scale) > 0 ? Number(entry.scale) : 1;
      addedPiers.push({
        id: entry.id,
        x: (Number(entry.pos?.[0]) || 0) + Math.cos(entry.rotY || 0) * FERRIS_DECK.centerX * scale,
        zCenter: (Number(entry.pos?.[2]) || 0) - Math.sin(entry.rotY || 0) * FERRIS_DECK.centerX * scale,
        rotY: Number(entry.rotY) || 0, width: FERRIS_DECK.width * scale, length: FERRIS_DECK.length * scale,
      });
    } else if (entry.source === "default" && baseById.has(entry.id)) {
      overridesById.set(entry.id, entry);
    } else if (!entry.deleted && entry.source === "added" && typeof entry.assetType === "string" && PIER_PRESETS[entry.assetType]) {
      const preset = PIER_PRESETS[entry.assetType];
      const pos = Array.isArray(entry.pos) ? entry.pos : [0, 0, 0];
      const cx = Number(pos[0]) || 0;
      const cz = Number(pos[2]) || 0;
      const rotY = Number.isFinite(Number(entry.rotY)) ? Number(entry.rotY) : 0;
      const sc = Number.isFinite(Number(entry.scale)) && Number(entry.scale) > 0 ? Number(entry.scale) : 1;
      const length = preset.length * sc;
      const width = preset.width * sc;
      const dirZ = Math.cos(rotY) >= 0 ? 1 : -1;
      const shoreZ = cz - Math.cos(rotY) * (length * 0.5 - 1.0);
      addedPiers.push({
        id: entry.id,
        name: entry.name || preset.label,
        x: cx,
        zCenter: cz,
        shoreZ,
        dirZ,
        rotY,
        length,
        width,
      });
    } else if (!entry.deleted && entry.source === "clone" && baseById.has(entry.cloneFrom)) {
      const src = baseById.get(entry.cloneFrom);
      const pos = Array.isArray(entry.pos) ? entry.pos : [src.x, 0, src.zCenter];
      const cx = Number(pos[0]) || 0;
      const cz = Number(pos[2]) || 0;
      const rotY = Number.isFinite(Number(entry.rotY)) ? Number(entry.rotY) : src.rotY;
      const sc = Number.isFinite(Number(entry.scale)) && Number(entry.scale) > 0 ? Number(entry.scale) : 1;
      const length = src.length * sc;
      const width = src.width * sc;
      const dirZ = Math.cos(rotY) >= 0 ? 1 : -1;
      const shoreZ = cz - Math.cos(rotY) * (length * 0.5 - 1.0);
      addedPiers.push({
        id: entry.id,
        name: entry.name || src.name,
        x: cx,
        zCenter: cz,
        shoreZ,
        dirZ,
        rotY,
        length,
        width,
      });
    }
  }

  const effective = [];
  for (const p of basePiers) {
    const ov = overridesById.get(p.id);
    if (!ov) {
      effective.push(p);
      continue;
    }
    if (ov.deleted) continue;
    const pos = Array.isArray(ov.pos) ? ov.pos : [p.x, 0, p.zCenter];
    const cx = Number(pos[0]) || 0;
    const cz = Number(pos[2]) || 0;
    const rotY = Number.isFinite(Number(ov.rotY)) ? Number(ov.rotY) : p.rotY;
    const sc = Number.isFinite(Number(ov.scale)) && Number(ov.scale) > 0 ? Number(ov.scale) : 1;
    const length = p.length * sc;
    const width = p.width * sc;
    const dirZ = Math.cos(rotY) >= 0 ? 1 : -1;
    const shoreZ = cz - Math.cos(rotY) * (length * 0.5 - 1.0);
    effective.push({
      ...p,
      x: cx,
      zCenter: cz,
      shoreZ,
      dirZ,
      rotY,
      length,
      width,
    });
  }

  return effective.concat(addedPiers);
}

const CACHED_PIERS = getPierDefs();

// A room's authored map is fixed for its lifetime. Avoid rescanning hundreds
// of unrelated placed objects on every pedestrian/vehicle water check. The
// ordinary public getPierDefs API, including mutable editor/preview callers,
// still returns the freshly authored list and supports both landmark modes.
// This cache is private to the collision query, so callers cannot mutate it.
const staticPierCollisionMaps = new WeakMap();

export function registerStaticPierCollisionMap(map) {
  if (!map || typeof map !== "object") return;
  // Explicit re-registration also refreshes legacy maps with no objects.
  PIER_CACHE.delete(map);
  staticPierCollisionMaps.set(map,{
    objects:map.objects, count:map.objects?.length,
    terrain:map.terrain, polygon:map.terrain?.polygon, islets:map.terrain?.islets,
    halfLen:map.terrain?.halfLen, authoredOnly:map.terrain?.authoredOnly, regionId:map.regionId,
    piers:getPierDefs(map,true).map(p=>({x:p.x,zCenter:p.zCenter,width:p.width,length:p.length,rotY:p.rotY})),
  });
}

function pierCollisionDefs(map) {
  const cached=staticPierCollisionMaps.get(map);
  if (!cached) return getPierDefs(map,true);
  // Registered maps are immutable within a room; a replacement is detected
  // defensively too. In-place edits must use the public unregistered path or
  // explicitly re-register the authored snapshot.
  if (cached.objects!==map.objects || cached.count!==map.objects?.length ||
      cached.terrain!==map.terrain || cached.polygon!==map.terrain?.polygon ||
      cached.islets!==map.terrain?.islets || cached.halfLen!==map.terrain?.halfLen ||
      cached.authoredOnly!==map.terrain?.authoredOnly || cached.regionId!==map.regionId) {
    registerStaticPierCollisionMap(map);
    return staticPierCollisionMaps.get(map).piers;
  }
  return cached.piers;
}

export function isOnPier(x, z, margin = 0.4, map = null) {
  const piers = map ? pierCollisionDefs(map) : CACHED_PIERS;
  for (let i = 0; i < piers.length; i++) {
    const p = piers[i];
    const halfW = Math.max(0.25, p.width * 0.5 - margin * 0.25);
    const halfL = p.length * 0.5;
    const dx = x - p.x;
    const dz = z - p.zCenter;
    const rotY = p.rotY || 0;
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    if (Math.abs(lx) <= halfW && lz >= -halfL && lz <= halfL - margin * 0.3) {
      return true;
    }
  }
  return false;
}

/**
 * Returns true if (x, z) is on drivable land, on the West/East bridges, or on a pier.
 */
function insidePart(x, z, margin, outer, holes) {
  if (!isPointInPolygon2D(x, z, outer)) return false;
  if (margin > 0 && withinPolygonMargin(x, z, outer, margin)) return false;
  return !holes?.some(h => isPointInPolygon2D(x, z, h) ||
    (margin > 0 && withinPolygonMargin(x, z, h, margin)));
}

export function onCustomLand(x, z, margin, terrain) {
  return insidePart(x, z, margin, terrain.polygon, terrain.holes) ||
    !!terrain.islets?.some(([outer, ...holes]) => insidePart(x, z, margin, outer, holes));
}

// The outer corners of two angled road ends can be meters apart even when
// their centers coincide. Fill only the area bounded by their actual end faces.
function joinOutline(ends, pavement) {
  const points = [];
  for (const { span, atEnd, roadHalf } of ends) {
    const { x, z, ux, uz, len, half, start, end } = span;
    const radius = pavement ? roadHalf : half;
    for (const side of [-radius, radius]) {
      const along = atEnd ? len - side * end : -side * start;
      points.push([x + ux * along + uz * side, z + uz * along - ux * side]);
    }
  }
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const chain = list => {
    const hull = [];
    for (const p of list) {
      while (hull.length >= 2) {
        const a = hull.at(-2), b = hull.at(-1);
        if ((b[0]-a[0])*(p[1]-a[1]) - (b[1]-a[1])*(p[0]-a[0]) > 1e-7) break;
        hull.pop();
      }
      hull.push(p);
    }
    return hull.slice(0, -1);
  };
  return chain(points).concat(chain(points.reverse()));
}

function bridgeJoints(profiles) {
  const nodes = new Map();
  for (const [road, { joins, heights }] of profiles) {
    const roadHalf = getRoadTypeSpec(road.type).width / 2;
    for (const span of joins) {
      if (!span) continue;
      for (const atEnd of [false, true]) {
        const i = span.i + Number(atEnd);
        const x = span.x + (atEnd ? span.ux * span.len : 0);
        const z = span.z + (atEnd ? span.uz * span.len : 0);
        // Editor waypoints snap to hundredths of a meter.
        const key = Math.round(x * 100) + "," + Math.round(z * 100);
        if (!nodes.has(key)) nodes.set(key, []);
        nodes.get(key).push({ span, atEnd, roadHalf, road, height: heights[i] });
      }
    }
  }
  const joints = [];
  for (const ends of nodes.values()) {
    if (ends.length < 2) continue;
    const height = Math.max(...ends.map(e => e.height));
    if (!height) continue;
    const deck = joinOutline(ends, false);
    if (deck.length < 3) continue; // Ordinary mitered cross sections already meet.
    const pavement = joinOutline(ends, true);
    joints.push({ deck, pavement, height, road: ends[0].road,
      sidewalk: ends.some(e => e.span.half > e.roadHalf) });
  }
  return joints;
}

// Runtime maps are immutable. Editor rebuilds supply a fresh map after each edit.
const bridgeCache = new WeakMap();
export function bridgeProfiles(map) {
  if (!Array.isArray(map?.roads?.paths)) return null;
  if (bridgeCache.has(map)) return bridgeCache.get(map);
  const profiles = new Map(), spans = [];
  const dry = (x, z) => {
    if (map.terrain?.polygon) return onCustomLand(x, z, 0, map.terrain);
    const bounds = getIslandBoundsZ(x, map);
    return bounds && z >= bounds.northZ && z <= bounds.southZ;
  };
  for (const road of map.roads.paths) {
    const pts = sampleRoadCurve(road.points, road.smooth, 4.2);
    const width = getRoadTypeSpec(road.type).width;
    const fullHalf = (width + getSidewalkSpec(road.sidewalk).extraWidth) / 2;
    const heights = pts.map(() => 0);
    const wet = [], joins = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x,z] = pts[i], dx = pts[i+1][0]-x, dz = pts[i+1][1]-z;
      const len = Math.hypot(dx,dz);
      if (len < 0.05) continue;
      const ux = dx/len, uz = dz/len;
      const mx = x+dx/2, mz = z+dz/2;
      wet[i] = !dry(x,z) || !dry(...pts[i+1]) || !dry(mx,mz) ||
        !dry(mx-uz*fullHalf,mz+ux*fullHalf) || !dry(mx+uz*fullHalf,mz-ux*fullHalf);
      const half = wet[i] && road.skipSidewalkAtBridge ? width/2 : fullHalf;
      if (wet[i]) heights[i] = heights[i+1] = Math.max(0.25, Math.min(6, road.bridgeHeight ?? 0.85));
      const span = { x,z,ux,uz,len,half,pad:width*(half > width/2 ? 0.24 : 0.21),heights,i, start:0, end:0 };
      const prev = joins[i-1];
      if (prev) {
        const turn = Math.atan2(ux,uz) - Math.atan2(prev.ux,prev.uz);
        const limit = Math.min(len,prev.len)/(2*Math.max(half,prev.half));
        span.start = Math.max(-limit, Math.min(limit, -Math.tan(turn/2)));
        prev.end = -span.start;
      }
      joins[i] = span;
      spans.push(span);
    }
    // Grade the approaches over about nine meters on each bank.
    for (const dir of [1,-1]) {
      for (let i = dir > 0 ? 1 : pts.length-2; i >= 0 && i < pts.length; i += dir) {
        const j = i-dir;
        const distance = Math.hypot(pts[i][0]-pts[j][0], pts[i][1]-pts[j][1]);
        heights[i] = Math.max(heights[i], heights[j]-distance*0.10);
      }
    }
    profiles.set(road, { heights, wet, joins, road, width, samples: pts });
  }
  const data = { profiles, spans, joints: bridgeJoints(profiles) };
  // Use the same convex deck outline for rendering and supporting vehicles.
  for (const entry of profiles.values()) {
    const { road, joins, heights, width } = entry;
    if (!joins.length || ["dirt", "sand"].includes(getRoadTypeSpec(road.type).surface)) continue;
    for (const start of [true, false]) {
      const height = start ? heights[0] : heights.at(-1);
      if (!height || !exposedRoadEnd(entry, start, profiles.values())) continue;
      const span = start ? joins[0] : joins.at(-1);
      const [x, z] = start ? entry.samples[0] : entry.samples.at(-1);
      const u = start ? -span.ux : span.ux, v = start ? -span.uz : span.uz;
      const arc = radius => Array.from({ length: 33 }, (_, i) => {
        const theta = Math.PI * i / 32;
        const a = radius * Math.sin(theta), b = radius * Math.cos(theta);
        return [x + u*a + v*b, z + v*a - u*b];
      });
      data.joints.push({ deck: arc(span.half), pavement: arc(width / 2),
        height, road, sidewalk: span.half > width / 2 });
    }
  }
  bridgeCache.set(map, data);
  return data;
}

// Build the broad phase once per immutable road profile. Editor samples use
// a stable map view until a real terrain/road edit invalidates that view.
const roadSpanIndices = new WeakMap();
function roadHeight(x, z, map) {
  const data = bridgeProfiles(map);
  if (!data) return -1;
  if (!roadSpanIndices.has(data)) roadSpanIndices.set(data, createRoadSpanIndex(data.spans));
  return sampleRoadHeight(x,z,data,roadSpanIndices.get(data));
}

export function bridgeHeight(x, z, map) {
  return Math.max(0, roadHeight(x, z, map));
}

function gradeEase(v) {
  const t = Math.max(0, Math.min(1, v));
  return t*t*(3-2*t);
}

export const HEIGHT_EDIT_CELL = 2;
const heightEditBoundsCache = new WeakMap();

export function hasTerrainGrade(source) {
  const terrain = source?.terrain ?? source;
  if (!terrain) return false;
  if (terrain.elevationZones?.length || terrain.flattenZones?.length) return true;
  if (terrain.heightEdits) {
    const cached = staticTerrainHasEdits(terrain);
    if (cached !== undefined) return cached;
    for (const _ in terrain.heightEdits) return true;
  }
  return false;
}

function heightEditBounds(edits) {
  let bounds = heightEditBoundsCache.get(edits);
  if (bounds) return bounds;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const key in edits) {
    const comma = key.indexOf(",");
    const ix = Number(key.slice(0, comma)), iz = Number(key.slice(comma + 1));
    if (ix < minX) minX = ix;
    if (ix > maxX) maxX = ix;
    if (iz < minZ) minZ = iz;
    if (iz > maxZ) maxZ = iz;
  }
  bounds = { minX, maxX, minZ, maxZ };
  heightEditBoundsCache.set(edits, bounds);
  return bounds;
}

// A conservative closed support for all bilinear sculpt samples. Only used
// during a registered immutable no-base-zone cap build. The extra centimeter
// encloses old 5-decimal gradeY cache aliases along the exact cell boundary.
export function sparseTerrainSupportBounds(terrain) {
  if (!terrain?.heightEdits || terrain.elevationZones?.length || terrain.flattenZones?.length ||
      !maySkipZeroSparseTerrain(terrain)) return null;
  const {minX,maxX,minZ,maxZ}=heightEditBounds(terrain.heightEdits);
  if (![minX,maxX,minZ,maxZ].every(v=>Number.isSafeInteger(v) && Math.abs(v)<1e6)) return null;
  return [(minX-1)*HEIGHT_EDIT_CELL-.01,(minZ-1)*HEIGHT_EDIT_CELL-.01,
    (maxX+1)*HEIGHT_EDIT_CELL+.01,(maxZ+1)*HEIGHT_EDIT_CELL+.01];
}

function sampleHeightEdit(edits, x, z) {
  if (!edits) return 0;
  const gx = x / HEIGHT_EDIT_CELL, gz = z / HEIGHT_EDIT_CELL;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const b = heightEditBounds(edits);
  if (ix + 1 < b.minX || ix > b.maxX || iz + 1 < b.minZ || iz > b.maxZ) return 0;
  const v00 = edits[ix + "," + iz] ?? 0;
  const v10 = edits[(ix + 1) + "," + iz] ?? 0;
  const v01 = edits[ix + "," + (iz + 1)] ?? 0;
  const v11 = edits[(ix + 1) + "," + (iz + 1)] ?? 0;
  if (!v00 && !v10 && !v01 && !v11) return 0;
  const fx = gx - ix, fz = gz - iz;
  const near = v00 * (1 - fx) + v10 * fx;
  const far = v01 * (1 - fx) + v11 * fx;
  return near * (1 - fz) + far * fz;
}

function landRingsAt(x, z, terrain) {
  const phase = [terrain.polygon, ...(terrain.holes ?? [])];
  if (insidePart(x, z, 0, phase[0], phase.slice(1))) return phase;
  return terrain.islets?.find(([outer, ...holes]) => insidePart(x, z, 0, outer, holes)) || null;
}

function computeBaseLandHeight(x, z, terrain, getShoreDistance) {
  let height = 0;
  for (const { bounds: [left, top, right, bottom], height: rise, feather } of terrain.elevationZones ?? []) {
    const dx = Math.max(left - x, 0, x - right), dz = Math.max(top - z, 0, z - bottom);
    if (dx >= feather || dz >= feather) continue;
    height = Math.max(height, rise * gradeEase(1 - Math.hypot(dx, dz) / feather));
  }
  let groundHeight = 0;
  if (height) {
    // A 12 m level apron, then a gentle coastal transition. The cap, rather
    // than multiplying slopes together, keeps large inland grades driveable.
    const coastalCap = gradeEase((getShoreDistance() - 12) / 145) * 18;
    groundHeight = Math.min(coastalCap, height);
  }
  const flattenZones = terrain.flattenZones ?? [];
  for (let i = flattenZones.length - 1; i >= 0; i--) {
    const { bounds: [left, top, right, bottom], height: target, feather } = flattenZones[i];
    const dx = Math.max(left - x, 0, x - right), dz = Math.max(top - z, 0, z - bottom);
    const distance = Math.hypot(dx, dz);
    if (distance === 0) return target;
    if (feather > 0 && distance < feather) {
      const blend = gradeEase(1 - distance / feather);
      return groundHeight + (target - groundHeight) * blend;
    }
  }
  return groundHeight;
}

/** Authored ground height without sculpted heightEdits (used by terrain sculpt brushes). */
export function baseLandHeight(x, z, map = null) {
  const terrain = map?.terrain ?? map;
  if (!terrain?.polygon) return 0;
  if (!terrain.elevationZones?.length && !terrain.flattenZones?.length) return 0;
  const rings = landRingsAt(x, z, terrain);
  if (!rings) return 0;
  let shoreDistance = -1;
  const getShoreDistance = () => {
    if (shoreDistance >= 0) return shoreDistance;
    shoreDistance = Infinity;
    for (const ring of rings) shoreDistance = Math.min(shoreDistance, distanceToPolygonEdges2D(x, z, ring));
    return shoreDistance;
  };
  return computeBaseLandHeight(x, z, terrain, getShoreDistance);
}

/** Max allowed sculpted ground height at (x, z), keeping the shoreline sealed at y = 0. */
export function sculptHeightCap(x, z, terrain) {
  if (!terrain?.polygon) return 0;
  const rings = landRingsAt(x, z, terrain);
  if (!rings) return 0;
  let shoreDistance = Infinity;
  for (const ring of rings) shoreDistance = Math.min(shoreDistance, sculptShoreDistance(x,z,ring));
  return gradeEase((shoreDistance - 2) / 14) * 18;
}

/** Authored ground height; the shore and all navigable water stay at the old datum. */
export function landHeight(x, z, map = null) {
  const terrain = map?.terrain;
  if (!terrain?.polygon || !hasTerrainGrade(terrain)) return 0;
  // Without base elevation/flatten zones, nonpositive/zero/NaN edits all
  // produce exactly +0 on both land and water. Leave every positive edit
  // on the original land membership and shore-distance path.
  const sparseOnly = !terrain.elevationZones?.length && !terrain.flattenZones?.length && maySkipZeroSparseTerrain(terrain);
  const earlyDelta = sparseOnly ? sampleHeightEdit(terrain.heightEdits, x, z) : undefined;
  if (sparseOnly && !(earlyDelta > 0)) return 0;
  const rings = landRingsAt(x, z, terrain);
  if (!rings) return 0;
  let shoreDistance = -1;
  const getShoreDistance = () => {
    if (shoreDistance >= 0) return shoreDistance;
    shoreDistance = Infinity;
    for (const ring of rings) shoreDistance = Math.min(shoreDistance, (terrain.elevationZones==null||Array.isArray(terrain.elevationZones)&&!terrain.elevationZones.length)
      ? sculptShoreDistance(x,z,ring) : distanceToPolygonEdges2D(x,z,ring));
    return shoreDistance;
  };
  let groundHeight = computeBaseLandHeight(x, z, terrain, getShoreDistance);
  const delta = sparseOnly ? earlyDelta : sampleHeightEdit(terrain.heightEdits, x, z);
  if (delta) {
    let edited = Math.max(0, Math.min(18, groundHeight + delta));
    if (edited > groundHeight) {
      // Keep the shoreline rim sealed at y = 0 so sculpted hills never split from shore walls.
      const sculptCap = gradeEase((getShoreDistance() - 2) / 14) * 18;
      edited = Math.min(edited, Math.max(groundHeight, sculptCap));
    }
    groundHeight = edited;
  }
  return groundHeight;
}

// Bridge lift is relative to local land, but bridges over inlets keep the
// existing water clearance. Flat maps return exactly the previous floor.
export function boatRampSurfaceHeight(x, z, map = null, margin = 0) {
  const sample = boatRampAt(map,x,z,margin);
  return sample ? sample.y + landHeight(sample.x,sample.z,map) : null;
}

export function surfaceHeight(x, z, map = null) {
  const ramp = boatRampSurfaceHeight(x,z,map);
  if (ramp !== null) return ramp;
  return landHeight(x,z,map) + bridgeHeight(x,z,map);
}

export function isOnLandOrBridge(x, z, margin = 1.6, map = null) {
  const halfLen = getIslandHalfLen(map);
  const bridgeExtent = getBridgeExtent(map);
  if (Array.isArray(map?.roads?.paths)) {
    if (roadHeight(x, z, map) >= 0) return true;
  } else if (Math.abs(x) > halfLen - 4 && Math.abs(x) <= bridgeExtent - 4) {
    const bridgeZ = getMainRoadZ(x, map);
    if (Math.abs(z - bridgeZ) < 6.2) return true;
    if (!getCustomIslandPolygon(map)) return false;
  }
  if (isOnPier(x, z, margin, map)) return true;
  const ramp = boatRampSurfaceHeight(x,z,map,margin);
  if (ramp !== null) return ramp > BOAT_RAMP_WATERLINE;
  const poly = getCustomIslandPolygon(map);
  if (poly) {
    return onCustomLand(x, z, margin, map.terrain);
  }
  const b = getIslandBoundsZ(x, map);
  if (!b) return false;
  return z >= b.northZ + margin && z <= b.southZ - margin;
}

/**
 * Picks a random spawn point alongside one of the island's paved roads/sidewalks.
 */
export function getRandomRoadsideSpawn(rng = Math.random, map = null) {
  if (map?.terrain?.roadsideLights && map.roads?.paths?.length) {
    const paved = map.roads.paths.filter(road => getRoadTypeSpec(road.type).width >= 5);
    for (let i = 0; i < 24 && paved.length; i++) {
      const road = paved[Math.floor(rng()*paved.length)];
      const points = sampleRoadCurve(road.points, road.smooth, 4);
      const k = Math.min(points.length - 2, Math.floor(rng()*(points.length - 1)));
      const a = points[k], b = points[k+1], dx=b[0]-a[0], dz=b[1]-a[1];
      const len = Math.hypot(dx,dz);
      if (len < .1) continue;
      const offset=(getRoadTypeSpec(road.type).width/2 + .55)*(rng() < .5 ? -1 : 1);
      const x=(a[0]+b[0])/2-dz/len*offset, z=(a[1]+b[1])/2+dx/len*offset;
      if (onCustomLand(x,z,1.75,map.terrain)) return {x,z,heading:Math.atan2(dx,dz)};
    }
  }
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
  const fallback = { x: -6, z: getMainRoadZ(-6, map) + 5.2, heading: Math.PI * 0.5 };
  const polygon = getCustomIslandPolygon(map);
  if (!polygon?.length || isOnLandOrBridge(fallback.x, fallback.z, 2.2, map)) return fallback;

  // Small or offset islands can miss every sample along the default roads.
  const xs = polygon.map(([x]) => x);
  const zs = polygon.map(([, z]) => z);
  const left = Math.min(...xs), top = Math.min(...zs);
  const width = Math.max(...xs) - left, depth = Math.max(...zs) - top;
  for (const margin of [2.2, 0.4]) {
    for (let n = 1; n <= 32; n *= 2) {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const x = left + width * (i + 0.5) / n;
          const z = top + depth * (j + 0.5) / n;
          if (onCustomLand(x, z, margin, map.terrain)) return { x, z, heading: fallback.heading };
        }
      }
    }
  }
  return fallback;
}
