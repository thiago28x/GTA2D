import { expect, test } from "bun:test";
import { loadRegionMap } from "../world/map-loader.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { NpcManager } from "../../shared/npc-manager.js";
import { getRoadLayout } from "../../shared/road-furniture.js";
import { closestPointOnSegment2D, getSidewalkSpec } from "../../shared/road-network.js";
import { sidewalkRoutes } from "../../shared/sidewalk-routes.js";

test("Vice Key walkers spread across the island and stay on rendered sidewalks", () => {
  const map = {...loadRegionMap("vice-key-1"),population: undefined};
  const { colliders } = buildIslandStaticLayout({ map });
  const manager = new NpcManager({ map, colliders });
  const people = manager.spawnDefaultPopulation({ drivers: 0 });
  const roads = getRoadLayout(map).sampledRoads.filter(r => getSidewalkSpec(r.road.sidewalk).extraWidth);
  function onSidewalk(n) {
    return roads.some(({ samples, width, road }) => samples.some(([x, z], i) => {
      if (!i) return false;
      const d = closestPointOnSegment2D(n.x, n.z, ...samples[i - 1], x, z).dist - width / 2;
      return d >= 0 && d <= getSidewalkSpec(road.sidewalk).extraWidth / 2;
    }));
  }
  expect(people.length).toBeGreaterThan(70);
  for (const side of [-1, 1]) {
    expect(people.filter(n => n.x * side > 100).length).toBeGreaterThan(10);
  }
  const start = people.map(n => [n.x, n.z]);
  const moved = new Set();
  for (let tick = 0; tick < 400; tick++) {
    manager.update(0.05);
    if (tick % 100 !== 99) continue;
    expect(people.filter(onSidewalk).length).toBeGreaterThan(people.length * 0.95);
    people.forEach((n, i) => {
      if (Math.hypot(n.x - start[i][0], n.z - start[i][1]) > 3) moved.add(n.id);
    });
  }
  expect(moved.size).toBe(people.length);
});

test("a building breaks the curb route and a dodging walker rejoins the sidewalk", () => {
  const base = loadRegionMap("vice-key-1");
  const road = { ...base.roads.paths[1], type: "suburb", sidewalk: "standard", points: [[-45, 0], [45, 0]] };
  const map = { ...base, roads: { ...base.roads, paths: [road] } };
  const manager = new NpcManager({ map, colliders: [{ x: 0, z: 0, halfW: 2, halfD: 6 }] });
  const node = manager.network.findNearestNode(-12, 3);
  const npc = manager.spawnNpc({ x: node.x, z: node.z });
  npc.reaction = { type: "dodge", dirX: 0, dirZ: 1, timer: 0.6 };
  let closest = -Infinity;
  for (let i = 0; i < 900; i++) {
    manager.update(0.05);
    closest = Math.max(closest, npc.x);
    if (i > 60) expect(Math.abs(npc.z - node.z)).toBeLessThan(0.2);
  }
  expect(closest).toBeLessThan(-2.4);
  expect(closest).toBeGreaterThan(-10);
  expect(manager.network.nodes.every(n => manager.network.getNeighbors(n.id)
    .every(edge => n.x * manager.network.nodes[edge.to].x > 0))).toBe(true);
});

test("sand roads generate no pedestrian routes even with an explicit sidewalk", () => {
  const base = loadRegionMap("vice-key-1");
  const mapFor = type => ({
    ...base,
    roads: {
      ...base.roads,
      paths: [{ ...base.roads.paths[1], id: "test-road", type, sidewalk: "standard", points: [[-45, 0], [45, 0]] }],
    },
  });
  expect(sidewalkRoutes(mapFor("suburb"), []).length).toBeGreaterThan(0);
  expect(sidewalkRoutes(mapFor("sand"), [])).toHaveLength(0);
});

test("Rust Harbor supports a larger population than the default sidewalk budget", () => {
  const map = loadRegionMap("rust-harbor-3");
  const { colliders } = buildIslandStaticLayout({ map });
  const manager = new NpcManager({ map, colliders });
  const people = manager.spawnDefaultPopulation({ drivers: 0, police: 0 });
  expect(people.length).toBeGreaterThan(300);
  expect(people.length).toBeLessThanOrEqual(420);
  const unconfigured = { ...map, pedestrians: undefined };
  expect(new NpcManager({ map: unconfigured, colliders }).network.population).toBe(120);
});

test("saved density scales civilian routes and excludes disabled roads", async () => {
  const { normalizeIslandMap } = await import("../../shared/island-map-schema.js");
  const base = {...loadRegionMap("vice-key-1"),population:undefined};
  const [roadA, roadB, roadC] = base.roads.paths.slice(1, 4);
  const raw = {
    ...base, roads: { ...base.roads, paths: [roadA, roadB, roadC] },
    pedestrians: { spacing: 25, limit: 30, roads: { [roadA.id]: 0, [roadB.id]: 2, removed: 3 } },
  };
  const map = normalizeIslandMap(JSON.parse(JSON.stringify(raw)));
  expect(map.pedestrians).toEqual({ spacing: 25, limit: 30, roads: { [roadA.id]: 0, [roadB.id]: 2 } });
  const m = new NpcManager({ map });
  expect(m.network.spawnNodes.some(n => n.roadId === roadA.id)).toBe(false);
  const [a,b] = m.network.spawnNodes.filter(n => n.roadId === roadB.id);
  expect(b.spawnDistance - a.spawnDistance).toBeCloseTo(2 * Math.hypot(a.x - b.x, a.z - b.z));
  expect(m.spawnDefaultPopulation({ police: 0, drivers: 0 }).length).toBe(30);
  map.pedestrians.limit = 0;
  expect(new NpcManager({ map }).spawnDefaultPopulation({ drivers: 0 }).length).toBe(3);
});
