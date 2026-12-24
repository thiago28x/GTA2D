import { describe, expect, test } from "bun:test";
import rawMap from "../data/island-maps/vice-key-1.json" with { type: "json" };
import { normalizeIslandMap } from "./island-map-schema.js";
import { listProperties } from "./property-catalog.js";
import { GULFSTREAM_PARKING } from "./trailer-parking.js";
import {
  DEFAULT_CAR_PARKING_SIZE,
  isCarParkingObjective,
  nearestRoadHeading,
  resolveBuildingParkingBays,
  resolveBuildingParkingSpot,
  resolveDestinationParkingSpot,
} from "./building-parking.js";
import { FLORIDA_HOME_LAYOUTS, suburbanPartBoxes } from "./florida-suburban.js";
import { VehicleRegistry } from "./vehicle-registry.js";
import { PLAYER_MODE, VEHICLE_STATE } from "./protocol.js";
import { buildMissionRoadGraph, findMissionRoadRoute } from "../game3d/mission-road-route.js";

const map = normalizeIslandMap(rawMap, "vice-key-1");
const properties = listProperties(map);

describe("standardized building parking spot resolution", () => {
  test("resolves Gulfstream starter trailers to their exact GULFSTREAM_PARKING box", () => {
    const prop = properties.find((p) => p.placementId === "vk-lot-78");
    const entry = map.objects.find((o) => o.id === "vk-lot-78");
    const box = resolveBuildingParkingSpot(entry, { map, property: prop });
    expect(box).not.toBeNull();
    expect(box.source).toBe("trailer-pad");
    expect(box.x).toBeCloseTo(prop.garagePoint.spawnX, 3);
    expect(box.z).toBeCloseTo(prop.garagePoint.spawnZ, 3);
    expect(box.width).toBeCloseTo(GULFSTREAM_PARKING.width * entry.scale, 1);
    expect(box.length).toBeCloseTo(GULFSTREAM_PARKING.depth * entry.scale, 1);
    expect(box.heading).toBeCloseTo(prop.garagePoint.spawnHeading, 4);
  });

  test("resolves Florida suburban deed homes to their built driveway dimensions and exact bay count", () => {
    const twoBay = properties.find((p) => p.modelId === "buttonwood_bend");
    const twoBayEntry = map.objects.find((o) => o.id === twoBay.placementId);
    const box = resolveBuildingParkingSpot(twoBayEntry, { map, property: twoBay });
    expect(box).not.toBeNull();
    expect(box.source).toBe("property-driveway");
    expect(box.width).toBeGreaterThan(3);
    expect(box.length).toBeGreaterThan(3);

    const twoBays = resolveBuildingParkingBays(twoBayEntry, { map, property: twoBay });
    expect(twoBays).toHaveLength(2);
    expect(twoBays.map((b) => b.bayIndex)).toEqual([1, 2]);
    expect(Math.hypot(twoBays[0].x - twoBays[1].x, twoBays[0].z - twoBays[1].z)).toBeGreaterThan(2.0);

    const oneBay = properties.find((p) => p.modelId === "palm_bend_garage_house");
    const oneBayEntry = map.objects.find((o) => o.id === oneBay.placementId);
    expect(resolveBuildingParkingBays(oneBayEntry, { map, property: oneBay })).toHaveLength(1);
  });

  test("hollow garage collision leaves the interior open for a sedan while keeping perimeter walls solid", () => {
    const layout = FLORIDA_HOME_LAYOUTS.buttonwoodBend;
    const garage = layout.parts.find((p) => p.role === "garage");
    const boxes = suburbanPartBoxes(layout, 1);
    const hitsBox = (px, pz, b) => {
      const dx = px - b.x, dz = pz - b.z;
      const c = Math.cos(b.heading), s = Math.sin(b.heading);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      return Math.abs(lx) < b.halfW && Math.abs(lz) < b.halfD;
    };
    // Center of garage interior must be open (not blocked by a solid garage box).
    expect(boxes.some((b) => hitsBox(garage.x, garage.z, b))).toBe(false);
    // Back wall of garage must still be solid.
    const c = Math.cos(garage.heading || 0), s = Math.sin(garage.heading || 0);
    const backX = garage.x - (garage.d / 2 - 0.1) * s;
    const backZ = garage.z - (garage.d / 2 - 0.1) * c;
    expect(boxes.some((b) => hitsBox(backX, backZ, b))).toBe(true);
  });

  test("resolves explicit parkingSpots, driveway fallback, and default building stall without mutating entries", () => {
    const withSpot = {
      id: "shop-1",
      category: "building",
      assetType: "house:donut_shop",
      pos: [10, 0, 20],
      rotY: 0,
      scale: 1,
      parkingSpots: [{ id: "s1", offset: [2, 6], headingOffset: Math.PI / 2, allowedCategories: ["commercial"] }],
    };
    const spotBox = resolveBuildingParkingSpot(withSpot);
    expect(spotBox).toMatchObject({ x: 12, z: 26, source: "parking-spot" });
    expect(spotBox.heading).toBeCloseTo(Math.PI / 2, 4);

    const withDriveway = {
      id: "home-drive",
      category: "building",
      assetType: "house:bungalow",
      pos: [0, 0, 0],
      rotY: 0,
      scale: 1,
    };
    const driveBox = resolveBuildingParkingSpot(withDriveway, {
      ground: { driveways: [{ objectId: "home-drive", port: [0, 4], target: [0, 10], width: 3.2 }] },
    });
    expect(driveBox).toMatchObject({ x: 0, z: 7, width: 3.2, length: 6, heading: 0, source: "driveway" });

    const bare = {
      id: "bare-house",
      category: "building",
      assetType: "house:bungalow",
      pos: [5, 0, 5],
      rotY: 0,
      scale: 1,
    };
    const defBox = resolveBuildingParkingSpot(bare);
    expect(defBox).not.toBeNull();
    expect(defBox.source).toBe("building-default");
    expect(defBox.width).toBe(DEFAULT_CAR_PARKING_SIZE.width);
    expect(defBox.length).toBe(DEFAULT_CAR_PARKING_SIZE.length);
    expect(bare.parkingSpots).toBeUndefined();
  });

  test("resolves home waypoints to the parking spot and aligns road-stall fallbacks to street heading", () => {
    const prop = properties.find((p) => p.placementId === "vk-lot-78");
    const box = resolveDestinationParkingSpot(
      { x: prop.x, z: prop.z, propertyId: prop.id, name: prop.name },
      { map, properties },
    );
    expect(box).not.toBeNull();
    expect(box.x).toBeCloseTo(prop.garagePoint.spawnX, 3);
    expect(box.z).toBeCloseTo(prop.garagePoint.spawnZ, 3);

    const roads = [{ width: 6, samples: [[0, 0], [30, 0]] }];
    expect(nearestRoadHeading(15, 3, roads)).toBeCloseTo(Math.PI / 2, 4);
    const streetBox = resolveDestinationParkingSpot(
      { x: 15, z: 3 },
      { sampledRoads: roads, fallbackToRoadStall: true },
    );
    expect(streetBox).toMatchObject({
      x: 15,
      z: 3,
      width: DEFAULT_CAR_PARKING_SIZE.width,
      length: DEFAULT_CAR_PARKING_SIZE.length,
      source: "road-stall",
    });
    expect(streetBox.heading).toBeCloseTo(Math.PI / 2, 4);
  });

  test("connectDestination routes off the road centerline all the way into the parking spot", () => {
    const roads = [{ width: 6, samples: [[0, 0], [30, 0]] }];
    const graph = buildMissionRoadGraph(roads);
    const parkingSpot = { x: 18, z: 5, radius: 3 };
    const route = findMissionRoadRoute(graph, { x: 2, z: 0 }, parkingSpot, { connectDestination: true });
    expect(route.at(-1)).toEqual([18, 5]);
  });

  test("identifies all car-required and parking objectives accurately", () => {
    expect(isCarParkingObjective({ mode: "vehicle", role: "dropoff" })).toBe(true);
    expect(isCarParkingObjective({ vehicleModel: "yellowTaxiCab" })).toBe(true);
    expect(isCarParkingObjective({ vehicleKind: "roadCar" })).toBe(true);
    expect(isCarParkingObjective({ parkingBox: { width: 3, length: 5 } })).toBe(true);
    expect(isCarParkingObjective({ isCarTarget: true })).toBe(true);
    expect(isCarParkingObjective({ kind: "talk", mode: "vehicle" })).toBe(false);
    expect(isCarParkingObjective({ kind: "take_car", vehicleModel: "cargoVan" })).toBe(false);
    expect(isCarParkingObjective({ x: 10, z: 20, radius: 5, role: "dropoff" })).toBe(false);
  });

  test("vehicles parked inside a home garage or parking pad are sacred and never wiped or recycled by world GC", () => {
    const registry = new VehicleRegistry({ map, trafficCount: 4, seed: 42 });
    const home = properties.find((p) => p.modelId === "cypress_screen_court");
    const entry = map.objects.find((o) => o.id === home.placementId);
    const [bay1, bay2] = resolveBuildingParkingBays(entry, { map, property: home });

    expect(registry.isInProtectedGarageZone(bay1.x, bay1.z)).toBe(true);
    expect(registry.isInProtectedGarageZone(bay2.x, bay2.z)).toBe(true);

    // Take an ambient traffic car, drive it into Bay 1, and exit.
    const car = registry.spawnVehicle({
      modelId: "tanCompactSedan",
      colorHex: "#c44536",
      x: bay1.x,
      z: bay1.z,
      heading: bay1.heading,
      state: VEHICLE_STATE.TRAFFIC,
      trafficData: { id: "t-1", carId: "tanCompactSedan", x: bay1.x, z: bay1.z, heading: bay1.heading, speed: 5, cruiseSpeed: 10 },
    });
    const player = {
      id: "p1", netId: 1, mode: PLAYER_MODE.ON_FOOT, vehicleId: null,
      x: bay1.x, z: bay1.z, heading: 0, vx: 0, vz: 0, speed: 0,
    };
    expect(registry.enterVehicle(car.netId, player, 1).ok).toBe(true);
    expect(registry.exitVehicle(player, 2).ok).toBe(true);

    expect(car.garageProtected).toBe(true);
    expect(car.abandoned).toBe(false);
    expect(car.originalTraffic).toBeNull();
    expect(car.parkingSpot).toBeNull();

    // Move player far outside INTEREST_RADIUS and advance 60 seconds of world simulation.
    const playersMap = new Map([["p1", { ...player, x: bay1.x + 500, z: bay1.z + 500 }]]);
    for (let i = 0; i < 120; i++) registry.step(0.5, 10 + i, playersMap);

    // Car must still exist at the exact bay coordinates, never recycled into traffic or removed.
    const after = registry.get(car.netId);
    expect(after).toBeTruthy();
    expect(after.state).toBe(VEHICLE_STATE.PARKED);
    expect(after.x).toBeCloseTo(bay1.x, 3);
    expect(after.z).toBeCloseTo(bay1.z, 3);
    expect(after.garageProtected).toBe(true);
  });
});
