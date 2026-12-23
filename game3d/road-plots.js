import { sampleRoadCurve, getRoadTypeSpec, getSidewalkSpec } from "../shared/road-network.js";
import { ZONE_BY_ID } from "../shared/island-zones.js";

/**
 * Returns the 4 world-space corners of an oriented plot rectangle.
 * `tx, tz` points along the road (width), `px, pz` points outward (depth).
 */
export function plotCorners(plot, inset = 0) {
  const hw = Math.max(0.5, plot.width * 0.5 - inset);
  const hd = Math.max(0.5, plot.depth * 0.5 - inset);
  const { x, z, tx, tz, px, pz } = plot;
  return [
    [x - tx * hw - px * hd, z - tz * hw - pz * hd],
    [x + tx * hw - px * hd, z + tz * hw - pz * hd],
    [x + tx * hw + px * hd, z + tz * hw + pz * hd],
    [x - tx * hw + px * hd, z - tz * hw + pz * hd],
  ];
}

function pointToSegmentDistSq(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  const t = lenSq > 1e-8 ? Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq)) : 0;
  const dx = px - (ax + abx * t);
  const dz = pz - (az + abz * t);
  return dx * dx + dz * dz;
}

function nearRoadSamples(x, z, radius, roadSamples) {
  for (const r of roadSamples) {
    const minDist = r.half + radius + 1.0;
    const minDistSq = minDist * minDist;
    const pts = r.samples;
    for (let i = 1; i < pts.length; i++) {
      if (pointToSegmentDistSq(x, z, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]) < minDistSq) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Finds the nearest road centerline point, tangent, outward normal, and facing
 * yaw (`+Z` local toward the road) for a world point `(x, z)`.
 * Returns `null` when no road edge is within `maxDist` meters.
 */
export function findNearestRoadFrame(x, z, roads = [], { maxDist = 26 } = {}) {
  let best = null;
  for (const road of roads) {
    if (!road || !Array.isArray(road.points) || road.points.length < 2) continue;
    const samples = sampleRoadCurve(road.points, road.smooth, 2);
    const spec = getRoadTypeSpec(road.type);
    const halfRoad = (spec.width + (getSidewalkSpec(road.sidewalk)?.extraWidth || 0)) / 2;
    for (let i = 1; i < samples.length; i++) {
      const [ax, az] = samples[i - 1];
      const [bx, bz] = samples[i];
      const abx = bx - ax, abz = bz - az, lenSq = abx * abx + abz * abz;
      best = nearestFrameSegment(best, x, z, maxDist, ax, az, abx, abz, lenSq, halfRoad, road.id);
    }
  }
  return best;
}

function nearestFrameSegment(best, x, z, maxDist, ax, az, abx, abz, lenSq, halfRoad, roadId) {
  if (lenSq < 1e-8) return best;
  const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / lenSq));
  const cx = ax + abx * t, cz = az + abz * t;
  const dx = x - cx, dz = z - cz;
  const dist = Math.hypot(dx, dz), edgeDist = dist - halfRoad;
  if (edgeDist > maxDist || best && !(edgeDist < best.edgeDist)) return best;
  const segLen = Math.sqrt(lenSq), tx = abx / segLen, tz = abz / segLen;
  let px = -tz, pz = tx;
  if (dx * px + dz * pz < 0) { px = -px; pz = -pz; }
  return { roadId, dist, edgeDist, halfRoad, x: cx, z: cz, tx, tz, px, pz, yaw: Math.atan2(-px, -pz) };
}

// One immutable sampled view per editor road revision. Each bounded query
// reads the bucket at its coordinate; conservative road-width halos and
// original insertion order preserve the exact narrow phase, including ties.
export function createNearestRoadFrameQuery(roads) {
  const segments = [];
  for (const road of roads) {
    if (!road || !Array.isArray(road.points) || road.points.length < 2) continue;
    const points = sampleRoadCurve(road.points, road.smooth, 2);
    const halfRoad = (getRoadTypeSpec(road.type).width + (getSidewalkSpec(road.sidewalk)?.extraWidth || 0)) / 2;
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1], [bx, bz] = points[i];
      const abx = bx - ax, abz = bz - az, lenSq = abx * abx + abz * abz;
      if (lenSq < 1e-8) continue;
      segments.push({ ax, az, bx, bz, abx, abz, lenSq, halfRoad, roadId: road.id });
    }
  }
  const CELL = 24, LIMIT = 26;
  const grid = segments.length >= 400 ? new Map() : null;
  if (grid) {
    for (const s of segments) {
      const padding = LIMIT + s.halfRoad + 1e-8;
      const x0 = Math.floor((Math.min(s.ax, s.bx) - padding) / CELL), x1 = Math.floor((Math.max(s.ax, s.bx) + padding) / CELL);
      const z0 = Math.floor((Math.min(s.az, s.bz) - padding) / CELL), z1 = Math.floor((Math.max(s.az, s.bz) + padding) / CELL);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const key = x + "," + z;
        let bucket = grid.get(key);
        if (!bucket) grid.set(key, bucket = []);
        bucket.push(s);
      }
    }
  }
  return (x, z, { maxDist = LIMIT } = {}) => {
    const bounded = grid && maxDist <= LIMIT && Number.isFinite(x) && Number.isFinite(z);
    const candidates = bounded ? grid.get(Math.floor(x / CELL) + "," + Math.floor(z / CELL)) : segments;
    if (!candidates) return null;
    let best = null;
    for (const { ax, az, abx, abz, lenSq, halfRoad, roadId } of candidates) {
      best = nearestFrameSegment(best, x, z, maxDist, ax, az, abx, abz, lenSq, halfRoad, roadId);
    }
    return best;
  };
}

