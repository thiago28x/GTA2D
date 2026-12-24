// CPU-only differential replay of the old insertion-ordered Set solver.
// The route graph and road snapping code remain shared with the game.
import assert from "node:assert/strict";
import { MissionNav } from "../game3d/mission-nav.js";
import { findMissionRoadRoute } from "../game3d/mission-road-route.js";
import { loadRegionMap } from "../server/world/map-loader.js";
import { buildIslandStaticLayout } from "../shared/island-layout.js";
import { getRoadLayout } from "../shared/road-furniture.js";
import { registerStaticCoastline } from "../shared/coastline-index.js";

const SOURCE_APPROACH_LIMIT = 24;
const point = ({ x, z }) => [x, z];
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function clearSegment(a, b, isClear) {
  const slices = Math.max(1, Math.ceil(distance(a, b) / 0.7));
  for (let i = 0; i <= slices; i++) {
    const t = i / slices;
    if (!isClear(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) return false;
  }
  return true;
}

export function referenceMissionRoadRoute(graph, origin, objective, { connectDestination = false, onFoot = false, guidance } = {}) {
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

export function routeFixture(regionId, count = 140) {
  const map = loadRegionMap(regionId, { strict: true });
  registerStaticCoastline(map.terrain);
  const nav = new MissionNav(), { colliders } = buildIslandStaticLayout({ map });
  const { sampledRoads } = getRoadLayout(map);
  nav.setMap(map, sampledRoads, colliders);
  const a = sampledRoads[0].samples[0], b = sampledRoads.at(-1).samples.at(-1);
  nav.route({ x:a[0], z:a[1], isInVehicle:true }, { x:b[0], z:b[1], radius:8 });
  const graph = nav.graph;
  const used = graph.nodes.filter(node => node.links.length > 1).map(node => node.position);
  let seed = 56113;
  const next = () => ((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
  const cases = [];
  let goal, onFoot;
  for (let i=0;i<count;i++) {
    if (i % 35 === 0) { goal=used[Math.floor(next()*used.length)]; onFoot=i%70!==0; }
    const origin=used[Math.floor(next()*used.length)];
    cases.push([{ x:origin[0], z:origin[1] }, { x:goal[0], z:goal[1], radius:8 },
      { onFoot, connectDestination:true }]);
  }
  return { graph, cases };
}
export function traceRoute(solve, graph, [origin, objective, options]) {
  const guidance = {};
  return { route:solve(graph, origin, objective, { ...options, guidance }), guidance };
}

if (import.meta.main) {
  const regions=process.argv.slice(2);
  const sample=regions.length ? regions : ["vice-key-1","rust-harbor-3","mangrove-bay-2","coral-heights-5"];
  const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
  for (const regionId of sample) {
    const { graph, cases } = routeFixture(regionId, 210);
    let valid=0;
    for (const record of cases) {
      const actual=traceRoute(findMissionRoadRoute,graph,record);
      assert.deepEqual(actual,traceRoute(referenceMissionRoadRoute,graph,record));
      if (actual.route?.length>2) valid++;
    }
    function run(solve){const start=performance.now();for(const key of cases)solve(graph,...key);return performance.now()-start;}
    const old=[],next=[];
    run(referenceMissionRoadRoute);run(findMissionRoadRoute);
    for (let i=0;i<7;i++){
      if(i%2){next.push(run(findMissionRoadRoute));old.push(run(referenceMissionRoadRoute));}
      else{old.push(run(referenceMissionRoadRoute));next.push(run(findMissionRoadRoute));}
    }
    console.log({regionId,nodes:graph.nodes.length,queries:cases.length,actualRoadRoutes:valid,
      referenceMs:median(old),frontierMs:median(next)});
  }
}
