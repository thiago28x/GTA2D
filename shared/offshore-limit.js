import { AMBIENT_BOAT_ROUTES } from "./boat-traffic.js";
import { getBridgeExtent, getIslandPolygon, getPierDefs } from "./island-math.js";

// Leave room for takeoffs, landings and turning at speed, even beyond authored routes.
export const OFFSHORE_BUFFER = 350;
export const OFFSHORE_WARNING_DISTANCE = 140;
const cachedBounds = new WeakMap();
let defaultBounds;

export function usesOffshoreLimit(spec) {
  return spec?.category === "watercraft" || spec?.category === "aircraft";
}

/** Authoritative, world-space rectangle; includes disconnected coastal features. */
export function getOffshoreBounds(map = null) {
  if (map ? cachedBounds.has(map) : defaultBounds) {
    return map ? cachedBounds.get(map) : defaultBounds;
  }
  const extent = getBridgeExtent(map);
  let minX = -extent, maxX = extent, minZ = 0, maxZ = 0;
  function include(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  let coastMinX = Infinity, coastMaxX = -Infinity, coastMinZ = Infinity, coastMaxZ = -Infinity;
  for (const [x, z] of getIslandPolygon(map)) {
    include(x, z);
    coastMinX = Math.min(coastMinX, x);
    coastMaxX = Math.max(coastMaxX, x);
    coastMinZ = Math.min(coastMinZ, z);
    coastMaxZ = Math.max(coastMaxZ, z);
  }
  for (const [outer] of map?.terrain?.islets ?? []) {
    for (const [x, z] of outer) include(x, z);
  }
  for (const road of map?.roads?.paths ?? []) {
    for (const [x, z] of road.points) include(x, z);
  }
  for (const entry of map?.objects ?? []) {
    if (!entry.deleted) include(entry.pos?.[0], entry.pos?.[2]);
  }
  for (const pier of getPierDefs(map, true)) {
    const cos = Math.abs(Math.cos(pier.rotY));
    const sin = Math.abs(Math.sin(pier.rotY));
    const dx = (cos * pier.width + sin * pier.length) / 2;
    const dz = (sin * pier.width + cos * pier.length) / 2;
    include(pier.x - dx, pier.zCenter - dz);
    include(pier.x + dx, pier.zCenter + dz);
  }
  for (const route of AMBIENT_BOAT_ROUTES[map?.regionId] ?? []) {
    for (const [x, z] of route.nodes) include(x, z);
  }
  const result = Object.freeze({
    minX: minX - OFFSHORE_BUFFER, maxX: maxX + OFFSHORE_BUFFER,
    minZ: minZ - OFFSHORE_BUFFER, maxZ: maxZ + OFFSHORE_BUFFER,
    returnX: Number.isFinite(coastMinX) ? (coastMinX + coastMaxX) * 0.5 : 0,
    returnZ: Number.isFinite(coastMinZ) ? (coastMinZ + coastMaxZ) * 0.5 : 0,
  });
  if (map) cachedBounds.set(map, result);
  else defaultBounds = result;
  return result;
}

export function nearOffshoreLimit(map, x, z) {
  const { minX, maxX, minZ, maxZ } = getOffshoreBounds(map);
  return Math.min(x - minX, maxX - x, z - minZ, maxZ - z) <= OFFSHORE_WARNING_DISTANCE;
}

// An old position already outside can move inward without snapping back.
function clipAxis(prev, next, min, max) {
  return Math.min(Math.max(max, prev), Math.max(Math.min(min, prev), next));
}

/** Clip only the crossing frame and point the vehicle back toward the main island. */
export function limitOffshoreMove(map, x, z, nextX, nextZ) {
  const { minX, maxX, minZ, maxZ, returnX, returnZ } = getOffshoreBounds(map);
  const clippedX = clipAxis(x, nextX, minX, maxX);
  const clippedZ = clipAxis(z, nextZ, minZ, maxZ);
  if (clippedX === nextX && clippedZ === nextZ) return null;
  return { x: clippedX, z: clippedZ, heading: Math.atan2(returnX - clippedX, returnZ - clippedZ) };
}

/** Non-integrated movement honors the same outer edge without redirecting the vehicle. */
export function isOffshoreDisplacementAllowed(map, x, z, prevX = 0, prevZ = 0) {
  const { minX, maxX, minZ, maxZ } = getOffshoreBounds(map);
  return clipAxis(prevX, x, minX, maxX) === x && clipAxis(prevZ, z, minZ, maxZ) === z;
}

export function canDisplaceOffshore(map, body, x, z) {
  return !usesOffshoreLimit(body.spec) || isOffshoreDisplacementAllowed(map, x, z, body.x, body.z);
}
