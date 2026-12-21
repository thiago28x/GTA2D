import { getCustomIslandPolygon, getIslandBoundsZ, getIslandPolygon, onCustomLand } from "./island-math.js";

const wrap = yaw => Math.atan2(Math.sin(yaw), Math.cos(yaw));

function onLand(x, z, map) {
  if (getCustomIslandPolygon(map)) return onCustomLand(x, z, 0, map.terrain);
  const b = getIslandBoundsZ(x, map);
  return Boolean(b && z >= b.northZ && z <= b.southZ);
}

// Sample the actual coast (including islets and water holes), never docks, roads or bridges.
export function nearestPierShore(x, z, map, radius) {
  const rings = [getIslandPolygon(map), ...(map?.terrain?.holes || []), ...(map?.terrain?.islets || []).flat()];
  let nearest = null, best = radius ** 2;
  for (const ring of rings) for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
    if (len < .001) continue;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (len * len)));
    const px = a[0] + t * dx, pz = a[1] + t * dz;
    const d2 = (x - px) ** 2 + (z - pz) ** 2;
    if (d2 >= best) continue;
    let nx = -dz / len, nz = dx / len;
    // Determine which side is water independently of ring winding. Test
    // within the edge near vertices so an adjacent segment cannot fool us.
    const probe = Math.max(.1, Math.min(.9, t));
    const sx = a[0] + probe * dx, sz = a[1] + probe * dz;
    let left, right;
    for (const step of [.25, .75, 1.5]) {
      left = onLand(sx + nx * step, sz + nz * step, map);
      right = onLand(sx - nx * step, sz - nz * step, map);
      if (left !== right) break;
    }
    if (left === right) continue;
    if (left) { nx = -nx; nz = -nz; }
    best = d2;
    nearest = { x: px, z: pz, nx, nz, distance: Math.sqrt(d2) };
  }
  return nearest;
}

// Only snap near shore, and only if the new heel reaches land and the deck
// points into water. Ordinary placement remains possible when no snap fits.
export function alignNewPierToShore(x, z, { length, width }, map) {
  const half = length / 2;
  const shore = nearestPierShore(x, z, map, half + 3);
  if (!shore || (shore.distance > 1.5 && onLand(x, z, map))) return null;
  const { nx, nz } = shore;
  const d = half - .85;
  const cx = shore.x + nx * d, cz = shore.z + nz * d;
  if (!onLand(shore.x - nx * .65, shore.z - nz * .65, map)) return null;
  for (const u of [-width * .4, 0, width * .4]) for (const v of [0, half - .15]) {
    if (onLand(cx + nx * v + nz * u, cz + nz * v - nx * u, map)) return null;
  }
  return { x: cx, z: cz, rotY: Math.atan2(nx, nz) };
}

export function pierSeawardSign(pier, map) {
  const c = Math.cos(pier.rotY), s = Math.sin(pier.rotY), half = pier.length / 2;
  const score = sign => [[-.35, 6], [.5, 5], [1.5, 4], [3, 3], [5, 2], [8, 1], [11, 1]]
    .reduce((n, [distance, weight]) => {
      const d = sign * (half + distance);
      return n + (onLand(pier.x + s * d, pier.zCenter + c * d, map) ? weight : 0);
    }, 0);
  const diff = score(1) - score(-1);
  if (diff !== 0) return diff > 0 ? -1 : 1;
  const shore = nearestPierShore(pier.x, pier.zCenter, map, half + 14);
  return shore && s * shore.nx + c * shore.nz < 0 ? -1 : 1;
}

// A 180-degree correction preserves the footprint. An exactly coast-parallel
// berth gets a small positive seaward angle so its bow still points out.
export function faceBerthOffshore(pose, map, fallbackHeading = pose.heading) {
  const shore = nearestPierShore(pose.x, pose.z, map, 50);
  if (!shore) return { ...pose, heading: wrap(fallbackHeading) };
  const offshore = Math.atan2(shore.nx, shore.nz);
  let delta = wrap(pose.heading - offshore);
  if (Math.abs(delta) > Math.PI / 2 + 1e-8) delta = wrap(delta + Math.PI);
  const limit = 82 * Math.PI / 180;
  return { ...pose, heading: wrap(offshore + Math.max(-limit, Math.min(limit, delta))) };
}
