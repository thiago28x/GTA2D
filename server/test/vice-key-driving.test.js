import { expect, test } from "bun:test";
import { loadRegionMap } from "../world/map-loader.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { getRoadLayout, roadFurnitureColliders } from "../../shared/road-furniture.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { canMoveTo, DEFAULT_VEHICLE_SPEC, stepVehicle } from "../../shared/vehicle-physics.js";
import { sampleRoadCurve } from "../../shared/road-network.js";

test("Citrus Market keeps its real walls without blocking Garden Terrace", () => {
  const map = loadRegionMap("vice-key-1");
  const market = map.objects.find(({ id }) => id === "citrus-grocery");
  const staticLayout = buildIslandStaticLayout({ map });
  const colliders = staticLayout.colliders.concat(roadFurnitureColliders(map));
  const collider = colliders.find((c) => c.x === market.pos[0] && c.z === market.pos[2]);
  expect(collider.drivingFootprint).toEqual(collider.body);
  const oldShape = { ...collider, drivingFootprint: undefined };
  const spec = { ...DEFAULT_VEHICLE_SPEC, ...getVehicleSpec("elCamino"), maxSpeed: 5 };
  const road = getRoadLayout(map).sampledRoads.find(({ id }) => id === "blue-mid-terrace").road;
  const route = sampleRoadCurve(road.points, road.smooth, 0.65).filter(([x]) => x > -21 && x < -2);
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
