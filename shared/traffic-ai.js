import { trafficRoadSegments } from "./traffic-roads.js";
import { trafficSettings } from "./traffic-settings.js";
import { canMoveTo } from "./vehicle-physics.js";
import { NET_DEFAULTS } from "./protocol.js";
import {
  getBridgeExtent,
  getCrossStreetsX,
  getIslandHalfLen,
  getMainRoadZ,
  getNorthRoadZ,
  getSouthRoadZ,
  isOnLandOrBridge,
} from "./island-math.js";
import { VEHICLE_IDS, getVehicleSpec, pickWeightedVehicle } from "./vehicle-catalog.js";
import { canVehicleSpawnInZone, vehicleSpawnZoneAt } from "./vehicle-zones.js";

/**
 * Server-authoritative ambient traffic simulation, independent of rendering.
 *
 * World axes follow shared/vehicle-physics.js: +X east, +Z south, and
 * heading = atan2(dx, dz) (heading 0 -> +Z, PI/2 -> +X).
 */

export const LANE_OFFSETS = Object.freeze({
  main: 2.25,
  secondary: 1.65,
  cross: 1.55,
});

export const TRAFFIC_CAR_MODELS = VEHICLE_IDS;

// Lane segments stop this far short of an intersection so turn arcs have room
// to bend gradually instead of approximating a 90-degree corner.
const TURN_SETBACK = 5;

const MAX_LOOKAHEAD = 28;
// Opposing lanes on the narrowest roads are 2.8 m apart. Reserving
// both for one car can lock the entrance and exit of a short street.
const CONFLICT_DISTANCE = 2.65;
const ACCEL = 9;
const BRAKE_DECEL = 17;
// Steering limits for obstacle passing: lateral motion is strictly coupled
// to longitudinal travel so cars carve smooth S-curves instead of sliding sideways.
const MAX_LATERAL_SLOPE = 0.56; // ~29 deg max angle relative to lane
const SQUEEZE_LATERAL_SLOPE = 0.85; // ~40 deg max angle during tight obstacle escape
const LATERAL_CURVATURE = 0.34; // max |d(slope)/ds| per metre (~2.9 m turn radius)
const SQUEEZE_CURVATURE = 0.65; // tighter curve (~1.54 m turn radius) on escape attempt
const ESCAPE_COLLISION_BYPASS_SECS = 1.4; // brief collision bypass window during escape
const REVERSE_SPEED = 2.6;
const PASS_APPROACH_DIST = 11.5;
const PASS_MARGIN = 0.42;
const MAX_PASS_OFFSET = 2.95;
const CURB_MARGIN = 0.85;
const HONK_PASS_CHANCE = 0.2;
const HONK_ESCAPE_CHANCE = 0.4;
const HONK_COOLDOWN_MIN = 6.0;
const HONK_COOLDOWN_SPAN = 6.0;
const TURN_SPEED = Object.freeze({
  straight: Infinity,
  right: 8.0,
  left: 8.6,
  uturn: 5.8,
});

function shortestAngle(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function addArcLength(samples) {
  let total = 0;
  samples[0].s = 0;
  for (let i = 1; i < samples.length; i++) {
    total += Math.hypot(samples[i].x - samples[i - 1].x, samples[i].z - samples[i - 1].z);
    samples[i].s = total;
  }
  const last = samples.length - 1;
  for (let i = 0; i <= last; i++) {
    const a = samples[Math.max(0, i - 1)];
    const b = samples[Math.min(last, i + 1)];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    samples[i].dx = dx / len;
    samples[i].dz = dz / len;
    samples[i].heading = Math.atan2(dx, dz);
  }
  return total;
}

function buildLane({ id, corridor, direction, from, to, samples }) {
  const length = addArcLength(samples);
  const start = samples[0];
  const end = samples[samples.length - 1];
  return {
    id,
    kind: "lane",
    corridor,
    direction,
    from,
    to,
    samples,
    length,
    start: { x: start.x, z: start.z },
    end: { x: end.x, z: end.z },
    startHeading: start.heading,
    endHeading: end.heading,
    nextPathId: null,
  };
}

function sampleXCorridor(x0, x1, centerZ, side, offset, startTrim = 0, endTrim = 0, step = 2) {
  const dir = Math.sign(x1 - x0) || 1;
  const from = x0 + dir * startTrim;
  const to = x1 - dir * endTrim;
  const count = Math.max(2, Math.ceil(Math.abs(to - from) / step));
  const points = [];
  for (let i = 0; i <= count; i++) {
    const x = from + ((to - from) * i) / count;
    points.push({ x, z: centerZ(x) + side * offset });
  }
  return points;
}

function sampleCrossCorridor(cx, z0, z1, side, offset, startTrim = 0, endTrim = 0, step = 2) {
  const dir = Math.sign(z1 - z0) || 1;
  const from = z0 + dir * startTrim;
  const to = z1 - dir * endTrim;
  const count = Math.max(2, Math.ceil(Math.abs(to - from) / step));
  const points = [];
  for (let i = 0; i <= count; i++) {
    const z = from + ((to - from) * i) / count;
    points.push({ x: cx + side * offset, z });
  }
  return points;
}

function cubicBezier(p0, d0, p3, d3, handle) {
  const p1 = { x: p0.x + d0.x * handle, z: p0.z + d0.z * handle };
  const p2 = { x: p3.x - d3.x * handle, z: p3.z - d3.z * handle };
  const samples = [];
  const segments = 16;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const u = 1 - t;
    const a = u * u * u;
    const b = 3 * u * u * t;
    const c = 3 * u * t * t;
    const d = t * t * t;
    samples.push({
      x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
      z: a * p0.z + b * p1.z + c * p2.z + d * p3.z,
    });
  }
  return samples;
}

function buildTurn(node, fromLane, toLane) {
  const p0 = fromLane.end;
  const p3 = toLane.start;
  const d0 = {
    x: fromLane.samples[fromLane.samples.length - 1].dx,
    z: fromLane.samples[fromLane.samples.length - 1].dz,
  };
  const d3 = { x: toLane.samples[0].dx, z: toLane.samples[0].dz };
  const diff = shortestAngle(fromLane.endHeading, toLane.startHeading);
  const distance = Math.hypot(p3.x - p0.x, p3.z - p0.z);

  let type;
  if (Math.abs(diff) < 0.35) type = "straight";
  else if (Math.abs(Math.abs(diff) - Math.PI) < 0.4) type = "uturn";
  else if (diff > 0) type = "left";
  else type = "right";

  let samples;
  if (type === "straight" && distance < 0.05) {
    samples = [
      { x: p0.x, z: p0.z, s: 0, dx: d0.x, dz: d0.z, heading: fromLane.endHeading },
      { x: p3.x, z: p3.z, s: 0, dx: d3.x, dz: d3.z, heading: toLane.startHeading },
    ];
  } else {
    const handle =
      type === "uturn"
        ? fromLane.divided && node.kind === "terminal"
          ? distance * 2 / 3
          : fromLane.corridor === "main"
          ? 7
          : 4.5
        : Math.max(1.4, Math.min(6, distance * 0.44));
    samples = cubicBezier(p0, d0, p3, d3, handle);
  }
  const length = type === "straight" && distance < 0.05 ? 0 : addArcLength(samples);

  return {
    id: `turn:${node.id}:${fromLane.id}>${toLane.id}`,
    kind: "turn",
    nodeId: node.id,
    type,
    fromLane: fromLane.id,
    toLane: toLane.id,
    samples,
    length,
    start: { x: p0.x, z: p0.z },
    end: { x: p3.x, z: p3.z },
    startHeading: fromLane.endHeading,
    endHeading: toLane.startHeading,
    nextPathId: toLane.id,
  };
}

