import { closestPointOnSegment2D } from "../shared/road-network.js";

const CELL = 16;
const SOURCE_APPROACH_LIMIT = 24;
const CENTERLINE_EPSILON = 0.05;
const GRADE_TOLERANCE = 0.65;
const point = ({ x, z }) => [x, z];
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const xy = (seg, t) => seg.a.map((value, axis) => value + t * (seg.b[axis] - value));
const height = (seg, t) => seg.h0 + t * (seg.h1 - seg.h0);

function clearSegment(a, b, isClear) {
  const slices = Math.max(1, Math.ceil(distance(a, b) / 0.7));
  for (let i = 0; i <= slices; i++) {
    const t = i / slices;
    if (!isClear(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) return false;
  }
  return true;
}

function crossing(a, b) {
  const x = a.b[0] - a.a[0], z = a.b[1] - a.a[1];
  const u = b.b[0] - b.a[0], v = b.b[1] - b.a[1];
  const det = x * v - z * u;
  if (Math.abs(det) < 1e-7) return null;
  const dx = b.a[0] - a.a[0], dz = b.a[1] - a.a[1];
  const first = (dx * v - dz * u) / det, second = (dx * z - dz * x) / det;
  if (first < -1e-7 || first > 1 + 1e-7 || second < -1e-7 || second > 1 + 1e-7) return null;
  return [Math.min(1, Math.max(0, first)), Math.min(1, Math.max(0, second))];
}

function eachCell(x0, z0, x1, z1, visit) {
  for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++) {
    for (let z = Math.floor(z0 / CELL); z <= Math.floor(z1 / CELL); z++) visit(x + "," + z);
  }
}

