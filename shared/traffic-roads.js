import { roadAIAccessRange } from "./road-ai-access.js";
import { getRoadLayout } from "./road-furniture.js";
import { isOnLandOrBridge } from "./island-math.js";
import { closestPointOnSegment2D, dividedRoadLayout } from "./road-network.js";

const JUNCTION_TRIM = 6.5;
// The playable bridge ends 4 m before the visual road. Leave room for
// the U-turn arc and the overhang of longer vehicles.
const TERMINAL_TRIM = 10;
const MIN_SEGMENT_LENGTH = 6;
// Short dead ends do not have enough room for useful traffic and U-turns.
// Measure before trimming so junction-to-junction connectors remain usable.
const MIN_TERMINAL_SECTION_LENGTH = 25;
const SAMPLE_STEP = 2.2;

function buildArc(samples) {
  const arc = [0];
  for (let i = 1; i < samples.length; i++) {
    arc.push(arc[i - 1] + Math.hypot(samples[i][0] - samples[i - 1][0], samples[i][1] - samples[i - 1][1]));
  }
  return arc;
}

function pointAt(samples, arc, distance) {
  const target = Math.max(0, Math.min(arc[arc.length - 1], distance));
  let i = 1;
  while (i < arc.length - 1 && arc[i] < target) i++;
  const span = arc[i] - arc[i - 1];
  const t = span > 1e-9 ? (target - arc[i - 1]) / span : 0;
  return [
    samples[i - 1][0] + (samples[i][0] - samples[i - 1][0]) * t,
    samples[i - 1][1] + (samples[i][1] - samples[i - 1][1]) * t,
  ];
}

function sliceByArc(samples, arc, start, end) {
  const out = [pointAt(samples, arc, start)];
  for (let i = 1; i < samples.length - 1; i++) {
    if (arc[i] > start + 0.01 && arc[i] < end - 0.01) out.push(samples[i]);
  }
  out.push(pointAt(samples, arc, end));
  return out;
}

function projectToPolyline(x, z, samples, arc) {
  let best = null;
  for (let i = 0; i < samples.length - 1; i++) {
    const cp = closestPointOnSegment2D(x, z, ...samples[i], ...samples[i + 1]);
    if (!best || cp.dist < best.dist) {
      best = { dist: cp.dist, s: arc[i] + (arc[i + 1] - arc[i]) * cp.t };
    }
  }
  return best;
}

// Broad-phase AABBs include empty corners on rotated roadside houses.
function blocksLane(c, p) {
  const x = p.x - c.x, z = p.z - c.z;
  if (c.halfW < 0.36 && c.halfD < 0.36) return false;
  if (Math.abs(x) >= c.halfW + 1 || Math.abs(z) >= c.halfD + 1) return false;
  const shape = c.drivingFootprint;
  if (!shape && (!c.rotY || c.radiusX == null || c.radiusZ == null)) return true;
  const cos = Math.cos(c.rotY), sin = Math.sin(c.rotY);
  const localX = x * cos - z * sin, localZ = x * sin + z * cos;
  if (!shape) return Math.abs(localX) < c.radiusX + 1 && Math.abs(localZ) < c.radiusZ + 1;
  const overlaps = (part) => Math.abs(localX - (part.offsetX ?? 0)) < part.halfW + 1 &&
    Math.abs(localZ - part.offsetZ) < part.halfD + 1;
  return overlaps(shape) || Boolean(shape.wings?.some(overlaps));
}

function sampleLane(center, offset, map, onUnsupported) {
  const out = [];
  let firstUnsupported = null;
  const arc = buildArc(center);
  const length = arc[arc.length - 1];
  const count = Math.max(2, Math.ceil(length / SAMPLE_STEP));
  for (let i = 0; i <= count; i++) {
    const s = (length * i) / count;
    const [x, z] = pointAt(center, arc, s);
    const [ax, az] = pointAt(center, arc, Math.max(0, s - 0.8));
    const [bx, bz] = pointAt(center, arc, Math.min(length, s + 0.8));
    const dx = bx - ax;
    const dz = bz - az;
    const mag = Math.hypot(dx, dz) || 1;
    // Positive Z is the right side of an eastbound (+X) road.
    const px = x - (dz / mag) * offset;
    const pz = z + (dx / mag) * offset;
    const p = { x: px, z: pz };
    if (!isOnLandOrBridge(px, pz, 0.55, map) && !firstUnsupported) firstUnsupported = p;
    out.push(p);
  }
  if (firstUnsupported) {
    onUnsupported?.(firstUnsupported);
    return null;
  }
  return out;
}

