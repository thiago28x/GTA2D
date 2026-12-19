import { soleDocksideMarina } from "./dockside-playtest.js";
import { closestPointOnSegment2D, getRoadTypeSpec, sampleRoadCurve } from "./road-network.js";
import { isOnLandOrBridge } from "./island-math.js";
import { storyPoint } from "./story-anchors.js";
import { getEffectiveParkingSpots, localOffsetToWorldSpot } from "./parking-spots.js";

export const VICE_KEY_ANCHORS = Object.freeze({
  ROSA_DINER: "Seagrape Diner",
  RAY_SURF: "Sundial Surf Repair",
  BEACH_CHECKPOINT_1: "Beach loop 1 · South Neck",
  BEACH_CHECKPOINT_2: "Beach loop 2 · South Shore",
  BEACH_CHECKPOINT_3: "Beach loop 3 · Central Wing",
  BEACH_CHECKPOINT_4: "Beach loop 4 · Main Street",
  BOB_MARINA: "Redban Marina · Bob's garage approach",
  BOB_TEST_DRIVE: "Redban Marina · Test drive ring",
  TRAVIS_TRAILER: "Travis's Trailer · Roadside",
  JAKE_MARINA: "Redban Marina · Jake's crate pickup",
  JAKE_DINER_BACK: "Road behind Seagrape Diner",
  LUANA_CHECKPOINT_1: "Getaway practice 1 · West Coast",
  LUANA_CHECKPOINT_2: "Getaway practice 2 · West Inner",
  LUANA_CHECKPOINT_3: "Getaway practice 3 · West Cross",
  LUANA_CHECKPOINT_4: "Getaway practice 4 · North Long",
  LUANA_CHECKPOINT_5: "Getaway practice 5 · West Cap",
  STEPHANIE_DINER: "Seagrape Diner · Stephanie's stop",
  MARINA_CROSSING: "Redban Marina · Approach to departure",
});

const DINER = "shoreline-diner";
const SURF = "vk-polish-sundial-surf-333";
const TRAILER = "vk-lot-3";
const DEED_TRAILER = "vk-lot-15";

// Provisional route rings use fractions of existing drivable road paths.
// They are defaults for playtest, never persisted as author-saved markers.
const ROUTE_RINGS = Object.freeze({
  BEACH_CHECKPOINT_1: ["blue-south-neck", .62],
  BEACH_CHECKPOINT_2: ["blue-south-er", .71],
  BEACH_CHECKPOINT_3: ["blue-central-wing", .71],
  BEACH_CHECKPOINT_4: ["blue-spine", .54],
  LUANA_CHECKPOINT_1: ["blue-west-coast", .57],
  LUANA_CHECKPOINT_2: ["blue-west-inner", .64],
  LUANA_CHECKPOINT_3: ["blue-north-west-cross", .53],
  LUANA_CHECKPOINT_4: ["blue-north-long", .092],
  LUANA_CHECKPOINT_5: ["blue-west-cap", .81],
});

function sampleDriveableRoads(map) {
  const roads = new Map();
  for (const road of map.roads?.paths ?? []) {
    const spec = getRoadTypeSpec(road.type);
    if (!spec.lanes || spec.hasMedian) continue;
    const points = sampleRoadCurve(road.points, road.smooth);
    if (points.length < 2) continue;
    const runs = [0];
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1];
      runs.push(runs[i - 1] + Math.hypot(points[i][0] - x, points[i][1] - z));
    }
    roads.set(road.id, { points, runs, length: runs.at(-1) });
  }
  return roads;
}

function atDistance(line, distance) {
  if (!line) return undefined;
  const d = Math.max(0, Math.min(line.length, distance));
  const last = line.runs.findIndex((run, i) => i > 0 && run >= d);
  const [x, z] = line.points[last - 1];
  const [nx, nz] = line.points[last];
  const t = (d - line.runs[last - 1]) / (line.runs[last] - line.runs[last - 1] || 1);
  return { x: x + (nx - x) * t, z: z + (nz - z) * t };
}

function nearestRoad(site, roads) {
  if (!site?.pos) return undefined;
  const [sx, , sz] = site.pos;
  let best;
  for (const line of roads) {
    for (let i = 1; i < line.points.length; i++) {
      const hit = closestPointOnSegment2D(sx, sz, ...line.points[i - 1], ...line.points[i]);
      if (best && hit.dist >= best.dist) continue;
      const along = line.runs[i - 1] + (line.runs[i] - line.runs[i - 1]) * hit.t;
      best = { ...hit, along, line };
    }
  }
  return best?.dist <= 30 ? best : undefined;
}

function curbAt(spot, site, map) {
  if (!site?.pos) return undefined;
  const [x, , z] = site.pos;
  const dx = x - spot.x, dz = z - spot.z;
  const dist = Math.hypot(dx, dz);
  const t = dist ? Math.min(4, dist * .6) / dist : 0;
  const curb = { x: spot.x + dx * t, z: spot.z + dz * t };
  return isOnLandOrBridge(curb.x, curb.z, 0, map) ? curb : { x: spot.x, z: spot.z };
}

