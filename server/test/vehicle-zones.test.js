import { expect, test } from "bun:test";
import { ZONE_TYPES, emptyZones, normalizeZones, paintZoneCells, districtAt } from "../../shared/island-zones.js";
import { VEHICLE_SPECS, getVehicleSpec, pickWeightedVehicle } from "../../shared/vehicle-catalog.js";
import { canVehicleSpawnInZone, vehicleDistricts, vehicleSpawnZoneAt } from "../../shared/vehicle-zones.js";
import { buildRoadLaneGraph, resetTrafficRoute, spawnTrafficFleet } from "../../shared/traffic-ai.js";
import { createDefaultIslandMap } from "../../shared/island-map-schema.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";

function rng(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function blanket(zoneForX) {
  const zoning = { cell: 16, cells: {}, protected: {} };
  for (let x = -24; x <= 24; x++) for (let z = -12; z <= 12; z++) zoning.cells[`${x},${z}`] = zoneForX(x);
  return zoning;
}
const premium = ["commercial-premium", "housing-rich"];

test("viewer badges and weighted traffic use the same sports/exotic rules", () => {
  for (const spec of Object.values(VEHICLE_SPECS)) {
    if (!["sports", "exotic", "hypercar"].includes(spec.category)) continue;
    expect(vehicleDistricts(spec).map(d => d.id)).toEqual(spec.pools.includes("traffic") ? premium : []);
    for (const zone of ["commercial-budget", "housing-budget", "industry", "farm"]) {
      expect(canVehicleSpawnInZone(spec, zone)).toBe(false);
    }
  }
  for (const { id: zone } of ZONE_TYPES) {
    const ids = new Set(Array.from({ length: 800 }, (_, i) =>
      pickWeightedVehicle(() => i / 800, { pool: "traffic", zoneId: zone }).modelId));
    expect([...ids].every(id => vehicleDistricts(getVehicleSpec(id)).some(d => d.id === zone))).toBe(true);
    expect(ids.has("blueSportGT")).toBe(premium.includes(zone));
    expect(ids.has("tractor")).toBe(zone === "farm");
    expect(ids.has("cementMixer")).toBe(zone === "industry");
  }
  expect(vehicleDistricts(getVehicleSpec("forklift")).map(d => d.id)).toEqual(["industry"]);
  expect(vehicleDistricts(getVehicleSpec("jetSki"))).toEqual([]);
  expect(pickWeightedVehicle(rng(1), { pool: "air", zoneId: "industry" })).toBeNull();
});

test("budget commuters never spawn in either upscale district", () => {
  const ids = ["redHatchback", "tanCompactSedan", "slateBoxySedan", "homerPinkSedan", "unoMille",
    "golQuadrado", "corsaWind", "brasilia", "chevette", "opalaDiplomata", "monza", "palio", "logan", "classicBeetle"];
  for (const id of ids) {
    expect(vehicleDistricts(getVehicleSpec(id)).map(zone => zone.id)).toEqual([
      "commercial-budget", "housing-budget", "housing-middle", "industry",
    ]);
  }
  for (const zoneId of premium) {
    for (const pool of ["traffic", "residential", "commercial"]) {
      for (let i = 0; i < 200; i++) {
        const pick = pickWeightedVehicle(() => i / 200, { pool, zoneId });
        expect(ids).not.toContain(pick.modelId);
      }
    }
    expect(canVehicleSpawnInZone(getVehicleSpec("silverLuxurySedan"), zoneId)).toBe(true);
    expect(canVehicleSpawnInZone(getVehicleSpec("yellowTaxiCab"), zoneId)).toBe(true);
  }
});

test("Farm and Industrial brush paint are saved, and legacy working yards keep their protection", () => {
  const zones = emptyZones();
  zones.protected["0,0"] = "industrial";
  expect(paintZoneCells(zones, 4, 4, 3, "farm")).toBe(0);
  expect(paintZoneCells(zones, 20, 4, 3, "farm")).toBe(1);
  expect(paintZoneCells(zones, 28, 4, 3, "industry")).toBe(1);
  const saved = normalizeZones(zones);
  expect(districtAt(saved, 20, 4)).toBe("farm");
  expect(districtAt(saved, 28, 4)).toBe("industry");
  expect(districtAt(saved, 4, 4)).toBeNull();
  expect(vehicleSpawnZoneAt(saved, 4, 4)).toBe("industry");
  expect(saved.protected["0,0"]).toBe("industrial");
});

test("real lane spawns and vehicle recovery obey their painted district", () => {
  const graph = buildRoadLaneGraph();
  graph.map = { zones: blanket(x => x < 0 ? "commercial-budget" : "commercial-premium") };
  const fleet = spawnTrafficFleet(30, graph, rng(100));
  expect(fleet.length).toBe(30);
  const zones = new Set(fleet.map(car => vehicleSpawnZoneAt(graph.map.zones, car.x, car.z)));
  expect(zones.size).toBe(2);
  for (const car of fleet) {
    expect(canVehicleSpawnInZone(getVehicleSpec(car.carId), vehicleSpawnZoneAt(graph.map.zones, car.x, car.z))).toBe(true);
  }

  const car = { carId: "blueSportGT", speed: 0, cruiseSpeed: 9, x: -15, z: 0 };
  graph.map.zones = blanket(() => "housing-budget");
  expect(resetTrafficRoute(car, graph, [], [], rng(20))).toBe(false);
  expect(car.x).toBe(-15);
  graph.map.zones = blanket(x => x < 0 ? "housing-budget" : "housing-rich");
  expect(resetTrafficRoute(car, graph, [], [], rng(20))).toBe(true);
  expect(vehicleSpawnZoneAt(graph.map.zones, car.x, car.z)).toBe("housing-rich");
});

test("generated parked cars obey budget housing even when a signature model is ineligible", () => {
  const map = createDefaultIslandMap("vice-key-1");
  map.zones = blanket(() => "housing-budget");
  const parked = buildIslandStaticLayout({ map, generatedLotsOnly: true }).initialParkedVehicles;
  expect(parked.length).toBeGreaterThan(0);
  for (const car of parked) expect(canVehicleSpawnInZone(getVehicleSpec(car.modelId), "housing-budget")).toBe(true);
});
