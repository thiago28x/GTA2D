import { describe, expect, test } from "bun:test";
import rawMap from "../data/island-maps/vice-key-1.json" with { type: "json" };
import { normalizeIslandMap } from "./island-map-schema.js";
import { listProperties } from "./property-catalog.js";
import { TRAILER_BAY_WIDTH, TRAILER_BAY_LENGTH } from "./trailer-parking.js";
import {
  DEFAULT_CAR_PARKING_SIZE,
  alignVehicleInGarageBay,
  doesVehicleCrossGarageBay,
  findFreeGarageBay,
  isCarParkingObjective,
  nearestRoadHeading,
  resolveBuildingParkingBays,
  resolveBuildingParkingSpot,
  resolveDestinationParkingSpot,
  resolveGarageRoadExitPose,
} from "./building-parking.js";
import { isOnLandOrBridge } from "./island-math.js";
import { FLORIDA_HOME_LAYOUTS, suburbanPartBoxes } from "./florida-suburban.js";
import { VehicleRegistry } from "./vehicle-registry.js";
import { PLAYER_MODE, VEHICLE_STATE } from "./protocol.js";
import { HOME_INTERIOR_PLANS } from "./home-interior-plans.js";
import { buildIslandStaticLayout } from "./island-layout.js";
import { GameRoom } from "./room.js";
import { buildMissionRoadGraph, findMissionRoadRoute } from "../game3d/mission-road-route.js";

const map = normalizeIslandMap(rawMap, "vice-key-1");
const properties = listProperties(map);

