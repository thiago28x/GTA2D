import { closestPointOnSegment2D } from "../shared/road-network.js";

const CELL = 16;
const APPROACH_LIMIT = 24;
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
  junctionPointIsClear = approachPointIsClear,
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

  function snap(position) {
    const [x, z] = position;
    const candidates = [];
    for (const segment of nearby(x - APPROACH_LIMIT, z - APPROACH_LIMIT, x + APPROACH_LIMIT, z + APPROACH_LIMIT)) {
      for (const edge of segment.edges) {
        const at = closestPointOnSegment2D(x, z, ...nodes[edge.a].position, ...nodes[edge.b].position);
        if (at.dist <= APPROACH_LIMIT) candidates.push({ ...at, edge, position: [at.x, at.z] });
      }
    }
    candidates.sort((a, b) => a.dist - b.dist);
    return candidates.find((candidate) => clearSegment(position, candidate.position, approachPointIsClear));
  }

  return { nodes, snap };
}

export function findMissionRoadRoute(graph, origin, objective) {
  if (![origin?.x, origin?.z, objective?.x, objective?.z].every(Number.isFinite)) return null;
  const from = point(origin), to = point(objective);
  const start = graph.snap(from), finish = graph.snap(to);
  if (!start || !finish) return null;
  if (start.edge === finish.edge) return joinPoints([from, start.position, finish.position, to]);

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
  return joinPoints([from, start.position, ...centerline, finish.position, to]);
}

function joinPoints(points) {
  return points.filter((position, i) => i === 0 || distance(position, points[i - 1]) > 1e-5);
}
