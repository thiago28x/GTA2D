import { expect, test } from "bun:test";
import { loadRegionMap } from "../world/map-loader.js";
import { normalizeIslandMap } from "../../shared/island-map-schema.js";
import { trafficRoadSegments } from "../../shared/traffic-roads.js";
import { sidewalkRoutes } from "../../shared/sidewalk-routes.js";
import { NpcManager } from "../../shared/npc-manager.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { roadFurnitureColliders } from "../../shared/road-furniture.js";
import { buildRoadLaneGraph } from "../../shared/traffic-ai.js";

test("road AI access survives normalization and removes routes independently", () => {
  const base = loadRegionMap("vice-key-1");
  const road = { ...base.roads.paths[1], id: "closure-test", allowVehicles: true, allowPedestrians: true, aiClosedStart: undefined, aiClosedEnd: undefined, type: "suburb", sidewalk: "standard", points: [[-45, 0], [45, 0]] };
  const make = fields => normalizeIslandMap({ ...base, roads: { ...base.roads, paths: [{ ...road, ...fields }] } });
  const open = make({});
  expect(trafficRoadSegments(open).length).toBeGreaterThan(0);
  expect(sidewalkRoutes(open, []).length).toBeGreaterThan(0);
  const closed = make({ allowVehicles: false, allowPedestrians: false });
  expect(closed.roads.paths[0]).toMatchObject({ allowVehicles: false, allowPedestrians: false });
  expect(trafficRoadSegments(closed)).toHaveLength(0);
  expect(sidewalkRoutes(closed, [])).toHaveLength(0);
  expect(new NpcManager({ map: closed, colliders: [] }).network.nodes).toHaveLength(0);
  expect(trafficRoadSegments(make({ allowVehicles: false })).length).toBe(0);
  expect(sidewalkRoutes(make({ allowVehicles: false }), []).length).toBeGreaterThan(0);
  expect(trafficRoadSegments(make({ allowPedestrians: false })).length).toBeGreaterThan(0);
  expect(sidewalkRoutes(make({ allowPedestrians: false }), [])).toHaveLength(0);
});


test("a bridge closure keeps city traffic and sidewalks on the same road", () => {
  const base = loadRegionMap("vice-key-1");
  const road = { ...base.roads.paths[1], id: "bridge-test", allowVehicles: true, allowPedestrians: true,
    type: "suburb", sidewalk: "standard", smooth: false, points: [[-100, 0], [0, 0], [100, 0]], aiClosedStart: [-40, 0], aiClosedEnd: [60, 0] };
  const map = normalizeIslandMap({ ...base, roads: { ...base.roads, paths: [road] } });
  expect(map.roads.paths[0].aiClosedStart).toEqual([-40, 0]);
  expect(map.roads.paths[0].aiClosedEnd).toEqual([60, 0]);
  const lanes = trafficRoadSegments(map);
  const sidewalks = sidewalkRoutes(map, []);
  expect(lanes.length).toBeGreaterThan(0);
  expect(sidewalks.length).toBeGreaterThan(0);
  for (const lane of lanes) for (const point of lane.samples) expect(point.x).toBeGreaterThanOrEqual(-40);
  for (const lane of lanes) for (const point of lane.samples) expect(point.x).toBeLessThanOrEqual(60);
  for (const route of sidewalks) for (const point of route.points) {
    expect(point.x).toBeGreaterThanOrEqual(-40);
    expect(point.x).toBeLessThanOrEqual(60);
  }
});

test("saved Vice Key keeps city traffic but excludes both tank approaches and the separate outer bridges", () => {
  const map = loadRegionMap("vice-key-1");
  const { colliders } = buildIslandStaticLayout({ map });
  const { lanes } = buildRoadLaneGraph(map, colliders.concat(roadFurnitureColliders(map)));
  const { nodes } = new NpcManager({ map, colliders }).network;
  const bridges = new Set(["road-suburb-mxxeaera-1", "road-suburb-mxxeb4zh-2"]);
  expect(lanes.some(lane => bridges.has(lane.corridor))).toBe(false);
  expect(nodes.some(node => bridges.has(node.roadId))).toBe(false);
  const cars = lanes.filter(lane => lane.corridor === "blue-spine").flatMap(lane => lane.samples);
  const walkers = nodes.filter(node => node.roadId === "blue-spine");
  for (const points of [cars, walkers]) {
    expect(points.some(point => Math.abs(point.x) < 30)).toBe(true);
    expect(points.every(point => point.x > -230 && point.x < 233)).toBe(true);
  }
});
