import { expect, test } from "bun:test";
import { buildIslandStaticLayout, StaticColliderGrid } from "../../shared/island-layout.js";
import { isOnLandOrBridge } from "../../shared/island-math.js";
import { PLAYER_MODE, VEHICLE_STATE } from "../../shared/protocol.js";
import { trafficPopulation } from "../../shared/traffic-settings.js";
import { REGIONS } from "../../shared/regions.js";
import { buildRoadLaneGraph, samplePathAt, spawnTrafficFleet, stepTraffic } from "../../shared/traffic-ai.js";
import { loadRegionMap } from "../world/map-loader.js";
import { VehicleRegistry } from "../world/vehicle-registry.js";

function seededRandom() {
  let seed = 2027;
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function onLane(car, lane, s) {
  const p = samplePathAt(lane, s);
  Object.assign(car, {
    pathId: lane.id, laneId: lane.id, pathS: s, x: p.x, z: p.z, heading: p.heading,
    speed: 0, cruiseSpeed: 10, radius: 1.4,
  });
}

test("overlapping NPCs choose one leader in either iteration order", () => {
  const graph = buildRoadLaneGraph();
  const lane = graph.lanes[0];
  for (const reverse of [true, false]) {
    const cars = spawnTrafficFleet(2, graph, seededRandom());
    for (const car of cars) onLane(car, lane, 12);
    if (reverse) cars.reverse();
    for (let i = 0; i < 60; i++) stepTraffic(cars, graph, 0.05, [], () => 0);
    expect(cars.every(car => car.speed > 4 && car.pathS > 18)).toBe(true);
    expect(Math.abs(cars[0].pathS - cars[1].pathS)).toBeGreaterThan(4.5);
  }
});

test("a visible stopped vehicle gets passed and the NPC returns to its lane", () => {
  const graph = buildRoadLaneGraph();
  const lane = graph.lanes[0];
  const cars = spawnTrafficFleet(1, graph, seededRandom());
  const car = cars[0];
  onLane(car, lane, 12);
  const obstacle = { ...samplePathAt(lane, 22), speed: 0, radius: 1.6, observer: true };
  let minDistance = Infinity;
  for (let i = 0; i < 130; i++) {
    stepTraffic(cars, graph, 0.05, [obstacle], () => 0);
    minDistance = Math.min(minDistance, Math.hypot(car.x - obstacle.x, car.z - obstacle.z));
  }
  expect(car.pathId).toBe(lane.id);
  expect(car.pathS).toBeGreaterThan(35);
  expect(car.lateralOffset).toBeCloseTo(0);
  expect(minDistance).toBeGreaterThan(2.5);
});

test("a hijacked car stays put for its driver, then rejoins without growing the registry", () => {
  for (const nearby of [true, false]) {
    const registry = new VehicleRegistry({ trafficCount: 1 });
    const car = registry.get(1);
    const driver = { id: "a", netId: 1, mode: PLAYER_MODE.ON_FOOT, vehicleId: null, x: car.x, z: car.z };
    const players = new Map([[driver.id, driver]]);
    expect(registry.enterVehicle(car.netId, driver, 1).ok).toBe(true);
    car.speed = 0;
    for (let i = 0; i < 200; i++) registry.step(0.05, i, players);
    expect(car.state).toBe(VEHICLE_STATE.DRIVEN);
    expect(registry.exitVehicle(driver, 201).ok).toBe(true);
    const { x, z } = car;
    for (let i = 202; i < 410; i++) registry.step(0.05, i, players);
    expect(car.state).toBe(VEHICLE_STATE.PARKED);
    expect(car.x).toBe(x);
    if (nearby) driver.x = x + 25;
    else players.clear();
    for (let i = 410; i < 450 && car.state !== VEHICLE_STATE.TRAFFIC; i++) registry.step(0.05, i, players);
    expect(car.state).toBe(VEHICLE_STATE.TRAFFIC);
    if (nearby) expect(Math.hypot(car.x - x, car.z - z)).toBeLessThan(0.5);
    expect(registry.vehicles.size).toBe(1);
    expect(registry.grid.queryRadius(car.x, car.z, 0.1)).toEqual([car.netId]);
  }
});

test("a camper and on-foot observer at a busy junction cannot immobilize the fleet", () => {
  const map = loadRegionMap("vice-key-1");
  const { colliders, initialParkedVehicles } = buildIslandStaticLayout({ map });
  const registry = new VehicleRegistry({
    map, colliderGrid: new StaticColliderGrid(colliders),
    trafficCount: 30, parkedVehicles: initialParkedVehicles,
  });
  const blocker = registry.spawnVehicle({ modelId: "rvCamper", x: 20, z: 3, heading: 0 });
  const players = new Map([[1, { mode: PLAYER_MODE.ON_FOOT, x: 22, z: 10, speed: 0 }]]);
  const cars = [...registry.vehicles.values()].filter(v => v.trafficData);
  let worst = 0;
  for (let i = 0; i < 3600; i++) {
    registry.step(0.05, i, players);
    for (const v of cars) worst = Math.max(worst, v.trafficData.waitTime);
  }
  expect(worst).toBeLessThan(20);
  expect(blocker.x).toBe(20);
  expect(blocker.z).toBe(3);
  expect(cars.every(v => v.trafficData.turnsCompleted > 5)).toBe(true);
});

// Same 20 Hz room step, seeded fleet, actual building colliders and parked
// vehicles as gameplay. Test each island independently to pinpoint regressions.
for (const region of REGIONS) {
  test(`${region.name} keeps its full fleet moving for three simulated minutes`, () => {
    const map = loadRegionMap(region.id);
    const { colliders, initialParkedVehicles } = buildIslandStaticLayout({ map });
    const registry = new VehicleRegistry({
      map, colliderGrid: new StaticColliderGrid(colliders),
      trafficCount: region.trafficCount, parkedVehicles: initialParkedVehicles,
    });
    const cars = [...registry.vehicles.values()].filter(v => v.trafficData);
    const target = map.traffic ? trafficPopulation(registry.trafficGraph.lanes,map.traffic,map.roads.paths,region.trafficCount).population : region.trafficCount;
    expect(cars.length).toBe(target);
    const players = new Map();
    let longestStop = 0, speedSum = 0, maxTravel = 0, closestSq = Infinity;
    for (let i = 0; i < 3600; i++) {
      registry.step(0.05, i, players);
      for (let j = 0; j < cars.length; j++) {
        const car = cars[j];
        longestStop = Math.max(longestStop, car.trafficData.waitTime);
        speedSum += car.speed;
        if (i) maxTravel = Math.max(maxTravel, Math.hypot(car.x - car.prevX, car.z - car.prevZ));
        car.prevX = car.x;
        car.prevZ = car.z;
        for (let k = 0; k < j; k++) {
          closestSq = Math.min(closestSq, (car.x - cars[k].x) ** 2 + (car.z - cars[k].z) ** 2);
        }
      }
    }
    expect(cars.every(v => v.trafficData.turnsCompleted > 0)).toBe(true);
    expect(longestStop).toBeLessThan(10);
    expect(speedSum / (cars.length * 3600)).toBeGreaterThan(7);
    expect(maxTravel).toBeLessThan(1);
    expect(closestSq).toBeGreaterThan(2.35 ** 2);
    const { lanes, turns } = registry.trafficGraph;
    for (const path of [...lanes, ...turns]) {
      expect(path.samples.every(p => isOnLandOrBridge(p.x, p.z, 0, map)), path.id).toBe(true);
    }
  });
}
