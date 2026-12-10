import {
  CROSS_STREETS_X,
  getMainRoadZ,
  getNorthRoadZ,
  SOUTH_ROAD_Z,
} from "./island-math.js";

/**
 * Pure-JS ambient traffic simulation. No Three.js / DOM dependencies so the
 * server can own authoritative traffic state in a future tick loop.
 *
 * World axes follow shared/vehicle-physics.js: +X east, +Z south, and
 * heading = atan2(dx, dz) (heading 0 -> +Z, PI/2 -> +X).
 */

export const LANE_OFFSETS = Object.freeze({
  main: 2.25,
  secondary: 1.65,
  cross: 1.55,
});

export const TRAFFIC_CAR_MODELS = Object.freeze([
  "redHatchback",
  "tanCompactSedan",
  "slateBoxySedan",
  "silverLuxurySedan",
  "yellowTaxiCab",
]);

const MAIN_X_MIN = -160;
const MAIN_X_MAX = 160;
const LOCAL_X_MIN = -100;
const LOCAL_X_MAX = 104;

// Lane segments stop this far short of an intersection so turn arcs have room
// to bend gradually instead of approximating a 90-degree corner.
const TURN_SETBACK = 5;

const VEHICLE_LENGTH = 3.4;
const MIN_GAP = 2.2;
const HEADWAY_TIME = 0.9;
const MAX_LOOKAHEAD = 34;
const ACCEL = 6.5;
const BRAKE_DECEL = 15;
const TURN_SPEED = Object.freeze({
  straight: Infinity,
  right: 7.5,
  left: 8.5,
  uturn: 5.5,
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
  const d0 = { x: fromLane.samples[fromLane.samples.length - 1].dx, z: fromLane.samples[fromLane.samples.length - 1].dz };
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
    // Same corridor, same direction: the lane segments already touch exactly.
    samples = [
      { x: p0.x, z: p0.z, s: 0, dx: d0.x, dz: d0.z, heading: fromLane.endHeading },
      { x: p3.x, z: p3.z, s: 0, dx: d3.x, dz: d3.z, heading: toLane.startHeading },
    ];
  } else {
    // Scale the Bezier handles to the endpoint spacing: long handles on short
    // cross-intersection hops create a loop with a near-180-degree kink.
    const handle =
      type === "uturn"
        ? fromLane.corridor === "main"
          ? 7
          : 4.5
        : Math.max(2.2, Math.min(6, distance * 0.9));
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
 * Nodes are intersections/road ends; lanes are one-way right-hand lane
 * segments; intersections hold the Bezier turns connecting lane pairs.
 */
export function buildRoadLaneGraph() {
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

  for (const cx of CROSS_STREETS_X) {
    addNode(`main:${cx}`, "intersection", "main", cx, getMainRoadZ(cx));
    addNode(`north:${cx}`, "intersection", "north", cx, getNorthRoadZ(cx));
    addNode(`south:${cx}`, "intersection", "south", cx, SOUTH_ROAD_Z);
  }
  addNode("main:west", "terminal", "main", MAIN_X_MIN, getMainRoadZ(MAIN_X_MIN));
  addNode("main:east", "terminal", "main", MAIN_X_MAX, getMainRoadZ(MAIN_X_MAX));
  addNode("north:west", "terminal", "north", LOCAL_X_MIN, getNorthRoadZ(LOCAL_X_MIN));
  addNode("north:east", "terminal", "north", LOCAL_X_MAX, getNorthRoadZ(LOCAL_X_MAX));
  addNode("south:west", "terminal", "south", LOCAL_X_MIN, SOUTH_ROAD_Z);
  addNode("south:east", "terminal", "south", LOCAL_X_MAX, SOUTH_ROAD_Z);

  function trimAt(nodeId) {
    return nodesById.get(nodeId).kind === "intersection" ? TURN_SETBACK : 0;
  }

  function addLane(id, corridor, direction, from, to, points) {
    const lane = buildLane({ id, corridor, direction, from, to, samples: points });
    lanes.push(lane);
    lanesById.set(id, lane);
    nodesById.get(from).lanesOut.push(lane);
    nodesById.get(to).lanesIn.push(lane);
  }

  const crossNodes = CROSS_STREETS_X.map((cx) => `main:${cx}`);
  const northNodes = CROSS_STREETS_X.map((cx) => `north:${cx}`);
  const southNodes = CROSS_STREETS_X.map((cx) => `south:${cx}`);

  for (const [corridor, centerZ, nodeIds, offset] of [
    ["main", getMainRoadZ, ["main:west", ...crossNodes, "main:east"], LANE_OFFSETS.main],
    ["north", getNorthRoadZ, ["north:west", ...northNodes, "north:east"], LANE_OFFSETS.secondary],
    ["south", () => SOUTH_ROAD_Z, ["south:west", ...southNodes, "south:east"], LANE_OFFSETS.secondary],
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

  for (const cx of CROSS_STREETS_X) {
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

  for (const node of nodes) {
    for (const inLane of node.lanesIn) {
      const options =
        node.kind === "terminal"
          ? node.lanesOut.slice()
          : node.lanesOut.filter(
              (out) => !(out.corridor === inLane.corridor && out.direction !== inLane.direction)
            );
      // Sort by resulting turn type deterministically: straight, right, left, u-turn.
      options.sort((a, b) => {
        const pa = turnPriority(buildTurn(node, inLane, a));
        const pb = turnPriority(buildTurn(node, inLane, b));
        return pa - pb || a.id.localeCompare(b.id);
      });
      for (const outLane of options) {
        const turn = buildTurn(node, inLane, outLane);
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

  for (const lane of lanes) {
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
  const r = Math.max(0, Math.min(0.999999, rng()));
  let cumulative = 0;
  for (const turn of options) {
    cumulative += turn.type === "straight" ? 0.62 : turn.type === "uturn" ? 1 : 0.19;
    if (r < cumulative) return turn;
  }
  return options[options.length - 1];
}

function findLead(groups, path, vehicle) {
  let best = null;
  const sameLane = groups.get(path.id) || [];
  for (const other of sameLane) {
    if (other === vehicle) continue;
    const gap = other.pathS - vehicle.pathS;
    if (gap < -VEHICLE_LENGTH * 0.5 || gap > MAX_LOOKAHEAD) continue;
    if (!best || gap < best.gap) best = { gap, speed: other.speed };
  }
  if (path.nextPathId) {
    const nextLane = groups.get(path.nextPathId) || [];
    for (const other of nextLane) {
      if (other === vehicle) continue;
      const gap = path.length - vehicle.pathS + other.pathS;
      if (gap < 0 || gap > MAX_LOOKAHEAD) continue;
      if (!best || gap < best.gap) best = { gap, speed: other.speed };
    }
  }
  return best;
}

function findPlayerAhead(vehicle, path, players) {
  if (!players || players.length === 0) return null;
  const here = samplePathAt(path, vehicle.pathS);
  let best = null;
  for (const p of players) {
    const dx = p.x - here.x;
    const dz = p.z - here.z;
    const along = dx * here.dx + dz * here.dz;
    const lateral = Math.abs(here.dx * dz - here.dz * dx);
    if (along <= 0 || along > MAX_LOOKAHEAD || lateral > 2.6) continue;
    const gap = along - VEHICLE_LENGTH * 0.5;
    if (!best || gap < best.gap) best = { gap, speed: Number(p.speed) || 0 };
  }
  return best;
}

function advanceVehicle(vehicle, path, distance, graph, rng) {
  let current = path;
  vehicle.pathS += Math.max(0, distance);
  let guard = 0;

  while (current && vehicle.pathS >= current.length - 1e-9 && guard++ < 12) {
    const overshoot = Math.max(0, vehicle.pathS - current.length);
    let next = null;

    if (current.kind === "lane") {
      const turn = chooseTurn(current, graph, rng);
      if (turn) {
        vehicle.lastTurnType = turn.type;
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
      const fallback = graph.lanes[Math.floor(rng() * graph.lanes.length) % graph.lanes.length];
      next = fallback || graph.lanes[0];
      vehicle.turnsCompleted = 0;
    }

    current = next;
    vehicle.pathId = current.id;
    vehicle.pathKind = current.kind;
    vehicle.pathS = Math.min(overshoot, Math.max(0, current.length - 1e-4));
    if (current.kind === "lane") vehicle.laneId = current.id;
  }

  const point = samplePathAt(current, vehicle.pathS);
  vehicle.x = point.x;
  vehicle.z = point.z;
  vehicle.heading = point.heading;
  vehicle.pathId = current.id;
}

/** Spawns `count` traffic cars on distinct points of the directed lanes. */
export function spawnTrafficFleet(count, graph, rng = Math.random) {
  const random = typeof rng === "function" ? rng : Math.random;
  const vehicles = [];
  const total = Math.max(0, Math.floor(count) || 0);

  for (let i = 0; i < total; i++) {
    let bestLane = graph.lanes[0];
    let bestS = 0;
    let bestNearest = -1;

    for (let attempt = 0; attempt < 32; attempt++) {
      const lane = graph.lanes[Math.floor(random() * graph.lanes.length) % graph.lanes.length];
      const s = (0.06 + random() * 0.88) * lane.length;
      let nearest = Infinity;
      for (const other of vehicles) {
        if (other.pathId === lane.id) nearest = Math.min(nearest, Math.abs(other.pathS - s));
      }
      if (nearest > bestNearest) {
        bestLane = lane;
        bestS = s;
        bestNearest = nearest;
      }
      if (nearest >= 10) break;
    }

    const lane = bestLane;
    const s = bestS;
    const point = samplePathAt(lane, s);
    const modelIndex = Math.floor(random() * TRAFFIC_CAR_MODELS.length) % TRAFFIC_CAR_MODELS.length;

    vehicles.push({
      id: `traffic-${i}`,
      carId: TRAFFIC_CAR_MODELS[modelIndex],
      pathId: lane.id,
      pathKind: "lane",
      laneId: lane.id,
      pathS: s,
      x: point.x,
      z: point.z,
      heading: point.heading,
      speed: 4 + random() * 5,
      cruiseSpeed: 9 + random() * 6,
      turnsCompleted: 0,
      lastTurnType: null,
      currentTurnType: null,
      currentTurnId: null,
    });
  }

  return vehicles;
}

/**
 * Advances all traffic vehicles by dt seconds. Mutates and returns `vehicles`.
 * Pure math only (no Three.js), so it can run on the server as well as client.
 */
export function stepTraffic(vehicles, graph, dt, playerVehicles = [], rng = Math.random) {
  const step = Math.max(0, Math.min(0.1, Number(dt) || 0));
  if (!vehicles || vehicles.length === 0 || step === 0) return vehicles;
  const random = typeof rng === "function" ? rng : Math.random;
  const pathsById = graph.pathsById;

  const groups = new Map();
  for (const vehicle of vehicles) {
    if (!pathsById[vehicle.pathId]) {
      const lane = graph.lanes[0];
      vehicle.pathId = lane.id;
      vehicle.pathS = 0;
    }
    let group = groups.get(vehicle.pathId);
    if (!group) {
      group = [];
      groups.set(vehicle.pathId, group);
    }
    group.push(vehicle);
  }

  for (const vehicle of vehicles) {
    const path = pathsById[vehicle.pathId];
    let desired = vehicle.cruiseSpeed;

    const lead = findLead(groups, path, vehicle);
    const player = findPlayerAhead(vehicle, path, playerVehicles);
    let constraint = null;
    if (lead && (!constraint || lead.gap < constraint.gap)) constraint = lead;
    if (player && (!constraint || player.gap < constraint.gap)) constraint = player;

    if (constraint && constraint.gap < MIN_GAP + vehicle.speed * HEADWAY_TIME) {
      const target = Math.max(0, constraint.speed + (constraint.gap - MIN_GAP) / HEADWAY_TIME);
      desired = Math.min(desired, target);
    }
    if (path.kind === "turn") desired = Math.min(desired, TURN_SPEED[path.type] ?? 12);

    const change = desired - vehicle.speed;
    const limit = (change < 0 ? BRAKE_DECEL : ACCEL) * step;
    const applied = Math.max(-limit, Math.min(limit, change));
    vehicle.speed = Math.max(0, Math.min(vehicle.cruiseSpeed, vehicle.speed + applied));

    advanceVehicle(vehicle, path, vehicle.speed * step, graph, random);
  }

  return vehicles;
}