function turnPriority(turn) {
  return { straight: 0, right: 1, left: 2, uturn: 3 }[turn.type] ?? 4;
}

/**
 * Builds the directed lane graph of the island road network.
 */
export function buildRoadLaneGraph(map = null, colliders = [], diagnostics) {
  const nodes = [];
  const nodesById = new Map();
  const lanes = [];
  const lanesById = new Map();
  const turns = [];
  const turnsByFromLane = new Map();

  function addNode(id, kind, corridor, x, z) {
    const node = { id, kind, corridor, x, z, lanesIn: [], lanesOut: [], turnsOut: [] };
    nodes.push(node);
    nodesById.set(id, node);
  }

  function addLane(id, corridor, direction, from, to, points, segment) {
    const lane = buildLane({ id, corridor, direction, from, to, samples: points });
    if (segment) {
      if (segment.width > 0) lane.halfWidth = segment.width / 2;
      if (segment.divided) {
        lane.divided = segment.divided;
      } else if (segment.width > 0) {
        lane.laneOffset = Math.max(1.4, segment.width * 0.25);
      }
    }
    lanes.push(lane);
    lanesById.set(id, lane);
    nodesById.get(from).lanesOut.push(lane);
    nodesById.get(to).lanesIn.push(lane);
  }

  if (map) {
    for (const segment of trafficRoadSegments(map, colliders, diagnostics)) {
      for (const n of [segment.from, segment.to]) {
        if (!nodesById.has(n.id)) addNode(n.id, n.kind, n.corridor, n.x, n.z);
      }
      addLane(segment.id, segment.corridor, segment.direction,
        segment.from.id, segment.to.id, segment.samples, segment);
    }
  } else {
    // Preserve named routes for standalone simulations without a map.
    const halfLen = getIslandHalfLen(map);
    const bridgeExtent = getBridgeExtent(map);
    const crossXs = getCrossStreetsX(map);
    const southRoadZ = getSouthRoadZ(map);
    const mainZ = (x) => getMainRoadZ(x, map);
    const northZ = (x) => getNorthRoadZ(x, map);
    const mainXMin = -(bridgeExtent - 15);
    const mainXMax = bridgeExtent - 15;
    const localXMin = Math.min(-24, -(halfLen - 24), (crossXs[0] ?? -82) - 18);
    const localXMax = Math.max(24, halfLen - 20, (crossXs[crossXs.length - 1] ?? 86) + 18);

    for (const cx of crossXs) {
      addNode(`main:${cx}`, "intersection", "main", cx, mainZ(cx));
      addNode(`north:${cx}`, "intersection", "north", cx, northZ(cx));
      addNode(`south:${cx}`, "intersection", "south", cx, southRoadZ);
    }
    addNode("main:west", "terminal", "main", mainXMin, mainZ(mainXMin));
    addNode("main:east", "terminal", "main", mainXMax, mainZ(mainXMax));
    addNode("north:west", "terminal", "north", localXMin, northZ(localXMin));
    addNode("north:east", "terminal", "north", localXMax, northZ(localXMax));
    addNode("south:west", "terminal", "south", localXMin, southRoadZ);
    addNode("south:east", "terminal", "south", localXMax, southRoadZ);

    function trimAt(nodeId) {
      return nodesById.get(nodeId).kind === "intersection" ? TURN_SETBACK : 0;
    }

    const crossNodes = crossXs.map((cx) => `main:${cx}`);
    const northNodes = crossXs.map((cx) => `north:${cx}`);
    const southNodes = crossXs.map((cx) => `south:${cx}`);

    for (const [corridor, centerZ, nodeIds, offset] of [
      ["main", mainZ, ["main:west", ...crossNodes, "main:east"], LANE_OFFSETS.main],
      ["north", northZ, ["north:west", ...northNodes, "north:east"], LANE_OFFSETS.secondary],
      ["south", () => southRoadZ, ["south:west", ...southNodes, "south:east"], LANE_OFFSETS.secondary],
    ]) {
      for (const [direction, side, ordered] of [
        ["E", 1, nodeIds],
        ["W", -1, [...nodeIds].reverse()],
      ]) {
        for (let i = 0; i < ordered.length - 1; i++) {
          const from = ordered[i];
          const to = ordered[i + 1];
          addLane(
            `lane:${corridor}:${direction}:${from}>${to}`,
            corridor,
            direction,
            from,
            to,
            sampleXCorridor(
              nodesById.get(from).x,
              nodesById.get(to).x,
              centerZ,
              side,
              offset,
              trimAt(from),
              trimAt(to)
            )
          );
        }
      }
    }

    for (const cx of crossXs) {
      for (const [direction, side, ordered] of [
        ["N", 1, [`south:${cx}`, `main:${cx}`, `north:${cx}`]],
        ["S", -1, [`north:${cx}`, `main:${cx}`, `south:${cx}`]],
      ]) {
        for (let i = 0; i < ordered.length - 1; i++) {
          const from = ordered[i];
          const to = ordered[i + 1];
          addLane(
            `lane:cross:${direction}:${from}>${to}`,
            "cross",
            direction,
            from,
            to,
            sampleCrossCorridor(
              cx,
              nodesById.get(from).z,
              nodesById.get(to).z,
              side,
              LANE_OFFSETS.cross,
              trimAt(from),
              trimAt(to)
            )
          );
        }
      }
    }
  }

  for (const node of nodes) {
    for (const inLane of node.lanesIn) {
      const forward = node.lanesOut.filter(out => out.to !== inLane.from || out.corridor !== inLane.corridor);
      const options = (forward.length ? forward : node.lanesOut)
        .map(out => buildTurn(node, inLane, out))
        .sort((a, b) => turnPriority(a) - turnPriority(b) || a.id.localeCompare(b.id));
      for (const turn of options) {
        turns.push(turn);
        node.turnsOut.push(turn.id);
        if (!turnsByFromLane.has(inLane.id)) turnsByFromLane.set(inLane.id, []);
        turnsByFromLane.get(inLane.id).push(turn);
      }
    }
  }

  const pathsById = Object.create(null);
  for (const lane of lanes) pathsById[lane.id] = lane;
  for (const turn of turns) pathsById[turn.id] = turn;

  // Precompute conflicting turn pairs once per room. Opposite through
  // lanes and independent right turns can flow through the same junction.
  for (const turn of turns) {
    turn.conflicts = new Set();
    const exit = pathsById[turn.toLane];
    // At acute junctions the first metres of the exit can still cross
    // another approach. Keep the reservation until our tail clears it.
    turn.exitBuffer = 0;
    for (const lane of nodesById.get(turn.nodeId).lanesIn) {
      if (lane.id === turn.fromLane) continue;
      for (const p of exit.samples) {
        if (p.s > 5) break;
        if (lane.samples.some(q => (p.x - q.x) ** 2 + (p.z - q.z) ** 2 < CONFLICT_DISTANCE ** 2)) {
          turn.exitBuffer = p.s + 2;
        }
      }
    }
    for (const id of nodesById.get(turn.nodeId).turnsOut) {
      const other = pathsById[id];
      if (other.toLane !== turn.toLane) {
        for (const p of exit.samples) {
          if (p.s > 4) break;
          if (other.samples.some(q => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < CONFLICT_DISTANCE ** 2)) {
            turn.exitBuffer = Math.max(turn.exitBuffer, p.s + 2);
          }
        }
      }
      if (other.toLane === turn.toLane || other.fromLane === turn.fromLane ||
          turn.samples.some(a => other.samples.some(b => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < CONFLICT_DISTANCE ** 2))) {
        turn.conflicts.add(id);
      }
    }
  }

  for (const lane of lanes) {
    // An angled side road can cross a waiting car's nose several metres
    // before the junction pad. Move its stop line back just far enough.
    const crossing = nodesById.get(lane.to).turnsOut
      .map(id => pathsById[id])
      .filter(t => t.fromLane !== lane.id);
    lane.stopGap = 0.6;
    for (const p of lane.samples) {
      if (lane.length - p.s > 6) continue;
      if (crossing.some(t => t.samples.some(q => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < CONFLICT_DISTANCE ** 2))) {
        lane.stopGap = Math.min(lane.length * 0.65, lane.length - p.s + 1.6);
        break;
      }
    }
    const options = turnsByFromLane.get(lane.id) || [];
    const straight = options.find((t) => t.type === "straight") || options[0];
    lane.nextPathId = straight ? (straight.length > 0 ? straight.id : straight.toLane) : null;
  }

  const intersections = nodes
    .filter((n) => n.kind === "intersection")
    .map((n) => ({
      id: n.id,
      nodeId: n.id,
      corridor: n.corridor,
      x: n.x,
      z: n.z,
      turnIds: n.turnsOut.slice(),
    }));

  return {
    map,
    // Vice Key traffic density also biases later route decisions, not just
    // the initial room population. Other islands retain their current routes.
    roadWeights: map?.regionId === "vice-key-1" ? trafficSettings(map.traffic, map.roads?.paths).roads : null,
    nodes,
    lanes,
    intersections,
    turns,
    pathsById,
    lanesById,
    turnsByFromLane,
    nodesById,
  };
}