/**
 * Casts a 2D ray from `(ox, oz)` in unit direction `(dx, dz)` against the
 * outer edge (centerline + `halfRoad`) of all road segments.
 * Returns the shortest positive hit distance `t` along the ray (`<= maxGap`),
 * or `null` if no road edge is hit within range.
 */
function rayToRoadEdge(ox, oz, dx, dz, roadSegments, maxGap) {
  let bestT = null;
  for (const r of roadSegments) {
    const half = r.half;
    const pts = r.samples;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1];
      const [bx, bz] = pts[i];
      const sx = bx - ax;
      const sz = bz - az;
      const segLen = Math.hypot(sx, sz);
      if (segLen < 1e-6) continue;
      // Offset the segment on both sides by `half` (outward sidewalk/curb edges).
      const nx = -sz / segLen;
      const nz = sx / segLen;
      for (const side of [-1, 1]) {
        const eax = ax + nx * side * half;
        const eaz = az + nz * side * half;
        const denom = dx * sz - dz * sx;
        if (Math.abs(denom) < 1e-6) continue;
        const qx = eax - ox;
        const qz = eaz - oz;
        const t = (qx * sz - qz * sx) / denom;
        const u = (qx * dz - qz * dx) / denom;
        if (u < -0.02 || u > 1.02) continue;
        if (t < -half || t > maxGap) continue;
        if (bestT === null || t < bestT) bestT = t;
      }
    }
  }
  return bestT;
}

/**
 * Computes a world-space quad `[fl, fr, er, el]` extending a driveway's front
 * edge (`fl` -> `fr`) straight along `(fx, fz)` until both corners cleanly meet
 * (and slightly overlap) the nearest road sidewalk/curb edge.
 * Returns `null` if already flush with the road or no road is within `maxGap`.
 */
export function computeDrivewayExtension(fl, fr, fx, fz, roads = [], {
  maxGap = 12,
  overlap = 0.45,
  minGap = 0.04,
} = {}) {
  const fLen = Math.hypot(fx, fz);
  if (fLen < 1e-6) return null;
  const dx = fx / fLen;
  const dz = fz / fLen;

  const roadSegments = [];
  for (const road of roads) {
    if (!road || !Array.isArray(road.points) || road.points.length < 2) continue;
    const samples = sampleRoadCurve(road.points, road.smooth, 2);
    if (samples.length < 2) continue;
    const spec = getRoadTypeSpec(road.type);
    const half = (spec.width + (getSidewalkSpec(road.sidewalk)?.extraWidth || 0)) / 2;
    roadSegments.push({ samples, half });
  }
  if (!roadSegments.length) return null;

  const tL = rayToRoadEdge(fl[0], fl[1], dx, dz, roadSegments, maxGap);
  const tR = rayToRoadEdge(fr[0], fr[1], dx, dz, roadSegments, maxGap);
  if (tL === null || tR === null) return null;
  // Already touching/overlapping on both sides.
  if (Math.max(tL, tR) <= minGap) return null;
  // Reject extreme grazing angles along a nearly parallel road.
  if (Math.abs(tL - tR) > 5.5) return null;

  const extL = Math.max(0.05, tL) + overlap;
  const extR = Math.max(0.05, tR) + overlap;
  return [
    fl,
    fr,
    [fr[0] + dx * extR, fr[1] + dz * extR],
    [fl[0] + dx * extL, fl[1] + dz * extL],
  ];
}

/**
 * Generates oriented, road-aligned building plots along both sides of `road`.
 * Pure geometry — never creates, moves, or deletes any 3D objects.
 */
