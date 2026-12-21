import { expect, test } from "bun:test";
import { getRegionMapPath, loadRegionMap } from "../world/map-loader.js";
import { normalizeIslandMap, validateIslandMap } from "../../shared/island-map-schema.js";
import { trafficRoadSegments } from "../../shared/traffic-roads.js";
import { sidewalkRoutes } from "../../shared/sidewalk-routes.js";
import { NpcManager } from "../../shared/npc-manager.js";
import { buildIslandStaticLayout, StaticColliderGrid } from "../../shared/island-layout.js";
import { roadFurnitureColliders } from "../../shared/road-furniture.js";
import { buildRoadLaneGraph, spawnTrafficFleet, stepTraffic } from "../../shared/traffic-ai.js";
import { trafficPopulation } from "../../shared/traffic-settings.js";
import { isWaterCapableVehicle } from "../../shared/seaplane-physics.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";

const bridges = new Set(["road-suburb-mxxeaera-1", "road-suburb-mxxeb4zh-2"]);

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

test("a stale Vice Key autosave cannot close the city again or reopen the prop bridges", async () => {
  const draft = await Bun.file(getRegionMapPath("vice-key-1")).json();
  const coast = draft.roads.paths.find(r => r.id === "blue-spine");
  expect(coast.aiClosedStart).not.toEqual(coast.aiClosedEnd);
  const west = coast.aiClosedStart;
  coast.aiClosedStart = [...coast.aiClosedEnd];
  for (const road of draft.roads.paths.filter(r => bridges.has(r.id))) {
    delete road.allowVehicles;
    delete road.allowPedestrians;
  }
  coast.name = "Renamed while editing";
  const saved = validateIslandMap(draft, "vice-key-1");
  expect(saved.ok).toBe(true);
  const paths = saved.map.roads.paths;
  expect(paths.find(r => r.id === coast.id)).toMatchObject({
    name: coast.name, aiClosedStart: west, aiClosedEnd: coast.aiClosedEnd,
  });
  for (const id of bridges) {
    expect(paths.find(r => r.id === id)).toMatchObject({ allowVehicles: false, allowPedestrians: false });
  }
  // An intentional change to a valid layout still survives the next save.
  const bridge = paths.find(r => bridges.has(r.id));
  delete bridge.allowVehicles;
  expect(normalizeIslandMap(saved.map).roads.paths.find(r => r.id === bridge.id).allowVehicles).toBeUndefined();
});

test("saved Vice Key keeps city traffic but excludes both tank approaches and the separate outer bridges", () => {
  const map = loadRegionMap("vice-key-1");
  const { colliders } = buildIslandStaticLayout({ map });
  const { lanes } = buildRoadLaneGraph(map, colliders.concat(roadFurnitureColliders(map)));
  const { nodes } = new NpcManager({ map, colliders }).network;
  expect(lanes.some(lane => bridges.has(lane.corridor))).toBe(false);
  expect(nodes.some(node => bridges.has(node.roadId))).toBe(false);
  const cars = lanes.filter(lane => lane.corridor === "blue-spine").flatMap(lane => lane.samples);
  const walkers = nodes.filter(node => node.roadId === "blue-spine");
  for (const points of [cars, walkers]) {
    expect(points.some(point => Math.abs(point.x) < 30)).toBe(true);
    expect(points.every(point => point.x > -230 && point.x < 233)).toBe(true);
  }
});

test("preview cars drive both ways through the long block by the eastern checkpoint", () => {
  const map = loadRegionMap("vice-key-1");
  const { colliders, initialParkedVehicles } = buildIslandStaticLayout({ map });
  const grid = new StaticColliderGrid(colliders.concat(roadFurnitureColliders(map)), 24);
  const graph = buildRoadLaneGraph(map, grid.all);
  const parked = initialParkedVehicles.filter(car => !isWaterCapableVehicle(getVehicleSpec(car.modelId)));
  const target = trafficPopulation(graph.lanes, map.traffic, map.roads.paths);
  let seed = 2027;
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const cars = spawnTrafficFleet(target.population, graph, random, parked, target.settings);
  const directions = new Set();
  // Count moving cars crossing the middle of this block, excluding initial
  // placement, turns, and jumps to a different lane during traffic recovery.
  for (let i = 0; i < 1200 && directions.size < 2; i++) {
    const before = cars.map(car => ({ pathId: car.pathId, z: car.z }));
    stepTraffic(cars, graph, 0.05, parked, random, grid);
    cars.forEach((car, index) => {
      const prev = before[index];
      if (car.x < 180 || car.pathId !== prev.pathId || car.speed < 1 ||
          graph.lanesById.get(car.pathId)?.corridor !== "blue-spine") return;
      if (prev.z < -20 && car.z >= -20) directions.add("south");
      if (prev.z > -20 && car.z <= -20) directions.add("north");
    });
  }
  expect(directions).toEqual(new Set(["north", "south"]));
});