// This is a wayfinding graph, not the traffic AI: preserve the minimap's
// complete rendered centerlines, then split them where a legal turn exists.
export function buildMissionRoadGraph(roads, {
  deckHeights = () => [],
  roadPointIsClear = () => true,
  approachPointIsClear = roadPointIsClear,
  walkPointIsClear = approachPointIsClear,
  junctionPointIsClear = approachPointIsClear,
  destinationPointIsDry = roadPointIsClear,
  arrivalPointIsClear = approachPointIsClear,
} = {}) {
  const nodes = [], segments = [], cells = new Map();
  const node = (position) => (nodes.push({ position, links: [] }), nodes.length - 1);
  const link = (a, b) => {
    if (a === b) return;
    const length = distance(nodes[a].position, nodes[b].position);
    nodes[a].links.push({ to: b, length });
    nodes[b].links.push({ to: a, length });
  };
  const nearby = (x0, z0, x1, z1) => {
    const result = new Set();
    eachCell(x0, z0, x1, z1, (key) => {
      for (const segment of cells.get(key) ?? []) result.add(segment);
    });
    return result;
  };

  for (const road of roads) {
    const heights = deckHeights(road) ?? [];
    const start = road.samples.map(node);
    for (let i = 0; i + 1 < road.samples.length; i++) {
      const a = road.samples[i], b = road.samples[i + 1];
      if (distance(a, b) < 1e-5 || !clearSegment(a, b, roadPointIsClear)) continue;
      const seg = {
        road, i, a, b, h0: heights[i] ?? 0, h1: heights[i + 1] ?? 0,
        cuts: [{ t: 0, id: start[i] }, { t: 1, id: start[i + 1] }], edges: [],
      };
      segments.push(seg);
      eachCell(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), (key) => {
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(seg);
      });
    }
  }

  const cut = (segment, t) => {
    const existing = segment.cuts.find((entry) => Math.abs(t - entry.t) < 1e-7);
    if (existing) return existing.id;
    const id = node(xy(segment, t));
    segment.cuts.push({ t, id });
    return id;
  };
  const join = (a, at, b, bt) => {
    if (Math.abs(height(a, at) - height(b, bt)) > GRADE_TOLERANCE) return;
    if (!clearSegment(xy(a, at), xy(b, bt), junctionPointIsClear)) return;
    link(cut(a, at), cut(b, bt));
  };

  const visited = new Set();
  for (const seg of segments) {
    const { a, b } = seg;
    for (const other of nearby(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]))) {
      if (other === seg || visited.has(other) || (seg.road === other.road && Math.abs(seg.i - other.i) <= 1)) continue;
      const hit = crossing(seg, other);
      if (hit) join(seg, hit[0], other, hit[1]);
    }
    visited.add(seg);

    // A rendered T can terminate just inside the other road's pavement,
    // without reaching its centerline. Attach only the closest same-grade road.
    for (const t of [0, 1]) {
      if (t === 0 ? seg.i !== 0 : seg.i !== seg.road.samples.length - 2) continue;
      const [x, z] = xy(seg, t);
      let best;
      const pad = seg.road.width * 0.5 + CELL;
      for (const other of nearby(x - pad, z - pad, x + pad, z + pad)) {
        if (other.road === seg.road) continue;
        const near = closestPointOnSegment2D(x, z, ...other.a, ...other.b);
        const limit = Math.max((seg.road.width + other.road.width) * 0.35, other.road.width * 0.5);
        if (near.dist > limit || (best && near.dist >= best.dist) ||
            Math.abs(height(seg, t) - height(other, near.t)) > GRADE_TOLERANCE ||
            !clearSegment([x, z], [near.x, near.z], junctionPointIsClear)) continue;
        best = { segment: other, ...near };
      }
      if (best) join(seg, t, best.segment, best.t);
    }
  }

  for (const segment of segments) {
    segment.cuts.sort((a, b) => a.t - b.t);
    for (let i = 1; i < segment.cuts.length; i++) {
      const from = segment.cuts[i - 1], to = segment.cuts[i];
      link(from.id, to.id);
      segment.edges.push({ a: from.id, b: to.id });
    }
  }

  // Label connected road components once. Picking the closest street first
  // would make an isolated service road wrongly kill an otherwise valid route.
  const component = new Int32Array(nodes.length).fill(-1), edgesByComponent = new Map();
  for (let start = 0; start < nodes.length; start++) {
    if (component[start] !== -1) continue;
    const queue = [start];
    component[start] = start;
    for (let i = 0; i < queue.length; i++) {
      for (const { to } of nodes[queue[i]].links) {
        if (component[to] !== -1) continue;
        component[to] = start;
        queue.push(to);
      }
    }
  }
  for (const { edges } of segments) {
    for (const edge of edges) {
      const id = component[edge.a];
      if (!edgesByComponent.has(id)) edgesByComponent.set(id, []);
      edgesByComponent.get(id).push(edge);
    }
  }

  function project([x, z], edge) {
    const at = closestPointOnSegment2D(x, z, ...nodes[edge.a].position, ...nodes[edge.b].position);
    return { edge, dist: at.dist, position: [at.x, at.z] };
  }

  function snapSource(position, onFoot) {
    const [x, z] = position, r = SOURCE_APPROACH_LIMIT;
    const candidates = [];
    for (const segment of nearby(x - r, z - r, x + r, z + r)) {
      for (const edge of segment.edges) {
        const at = project(position, edge);
        if (at.dist <= r) candidates.push(at);
      }
    }
    candidates.sort((a, b) => a.dist - b.dist);
    const clear = onFoot ? walkPointIsClear : approachPointIsClear;
    return candidates.find((candidate) => clearSegment(position, candidate.position, clear));
  }

  // A doorway or pin can be off the road or inside a solid building.
  // Try nearby approaches and keep the closest walkable end if the pin
  // itself is inaccessible. This search is cached with the destination.
  function walkingArrival(candidates, goal) {
    let best, gap = Infinity;
    const tried = new Set();
    for (const candidate of candidates) {
      if (candidate.dist > candidates[0].dist + SOURCE_APPROACH_LIMIT) break;
      const [x, z] = candidate.position;
      // Each shared endpoint can appear as both a projection and the end
      // of multiple edges. Only sample a given approach once.
      const key = x + "," + z;
      if (tried.has(key)) continue;
      tried.add(key);
      const steps = Math.max(1, Math.ceil(candidate.dist / 0.6));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = x + (goal[0] - x) * t, pz = z + (goal[1] - z) * t;
        if (!walkPointIsClear(px, pz)) {
          const last = (i - 1) / steps;
          const remaining = candidate.dist * (1 - last);
          if (i > 0 && remaining < gap && clearSegment([px, pz], goal, destinationPointIsDry)) {
            best = { ...candidate, driveway: [x + (goal[0] - x) * last, z + (goal[1] - z) * last] };
            gap = remaining;
          }
          break;
        }
        if (i === steps) return { ...candidate, driveway: goal };
      }
    }
    return best;
  }

  // This destination connector is only a test for dry ground, not part of
  // the driven route. A storefront or fence can block a straight-line car
  // approach without making the street on this side of the water unusable.
  let cachedArrival;
  function snapDestination(position, start, connectDestination, arrivalRadius, onFoot) {
    const [x, z] = position, id = component[start.edge.a];
    if (cachedArrival?.x === x && cachedArrival.z === z && cachedArrival.id === id &&
        cachedArrival.connectDestination === connectDestination &&
        cachedArrival.arrivalRadius === arrivalRadius && cachedArrival.onFoot === onFoot) return cachedArrival.result;
    let result;
    if (destinationPointIsDry(x, z)) {
      // A pin actually on a disconnected road isn't an off-road pin.
      // Don't suggest a different roadway below an overpass for that case.
      const touching = new Set();
      const eps = CENTERLINE_EPSILON;
      for (const segment of nearby(x - eps, z - eps, x + eps, z + eps)) {
        for (const edge of segment.edges) {
          if (project(position, edge).dist <= eps) touching.add(component[edge.a]);
        }
      }
      if (!touching.size || touching.has(id)) {
        const candidates = [];
        for (const edge of edgesByComponent.get(id) ?? []) {
          const at = project(position, edge);
          candidates.push(at);
          // If the orthogonal projection is blocked or across a corner of
          // the shore, adjacent sampled road nodes can have a safe approach.
          for (const index of [edge.a, edge.b]) {
            const endpoint = nodes[index].position;
            if (distance(at.position, endpoint) > 1e-5) {
              candidates.push({ edge, position: endpoint, dist: distance(position, endpoint) });
            }
          }
        }
        candidates.sort((a, b) => a.dist - b.dist);
        const sameBank = (candidate) => arrivalPointIsClear(...candidate.position) &&
          clearSegment(position, candidate.position, destinationPointIsDry);
        result = onFoot ? walkingArrival(candidates, position) : candidates.find(sameBank);
        if (!onFoot && result && connectDestination) {
          // A mission accepts any safe pose inside its trigger, not only the
          // exact center. The visible destination remains the original pin.
          if (result.dist <= SOURCE_APPROACH_LIMIT &&
              clearSegment(result.position, position, arrivalPointIsClear)) {
            result = { ...result, driveway: position };
          } else if (result.dist > arrivalRadius && arrivalRadius > 0) {
            const inside = arrivalRadius - Math.min(0.25, arrivalRadius * 0.25);
            for (const candidate of candidates) {
              if (candidate.dist - inside > SOURCE_APPROACH_LIMIT) break;
              if (!sameBank(candidate)) continue;
              if (candidate.dist <= inside) { result = candidate; break; }
              const t = 1 - inside / candidate.dist;
              const arrival = candidate.position.map((start, i) => start + (position[i] - start) * t);
              if (!clearSegment(candidate.position, arrival, arrivalPointIsClear)) continue;
              result = { ...candidate, driveway: arrival };
              break;
            }
          }
        }
      }
    }
    cachedArrival = { x, z, id, connectDestination, arrivalRadius, onFoot, result };
    return result;
  }

  return { nodes, snapSource, snapDestination, walkPointIsClear };
}

