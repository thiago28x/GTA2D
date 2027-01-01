import { clampPlanterDensity, getSidewalkSpec } from "./road-network.js";
import { isNearJunction } from "./road-furniture.js";

// At full density there is one candidate every 9 m on each side. Sparse
// settings thin the same lattice instead of sliding planters up the street.
const SPACING = 9;
const RANKS = [1, 63, 28, 88, 14, 74, 41, 100];
const CLEARANCE = 0.66;

function touchesOtherRoad(x, z, road, pavement) {
  return pavement.some(s => {
    if (s.road === road || Math.abs(x - s.x) > s.range || Math.abs(z - s.z) > s.range) return false;
    const t = Math.max(0, Math.min(s.len, (x - s.x) * s.u + (z - s.z) * s.v));
    return Math.hypot(x - s.x - t * s.u, z - s.z - t * s.v) < s.half + (s.walk || 0) + CLEARANCE;
  });
}

export function roadsidePlanterSpots({
  road, width, rows, profile = null, junctions = [], crosswalks = [], pavement = [], poles = [],
  density = road.planterDensity, onGround = () => true, heightAt = () => 0,
}) {
  density = clampPlanterDensity(density);
  if (!density) return [];
  const walk = getSidewalkSpec(road.sidewalk);
  const walkWidth = walk.extraWidth / 2;
  // Place planters on the outer grass verge beside the sidewalk so they frame
  // the yard-to-pavement boundary without obstructing the walking lane.
  const offset = width / 2 + (walkWidth ? walkWidth + 0.28 : 1.0);
  const surfaces = [];
  let total = 0;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const bridge = profile?.wet?.[i] || profile?.heights?.[i] || profile?.heights?.[i + 1];
    for (let j = 1; j < row.length; j++) {
      const a = row[j - 1], b = row[j], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < 0.001) continue;
      surfaces.push({ a, b, length, from: total, bridge });
      total += length;
    }
  }
  let seed = 0;
  for (const char of road.id || "") seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  const result = [];
  for (const side of [-1, 1]) {
    const start = road.culDeSacStart ? width * 1.45 + 2 : 3.5;
    const end = total - (road.culDeSacEnd ? width * 1.45 + 2 : 3.5);
    const anchor = Math.min(end, start + (side === -1 ? 0 : SPACING / 2));
    let index = 0, segment = 0;
    for (let d = anchor; start <= d && d <= end; d += SPACING, index++) {
      if (RANKS[(index + (side === -1 ? 0 : 4)) % RANKS.length] > density) continue;
      while (surfaces[segment] && d >= surfaces[segment].from + surfaces[segment].length) segment++;
      const span = surfaces[segment];
      if (!span || span.bridge) continue;
      const { a, b } = span;
      const t = (d - span.from) / span.length;
      const rightX = a[2] + (b[2] - a[2]) * t, rightZ = a[3] + (b[3] - a[3]) * t;
      const x = a[0] + (b[0] - a[0]) * t + rightX * offset * side;
      const z = a[1] + (b[1] - a[1]) * t + rightZ * offset * side;
      if (!onGround(x, z) || isNearJunction(x, z, junctions, 1.1) ||
          isNearJunction(x, z, crosswalks, width / 2 + 1.4) ||
          touchesOtherRoad(x, z, road, pavement) ||
          poles.some(p => Math.hypot(x - p.x, z - p.z) < 1.1)) continue;
      const y = heightAt(x, z);
      const angle = Math.atan2(b[0] - a[0], b[1] - a[1]);
      result.push({ x, y, z, angle, variant: (index + seed + (side === -1 ? 0 : 1)) % 3 });
    }
  }
  return result;
}
