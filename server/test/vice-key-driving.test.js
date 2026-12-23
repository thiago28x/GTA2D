import { expect, test } from "bun:test";
import { loadRegionMap } from "../world/map-loader.js";
import { resolveMapGround } from "../../shared/ground-resolver.js";
import { PRESETS } from "../../buildings3d/recipes.js";
import { buildIslandStaticLayout, buildingDrivingFootprint, getApproxBuildingSize, getBuildingColliderExtents } from "../../shared/island-layout.js";
import { getRoadLayout, roadFurnitureColliders } from "../../shared/road-furniture.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { canMoveTo, DEFAULT_VEHICLE_SPEC, stepVehicle } from "../../shared/vehicle-physics.js";
import { sampleRoadCurve } from "../../shared/road-network.js";

test("Windlass grocery keeps its real walls without blocking Cicada Walk", () => {
  const map = loadRegionMap("vice-key-1");
  const market = map.objects.find(({ id }) => id === "vk-lot-280");
  const staticLayout = buildIslandStaticLayout({ map });
  const colliders = staticLayout.colliders.concat(roadFurnitureColliders(map));
  const collider = colliders.find((c) => c.x === market.pos[0] && c.z === market.pos[2]);
  expect(collider.drivingFootprint).toEqual(collider.body);
  const oldShape = { ...collider, drivingFootprint: undefined };
  const spec = { ...DEFAULT_VEHICLE_SPEC, ...getVehicleSpec("elCamino"), maxSpeed: 5 };
  const road = getRoadLayout(map).sampledRoads.find(({ id }) => id === "blue-south-er").road;
  const route = sampleRoadCurve(road.points, road.smooth, 0.65).filter(([x,z]) => Math.hypot(x-market.pos[0],z-market.pos[2])<17);
  const phantom = route.filter(([x, z]) => !canMoveTo(x, z, [oldShape], spec.radius, 0.1, map));
  expect(phantom.length).toBeGreaterThan(8);
  expect(route.every(([x, z]) => canMoveTo(x, z, colliders, spec.radius, 0.1, map))).toBe(true);
  const bodyX = collider.x + Math.sin(collider.rotY) * collider.body.offsetZ;
  const bodyZ = collider.z + Math.cos(collider.rotY) * collider.body.offsetZ;
  expect(canMoveTo(bodyX, bodyZ, colliders, spec.radius, 0.1, map)).toBe(false);

  for (const points of [route, [...route].reverse()]) {
    const [[x, z], [nextX, nextZ]] = points;
    const car = { x, z, heading: Math.atan2(nextX - x, nextZ - z), speed: 0 };
    let next = 1;
    for (let tick = 0; tick < 390 && next < points.length; tick++) {
      const [tx, tz] = points[next];
      const a = Math.atan2(tx - car.x, tz - car.z) - car.heading;
      const turn = Math.atan2(Math.sin(a), Math.cos(a));
      const step = stepVehicle(car, { up: car.speed < 3.4, left: turn > 0.04, right: turn < -0.04 }, 0.03, colliders, spec, map);
      expect(step.collided).toBe(false);
      if (Math.hypot(tx - car.x, tz - car.z) < 0.58) next++;
    }
    expect(next).toBe(points.length);
  }
});

const localPoint = (a, x, z) => [
  a.x + x * Math.cos(a.rotY) + z * Math.sin(a.rotY),
  a.z - x * Math.sin(a.rotY) + z * Math.cos(a.rotY),
];
function sampleSegment(from, to, step = 0.2) {
  const n = Math.max(1, Math.ceil(Math.hypot(from[0] - to[0], from[1] - to[1]) / step));
  return Array.from({ length: n + 1 }, (_, i) =>
    from.map((v, axis) => v + (to[axis] - v) * i / n));
}

test("Salty Parrot's real driveway, approach and every stall are clear, but its deck is solid", () => {
  const map = loadRegionMap("vice-key-1");
  const { buildingAnchors, colliders: buildings } = buildIslandStaticLayout({ map });
  const a = buildingAnchors.find(({ presetKey }) => presetKey === "tikiBar");
  expect(a).toBeDefined();
  const collider = buildings.find(({ x, z }) => x === a.x && z === a.z);
  const all = buildings.concat(roadFurnitureColliders(map));
  const driveway = resolveMapGround(map).getOwner(a.id).driveway;
  const { lotDepth, stalls } = PRESETS.tikiBar.bar;
  const paths = [
    sampleSegment(driveway.target, driveway.port),
    ...Array.from({ length: stalls }, (_, i) =>
      sampleSegment(driveway.port, localPoint(a, (i - (stalls - 1) / 2) * 2.6 * a.scale, (lotDepth / 2 - 2.4) * a.scale))),
  ];
  const radius = getVehicleSpec("elCamino").radius;
  expect(paths.flat().every(([x, z]) => canMoveTo(x, z, all, radius, 0.1, map))).toBeTrue();
  const [x, z] = localPoint(a, 0, (collider.body.offsetZ + collider.body.halfD + 0.35));
  expect(canMoveTo(x, z, [collider], radius, 0, map, { allowWater: true })).toBeFalse();
});

test("Shop bodies and bar wings stay solid without absorbing their parking pads at any rotation", () => {
  for (const key of ["tikiBar", "neonBar", "fishBar", "ammuNation", "donutShop", "groceryStore", "diner", "surfShop", "barberShop"]) {
    const recipe = PRESETS[key];
    const cfg = recipe[recipe.archetype === "commercialHall" ? "commercial" : ({
      tikiBar: "bar", neonBar: "bar", fishBar: "bar", ammuNation: "ammu", donutShop: "donut",
    })[recipe.archetype]];
    const size = getApproxBuildingSize(recipe);
    const parking = cfg.parking;
    const rowZ = parking ? cfg.depth / 2 - parking.depth / 2 + 3.35 : cfg.lotDepth / 2 - 2.4;
    const rotY = 0.67;
    const collider = {
      x: 20, z: -10, rotY, ...getBuildingColliderExtents(size, rotY),
      drivingFootprint: buildingDrivingFootprint({ regionId: "mangrove-bay-2" }, "new-shop", size),
    };
    const clear = (x, z) => canMoveTo(...localPoint(collider, x, z), [collider], 1.44, 0, null, { allowWater: true });
    expect(clear(0, rowZ)).toBeTrue();
    expect(clear(0, size.body.offsetZ)).toBeFalse();
    for (const wing of collider.drivingFootprint.wings ?? []) {
      expect(clear(wing.offsetX, wing.offsetZ)).toBeFalse();
    }
  }
});

test("hotel ground pads are drivable — only the building body collides", () => {
  const hotels = Object.entries(PRESETS).filter(([, r]) => r.category === "hotels");
  expect(hotels.length).toBeGreaterThanOrEqual(10);
  for (const [id, recipe] of hotels) {
    const size = getApproxBuildingSize(recipe, 1);
    const footprint = buildingDrivingFootprint({ regionId: "any" }, id, size);
    // Either a body-sized driving footprint or solid body parts; never the
    // whole decorative pad/lot rectangle.
    if (size.bodyParts) continue;
    expect(footprint, id).toBeTruthy();
    expect(footprint.halfW, id).toBeLessThan(size.radiusX);
    expect(footprint.halfD, id).toBeLessThan(size.radiusZ);
    expect(footprint.halfW, id).toBeCloseTo(size.body.halfW, 5);
  }
});