/** Samples a lane or turn path at arc-length s. */
export function samplePathAt(path, s) {
  const points = path.samples;
  if (!points || points.length === 0) return { x: 0, z: 0, dx: 0, dz: 1, heading: 0 };
  if (points.length === 1 || path.length <= 0) {
    const p = points[0];
    return { x: p.x, z: p.z, dx: p.dx ?? 0, dz: p.dz ?? 1, heading: p.heading ?? 0 };
  }
  const target = Math.max(0, Math.min(path.length, s));
  let lo = 0;
  let hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (hi + lo) >> 1;
    if (points[mid].s <= target) lo = mid;
    else hi = mid;
  }
  const a = points[lo];
  const b = points[hi];
  const span = b.s - a.s;
  const t = span > 1e-9 ? (target - a.s) / span : 0;
  const dx = a.dx + (b.dx - a.dx) * t;
  const dz = a.dz + (b.dz - a.dz) * t;
  const len = Math.hypot(dx, dz) || 1;
  return {
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    dx: dx / len,
    dz: dz / len,
    heading: Math.atan2(dx, dz),
  };
}

function chooseTurn(lane, graph, rng) {
  const options = graph.turnsByFromLane.get(lane.id) || [];
  if (options.length === 0) return null;
  if (options.length === 1) return options[0];
  const weight = t => {
    const exit = graph.lanesById.get(t.toLane);
    const base = graph.nodesById.get(exit.to).lanesOut.length === 1 ? 0.12 : t.type === "straight" ? 0.62 : 0.32;
    // Still allow passage from any junction, even on zero-spawn streets.
    return base * Math.max(0.05, graph.roadWeights?.[exit.roadId ?? exit.corridor] ?? 1);
  };
  let roll = rng() * options.reduce((sum, t) => sum + weight(t), 0);
  for (const turn of options) {
    roll -= weight(turn);
    if (roll < 0) return turn;
  }
  return options[options.length - 1];
}

// Follow the *chosen* turn through to its destination, using the state at
// the beginning of the tick. A car behind can never block the leader.
function findLead(groups, path, v, turn) {
  let best = null;
  function scan(id, offset) {
    if (offset > MAX_LOOKAHEAD) return;
    const group = groups.get(id);
    if (!group) return;
    for (const other of group) {
      if (other === v || other.damage?.exploded) continue;
      const distance = offset + other.pathS;
      if (distance < 0 || (distance === 0 && other.id > v.id)) continue;
      if (distance > MAX_LOOKAHEAD || (best && distance >= best.distance)) continue;
      best = { distance, other };
    }
  }
  scan(path.id, -v.pathS);
  const remaining = path.length - v.pathS;
  if (turn) {
    scan(turn.id, remaining);
    scan(turn.toLane, remaining + turn.length);
  } else if (path.toLane) {
    scan(path.toLane, remaining);
  }
  return best;
}

function clearance(a, b) {
  // Catalog radii are collision circles, shorter than the rendered bodies.
  return 1.5 * (a.radius + (b.spec?.radius ?? b.radius ?? 1.4)) + 0.6;
}

function findObstacle(v, here, obstacles) {
  let best = null;
  for (const other of obstacles) {
    if (other === v || other.passive) continue;
    const dx = other.x - here.x;
    const dz = other.z - here.z;
    if (Math.abs(dx) > MAX_LOOKAHEAD || Math.abs(dz) > MAX_LOOKAHEAD) continue;
    const distance = dx * here.dx + dz * here.dz;
    const side = dx * here.dz - dz * here.dx;
    if (distance <= 0 || distance > MAX_LOOKAHEAD || (best && distance >= best.distance)) continue;
    const width = Math.min(2.5, 0.78 * (v.radius + (other.spec?.radius ?? other.radius ?? 1.4)));
    if (Math.abs(side - v.lateralOffset) > width) continue;
    best = { distance, other, side, width };
  }
  return best;
}