export function findMissionRoadRoute(graph, origin, objective, { connectDestination = false, onFoot = false, guidance } = {}) {
  if (![origin?.x, origin?.z, objective?.x, objective?.z].every(Number.isFinite)) return null;
  const from = point(origin), to = point(objective);
  // Don't lead a pedestrian back out to the road to cross an open yard.
  if (onFoot && distance(from, to) <= SOURCE_APPROACH_LIMIT && clearSegment(from, to, graph.walkPointIsClear)) {
    if (guidance) guidance.roadStart = 0;
    return joinPoints([from, to]);
  }
  const start = graph.snapSource(from, onFoot);
  const radius = connectDestination && Number.isFinite(objective.radius) ? Math.max(0, objective.radius) : 0;
  const finish = start && graph.snapDestination(to, start, connectDestination, radius, onFoot);
  if (!finish) {
    // Open beaches and parks can be entirely outside the road snap radius.
    if (onFoot && distance(from, to) > SOURCE_APPROACH_LIMIT && clearSegment(from, to, graph.walkPointIsClear)) {
      if (guidance) guidance.roadStart = 0;
      return [from, to];
    }
    return null;
  }
  // The minimap includes the lateral hop from the car to the centerline.
  // Never announce that hop as an intersection, even when it's very short.
  if (guidance) guidance.roadStart = start.dist > 1e-5 ? 1 : 0;
  const end = finish.driveway ? [finish.position, finish.driveway] : [finish.position];
  if (start.edge === finish.edge) return joinPoints([from, start.position, ...end]);

  const { nodes } = graph;
  const cost = new Float64Array(nodes.length).fill(Infinity);
  const previous = new Int32Array(nodes.length).fill(-1);
  const open = new Set();
  for (const id of [start.edge.a, start.edge.b]) {
    cost[id] = distance(start.position, nodes[id].position);
    open.add(id);
  }

  // A* over the short frontier; the straight-line distance is a heuristic,
  // never a rendered shortcut or a fallback route.
  let best = -1, bestCost = Infinity;
  while (open.size) {
    let id, priority = Infinity;
    for (const candidate of open) {
      const estimate = cost[candidate] + distance(nodes[candidate].position, finish.position);
      if (estimate < priority) { id = candidate; priority = estimate; }
    }
    if (priority >= bestCost) break;
    open.delete(id);
    if (id === finish.edge.a || id === finish.edge.b) {
      best = id;
      bestCost = priority;
      continue;
    }
    for (const { to: next, length } of nodes[id].links) {
      const nextCost = cost[id] + length;
      if (nextCost + 1e-7 >= cost[next]) continue;
      cost[next] = nextCost;
      previous[next] = id;
      open.add(next);
    }
  }
  if (best === -1) return null;
  const centerline = [];
  for (let id = best; id !== -1; id = previous[id]) centerline.unshift(nodes[id].position);
  return joinPoints([from, start.position, ...centerline, ...end]);
}

function joinPoints(points) {
  return points.filter((position, i) => i === 0 || distance(position, points[i - 1]) > 1e-5);
}