// Both the Workshop runner and map authoring tools consume these IDs. A saved
// pin takes precedence. Building defaults read authored positions by ID or, for
// the marina, from the sole placed prefab; a missing anchor never points at an
// unrelated building. This module does not write anything to the map.
export function taxiDepotLocation(map) {
  const lot = map?.regionId === "vice-key-1" && map.objects?.find(
    (site) => site.id === "vk-taxi-depot" && !site.deleted && site.assetType === "house:taxiDepot");
  if (!lot) return null;
  const [x, , z] = lot.pos;
  const heading = lot.rotY ?? 0;
  const scale = lot.scale ?? 1;
  const sin = Math.sin(heading), cos = Math.cos(heading);
  const authoredSpots = getEffectiveParkingSpots(lot);
  const stalls = authoredSpots.length > 0
    ? authoredSpots.map((spot) => localOffsetToWorldSpot(lot, spot))
    : [0, -2.6, 2.6].map((side) => ({
        x: x + scale * (side * cos - 2.05 * sin),
        z: z + scale * (-side * sin - 2.05 * cos),
        heading,
      }));
  return { x, z, radius: 6 * scale, buildingId: lot.id, stalls };
}

export function viceKeyLocations(map) {
  if (map?.regionId !== "vice-key-1") return {};
  const roads = sampleDriveableRoads(map);
  const object = (id) => map.objects?.find((site) => site.id === id && !site.deleted);
  const diner = object(DINER), surf = object(SURF), trailer = object(TRAILER), marina = soleDocksideMarina(map);
  const roadBy = (site, id) => (roads.has(id) ? nearestRoad(site, [roads.get(id)]) : null)
    ?? nearestRoad(site, roads.values());
  const dinerRoad = roadBy(diner, "blue-west-inner");
  // The diner has a front entrance only. Jake's handoff is on the authored
  // road behind it, never a guessed door. If the author moves the building
  // away from that road, only an explicit saved story pin can replace it.
  const dinerRearLine = roads.get("blue-south-long");
  const dinerRearRoad = dinerRearLine ? nearestRoad(diner, [dinerRearLine]) : undefined;
  // Shift down the road past the building's nearest lot access.
  const rearSpur = dinerRearRoad && atDistance(dinerRearLine, dinerRearRoad.along + 5);
  const rearDx = rearSpur ? rearSpur.x - diner.pos[0] : 0;
  const rearDz = rearSpur ? rearSpur.z - diner.pos[2] : 0;
  const dinerRear = rearSpur && Math.hypot(rearDx, rearDz) < 20 &&
    rearDx * Math.sin(diner.rotY ?? 0) + rearDz * Math.cos(diner.rotY ?? 0) <= -5
    ? rearSpur : undefined;
  const surfRoad = roadBy(surf, "blue-south-neck");
  const trailerRoad = roadBy(trailer);
  const marinaRoad = roadBy(marina);
  const deedTrailer = object(DEED_TRAILER);
  const deedRoad = deedTrailer?.assetType?.includes("trailer") ? roadBy(deedTrailer) : null;
  const roadOffset = (hit, offset) => {
    if (!hit) return undefined;
    const { line, along } = hit;
    const direction = line.length - along >= offset ? 1 : -1;
    return atDistance(line, along + direction * offset);
  };
  const depot = taxiDepotLocation(map);
  const locations = depot ? { TAXI_DEPOT: depot } : {};
  function set(key, fallback, radius, site = null) {
    const resolved = storyPoint(map, "vicekey." + key.toLowerCase(), null);
    if (!resolved && (!fallback || !isOnLandOrBridge(fallback.x, fallback.z, 0, map))) return;
    const { x, z } = resolved ?? fallback;
    const curb = curbAt({ x, z }, site, map);
    locations[key] = { x, z, radius, ...(curb ? { passengerCurb: curb } : {}) };
  }

  // The midpoint of these approaches can overlap the authored lots.
  set("ROSA_DINER", roadOffset(dinerRoad, 14), 4.5, diner);
  set("RAY_SURF", surfRoad, 5, surf);
  set("BOB_MARINA", roadOffset(marinaRoad, 7), 5, marina);
  set("BOB_TEST_DRIVE", roadOffset(marinaRoad, 18), 4.8);
  set("TRAVIS_TRAILER", storyPoint(map, "travis.return", trailerRoad), 5, trailer);
  set("JAKE_MARINA", roadOffset(marinaRoad, 7), 5, marina);
  set("JAKE_DINER_BACK", dinerRear, 4.5);
  set("STEPHANIE_DINER", roadOffset(dinerRoad, 14), 4.5, diner);
  set("MARINA_CROSSING", roadOffset(marinaRoad, 28), 4.5);
  if (deedRoad) {
    set("OWNED_TRAILER", deedRoad, 4, deedTrailer);
    if (locations.OWNED_TRAILER) locations.OWNED_TRAILER.buildingId = deedTrailer.id;
  }
  for (const [key, [roadId, fraction]] of Object.entries(ROUTE_RINGS)) {
    const road = roads.get(roadId);
    set(key, road && atDistance(road, road.length * fraction), 5.8);
  }
  return locations;
}