// Only the front car of each approach can claim a junction. Once inside,
// its route stays reserved until it leaves, even if a faster car arrives.
function junctionOwners(vehicles, graph, groups) {
  const reserved = new Set();
  const owners = new Set();
  const candidates = [];
  for (const v of vehicles) {
    if (v.damage?.exploded) continue;
    const path = graph.pathsById[v.pathId];
    if (path.kind === "turn") {
      if (path.exitBuffer || path.length - v.pathS > 1.4 || v.speed < 3) reserved.add(path.id);
      continue;
    }
    const previous = graph.pathsById[v.lastTurnId];
    if (previous && v.pathS < previous.exitBuffer) reserved.add(previous.id);
    const remaining = path.length - v.pathS;
    if (remaining > 13) continue;
    if (groups.get(path.id).some(o => o.pathS > v.pathS || (o.pathS === v.pathS && o.id < v.id))) continue;
    let turn = graph.pathsById[v.plannedTurnId];
    if (!turn) continue;
    // Switch routes before joining a queue that would block the junction.
    const blocked = t => groups.get(t.toLane)?.some(o => o.pathS < clearance(v, o) && o.speed < 1);
    if (blocked(turn)) {
      turn = graph.turnsByFromLane.get(path.id).find(t => !blocked(t));
      if (!turn) continue;
      v.plannedTurnId = turn.id;
    }
    // Hold a grant across acceleration from rest. Otherwise two waiting
    // drivers repeatedly swap priority as their stop timers reset.
    const committed = v.grant === turn.id && v.waitTime < 1.5;
    const score = committed ? -100 : remaining / Math.max(5, v.speed) - (v.waitTime || 0);
    candidates.push({ v, turn, score });
  }
  candidates.sort((a, b) => a.score - b.score || a.v.id.localeCompare(b.v.id));
  for (const { v, turn } of candidates) {
    let conflict = false;
    for (const id of turn.conflicts) {
      // Same-route followers already enforce bumper spacing through the turn.
      if (id !== turn.id && reserved.has(id)) { conflict = true; break; }
    }
    if (conflict) {
      // Hold a place for a waiting approach while the box clears, or a
      // continuous convoy on the same route can starve it indefinitely.
      if (v.waitTime > 1) reserved.add(turn.id);
      continue;
    }
    owners.add(v);
    reserved.add(turn.id);
  }
  for (const v of vehicles) v.grant = owners.has(v) ? v.plannedTurnId : null;
  return owners;
}

function maybeHonk(v, rng, chance) {
  if (v.honkCooldown > 0) return;
  if (rng() < chance) {
    v.honkTimer = rng() < 0.15 ? 0.45 + rng() * 0.4 : 0.16 + rng() * 0.2;
    v.honkCooldown = HONK_COOLDOWN_MIN + rng() * HONK_COOLDOWN_SPAN;
  } else {
    v.honkCooldown = 2.0 + rng() * 2.0;
  }
}

// Positive lateral offsets point toward the road centerline. Keep the body
// between the curbs and ease back onto the turn path before a junction.
function roadOffset(path, s, offset, graph) {
  if (path.kind === "turn") {
    return graph.lanesById.get(path.fromLane).divided || graph.lanesById.get(path.toLane).divided ? 0 : offset;
  }
  if (!path.divided) return offset;
  const { innerEdge, offset: center } = path.divided;
  const margin = 1.15;
  const taper = Math.max(0, Math.min(1, s / 7, (path.length - s) / 7));
  return Math.max((center - path.halfWidth + margin) * taper,
    Math.min((center - innerEdge - margin) * taper, offset));
}

function outerCurbLimit(path) {
  if (!path || path.kind !== "lane" || path.divided || !path.halfWidth || !path.laneOffset) return null;
  // Negative offset points toward the outer curb/sidewalk.
  return -Math.max(0.45, path.halfWidth - path.laneOffset - CURB_MARGIN);
}