export function computeRoadPlots(road, {
  otherRoads = [],
  blockers = [],
  containsPoint = () => true,
  zoneAt = () => null,
  setback = 2.5,
  gap = 1.5,
  lotWidth = 13,
  lotDepth = 12,
  endMargin = 4,
  filterMode = null,
  maxPlots = 160,
} = {}) {
  const counts = {
    free: 0,
    blocked: 0,
    skipped: 0,
    byReason: { building: 0, road: 0, coastline: 0, reserved: 0, noPool: 0, zoneMode: 0, curve: 0 },
  };
  if (!road || !Array.isArray(road.points) || road.points.length < 2) {
    return { plots: [], counts };
  }
  const samples = sampleRoadCurve(road.points, road.smooth, 2);
  if (samples.length < 2) return { plots: [], counts };

  const spec = getRoadTypeSpec(road.type);
  const halfRoad = (spec.width + (getSidewalkSpec(road.sidewalk)?.extraWidth || 0)) / 2;

  const cum = [0];
  for (let i = 1; i < samples.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(samples[i][0] - samples[i - 1][0], samples[i][1] - samples[i - 1][1]));
  }
  const totalLen = cum[cum.length - 1];
  const pointAt = (dist) => {
    let i = 1;
    while (i < cum.length - 1 && cum[i] < dist) i++;
    const segLen = cum[i] - cum[i - 1] || 1;
    const t = Math.max(0, Math.min(1, (dist - cum[i - 1]) / segLen));
    const a = samples[i - 1];
    const b = samples[i];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    return { x: a[0] + dx * t, z: a[1] + dz * t, tx: dx / len, tz: dz / len };
  };

  const otherRoadSamples = otherRoads
    .filter((r) => r && r.id !== road.id && Array.isArray(r.points) && r.points.length >= 2)
    .map((r) => {
      const s = getRoadTypeSpec(r.type);
      return {
        samples: sampleRoadCurve(r.points, r.smooth, 3),
        half: (s.width + (getSidewalkSpec(r.sidewalk)?.extraWidth || 0)) / 2,
      };
    });

  const safeW = Math.max(4, lotWidth);
  const safeD = Math.max(4, lotDepth);
  const safeGap = Math.max(0, gap);
  const radius = Math.hypot(safeW, safeD) * 0.36;
  const step = safeW + safeGap;
  const plots = [];
  const accepted = [];

  for (const side of [-1, 1]) {
    let cursor = endMargin + safeW * 0.5;
    while (cursor <= totalLen - endMargin - safeW * 0.5 && plots.length < maxPlots) {
      const pt = pointAt(cursor);
      const px = -pt.tz * side;
      const pz = pt.tx * side;
      const offset = halfRoad + setback + safeD * 0.5;
      const x = pt.x + px * offset;
      const z = pt.z + pz * offset;
      const yaw = Math.atan2(-px, -pz);
      const zoneId = zoneAt(x, z) || null;
      const zoneSpec = zoneId ? ZONE_BY_ID[zoneId] : null;

      const plot = {
        id: `${road.id}|${side > 0 ? "R" : "L"}|${Math.round(cursor)}`,
        roadId: road.id,
        side,
        dist: cursor,
        x,
        z,
        yaw,
        tx: pt.tx,
        tz: pt.tz,
        px,
        pz,
        width: safeW,
        depth: safeD,
        zoneId,
        status: "free",
        reason: null,
      };

      const corners = plotCorners(plot, 0.4);
      const onLand = containsPoint(x, z, 0.5) && corners.every(([cx, cz]) => containsPoint(cx, cz, 0.2));
      const hitOtherRoad = nearRoadSamples(x, z, radius * 0.85, otherRoadSamples)
        || corners.some(([cx, cz]) => nearRoadSamples(cx, cz, 0.5, otherRoadSamples));
      const hitBlocker = blockers.some((b) => Math.hypot(x - b.x, z - b.z) < b.r + radius * 0.85 + 0.6);
      const hitAccepted = accepted.some((a) => Math.hypot(x - a.x, z - a.z) < safeW * 0.72);

      if (!onLand) {
        plot.status = "blocked";
        plot.reason = "coastline";
      } else if (hitOtherRoad) {
        plot.status = "blocked";
        plot.reason = "road";
      } else if (hitBlocker) {
        plot.status = "blocked";
        plot.reason = "building";
      } else if (hitAccepted) {
        plot.status = "blocked";
        plot.reason = "curve";
      } else if (zoneSpec?.mode === "reserved") {
        plot.status = "blocked";
        plot.reason = "reserved";
      } else if (zoneSpec && Array.isArray(zoneSpec.pools) && zoneSpec.pools.length === 0) {
        plot.status = "blocked";
        plot.reason = "noPool";
      } else if (filterMode && zoneSpec && zoneSpec.mode !== filterMode) {
        plot.status = "skipped";
        plot.reason = "zoneMode";
      }

      if (plot.status === "free") {
        counts.free++;
        accepted.push(plot);
      } else if (plot.status === "blocked") {
        counts.blocked++;
        counts.byReason[plot.reason] = (counts.byReason[plot.reason] || 0) + 1;
      } else {
        counts.skipped++;
        counts.byReason[plot.reason] = (counts.byReason[plot.reason] || 0) + 1;
      }
      plots.push(plot);
      cursor += step;
    }
  }

  return { plots, counts };
}
