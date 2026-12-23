import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  distanceToPolygonEdges2D, getPierDefs, isOnLandOrBridge, isOnPier,
  landHeight, OCEAN_SURFACE_Y,
} from "../../shared/island-math.js";
import { landParts, validateIslandMap } from "../../shared/island-map-schema.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { stepVehicle } from "../../shared/vehicle-physics.js";
import { isPierParkingClear, pierParkingSize } from "../../shared/pier-parking.js";

const raw = JSON.parse(readFileSync(new URL("../../data/island-maps/mangrove-bay-2.json", import.meta.url)));
const checked = validateIslandMap(raw, "mangrove-bay-2");
const map = checked.map;
const rings = landParts(map.terrain).flat();
const layout = buildIslandStaticLayout({ map });
const newPiers = getPierDefs(map).filter(p => p.id.startsWith("mb-sawgrass-"));
const clearance = (x, z) => Math.min(...rings.map(ring => distanceToPolygonEdges2D(x, z, ring)));
const clearWater = (x, z, margin) => !isOnLandOrBridge(x, z, 0, map) && clearance(x, z) >= margin;
const between = (u, v, t) => u + (v - u) * t;
const nearCollider = (x, z, margin) => layout.colliders.some(c =>
  Math.hypot(Math.max(0, Math.abs(x - c.x) - c.halfW), Math.max(0, Math.abs(z - c.z) - c.halfD)) <= margin);

// Both are temporary QA waypoints, not prescribed player routes.
const egretCut = [[42,84.5],[49,84.8],[56,84.9],[63,84.6],[70,84.1],[77,83.2],[84,83.7],[91,83.8],[103,84]];
const sawgrassCut = [[40,101.8],[48,101.6],[56,102],[63,104.4],[70,105.2],[78,103],[85,102.2],[92,102.25],[103,101.7]];
const outerPass = [[103,84],[105,91],[106,100],[106,109],[107,118]];
const surfacePlants = map.objects.filter(o => o.assetType === "marsh-water-rushes" || o.assetType === "marsh-water-pads");

function routeDistance(x, z, points) {
  let distance = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [[ax, az], [bx, bz]] = [points[i - 1], points[i]];
    const dx = bx - ax, dz = bz - az;
    const progress = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    distance = Math.min(distance, Math.hypot(x - ax - dx * progress, z - az - dz * progress));
  }
  return distance;
}

function sampleLegs(points, check) {
  for (let i = 1; i < points.length; i++) {
    const [[x, z], [nx, nz]] = [points[i - 1], points[i]];
    const samples = Math.ceil(Math.hypot(nx - x, nz - z) / 0.5);
    for (let j = 0; j <= samples; j++) check(between(x, nx, j / samples), between(z, nz, j / samples));
  }
}

function sailRoute(model, route) {
  const first = route[0];
  const state = { x: first[0], z: first[1], heading: Math.PI / 2, speed: 0 };
  let goal = 1;
  for (let i = 0; i < 2200 && goal < route.length; i++) {
    const [x, z] = route[goal];
    if (Math.hypot(x - state.x, z - state.z) < 1.8) {
      goal++;
      continue;
    }
    const yaw = Math.atan2(x - state.x, z - state.z) - state.heading;
    const angle = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    const result = stepVehicle(state, {
      up: state.speed < 6.25,
      left: angle > 0.065,
      right: angle < -0.065,
    }, 1 / 40, layout.colliders, getVehicleSpec(model), map);
    if (result.collided) throw new Error(`${model} grounded at ${state.x.toFixed(2)},${state.z.toFixed(2)}`);
  }
  expect(goal).toBe(route.length);
}