describe("standardized building parking spot resolution", () => {
  test("resolves Gulfstream starter trailers to their exact full-size parking box", () => {
    const prop = properties.find((p) => p.placementId === "vk-lot-78");
    const entry = map.objects.find((o) => o.id === "vk-lot-78");
    const box = resolveBuildingParkingSpot(entry, { map, property: prop });
    expect(box).not.toBeNull();
    expect(box.source).toBe("trailer-pad");
    expect(box.x).toBeCloseTo(prop.garagePoint.spawnX, 3);
    expect(box.z).toBeCloseTo(prop.garagePoint.spawnZ, 3);
    expect(box.width).toBeCloseTo(TRAILER_BAY_WIDTH, 1);
    expect(box.length).toBeCloseTo(TRAILER_BAY_LENGTH, 1);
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

    const shopMap = {
      objects: [
        { id: "shop-bare", category: "building", assetType: "house:bungalow", pos: [15, 0, 10], rotY: 0, scale: 1 },
        {
          id: "shop-preset",
          category: "building",
          assetType: "house:bungalow",
          pos: [45, 0, 10],
          rotY: 0,
          scale: 1,
          parkingSpots: [{ id: "bay-1", offset: [0, 5], headingOffset: 0, kind: "car" }],
        },
      ],
    };
    expect(resolveDestinationParkingSpot(
      { x: 15, z: 10, buildingId: "shop-bare" },
      { map: shopMap, sampledRoads: roads, includeDefault: false, fallbackToRoadStall: false },
    )).toBeNull();
    expect(resolveDestinationParkingSpot(
      { x: 45, z: 10, buildingId: "shop-preset" },
      { map: shopMap, sampledRoads: roads, includeDefault: false, fallbackToRoadStall: false },
    )).toMatchObject({ x: 45, z: 15, source: "parking-spot" });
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

  test("Palm Bend clips main house colliders around its angled garage so the full bay stays open", () => {
    const layout = FLORIDA_HOME_LAYOUTS.palmBend;
    const garage = layout.parts.find((p) => p.role === "garage");
    const boxes = suburbanPartBoxes(layout, 1);
    const hitsBox = (px, pz, b) => {
      const dx = px - b.x, dz = pz - b.z;
      const c = Math.cos(b.heading), s = Math.sin(b.heading);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      return Math.abs(lx) < b.halfW && Math.abs(lz) < b.halfD;
    };
    const cg = Math.cos(garage.heading), sg = Math.sin(garage.heading);
    for (let lx = -garage.w / 2 + 0.35; lx <= garage.w / 2 - 0.35; lx += 0.25) {
      for (let lz = -garage.d / 2 + 0.35; lz <= garage.d / 2 - 0.1; lz += 0.25) {
        const wx = garage.x + lx * cg + lz * sg;
        const wz = garage.z - lx * sg + lz * cg;
        expect(boxes.some((b) => hitsBox(wx, wz, b))).toBe(false);
      }
    }
    // Exterior walls of main and garage back wall remain solid.
    expect(boxes.some((b) => hitsBox(layout.entry[0], layout.entry[1] - 0.2, b))).toBe(true);
    expect(boxes.some((b) => hitsBox(garage.x - (garage.d / 2 - 0.1) * sg, garage.z - (garage.d / 2 - 0.1) * cg, b))).toBe(true);
  });

  test("all suburban home interiors expose garageSpawn and garageMats matching garageBays", () => {
    const garageHomes = Object.entries(HOME_INTERIOR_PLANS).filter(([, plan]) => plan.garageBays > 0);
    expect(garageHomes.length).toBe(9);
    for (const [, plan] of garageHomes) {
      expect(plan.garageMats?.length).toBe(plan.garageBays);
      expect(plan.garageSpawn).toBeDefined();
      expect(Number.isFinite(plan.garageSpawn.x)).toBe(true);
      expect(Number.isFinite(plan.garageSpawn.z)).toBe(true);
    }
  });

  test("bumper-crossing triggers at garage doorway, crooked cars auto-align inside bay, and road exits are clear for all homes", () => {
    const garageHomes = properties.filter((p) => HOME_INTERIOR_PLANS[p.modelId]?.garageBays > 0);
    expect(garageHomes.length).toBeGreaterThan(0);

    for (const home of garageHomes) {
      const entry = map.objects.find((o) => o.id === home.placementId);
      const bays = resolveBuildingParkingBays(entry, { map, property: home });
      const bay = bays[0];
      const h = bay.heading;

      // Car approaching nose-in: center is still outside the bay on the driveway,
      // but front bumper has just crossed the garage door threshold.
      const halfL = 2.26;
      const doorwayDist = bay.length * 0.5 + 0.1;
      const bumperApproach = {
        x: bay.x + Math.sin(h) * (doorwayDist + halfL - 0.15),
        z: bay.z + Math.cos(h) * (doorwayDist + halfL - 0.15),
        heading: h + Math.PI + 0.25, // crooked approach
        spec: { width: 1.85, length: halfL * 2 },
      };
      expect(doesVehicleCrossGarageBay(bay, bumperApproach)).toBe(true);

      // Farther back on the driveway/road should NOT trigger.
      const farAway = {
        ...bumperApproach,
        x: bay.x + Math.sin(h) * (doorwayDist + halfL + 2.5),
        z: bay.z + Math.cos(h) * (doorwayDist + halfL + 2.5),
      };
      expect(doesVehicleCrossGarageBay(bay, farAway)).toBe(false);

      // Crooked nose-in car snaps straight nose-in and tucked inside bay.
      const tidiedNoseIn = alignVehicleInGarageBay(bay, h + Math.PI + 0.35);
      expect(Math.cos(tidiedNoseIn.heading - (h + Math.PI))).toBeCloseTo(1, 5);
      // Backed-in car snaps straight nose-out.
      const tidiedBackedIn = alignVehicleInGarageBay(bay, h - 0.3);
      expect(Math.cos(tidiedBackedIn.heading - h)).toBeCloseTo(1, 5);

      // Road exit pose is on dry land/road and clear of the garage bay.
      const roadPose = resolveGarageRoadExitPose(map, home, entry);
      expect(isOnLandOrBridge(roadPose.x, roadPose.z, 0.5, map)).toBe(true);
      expect(Math.hypot(roadPose.x - bay.x, roadPose.z - bay.z)).toBeGreaterThan(4);
      expect(Math.hypot(roadPose.x - bay.x, roadPose.z - bay.z)).toBeLessThan(35);
    }

    // 2-bay free-bay selection & garage-full check
    const twoBayHome = garageHomes.find((p) => HOME_INTERIOR_PLANS[p.modelId]?.garageBays === 2);
    const twoBayEntry = map.objects.find((o) => o.id === twoBayHome.placementId);
    const [b1, b2] = resolveBuildingParkingBays(twoBayEntry, { map, property: twoBayHome });
    const parked1 = { netId: 10, x: b1.x, z: b1.z, state: VEHICLE_STATE.PARKED };
    const parked2 = { netId: 11, x: b2.x, z: b2.z, state: VEHICLE_STATE.PARKED };
    expect(findFreeGarageBay([b1, b2], [parked1], { excludeNetId: 99, preferredBayIndex: 1 })?.bayIndex).toBe(2);
    expect(findFreeGarageBay([b1, b2], [parked1, parked2], { excludeNetId: 99 })).toBeNull();
  });

  test("GameRoom tidies crooked garage cars on enter, rejects full garages, and spawns on road on car exit", async () => {
    const store = {
      loadOrCreatePlayer: async (id) => ({ id, money: 0, stats: {} }),
      savePlayerCheckpoint: async () => {},
      savePlayerCheckpointsBatch: async () => {},
    };
    const { buildingAnchors } = buildIslandStaticLayout({ map });
    const room = new GameRoom({ map, buildingAnchors, trafficCount: 0, npcCount: 0, store });
    const home = properties.find((p) => HOME_INTERIOR_PLANS[p.modelId]?.garageBays === 1);
    expect(home).toBeDefined();
    const entry = map.objects.find((o) => o.id === home.placementId);
    const [bay1] = resolveBuildingParkingBays(entry, { map, property: home });
    const sent = [];
    const added = await room.addPlayer({
      id: "p-garage",
      username: "tuffy",
      sendFn: (raw) => sent.push(JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw))),
    });
    expect(added.ok).toBe(true);
    const player = added.player;

    // Pull up crooked right at the garage threshold with nonzero speed.
    const car = room.vehicles.spawnVehicle({
      modelId: "tanCompactSedan",
      colorHex: "#209088",
      x: bay1.x + Math.sin(bay1.heading) * 2.1,
      z: bay1.z + Math.cos(bay1.heading) * 2.1,
      heading: bay1.heading + Math.PI + 0.4,
      speed: 4.5,
      tick: 1,
    });
    player.x = car.x;
    player.z = car.z;
    expect(room.handleVehicleEnter(player.id, car.netId).ok).toBe(true);
    expect(player.vehicleId).toBe(car.netId);

    const enterRes = room.handleInteriorEnter(player.id, home.doorId, { viaGarage: true, bayIndex: 1 });
    expect(enterRes.ok).toBe(true);
    expect(player.vehicleId).toBeNull();
    expect(player.mode).toBe(PLAYER_MODE.ON_FOOT);
    expect(player.interior?.enteredViaGarage).toBe(true);
    const expectedSpawn = HOME_INTERIOR_PLANS[home.modelId].garageSpawn;
    expect(player.interior.position.x).toBeCloseTo(expectedSpawn.x, 3);
    expect(player.interior.position.z).toBeCloseTo(expectedSpawn.z, 3);

    // Car must be auto-organized dead-straight and stopped inside the bay.
    const expectedCar = alignVehicleInGarageBay(bay1, bay1.heading + Math.PI + 0.4);
    expect(car.x).toBeCloseTo(expectedCar.x, 2);
    expect(car.z).toBeCloseTo(expectedCar.z, 2);
    expect(Math.cos(car.heading - expectedCar.heading)).toBeCloseTo(1, 4);
    expect(car.speed).toBe(0);
    expect(car.state).toBe(VEHICLE_STATE.PARKED);
    expect(car.garageProtected).toBe(true);
    expect(sent.at(-1)?.viaGarage).toBe(true);
    expect(sent.at(-1)?.tidiedVehicle?.netId).toBe(car.netId);

    // Exiting via the parked car must place player + car out on the road ready to drive.
    const exitRes = room.handleInteriorExit(player.id, player.interior.visitId, { vehicleId: car.netId });
    expect(exitRes.ok).toBe(true);
    expect(exitRes.enteredVehicleId).toBe(car.netId);
    expect(exitRes.vehiclePose).toBeDefined();
    expect(player.interior).toBeNull();
    expect(player.mode).toBe(PLAYER_MODE.IN_VEHICLE);
    expect(player.vehicleId).toBe(car.netId);
    expect(car.garageProtected).toBe(false);
    expect(Math.hypot(car.x - bay1.x, car.z - bay1.z)).toBeGreaterThan(4);
    expect(isOnLandOrBridge(car.x, car.z, 0.5, map)).toBe(true);
    expect(sent.at(-1)?.inside).toBe(false);
    expect(sent.at(-1)?.enteredVehicleId).toBe(car.netId);
    expect(sent.at(-1)?.vehiclePose?.x).toBeCloseTo(car.x, 1);

    // If a 1-bay garage is already occupied by another car, entering with a second car is rejected as GARAGE_FULL.
    room.vehicles.spawnVehicle({
      modelId: "tanCompactSedan",
      colorHex: "#aa3344",
      x: bay1.x,
      z: bay1.z,
      heading: bay1.heading + Math.PI,
      tick: 2,
    });
    car.x = bay1.x + Math.sin(bay1.heading) * 2.5;
    car.z = bay1.z + Math.cos(bay1.heading) * 2.5;
    player.x = car.x;
    player.z = car.z;
    const fullRes = room.handleInteriorEnter(player.id, home.doorId, { viaGarage: true, bayIndex: 1 });
    expect(fullRes.ok).toBe(false);
    expect(fullRes.code).toBe("GARAGE_FULL");
    expect(player.vehicleId).toBe(car.netId);
    expect(player.interior).toBeNull();
    room.stop();
  });
});
