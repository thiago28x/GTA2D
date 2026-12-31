import { createRoomTaxiDepot } from "../../shared/room-taxi-depot.js";
import { canMoveTo } from "../../shared/vehicle-physics.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import {
  GENERIC_PARKING_SPAWN_CHANCE,
  PIER_BOAT_SPAWN_CHANCE,
  PIER_PARKING_PRESETS,
  SPECIAL_PARKING_SPAWN_CHANCE,
  getAllowedVehicleIdsForSpot,
  getDefaultParkingSpotsForAssetType,
  getEffectiveParkingSpots,
  localOffsetToWorldSpot,
  normalizeParkingSpots,
  pickVehicleForParkingSpot,
} from "../../shared/parking-spots.js";
import { normalizeIslandMap, validateIslandMap } from "../../shared/island-map-schema.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { taxiDepotLocation } from "../../shared/vice-key-locations.js";
import { VehicleRegistry } from "../../shared/vehicle-registry.js";
import { VEHICLE_STATE } from "../../shared/protocol.js";

function seededRng(seed = 1234) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe("Parking spots system", () => {
  test("categories resolve exact expected vehicles", () => {
    expect(new Set(getAllowedVehicleIdsForSpot({ allowedCategories: ["police"], allowedModels: [] })))
      .toEqual(new Set(["policeCruiser", "policeSUV", "swatVan"]));
    expect(getAllowedVehicleIdsForSpot({ allowedCategories: ["medical"], allowedModels: [] }))
      .toEqual(["ambulance"]);
    expect(getAllowedVehicleIdsForSpot({ allowedCategories: ["fire"], allowedModels: [] }))
      .toEqual(["fireTruck"]);
    expect(getAllowedVehicleIdsForSpot({ allowedCategories: ["taxi"], allowedModels: [] }))
      .toEqual(["yellowTaxiCab"]);
    expect(getAllowedVehicleIdsForSpot({ allowedCategories: [], allowedModels: ["iceCreamTruck"] }))
      .toEqual(["iceCreamTruck"]);
    // Union of category + explicit model deduplicates cleanly
    expect(new Set(getAllowedVehicleIdsForSpot({ allowedCategories: ["taxi"], allowedModels: ["yellowTaxiCab", "iceCreamTruck"] })))
      .toEqual(new Set(["yellowTaxiCab", "iceCreamTruck"]));
  });

  test("special building recipe defaults match 1-bay / 80% utility rules (6 marked stalls for taxi depot)", () => {
    for (const key of ["policeStation", "hospital", "fireStation", "cherry_poppers", "impoundYard"]) {
      const defaults = getDefaultParkingSpotsForAssetType(`house:${key}`);
      expect(defaults).toBeArrayOfSize(1);
      expect(defaults[0].spawnChance).toBe(SPECIAL_PARKING_SPAWN_CHANCE);
    }
    const taxi = getDefaultParkingSpotsForAssetType("house:taxiDepot");
    expect(taxi).toBeArrayOfSize(6);
    for (const s of taxi) {
      expect(s.allowedCategories).toEqual(["taxi"]);
      expect(s.spawnChance).toBe(SPECIAL_PARKING_SPAWN_CHANCE);
    }
    expect(GENERIC_PARKING_SPAWN_CHANCE).toBe(0.35);
    expect(PIER_BOAT_SPAWN_CHANCE).toBe(0.9);
    expect(PIER_PARKING_PRESETS.find(p => p.id === "pierBoat").spawnChance).toBe(0.9);
  });

  test("schema preserves omitted (null/inherit), explicit empty array (cleared), and custom spots", () => {
    const base = {
      regionId: "vice-key-1",
      objects: [
        { id: "b-inherit", source: "added", assetType: "house:policeStation", pos: [0, 0, 0], rotY: 0, scale: 1 },
        { id: "b-cleared", source: "added", assetType: "house:policeStation", pos: [20, 0, 0], rotY: 0, scale: 1, parkingSpots: [] },
        {
          id: "b-custom", source: "added", assetType: "house:cherry_poppers", pos: [40, 0, 0], rotY: 0, scale: 1,
          parkingSpots: [{ id: "my-bay", offset: [1, 4], headingOffset: 0, allowedCategories: [], allowedModels: ["iceCreamTruck"], spawnChance: 0.8, respawnDelay: 60 }],
        },
      ],
    };
    const check = validateIslandMap(base, "vice-key-1");
    expect(check.ok).toBe(true);
    const norm = normalizeIslandMap(base, "vice-key-1");
    const [bInherit, bCleared, bCustom] = norm.objects;
    expect(bInherit.parkingSpots).toBeUndefined();
    expect(getEffectiveParkingSpots(bInherit)).toHaveLength(1);
    expect(bCleared.parkingSpots).toEqual([]);
    expect(getEffectiveParkingSpots(bCleared)).toEqual([]);
    expect(bCustom.parkingSpots).toHaveLength(1);
    expect(bCustom.parkingSpots[0].allowedModels).toEqual(["iceCreamTruck"]);
    expect(normalizeParkingSpots(undefined)).toBeNull();
  });

  test("special building spots ignore district zoning and spawn at ~80% chance", () => {
    const map = {
      regionId: "vice-key-1",
      terrain: { authoredOnly: true, noParkedVehicles: true, polygon: [[-100, -100], [100, -100], [100, 100], [-100, 100]] },
      roads: { paths: [] },
      zones: { cellSize: 8, cells: { "0,0": "farm" }, protected: {} },
      objects: [
        { id: "pd-1", source: "added", assetType: "house:policeStation", pos: [0, 0, 0], rotY: 0, scale: 1 },
        { id: "cp-1", source: "added", assetType: "house:cherry_poppers", pos: [35, 0, 0], rotY: 0, scale: 1 },
        { id: "tx-1", source: "added", assetType: "house:taxiDepot", pos: [-30, 0, 0], rotY: 0, scale: 1 },
      ],
    };
    const counts = { police: 0, iceCream: 0, taxi: 0 };
    const seenPolice = new Set();
    for (let i = 1; i <= 100; i++) {
      const { initialParkedVehicles } = buildIslandStaticLayout({ seed: i * 977, map });
      for (const v of initialParkedVehicles) {
        if (["policeCruiser", "policeSUV", "swatVan"].includes(v.modelId)) {
          counts.police++;
          seenPolice.add(v.modelId);
        } else if (v.modelId === "iceCreamTruck") {
          counts.iceCream++;
        } else if (v.modelId === "yellowTaxiCab") {
          counts.taxi++;
        }
      }
    }
    expect(counts.police).toBeGreaterThan(60);
    expect(counts.police).toBeLessThan(98);
    expect(seenPolice.size).toBeGreaterThanOrEqual(2);
    expect(counts.iceCream).toBeGreaterThan(60);
    expect(counts.iceCream).toBeLessThan(98);
    expect(counts.taxi).toBeGreaterThan(420); // 6 stalls * 100 * 0.8 = 480
    expect(counts.taxi).toBeLessThan(540);
  });

  test("explicitly cleared parkingSpots: [] suppresses spawning for that instance", () => {
    const map = {
      regionId: "vice-key-1",
      terrain: { authoredOnly: true, noParkedVehicles: true, polygon: [[-100, -100], [100, -100], [100, 100], [-100, 100]] },
      roads: { paths: [] },
      objects: [
        { id: "pd-empty", source: "added", assetType: "house:policeStation", pos: [0, 0, 0], rotY: 0, scale: 1, parkingSpots: [] },
      ],
    };
    for (let i = 1; i <= 20; i++) {
      const { initialParkedVehicles } = buildIslandStaticLayout({ seed: i * 313, map });
      expect(initialParkedVehicles).toHaveLength(0);
    }
  });

  test("taxi depot always spawns at least 1 taxi when any taxi spot has spawnChance > 0", () => {
    const map = {
      regionId: "vice-key-1",
      terrain: { authoredOnly: true, noParkedVehicles: true, polygon: [[-100, -100], [100, -100], [100, 100], [-100, 100]] },
      roads: { paths: [] },
      objects: [
        {
          id: "tx-low",
          source: "added",
          assetType: "house:taxiDepot",
          pos: [0, 0, 0],
          rotY: 0,
          scale: 1,
          parkingSpots: [
            { id: "s1", offset: [-5.45, 0], headingOffset: Math.PI / 2, allowedCategories: ["taxi"], allowedModels: [], spawnChance: 0.01, respawnDelay: 60 },
            { id: "s2", offset: [5.45, 0], headingOffset: -Math.PI / 2, allowedCategories: ["taxi"], allowedModels: [], spawnChance: 0.05, respawnDelay: 60 },
          ],
        },
      ],
    };
    for (let i = 1; i <= 50; i++) {
      const { initialParkedVehicles } = buildIslandStaticLayout({ seed: i * 977, map });
      const taxis = initialParkedVehicles.filter((v) => v.modelId === "yellowTaxiCab");
      expect(taxis.length).toBeGreaterThanOrEqual(1);
    }
  });

  test("story and public depots both honor guaranteed custom spawns", () => {
    const spot = { id: "active", offset: [0, -2.05], headingOffset: 0, allowedCategories: ["taxi"],
      allowedModels: [], spawnChance: 1, respawnDelay: 60 };
    const at = (id, x) => ({ id, source: "added", assetType: "house:taxiDepot", pos: [x, 0, 0],
      rotY: 0, scale: 1, parkingSpots: [spot] });
    const map = { regionId: "vice-key-1", terrain: { authoredOnly: true, noParkedVehicles: true,
      polygon: [[-100, -100], [100, -100], [100, 100], [-100, 100]] }, roads: { paths: [] },
      objects: [at("vk-taxi-depot", -30), at("public-depot", 30)] };
    expect(taxiDepotLocation(map).stalls[0]).toMatchObject({ x: -30, z: -2.05 });
    expect(buildIslandStaticLayout({ map }).initialParkedVehicles.filter(v => v.modelId === "yellowTaxiCab"))
      .toEqual([expect.objectContaining({ x: -30, z: -2.05 }), expect.objectContaining({ x: 30, z: -2.05 })]);
  });

  test("taxiDepotLocation reads stalls directly from authored parkingSpots", () => {
    const customSpot = { id: "s1", offset: [1.5, -3.0], headingOffset: Math.PI, allowedCategories: ["taxi"], allowedModels: [], spawnChance: 1, respawnDelay: 60 };
    const map = {
      regionId: "vice-key-1",
      objects: [
        { id: "vk-taxi-depot", source: "added", assetType: "house:taxiDepot", pos: [10, 0, 20], rotY: 0.5, scale: 1.2, parkingSpots: [customSpot] },
      ],
    };
    const loc = taxiDepotLocation(map);
    expect(loc.stalls).toHaveLength(1);
    const expected = localOffsetToWorldSpot(map.objects[0], customSpot);
    expect(loc.stalls[0].x).toBeCloseTo(expected.x, 5);
    expect(loc.stalls[0].z).toBeCloseTo(expected.z, 5);
    expect(loc.stalls[0].heading).toBeCloseTo(expected.heading, 5);
  });

  test("pickVehicleForParkingSpot respects allowed list and ignores empty spots", () => {
    expect(pickVehicleForParkingSpot(seededRng(1), { allowedCategories: [], allowedModels: [] })).toBeNull();
    const picked = pickVehicleForParkingSpot(seededRng(42), { allowedCategories: [], allowedModels: ["iceCreamTruck"] });
    expect(picked?.modelId).toBe("iceCreamTruck");
  });

  test("respawn waits when bay is blocked by another vehicle", () => {
    const registry = new VehicleRegistry({
      colliderGrid: { all: [], query: () => [] },
      parkedVehicles: [{ modelId: "policeCruiser", x: 0, z: 0, heading: 0, respawnDelay: 5 }],
      trafficCount: 0,
      map: null,
    });
    const cruiser = [...registry.vehicles.values()][0];
    registry.destroyVehicle(cruiser, 1);
    // Park a blocking car on top of the bay
    registry.spawnVehicle({ modelId: "redHatchback", x: 0.5, z: 0.5, heading: 0, state: VEHICLE_STATE.PARKED });
    registry.step(6, 20);
    expect(registry.pendingRespawns).toHaveLength(1);
    expect(registry.pendingRespawns[0].timer).toBeGreaterThan(0);
    // Remove blocker and finish timer
    const blocker = [...registry.vehicles.values()].find((v) => v.modelId === "redHatchback");
    registry.removeVehicle(blocker.netId);
    registry.step(3, 30);
    expect(registry.pendingRespawns).toHaveLength(0);
    const fresh = [...registry.vehicles.values()].find((v) => v.modelId === "policeCruiser");
    expect(fresh).toBeDefined();
    expect(fresh.damage.exploded).toBe(false);
  });

  test("full Vice Key fleet supplies distinct mission cabs and refills vacated bays", () => {
    const map = JSON.parse(fs.readFileSync("data/island-maps/vice-key-1.json", "utf8"));
    const lot = map.objects.find(o => o.id === "vk-taxi-depot");
    lot.parkingSpots = getDefaultParkingSpotsForAssetType(lot.assetType);
    const { stalls } = taxiDepotLocation(map);
    function fleet(chance) {
      for (const spot of lot.parkingSpots) spot.spawnChance = chance;
      return buildIslandStaticLayout({ map }).initialParkedVehicles.filter(v =>
        v.modelId === "yellowTaxiCab" && stalls.some(s => Math.hypot(v.x - s.x, v.z - s.z) < .1));
    }
    expect(fleet(0)).toHaveLength(0);
    const parkedVehicles = fleet(1);
    expect(parkedVehicles).toHaveLength(6);
    const colliderGrid = { all: [], query: () => [] };
    const vehicles = new VehicleRegistry({ colliderGrid, parkedVehicles, trafficCount: 0, map });
    const depot = createRoomTaxiDepot({ map, vehicles, colliderGrid, tickCount: 1 });
    const a = {}, b = {};
    depot.step({ id: "a" }, a);
    depot.step({ id: "b" }, b);
    expect(vehicles.get(a.depotCabId).depotCabOwner).toBe("a");
    expect(vehicles.get(b.depotCabId).depotCabOwner).toBe("b");
    expect(vehicles.vehicles.size).toBe(6);
    depot.cleanup({ id: "a" }, a);
    vehicles.step(61, 2);
    expect(vehicles.vehicles.size).toBe(6);
    expect(vehicles.pendingRespawns).toHaveLength(1);
  });

  test("Jake Blue Stilt saves independent vehicle choices for each spot", () => {
    const home = { id: "vk-jake-blue-stilt", assetType: "house:detailed_jake_blue_stilt",
      source: "added", pos: [0, 0, 0] };
    const [car] = getEffectiveParkingSpots(home);
    const bike = { ...car, id: "spot-2", offset: [-4, -3], allowedCategories: ["bicycle"], allowedModels: [] };
    home.parkingSpots = [car, bike];
    const saved = normalizeIslandMap({ objects: [home] }).objects[0];
    expect(getEffectiveParkingSpots(saved)).toEqual([car, bike]);
    expect(getAllowedVehicleIdsForSpot(saved.parkingSpots[1]).length).toBeGreaterThan(0);
    expect(getAllowedVehicleIdsForSpot(saved.parkingSpots[1])).not.toContain("elCamino");
    saved.parkingSpots[0].allowedModels = ["monza"];
    expect(getEffectiveParkingSpots(saved)[0].allowedModels).toEqual(["monza"]);
  });

  test("Jake's saved parking spot and editor default use the open right bay", () => {
    const map = JSON.parse(fs.readFileSync("data/island-maps/vice-key-1.json", "utf8"));
    const home = map.objects.find(o => o.id === "vk-jake-blue-stilt");
    const [bay] = getEffectiveParkingSpots(home);
    expect(bay.offset).toEqual([3.3, 4.6]);
    expect(getDefaultParkingSpotsForAssetType(home.assetType)[0].offset).toEqual(bay.offset);
    const pose = localOffsetToWorldSpot(home, bay);
    const old = localOffsetToWorldSpot(home, { offset: [0, 6] });
    home.parkingSpots = [{ ...bay, spawnChance: 1 }];
    const { colliders, initialParkedVehicles } = buildIslandStaticLayout({ map });
    const at = p => v => Math.hypot(v.x - p.x, v.z - p.z) < 0.05;
    expect(initialParkedVehicles.some(at(old))).toBe(false);
    const [car] = initialParkedVehicles.filter(at(pose));
    expect(car?.modelId).toBe("elCamino");
    expect(car.heading).toBeCloseTo(home.rotY, 3);
    const radius = getVehicleSpec(car.modelId).radius;
    for (let d = 0; d <= 4; d += 0.25) {
      const x = car.x + Math.sin(car.heading) * d;
      const z = car.z + Math.cos(car.heading) * d;
      expect(canMoveTo(x, z, colliders, radius, .15, map), 'distance ' + d).toBe(true);
    }
  });

  test("all authored Vice Key taxi bays and the driveway clear the rotated fence", () => {
    const map = JSON.parse(fs.readFileSync("data/island-maps/vice-key-1.json", "utf8"));
    const { colliders } = buildIslandStaticLayout({ map });
    const site = taxiDepotLocation(map);
    const entry = map.objects.find(o => o.id === site.buildingId);
    const radius = getVehicleSpec("yellowTaxiCab").radius;
    const clear = ({ x, z }) => canMoveTo(x, z, colliders, radius, .15, map);
    expect(site.stalls.length).toBeGreaterThanOrEqual(1);
    for (const stall of site.stalls) expect(clear(stall)).toBe(true);
    for (let z = 0; z <= 7; z++) {
      expect(clear(localOffsetToWorldSpot(entry, { offset: [0, z] }))).toBe(true);
    }
    expect(clear(localOffsetToWorldSpot(entry, { offset: [0, -3] }))).toBe(false);
  });

  test("real vice-key-1.json spawns special service vehicles cleanly without road conflicts", () => {
    const map = JSON.parse(fs.readFileSync("data/island-maps/vice-key-1.json", "utf8"));
    const seen = new Set();
    for (let s = 1; s <= 25; s++) {
      const { initialParkedVehicles } = buildIslandStaticLayout({ seed: s * 1009, map });
      for (const v of initialParkedVehicles) seen.add(v.modelId);
    }
    expect(seen.has("ambulance")).toBe(true);
    expect(seen.has("fireTruck")).toBe(true);
    expect(seen.has("policeCruiser") || seen.has("policeSUV") || seen.has("swatVan")).toBe(true);
  });

  test("authored parking spot vehicles record their ownerId for editor dragging", () => {
    const owner = {
      id: "test-owner-building",
      source: "added",
      category: "building",
      assetType: "house:modern",
      pos: [0, 0, 20],
      rotY: 0,
      scale: 1,
      deleted: false,
      parkingSpots: [{ id: "bay-1", offset: [4, 4], headingOffset: 0, allowedCategories: ["sedan"], allowedModels: [], spawnChance: 1, respawnDelay: 0 }],
    };
    const map = normalizeIslandMap({
      version: 2,
      regionId: "vice-key-1",
      terrain: { noParkedVehicles: true, halfLen: 120, halfWidth: 80 },
      roads: { paths: [] },
      objects: [owner],
    }, "vice-key-1");
    const { initialParkedVehicles } = buildIslandStaticLayout({ map, generatedLotsOnly: true });
    expect(initialParkedVehicles.length).toBeGreaterThanOrEqual(1);
    expect(initialParkedVehicles.every(v => v.ownerId === owner.id)).toBe(true);
  });
});