describe("Mangrove Bay's Sawgrass Cut", () => {
  test("round-trips the Map Editor's local water finish without replacing Lowbank's existing marsh", () => {
    expect(checked.ok).toBe(true);
    expect(map.terrain.marshTint).toEqual([-92, 62, 38, 31]);
    expect(map.terrain.backwaterTint).toEqual([73, 93, 35, 33]);
    expect(validateIslandMap(map).map.terrain.backwaterTint).toEqual(map.terrain.backwaterTint);
    expect(validateIslandMap({ ...map, terrain: { ...map.terrain, backwaterTint: [73,93,0,33] } }).ok).toBe(false);
    expect(validateIslandMap({ ...map, terrain: { ...map.terrain, backwaterTint: undefined } }).ok).toBe(true);
  });

  test("both docks connect to dry banks; their berths don't block the pass", () => {
    expect(newPiers.map(p => p.name)).toEqual(["Egret Blind Landing", "Crooked Post Landing"]);
    const noNewPiers = { ...map, objects: map.objects.filter(o => !newPiers.some(p => p.id === o.id)) };
    for (const p of newPiers) {
      const s = Math.sin(p.rotY), c = Math.cos(p.rotY);
      expect(isOnPier(p.x, p.zCenter, 0, map)).toBe(true);
      expect(isOnLandOrBridge(p.x - s * p.length / 2, p.zCenter - c * p.length / 2, 0, noNewPiers)).toBe(true);
      expect(clearWater(p.x + s * (p.length / 2 + 2), p.zCenter + c * (p.length / 2 + 2), 3)).toBe(true);
    }
    expect(layout.initialParkedVehicles.some(v => v.modelId === "airboat" && v.x > 68 && v.x < 76 && v.z > 60 && v.z < 68)).toBe(true);
    expect(layout.initialParkedVehicles.some(v => v.modelId === "seaplane")).toBe(false);
  });

  test("Egret Blind Landing keeps its exact airboat available at a clear, reachable berth", () => {
    const pier = newPiers.find(p => p.id === "mb-sawgrass-egret-pier");
    const [berth] = map.objects.find(o => o.id === pier.id).parkingSpots;
    expect(berth.allowedModels).toEqual(["airboat"]);
    expect(berth.allowedCategories).toEqual([]);
    expect(berth.spawnChance).toBe(1);

    const atLanding = v => Math.hypot(v.x - pier.x, v.z - pier.zCenter) < 5;
    const [parked] = layout.initialParkedVehicles.filter(atLanding);
    for (const seed of [7, 42, 9183]) {
      const vehicles = buildIslandStaticLayout({ map, seed }).initialParkedVehicles.filter(atLanding);
      expect(vehicles).toHaveLength(1);
      const {colorHex: _paint, ...pose} = vehicles[0];
      const {colorHex: _originalPaint, ...expectedPose} = parked;
      expect(pose).toEqual(expectedPose);
    }
    expect(isPierParkingClear(parked, pierParkingSize(berth), map)).toBe(true);
    expect(Math.hypot(parked.x - pier.x, parked.z - pier.zCenter)).toBeLessThan(5.5);

    const boat = { ...parked, speed: 0 };
    const spec = getVehicleSpec(boat.modelId);
    for (let i = 0; i < 50; i++) {
      expect(stepVehicle(boat, { up: true }, 1 / 60, layout.colliders, spec, map).collided).toBeFalsy();
    }
    expect(Math.hypot(boat.x - parked.x, boat.z - parked.z)).toBeGreaterThan(4);
  });

  test("airboat and speedboat traverse the turns and both cuts with land, pier and prop clearance", () => {
    for (const [route, minimum] of [[egretCut, 3.3], [sawgrassCut, 3.5], [outerPass, 4.0]]) {
      sampleLegs(route, (x, z) => {
        if (!clearWater(x, z, minimum) || nearCollider(x, z, 2)) {
          throw new Error(`Unclear water at ${x.toFixed(2)},${z.toFixed(2)} (shore clearance ${clearance(x,z).toFixed(2)})`);
        }
      });
    }
    sailRoute("airboat", [...sawgrassCut, [105,99], [106,93], [106,87]]);
    sailRoute("speedboat", [...egretCut, [105,86], [106,93]]);
  });

  test("water plants stay in shallow pockets, outside the visible boat lanes and off the approach", () => {
    const mats = surfacePlants.filter(o => o.assetType === "marsh-water-pads");
    expect(mats.length).toBeGreaterThan(0);
    expect(mats.length).toBeLessThan(surfacePlants.length / 4);
    const cells = new Set();
    for (const plant of surfacePlants) {
      const [x, y, z] = plant.pos;
      const radius = plant.scale * (plant.assetType === "marsh-water-rushes" ? 1.64 : 1.31);
      expect(plant.category).toBe("prop");
      expect(y).toBe(0);
      expect(!isOnLandOrBridge(x,z,0,map) && clearance(x,z) < 2.1).toBe(true);
      expect(z + radius).toBeLessThan(122);
      expect(Math.hypot(x - 104, z - 101) - radius).toBeGreaterThan(5);
      for (const points of [egretCut, sawgrassCut, outerPass]) {
        if (routeDistance(x, z, points) - radius < 1.5) throw new Error(`Plants cover the boat line at ${x},${z}`);
      }
      cells.add(`${Math.floor(x / 12)}:${Math.floor(z / 12)}`);
    }
    expect(cells.size).toBeLessThanOrEqual(24);
    const noPlants = { ...map, objects: map.objects.filter(o => !surfacePlants.includes(o)) };
    const before = buildIslandStaticLayout({map: noPlants});
    expect(layout.colliders).toEqual(before.colliders);
    expect(layout.initialParkedVehicles).toEqual(before.initialParkedVehicles);
    expect(layout.buildingAnchors).toEqual(before.buildingAnchors);
  });

  test("keeps a 182 x 24 m seaplane rectangle clear and can take off and land eastbound or westbound", () => {
    for (let x = -22; x <= 160; x += 2) for (let z = 122; z <= 146; z += 2) {
      if (!clearWater(x, z, 2.5) || nearCollider(x, z, 2.5)) throw new Error(`Air lane obstructed at ${x},${z}`);
    }
    const spec = getVehicleSpec("seaplane");
    for (const direction of [1, -1]) {
      const state = { x: direction === 1 ? -22 : 160, z: 134, heading: direction * Math.PI / 2, speed: 0, altitude: 0 };
      const step = input => {
        const result = stepVehicle(state, input, 1 / 60, layout.colliders, spec, map);
        if (result.crashed || result.collided || state.x < -22.01 || state.x > 160.01) {
          throw new Error(`Plane did not stay clear: ${JSON.stringify({ state, result })}`);
        }
        return result;
      };
      for (let i = 0; i < 360 && state.flightPhase !== "cruise"; i++) step({ up: true });
      expect(state.flightPhase).toBe("cruise");
      expect(state.altitude).toBeCloseTo(10.5);
      expect(Math.abs(state.x - (direction === 1 ? -22 : 160))).toBeLessThan(82);
      let landed = false;
      for (let i = 0; i < 360 && !landed; i++) landed = step({ down: true }).landed;
      expect(landed).toBe(true);
      expect(state.flightPhase).toBe("water");
    }
  });

  test("reserves two dry cargo flats, a clear drop pass and an offshore boat pickup", () => {
    for (const [x, z] of [[70,72],[84.4,92.4]]) {
      expect(isOnLandOrBridge(x, z, 0, map)).toBe(true);
      expect(clearance(x, z)).toBeGreaterThan(2.8);
      expect(landHeight(x, z, map) - OCEAN_SURFACE_Y).toBeCloseTo(0.74);
      expect(nearCollider(x, z, 2)).toBe(false);
      expect(map.objects.some(o => o.id.startsWith("mb-sawgrass-") &&
        Math.hypot(o.pos[0] - x, o.pos[2] - z) < 2)).toBe(false);
    }
    expect(clearWater(104, 101, 5)).toBe(true);
    const flight = { x: 32, z: 92.4, heading: Math.PI / 2, speed: 28, flightPhase: "cruise", altitude: 10.5 };
    const spec = getVehicleSpec("seaplane");
    for (let i = 0; i < 240 && flight.x <= 120; i++) {
      const result = stepVehicle(flight, {}, 1 / 60, layout.colliders, spec, map);
      if (result.crashed || result.collided) throw new Error(`Drop pass obstructed at ${flight.x.toFixed(2)}`);
    }
    expect(flight.x).toBeGreaterThan(120);
    expect(flight.altitude).toBeCloseTo(10.5);
  });
});
