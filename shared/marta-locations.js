import { storyPoint } from "./story-anchors.js";
import { buildIslandStaticLayout } from "./island-layout.js";
import { roadFurnitureColliders } from "./road-furniture.js";
import { getRoadTypeSpec, sampleRoadCurve } from "./road-network.js";
import { canMoveTo } from "./vehicle-physics.js";
import { missionSiteContext, venueArrival, parkingMetadata } from "./mission-site-locations.js";

export const MARTA_TRAILER_ID = "vk-lot-116";
export const MARTA_HOTEL_ID = "laurel-inn";

// Project the landmark onto its authored street. No new road, building,
// parked car, or saved map coordinate is synthesized by the workshop.
function roadside(map, buildingId, roadId) {
  const object = map.objects.find(({ id, deleted }) => id === buildingId && !deleted);
  const line = map.roads?.paths?.find(({ id }) => id === roadId)?.points;
  if (!object || !line) return undefined;
  const [bx, , bz] = object.pos;
  let nearest;
  for (let i = 1; i < line.length; i++) {
    const [x, z] = line[i - 1], dx = line[i][0] - x, dz = line[i][1] - z;
    const len2 = dx * dx + dz * dz;
    if (!len2) continue;
    const t = Math.max(0, Math.min(1, ((bx - x) * dx + (bz - z) * dz) / len2));
    const px = x + t * dx, pz = z + t * dz, dist = Math.hypot(px - bx, pz - bz);
    if (!nearest || dist < nearest.dist) nearest = { x: px, z: pz, dist };
  }
  if (!nearest || nearest.dist > 22) return undefined;
  return { x: nearest.x, z: nearest.z };
}

function clearHotelApproach(map, center, roadId) {
  if (!center) return undefined;
  const colliders = [...buildIslandStaticLayout({ map }).colliders, ...roadFurnitureColliders(map)];
  if (canMoveTo(center.x, center.z, colliders, 1.97, 1.5, map)) return center;
  const road = map.roads?.paths?.find(({ id }) => id === roadId);
  if (!road) return undefined;
  let best, nearest = 30;
  // Keep the replacement on the same authored approach, with enough room
  // for a car to enter the ring rather than merely grazing the footprint.
  for (const [x, z] of sampleRoadCurve(road.points, road.smooth, .6)) {
    const distance = Math.hypot(x - center.x, z - center.z);
    if (distance >= nearest || !canMoveTo(x, z, colliders, 1.97, 1.5, map)) continue;
    best = { x, z };
    nearest = distance;
  }
  return best;
}

function nearestHotelRoad(map, buildingId) {
  const building = map.objects.find(({ id, deleted }) => id === buildingId && !deleted);
  if (!building) return undefined;
  const [bx, , bz] = building.pos;
  const colliders = [...buildIslandStaticLayout({ map }).colliders, ...roadFurnitureColliders(map)];
  let best, nearest = 30;
  for (const road of map.roads?.paths ?? []) {
    if (getRoadTypeSpec(road.type).hasMedian) continue;
    for (const [x, z] of sampleRoadCurve(road.points, road.smooth, .8)) {
      const d = Math.hypot(x - bx, z - bz);
      if (d >= nearest || !canMoveTo(x, z, colliders, 1.97, 1.5, map)) continue;
      best = { x, z };
      nearest = d;
    }
  }
  return best;
}

export function martaLocations(map, { allowUnplaced = false, layout } = {}) {
  if (map?.regionId !== "vice-key-1") return {};
  const ctx=missionSiteContext(map,layout);
  function location(pin, building, road, radius) {
    const saved = storyPoint(map, pin, null);
    const fallback = saved ? null : roadside(map, building, road);
    const landmark=map.objects.find(({id,deleted})=>id===building&&!deleted);
    const actualHotel=(!saved&&pin==="marta.hotel"&&landmark)?venueArrival(ctx,landmark):null;
    const spot = saved ?? (pin === "marta.hotel" ? (actualHotel ?? clearHotelApproach(map, fallback, road) ?? nearestHotelRoad(map, building)) : fallback);
    if (!spot && !allowUnplaced) throw new Error("Marta's Check-In needs story pin " + pin + " or its live roadside landmark.");
    if (!spot) return undefined;
    const site = map.objects.find(({ id, deleted }) => id === building && !deleted);
    const dx = site ? site.pos[0] - spot.x : 0, dz = site ? site.pos[2] - spot.z : 0;
    const distance = Math.hypot(dx, dz);
    const curbRatio = distance ? Math.min(4, distance * .6) / distance : 0;
    const curb={x:spot.x+dx*curbRatio,z:spot.z+dz*curbRatio};
    const target=site&&(ctx.doors.get(site.id)??{x:site.pos[0],z:site.pos[2]});
    return { ...(spot.parkingBox?spot:parkingMetadata(ctx,spot,target??curb)), radius };
  }
  return {
    MARTA_TRAILER: location("marta.pickup", MARTA_TRAILER_ID, "blue-west-cap", 3.8),
    MARTA_HOTEL: location("marta.hotel", MARTA_HOTEL_ID, "blue-eastern-crescent", 5),
  };
}