function passOffset(v, obstacle, here, vehicles, obstacles, graph, colliderGrid) {
  const { side, width, distance } = obstacle;
  const path = graph.pathsById[v.pathId];
  const curbMin = outerCurbLimit(path);
  const candidates = [];
  for (const sign of [1, -1]) {
    const offset = side + sign * (width + PASS_MARGIN);
    if (Math.abs(offset) > MAX_PASS_OFFSET) continue;
    if (roadOffset(path, v.pathS, offset, graph) !== offset) continue;
    let clear = true;
    const checks = distance > 3 ? [Math.min(2, distance * 0.4), distance * 0.65, distance, distance + 3] : [0, distance, distance + 3];
    for (const d of checks) {
      const x = here.x + here.dx * d + here.dz * offset;
      const z = here.z + here.dz * d - here.dx * offset;
      if (!canMoveTo(x, z, colliderGrid?.query(x, z, 4), v.radius, 1.2, graph.map)) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    for (const group of [vehicles, obstacles]) {
      for (const o of group) {
        if (o === v || o === obstacle.other || o.passive) continue;
        const dx = o.x - here.x;
        const dz = o.z - here.z;
        const along = dx * here.dx + dz * here.dz;
        if (along < -3 || along > distance + 5 + Math.abs(o.speed || 0) * 1.4) continue;
        if (Math.abs(dx * here.dz - dz * here.dx - offset) < 2.6) {
          clear = false;
          break;
        }
      }
    }
    if (!clear) continue;
    // Strongly prefer staying off the sidewalk/outer curb, then prefer the smaller swerve.
    const curbOverhang = curbMin != null ? Math.max(0, curbMin - offset) : 0;
    const score = curbOverhang * 4 + Math.abs(offset);
    candidates.push({ offset, score });
  }
  if (!candidates.length) return 0;
  candidates.sort((a, b) => a.score - b.score);
  return candidates[0].offset;
}

function rearClearance(v, path, here, vehicles, obstacles, graph, colliderGrid) {
  let room = Math.max(0, v.pathS - 0.5);
  if (room < 0.25) return 0;
  for (const group of [vehicles, obstacles]) {
    for (const o of group) {
      if (o === v || o.passive || o.damage?.exploded) continue;
      const dx = o.x - v.x;
      const dz = o.z - v.z;
      const behind = -(dx * here.dx + dz * here.dz);
      if (behind <= 0 || behind > 10) continue;
      const side = Math.abs(dx * here.dz - dz * here.dx);
      const oRadius = o.spec?.radius ?? o.radius ?? 1.4;
      if (side < v.radius + oRadius + 0.6) {
        room = Math.min(room, behind - (v.radius + oRadius + 0.8));
      }
    }
  }
  for (const d of [1.5, 3.0, 4.5]) {
    if (d > room) break;
    const x = v.x - here.dx * d;
    const z = v.z - here.dz * d;
    if (!canMoveTo(x, z, colliderGrid?.query(x, z, 4), v.radius, 1.2, graph.map)) {
      room = Math.min(room, Math.max(0, d - 1.5));
      break;
    }
  }
  return Math.max(0, room);
}

function stepLateralSteering(vehicle, targetOffset, distance, maxSlope, curvature) {
  const prevSlope = vehicle.lateralSlope || 0;
  if (Math.abs(distance) < 1e-6) return;

  if (distance < 0) {
    // Reversing to gain steering runway: gently straighten along the car's own
    // heading axis without sliding sideways.
    const travel = -distance;
    const maxDelta = curvature * travel;
    const nextSlope = prevSlope + Math.max(-maxDelta, Math.min(maxDelta, -prevSlope));
    const avgSlope = 0.5 * (prevSlope + nextSlope);
    vehicle.lateralOffset = (vehicle.lateralOffset || 0) + avgSlope * distance;
    vehicle.lateralSlope = Math.abs(nextSlope) < 1e-3 ? 0 : nextSlope;
    return;
  }

  const currentOffset = vehicle.lateralOffset || 0;
  const err = targetOffset - currentOffset;
  let desiredSlope = 0;
  if (Math.abs(err) > 1e-4) {
    // Account for half-step discrete advance and leave curvature headroom so
    // the curve settles monotonically without overshoot or heading snaps.
    const toward = Math.max(0, Math.sign(err) * prevSlope);
    const effErr = Math.max(0, Math.abs(err) - toward * distance * 0.5);
    const brakingSlope = Math.sqrt(2 * 0.72 * curvature * effErr);
    const linearSlope = Math.abs(err) * 1.15;
    desiredSlope = Math.sign(err) * Math.min(maxSlope, brakingSlope, linearSlope);
  }
  const maxDelta = curvature * distance;
  const nextSlope = prevSlope + Math.max(-maxDelta, Math.min(maxDelta, desiredSlope - prevSlope));
  const avgSlope = 0.5 * (prevSlope + nextSlope);
  const nextOffset = currentOffset + avgSlope * distance;

  if (Math.abs(targetOffset - nextOffset) < 2e-3 && Math.abs(nextSlope) < 1e-2) {
    vehicle.lateralOffset = targetOffset;
    vehicle.lateralSlope = 0;
  } else {
    vehicle.lateralOffset = nextOffset;
    vehicle.lateralSlope = nextSlope;
  }
}

function pickWeightedLane(lanes, rng, roadWeights = null) {
  if (!roadWeights) return lanes[Math.floor(rng() * lanes.length) % lanes.length];
  let total = 0;
  for (const lane of lanes) {
    const w = roadWeights[lane.roadId ?? lane.corridor] ?? 1;
    if (w > 0) total += (lane.length || 0) * w;
  }
  if (total <= 0) return null;
  let pick = rng() * total;
  for (const lane of lanes) {
    const w = roadWeights[lane.roadId ?? lane.corridor] ?? 1;
    if (w <= 0) continue;
    pick -= (lane.length || 0) * w;
    if (pick <= 0) return lane;
  }
  return lanes.find(lane => (roadWeights[lane.roadId ?? lane.corridor] ?? 1) > 0) ?? null;
}

function findOpenLaneSpot(graph, vehicles, obstacles, rng, avoidPlayers = false, respawnSpec = null, roadWeights = null) {
  let best = null;
  let bestScore = 7;
  function consider(lane, s) {
    if (roadWeights && (roadWeights[lane.roadId ?? lane.corridor] ?? 1) <= 0) return;
    const point = samplePathAt(lane, s);
    if (respawnSpec && !canVehicleSpawnInZone(respawnSpec, vehicleSpawnZoneAt(graph.map?.zones, point.x, point.z))) return;
    let nearest = Infinity;
    for (const other of vehicles) {
      const distance = Math.hypot(other.x - point.x, other.z - point.z);
      // Allow side-by-side spawns on opposing lanes, keeping a physical gap.
      const opposite = graph.lanesById.get(other.pathId);
      const across = opposite?.from === lane.to && opposite.to === lane.from && opposite.corridor === lane.corridor;
      nearest = Math.min(nearest, across && distance > CONFLICT_DISTANCE ? distance + 7 : distance);
    }
    for (const o of obstacles) {
      const distance = Math.hypot(o.x - point.x, o.z - point.z);
      nearest = Math.min(nearest, avoidPlayers && o.observer && distance <= NET_DEFAULTS.INTEREST_RADIUS ? 0 : distance);
    }
    if (nearest > bestScore) {
      best = { lane, s };
      bestScore = nearest;
    }
  }
  for (let attempt = 0; attempt < 96; attempt++) {
    const lane = pickWeightedLane(graph.lanes, rng, roadWeights);
    if (!lane) return null;
    consider(lane, (0.05 + rng() * 0.9) * lane.length);
    if (bestScore >= 16) break;
  }
  // A densely populated map may only have a few viable gaps left.
  // Search them explicitly at startup, never during runtime recovery.
  if (!best && !avoidPlayers) {
    bestScore = 6;
    for (const lane of graph.lanes) {
      for (let s = 1; s < lane.length - 1; s += 0.5) consider(lane, s);
    }
  }
  return best;
}

function createTrafficVehicleData(id, lane, s, rng, map) {
  const point = samplePathAt(lane, s);
  const zoneId = vehicleSpawnZoneAt(map?.zones, point.x, point.z);
  const picked = pickWeightedVehicle(rng, { pool: "traffic", zoneId });
  if (!picked) return null;
  const spec = picked.spec || getVehicleSpec(picked.modelId);
  const baseCruise = spec.trafficCruiseSpeed ?? 9.5;
  const cruiseSpeed = baseCruise * (0.96 + rng() * 0.18);

  return {
    id,
    carId: picked.modelId,
    colorHex: picked.colorHex,
    name: spec.name,
    category: spec.category,
    isNpc: true,
    mass: spec.mass ?? 1.2,
    radius: spec.radius ?? 1.44,
    maxHp: spec.npcMaxHp ?? 480,
    pathId: lane.id,
    pathKind: "lane",
    laneId: lane.id,
    pathS: s,
    x: point.x,
    z: point.z,
    heading: point.heading,
    speed: Math.min(cruiseSpeed, 3.5 + rng() * 4.5),
    cruiseSpeed,
    turnsCompleted: 0,
    lastTurnType: null,
    currentTurnType: null,
    currentTurnId: null,
    blockedTimer: 0,
    lateralOffset: 0,
    targetLateralOffset: 0,
    lateralSlope: 0,
    reverseRemaining: 0,
    passAttempts: 0,
    collisionBypassTimer: 0,
    honkTimer: 0,
    honkCooldown: 0,
    knockbackVx: 0,
    knockbackVz: 0,
    knockbackX: 0,
    knockbackZ: 0,
    wreckTimer: 0,
  };
}

function advanceVehicle(vehicle, path, distance, graph, rng, prevLateralOffset = vehicle.lateralOffset || 0) {
  let current = path;
  vehicle.pathS = Math.max(0, vehicle.pathS + distance);
  let guard = 0;

  while (distance >= 0 && current && vehicle.pathS >= current.length - 1e-9 && guard++ < 12) {
    const overshoot = Math.max(0, vehicle.pathS - current.length);
    let next = null;

    if (current.kind === "lane") {
      const turn = graph.pathsById[vehicle.plannedTurnId] || chooseTurn(current, graph, rng);
      vehicle.plannedTurnId = null;
      if (turn) {
        vehicle.lastTurnType = turn.type;
        vehicle.lastTurnId = turn.id;
        vehicle.currentTurnType = turn.type;
        vehicle.currentTurnId = turn.id;
        vehicle.turnsCompleted++;
        next = turn;
      }
    } else {
      vehicle.currentTurnType = null;
      vehicle.currentTurnId = null;
      next = graph.pathsById[current.toLane];
    }

    if (!next) {
      // A missing connection reseeds onto a new lane. Treat that relocation
      // as a spawn, but don't restrict normal turns through district borders.
      const start = Math.floor(rng() * graph.lanes.length);
      const spec = getVehicleSpec(vehicle.carId);
      for (let i = 0; i < graph.lanes.length; i++) {
        const lane = graph.lanes[(start + i) % graph.lanes.length];
        const p = samplePathAt(lane, Math.min(overshoot, Math.max(0, lane.length - 1e-4)));
        if (canVehicleSpawnInZone(spec, vehicleSpawnZoneAt(graph.map?.zones, p.x, p.z))) {
          next = lane;
          break;
        }
      }
      if (!next) {
        vehicle.pathS = Math.max(0, current.length - 1e-4);
        vehicle.speed = 0;
        break;
      }
      vehicle.turnsCompleted = 0;
    }

    current = next;
    vehicle.pathId = current.id;
    vehicle.pathKind = current.kind;
    vehicle.pathS = Math.min(overshoot, Math.max(0, current.length - 1e-4));
    if (current.kind === "lane") vehicle.laneId = current.id;
  }

  const point = samplePathAt(current, vehicle.pathS);
  const desiredOffset = vehicle.lateralOffset || 0;
  const offset = roadOffset(current, vehicle.pathS, desiredOffset, graph);
  vehicle.lateralOffset = offset;
  if (offset !== desiredOffset) {
    if (Math.abs(distance) > 1e-4) {
      const actualSlope = (offset - prevLateralOffset) / distance;
      vehicle.lateralSlope = Math.max(
        -SQUEEZE_LATERAL_SLOPE,
        Math.min(SQUEEZE_LATERAL_SLOPE, actualSlope)
      );
    } else if (offset === 0) {
      vehicle.lateralSlope = 0;
    }
  }
  const rightX = point.dz;
  const rightZ = -point.dx;
  const baseX = point.x + rightX * offset + (vehicle.knockbackX || 0);
  const baseZ = point.z + rightZ * offset + (vehicle.knockbackZ || 0);

  if ((baseX === point.x && baseZ === point.z) || isOnLandOrBridge(baseX, baseZ, 1.2, graph.map)) {
    vehicle.x = baseX;
    vehicle.z = baseZ;
  } else {
    vehicle.x = point.x;
    vehicle.z = point.z;
    vehicle.lateralOffset = 0;
    vehicle.lateralSlope = 0;
    vehicle.knockbackX = 0;
    vehicle.knockbackZ = 0;
  }
  if (vehicle.mergeAngle) {
    vehicle.mergeAngle *= Math.exp(-3 * Math.abs(distance));
    if (Math.abs(vehicle.mergeAngle) < 0.01) vehicle.mergeAngle = 0;
  }
  const steerAngle = Math.atan(vehicle.lateralSlope || 0);
  vehicle.heading = point.heading + steerAngle + (vehicle.mergeAngle || 0) + (vehicle.tailSwing || 0);
  vehicle.pathId = current.id;
}

/** Seed the room once. Never force a spawn into an occupied lane. */
export function spawnTrafficFleet(count, graph, rng = Math.random, obstacles = [], options = null) {
  const vehicles = [];
  if (!graph.lanes.length) return vehicles;
  const roadWeights = options?.roads ?? null;
  for (let i = 0; i < Math.floor(count); i++) {
    const spot = findOpenLaneSpot(graph, vehicles, obstacles, rng, false, null, roadWeights);
    if (!spot) break;
    const car = createTrafficVehicleData(`traffic-${i}`, spot.lane, spot.s, rng, graph.map);
    if (car) vehicles.push(car);
  }
  return vehicles;
}

// A car left across a visible road can pull back into traffic in place.
// Search only on abandonment, never per tick for the rest of the fleet.
export function trafficFromAbandonedCar(car, graph) {
  if (!(car.spec.trafficCruiseSpeed > 0)) return null;
  let best = null;
  for (const paths of [graph.lanes, graph.turns]) {
    for (const path of paths) {
      for (const p of path.samples) {
        const dx = car.x - p.x;
        const dz = car.z - p.z;
        if (dx * dx + dz * dz > 2.5 ** 2) continue;
        const angle = shortestAngle(p.heading, car.heading);
        const score = dx * dx + dz * dz + 0.8 * Math.abs(angle);
        if (!best || score < best.score) best = { path, p, angle, dx, dz, score };
      }
    }
  }
  if (!best) return null;
  const { path, p, angle, dx, dz } = best;
  const turning = path.kind === "turn";
  return {
    id: `rejoin-${car.netId}`, carId: car.modelId, colorHex: car.colorHex,
    radius: car.spec.radius, cruiseSpeed: car.spec.trafficCruiseSpeed, speed: 0,
    x: car.x, z: car.z, heading: car.heading, mergeAngle: angle,
    pathId: path.id, pathKind: path.kind, pathS: p.s, laneId: path.fromLane ?? path.id,
    currentTurnId: turning ? path.id : null, currentTurnType: path.type ?? null,
    turnsCompleted: 0, blockedTimer: 0, lateralOffset: 0, targetLateralOffset: 0, lateralSlope: 0, reverseRemaining: 0, passAttempts: 0, collisionBypassTimer: 0, honkTimer: 0, honkCooldown: 0,
    knockbackX: dx, knockbackZ: dz, knockbackVx: 0, knockbackVz: 0,
  };
}

// Keep the network ID, model, paint and handling of an abandoned car. Only
// its route is new. A failed search retries later instead of stacking cars.
export function resetTrafficRoute(v, graph, vehicles, obstacles, rng) {
  if (!graph.lanes.length) return false;
  const spot = findOpenLaneSpot(graph, vehicles, obstacles, rng, true, getVehicleSpec(v.carId ?? v.modelId), graph.roadWeights);
  if (!spot) return false;
  const { lane, s } = spot;
  const point = samplePathAt(lane, s);
  Object.assign(v, {
    pathId: lane.id, laneId: lane.id, pathKind: "lane", pathS: s,
    x: point.x, z: point.z, heading: point.heading, speed: Math.min(5, v.cruiseSpeed),
    plannedTurnId: null, currentTurnType: null, currentTurnId: null, lastTurnId: null, grant: null,
    lateralOffset: 0, targetLateralOffset: 0, lateralSlope: 0, reverseRemaining: 0, passAttempts: 0, collisionBypassTimer: 0, honkTimer: 0, honkCooldown: 0, passRemaining: 0, squeezeRemaining: 0, mergeAngle: 0,
    knockbackVx: 0, knockbackVz: 0, knockbackX: 0, knockbackZ: 0,
    yieldTime: 0, tailSwing: 0, waitTime: 0, blockedTimer: 0, wreckTimer: 0, damage: null, speedMultiplier: 1,
  });
  return true;
}

/** Advance all NPCs from one consistent snapshot, then commit their motion. */
export function stepTraffic(vehicles, graph, dt, playerVehicles = [], rng = Math.random, colliderGrid = null) {
  const step = Math.max(0, Math.min(0.1, Number(dt) || 0));
  if (!vehicles?.length || !graph.lanes.length || !step) return vehicles;
  const groups = new Map();
  const obstacles = playerVehicles.slice();
  for (const v of vehicles) {
    let path = graph.pathsById[v.pathId];
    if (!path) {
      path = graph.lanes[0];
      v.pathId = v.laneId = path.id;
      v.pathS = 0;
    }
    if (v.damage?.exploded) {
      obstacles.push(v);
      continue;
    }
    if (path.kind === "lane" && graph.pathsById[v.plannedTurnId]?.fromLane !== path.id) {
      v.plannedTurnId = chooseTurn(path, graph, rng)?.id;
    }
    if (!groups.has(path.id)) groups.set(path.id, []);
    groups.get(path.id).push(v);
  }

  const owners = junctionOwners(vehicles, graph, groups);
  for (const v of vehicles) {
    if (v.damage?.exploded) continue;
    const path = graph.pathsById[v.pathId];
    const turn = graph.pathsById[v.plannedTurnId];
    const remaining = path.length - v.pathS;
    const multiplier = Number.isFinite(v.speedMultiplier) ? Math.max(0.25, v.speedMultiplier) : 1;
    let desired = v.cruiseSpeed * multiplier;
    let free = Infinity;
    if (path.kind === "turn") {
      desired = Math.min(desired, TURN_SPEED[path.type]);
    } else if (turn) {
      desired = Math.min(desired, Math.sqrt(TURN_SPEED[turn.type] ** 2 + 2 * BRAKE_DECEL * remaining));
      if (remaining <= 13 && !owners.has(v)) free = remaining - path.stopGap;
    }

    const lead = findLead(groups, path, v, turn);
    if (lead) {
      const room = lead.distance - clearance(v, lead.other);
      free = Math.min(free, room);
      desired = Math.min(desired, lead.other.speed + (room - 0.35 * v.speed) / 0.7);
    }

    const here = samplePathAt(path, v.pathS);
    v.honkTimer = Math.max(0, (v.honkTimer || 0) - step);
    v.honkCooldown = Math.max(0, (v.honkCooldown || 0) - step);
    v.collisionBypassTimer = Math.max(0, (v.collisionBypassTimer || 0) - step);
    if (v.passRemaining > 0 && !v.squeezeRemaining) {
      v.passTime += step;
      if (v.passTime > 6) {
        v.passRemaining = 0;
        v.reverseRemaining = 0;
        v.passAttempts = (v.passAttempts || 0) + 1;
      }
    }
    const startSqueezeEscape = (obs, oRad) => {
      const curbMin = outerCurbLimit(path);
      const preferred = obs.side > 0 ? -1 : 1;
      let direction = preferred;
      let offset = obs.side + direction * (obs.width + 0.45);
      // Avoid jumping the outer sidewalk during escape when the centerline side works.
      if (curbMin != null && offset < curbMin && preferred === -1) {
        const alt = obs.side + (obs.width + 0.45);
        if (Math.abs(alt) <= 2.95) offset = alt;
      }
      v.targetLateralOffset = Math.max(-2.95, Math.min(2.95, offset));
      v.passRemaining = v.squeezeRemaining = obs.distance + v.radius + oRad + 0.8;
      v.reverseRemaining = 0;
      v.passTime = 0;
      v.passAttempts = 0;
      v.collisionBypassTimer = Math.max(v.collisionBypassTimer || 0, ESCAPE_COLLISION_BYPASS_SECS);
      maybeHonk(v, rng, HONK_ESCAPE_CHANCE);
    };
    const obstacle = findObstacle(v, here, obstacles);
    if (obstacle && !v.squeezeRemaining) {
      const o = obstacle.other;
      const oRadius = o.spec?.radius ?? o.radius ?? 1.4;
      const room = obstacle.distance - clearance(v, o);
      const physicalGap = obstacle.distance - (v.radius + oRadius + 0.45);
      const forwardSpeed = (o.speed || 0) * Math.cos((o.heading ?? here.heading) - here.heading);
      const isSlowObstacle = Math.abs(o.speed || 0) < 0.8;
      const onCurrentStretch = path.kind === "turn" || obstacle.distance <= remaining + 1 || turn?.type === "straight";

      // Are we already actively curving around this obstacle on a clear target line?
      const steeringAway =
        v.passRemaining > 0 &&
        Math.abs(v.targetLateralOffset - obstacle.side) > obstacle.width &&
        Math.sign(v.targetLateralOffset - v.lateralOffset) === Math.sign(v.targetLateralOffset - obstacle.side);

      if (isSlowObstacle && room < 2 && (v.waitTime > 2.5 || (v.passAttempts || 0) >= 2)) {
        // A blocked junction or repeated failed pass can trap the car in a loop.
        // Tighten the curve and briefly bypass obstacle collisions so it clears cleanly.
        startSqueezeEscape(obstacle, oRadius);
      } else if (isSlowObstacle && !steeringAway && (room < 2 || (obstacle.distance <= PASS_APPROACH_DIST && onCurrentStretch))) {
        v.blockedTimer += step;
        const delay = room < 2 ? 0.35 : 0.25;
        if (v.blockedTimer >= delay) {
          const offset = passOffset(v, obstacle, here, vehicles, obstacles, graph, colliderGrid);
          if (offset) {
            v.targetLateralOffset = offset;
            v.passRemaining = obstacle.distance + v.radius + oRadius + 0.8;
            v.passTime = 0;
            maybeHonk(v, rng, HONK_PASS_CHANCE);
            const needLat = Math.max(0, obstacle.width + 0.15 - Math.abs(obstacle.side - v.lateralOffset));
            const minRunway = needLat / (MAX_LATERAL_SLOPE * 0.82) + 0.9;
            if (physicalGap < minRunway) {
              v.passAttempts = (v.passAttempts || 0) + 1;
              if (v.passAttempts >= 2) {
                startSqueezeEscape(obstacle, oRadius);
              } else {
                const backRoom = rearClearance(v, path, here, vehicles, obstacles, graph, colliderGrid);
                if (backRoom >= 0.4) {
                  v.reverseRemaining = Math.min(4.5, backRoom, minRunway - physicalGap + 1.1);
                }
              }
            }
          }
          v.blockedTimer = 0;
        }
      } else {
        v.blockedTimer = 0;
      }

      if (v.squeezeRemaining > 0) {
        // Escape just activated this tick; skip obstacle braking.
      } else if (steeringAway) {
        const remainLat = Math.max(0, obstacle.width + 0.08 - Math.abs(obstacle.side - v.lateralOffset));
        const rampBuffer = Math.abs(v.lateralSlope || 0) < 0.3 ? 0.75 : 0.2;
        const neededToClear = remainLat / (MAX_LATERAL_SLOPE * 0.85) + rampBuffer;
        if (physicalGap < neededToClear) {
          if (!(v.reverseRemaining > 0) && v.speed < 0.5 && isSlowObstacle) {
            v.passAttempts = (v.passAttempts || 0) + 1;
            if (v.passAttempts >= 2) {
              startSqueezeEscape(obstacle, oRadius);
            } else {
              const backRoom = rearClearance(v, path, here, vehicles, obstacles, graph, colliderGrid);
              if (backRoom >= 0.4) {
                v.reverseRemaining = Math.min(4.5, backRoom, neededToClear - physicalGap + 1.1);
              }
            }
          }
          if (!(v.squeezeRemaining > 0)) {
            free = Math.min(free, Math.max(0, physicalGap));
            desired = Math.min(desired, Math.max(0, forwardSpeed) + Math.max(0, physicalGap) / 0.8);
          }
        } else {
          // Curve has sufficient forward runway to clear the obstacle cleanly.
          free = Math.min(free, Math.max(0, physicalGap + 1.5));
        }
      } else {
        free = Math.min(free, room);
        desired = Math.min(desired, Math.max(0, forwardSpeed) + room / 0.8);
      }
    } else {
      v.blockedTimer = 0;
      if (v.reverseRemaining > 0 && !obstacle) v.reverseRemaining = 0;
      if (!obstacle && !(v.passRemaining > 0) && !(v.squeezeRemaining > 0)) {
        v.passAttempts = 0;
      }
    }

    if (v.squeezeRemaining > 0) desired = Math.min(desired, 3.6);
    else if (v.passRemaining > 0) desired = Math.min(desired, 5.8);
    else {
      v.targetLateralOffset = 0;
      if (Math.abs(v.lateralOffset || 0) > 0.15 || Math.abs(v.lateralSlope || 0) > 0.08) {
        desired = Math.min(desired, 7.2);
      }
    }

    if (v.reverseRemaining > 0 && !v.squeezeRemaining) {
      const backRoom = rearClearance(v, path, here, vehicles, obstacles, graph, colliderGrid);
      const wantBack = Math.min(v.reverseRemaining, backRoom);
      if (wantBack < 0.15) {
        v.reverseRemaining = 0;
      } else {
        const targetRev = -Math.min(REVERSE_SPEED, wantBack / step, Math.sqrt(2 * BRAKE_DECEL * wantBack));
        const acceleratingBack = targetRev < v.speed && v.speed <= 0;
        const rate = acceleratingBack ? ACCEL * 0.7 : BRAKE_DECEL;
        const change = Math.max(-rate * step, Math.min(rate * step, targetRev - v.speed));
        v.nextSpeed = Math.max(-backRoom / step, Math.min(0, v.speed + change));
        continue;
      }
    }

    // The distance cap also handles late spawns, point-blank player stops
    // and exact overlaps without letting a follower overtake its leader.
    const limit = (desired < v.speed ? BRAKE_DECEL : ACCEL) * step;
    const change = Math.max(-limit, Math.min(limit, desired - v.speed));
    v.nextSpeed = Math.max(0, Math.min(v.speed + change, free / step, Math.sqrt(2 * BRAKE_DECEL * Math.max(0, free))));
  }

  for (const vehicle of vehicles) {
    const wreck = vehicle.damage?.exploded;
    vehicle.speed = wreck ? 0 : vehicle.nextSpeed;
    vehicle.waitTime = vehicle.speed < 0.6 ? (vehicle.waitTime || 0) + step : 0;
    // Last resort for unresolved queues: recycle out of sight only. Routine
    // junction waits and player-visible cars should clear under their own power.
    if (vehicle.waitTime >= (wreck ? 22 : 12) &&
        !obstacles.some(o => o.observer && Math.hypot(o.x - vehicle.x, o.z - vehicle.z) <= NET_DEFAULTS.INTEREST_RADIUS)) {
      if (resetTrafficRoute(vehicle, graph, vehicles, obstacles, rng)) continue;
      vehicle.waitTime -= 1;
    }
    if (wreck) continue;

    if (vehicle.yieldTime > 0) vehicle.yieldTime = Math.max(0, vehicle.yieldTime - step);
    if (vehicle.tailSwing) {
      vehicle.tailSwing *= Math.exp(-6 * step);
      if (Math.abs(vehicle.tailSwing) < 0.001) vehicle.tailSwing = 0;
    }
    // Smoothly apply & decay any knockback bump from player collisions
    if (Math.abs(vehicle.knockbackVx || 0) > 0.05 || Math.abs(vehicle.knockbackVz || 0) > 0.05) {
      vehicle.knockbackX = Math.max(-4.5, Math.min(4.5, (vehicle.knockbackX || 0) + vehicle.knockbackVx * step));
      vehicle.knockbackZ = Math.max(-4.5, Math.min(4.5, (vehicle.knockbackZ || 0) + vehicle.knockbackVz * step));
      const decay = Math.exp(-5.5 * step);
      vehicle.knockbackVx *= decay;
      vehicle.knockbackVz *= decay;
    } else if (Math.abs(vehicle.knockbackX || 0) > 0.02 || Math.abs(vehicle.knockbackZ || 0) > 0.02) {
      // Gently steer back toward the lane center
      const returnRate = vehicle.yieldTime > 0 ? 1 : Math.exp(-1.4 * step);
      vehicle.knockbackX *= returnRate;
      vehicle.knockbackZ *= returnRate;
    } else {
      vehicle.knockbackX = 0;
      vehicle.knockbackZ = 0;
    }

    const distance = vehicle.speed * step;
    if (distance >= 0) {
      vehicle.passRemaining = Math.max(0, (vehicle.passRemaining || 0) - distance);
      vehicle.squeezeRemaining = Math.max(0, (vehicle.squeezeRemaining || 0) - distance);
    } else {
      const backed = -distance;
      vehicle.reverseRemaining = Math.max(0, (vehicle.reverseRemaining || 0) - backed);
      if (vehicle.passRemaining > 0) vehicle.passRemaining += backed;
    }
    const currentPath = graph.pathsById[vehicle.pathId];
    const lookS = Math.min(currentPath.length, vehicle.pathS + Math.max(0, distance) + 3);
    const effectiveTarget = roadOffset(currentPath, lookS, vehicle.targetLateralOffset || 0, graph);
    const prevLateralOffset = vehicle.lateralOffset || 0;
    const maxSlope = vehicle.squeezeRemaining > 0 ? SQUEEZE_LATERAL_SLOPE : MAX_LATERAL_SLOPE;
    const curvature = vehicle.squeezeRemaining > 0 ? SQUEEZE_CURVATURE : LATERAL_CURVATURE;
    stepLateralSteering(vehicle, effectiveTarget, distance, maxSlope, curvature);
    advanceVehicle(vehicle, currentPath, distance, graph, rng, prevLateralOffset);
  }
  return vehicles;
}