function laneDirection(samples) {
  const a = samples[0];
  const b = samples[samples.length - 1];
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  if (Math.abs(dx) >= Math.abs(dz)) return dx >= 0 ? "E" : "W";
  return dz >= 0 ? "S" : "N";
}

/**
 * Converts renderer road geometry into bidirectional, junction-split traffic lanes.
 * Each result has the same source/target and sample shape accepted by traffic-ai buildLane.
 */
export function trafficRoadSegments(map = null, colliders = [], diagnostics) {
  const { sampledRoads: allRoads, junctions: detected } = getRoadLayout(map);
  // Beach sand tracks are scenery: no traffic may spawn on, turn onto, or
  // pass through them. Filtering here (rather than in getRoadLayout) keeps
  // the roads visible while removing them from every traffic graph.
  const sampledRoads = allRoads.filter(entry => entry.type !== "sand" && entry.road.allowVehicles !== false)
    .map(entry => {
      const access = roadAIAccessRange(entry.road, entry.samples);
      return { ...entry, samples: access.samples, aiContains: access.contains };
    }).filter(entry => entry.samples.length >= 2);
  const trafficRoads = new Map(sampledRoads.map(entry => [entry.id, entry]));
  // The renderer may find both a T and a crossing inside one junction
  // pad. Merge them before splitting lanes so they share right of way.
  const junctions = [];
  for (const hit of detected) {
    const near = junctions.find(j => Math.hypot(j.x - hit.x, j.z - hit.z) < 9);
    if (near) {
      near.arms.push(...hit.arms);
      near.x = (near.x + hit.x) / 2;
      near.z = (near.z + hit.z) / 2;
    } else junctions.push({ ...hit, arms: hit.arms.slice() });
  }
  // Discard sand arms only after merging, so a sand road cannot connect two
  // otherwise separate approach pads into a phantom intersection.
  for (let i = junctions.length - 1; i >= 0; i--) {
    const j = junctions[i];
    j.arms = j.arms.filter(arm => trafficRoads.get(arm.roadId)?.aiContains(j.x, j.z));
    if (j.arms.length < 2) junctions.splice(i, 1);
  }
  // Snap T-junctions to their actual road endpoints. The visual pad
  // detector accepts any nearby segment and can be several metres off.
  for (const j of junctions) {
    for (const { samples } of sampledRoads) {
      for (const [x, z] of [samples[0], samples.at(-1)]) {
        if (Math.hypot(j.x - x, j.z - z) < 5) {
          j.x = x;
          j.z = z;
        }
      }
    }
  }
  const nodesById = new Map();
  const segments = [];
  const nodeFor = (id, kind, corridor, x, z) => {
    if (!nodesById.has(id)) nodesById.set(id, { id, x, z, kind, corridor });
    return nodesById.get(id);
  };

  for (const entry of sampledRoads) {
    const divided = dividedRoadLayout(entry.spec);
    const center = entry.samples;
    if (center.length < 2) continue;
    const arc = buildArc(center);
    const total = arc[arc.length - 1];
    const report = (reason, x, z, details) => {
      diagnostics.push({ roadId: entry.id, roadName: entry.road.name || entry.id, reason, x, z, ...details });
    };
    const tooShort = (a, b, length) => {
      if (diagnostics) report("short", ...pointAt(center, arc, (a + b) / 2), { length });
    };
    if (total < MIN_SEGMENT_LENGTH) {
      tooShort(0, total, total);
      continue;
    }

    const startPoint = center[0];
    const endPoint = center[center.length - 1];
    let startNode = nodeFor(`terminal:${entry.id}:0`, "terminal", entry.id, startPoint[0], startPoint[1]);
    let endNode = nodeFor(`terminal:${entry.id}:1`, "terminal", entry.id, endPoint[0], endPoint[1]);
    const cuts = [];
    for (let j = 0; j < junctions.length; j++) {
      const jc = junctions[j];
      if (!jc.arms.some((arm) => arm.roadId === entry.id)) continue;
      const projected = projectToPolyline(jc.x, jc.z, center, arc);
      if (!projected || projected.dist > jc.radius + entry.width * 0.5) continue;
      if (projected.s < MIN_SEGMENT_LENGTH) {
        startNode = nodeFor(`intersection:${Math.round(jc.x * 10)}:${Math.round(jc.z * 10)}`, "intersection", "junction", jc.x, jc.z);
        continue;
      }
      if (total - projected.s < MIN_SEGMENT_LENGTH) {
        endNode = nodeFor(`intersection:${Math.round(jc.x * 10)}:${Math.round(jc.z * 10)}`, "intersection", "junction", jc.x, jc.z);
        continue;
      }
      cuts.push({
        s: projected.s,
        node: nodeFor(`intersection:${Math.round(jc.x * 10)}:${Math.round(jc.z * 10)}`, "intersection", "junction", jc.x, jc.z),
        trim: JUNCTION_TRIM,
      });
    }
    // Slanted feeder roads need a longer setback than perpendicular
    // crossings so waiting cars stay clear of both boulevard lanes.
    const endTrim = node => node.kind === "terminal" ? (divided?.turnSetback ?? TERMINAL_TRIM) :
      junctions.some(j => j.x === node.x && j.z === node.z && j.radius > 7) ? 10 : JUNCTION_TRIM;
    cuts.unshift({ s: 0, node: startNode, trim: endTrim(startNode) });
    cuts.push({
      s: total,
      node: endNode,
      trim: endTrim(endNode),
    });
    cuts.sort((a, b) => a.s - b.s);
    // Multiple detector hits can describe the same crossing; retain one cut and shared node.
    const unique = [];
    for (const cut of cuts) {
      const prev = unique[unique.length - 1];
      if (prev && Math.abs(prev.s - cut.s) < 2.5) {
        if (cut.node.kind === "intersection") unique[unique.length - 1] = cut;
      } else unique.push(cut);
    }

    const laneOffset = divided?.offset ?? Math.max(1.4, entry.width * 0.25);
    for (let i = 0; i < unique.length - 1; i++) {
      const left = unique[i];
      const right = unique[i + 1];
      const available = right.s - left.s;
      if ((left.node.kind === "terminal" || right.node.kind === "terminal") &&
          available < MIN_TERMINAL_SECTION_LENGTH) {
        tooShort(left.s, right.s, available);
        continue;
      }
      // Leave extra length for the inside lane of curved connectors.
      const isolated = left.node.kind === "terminal" && right.node.kind === "terminal";
      const minCenter = isolated ? MIN_SEGMENT_LENGTH + 2 * laneOffset : 8;
      const flexibleTrim = Math.max(0, (available - minCenter) * 0.5);
      const fromS = left.s + Math.min(left.trim, flexibleTrim);
      const toS = right.s - Math.min(right.trim, flexibleTrim);
      if (toS - fromS < MIN_SEGMENT_LENGTH) {
        tooShort(left.s, right.s, toS - fromS);
        continue;
      }
      const base = sliceByArc(center, arc, fromS, toS);
      const centerLength = buildArc(base).at(-1);
      if (centerLength < MIN_SEGMENT_LENGTH) {
        tooShort(left.s, right.s, centerLength);
        continue;
      }

      const directions = [
        { points: base, from: left.node, to: right.node, offset: laneOffset },
        { points: [...base].reverse(), from: right.node, to: left.node, offset: laneOffset },
      ];
      let unsupported;
      const noteUnsupported = diagnostics ? p => { unsupported ??= p; } : undefined;
      const laneSamples = directions.map((lane) => sampleLane(lane.points, lane.offset, map, noteUnsupported));
      // Keep bidirectional connectivity symmetric if either carriageway falls over water.
      if (laneSamples.some((samples) => !samples || samples.length < 2)) {
        if (unsupported) report("unsupported", unsupported.x, unsupported.z);
        continue;
      }
      // Some older layouts put buildings across the diagonal end roads.
      // Removing both directions keeps drivers on connected, open streets.
      let blocked, blocker;
      for (const samples of laneSamples) {
        blocked = samples.find(p => (blocker = colliders.find(c => blocksLane(c, p))) !== undefined);
        if (blocked) break;
      }
      if (blocked) {
        if (diagnostics) report("blocked", blocked.x, blocked.z, { blocker: { x: blocker.x, z: blocker.z } });
        continue;
      }
      for (let laneIndex = 0; laneIndex < directions.length; laneIndex++) {
        const lane = directions[laneIndex];
        const samples = laneSamples[laneIndex];
        const direction = laneDirection(samples);
        segments.push({
          id: `traffic:${entry.id}:${i}:${direction}`,
          corridor: entry.id,
          divided,
          width: entry.width,
          direction,
          from: lane.from,
          to: lane.to,
          samples,
        });
      }
    }
  }
  return segments;
}
