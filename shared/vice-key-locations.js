import { depotSpots } from "./taxi-depot.js";
import { soleDocksideMarina } from "./dockside-playtest.js";
import { closestPointOnSegment2D, getRoadTypeSpec, sampleRoadCurve } from "./road-network.js";
import { isOnLandOrBridge } from "./island-math.js";
import { RAY_SURF_BUILDING_ID, storyPoint } from "./story-anchors.js";
import { getEffectiveParkingSpots, isStoryTaxiDepot, localOffsetToWorldSpot } from "./parking-spots.js";
import { missionSiteContext, venueArrival, venueTarget, beachRescueLocations, marinaDeparture, parkingMetadata } from "./mission-site-locations.js";
import { REDBAN_PERSONNEL_DOOR } from "./service-exterior-entries.js";
import { PRESETS } from "../buildings3d/recipes.js";

export const VENUE_ANCHOR_LABELS = Object.freeze({
  VENUE_DINER:"Seagrape Diner · service counter",
  VENUE_HOTEL:"Laurel Bay · reception desk",
  VENUE_REDBAN:"Redban · mezzanine office",
  VENUE_BAIT:"Sundial Bait & Ice · counter",
  VENUE_BOB:"Redban Net Loft · workshop",
  VENUE_SURF:"Sundial Surf Repair · counter",
  VENUE_FISH:"Citrus Fish Packing · receiving desk",
  BEACH_RESCUE:"Lifeguard beach · stranded swimmer",
  TRAVIS_PORCH:"Travis’s motorhome · porch",
});

export const VICE_KEY_ANCHORS = Object.freeze({
  ...VENUE_ANCHOR_LABELS,
  ROSA_DINER: "Seagrape Diner",
  RAY_SURF: "Sundial Surf Repair",
  BEACH_CHECKPOINT_1: "Legacy beach loop 1 · South Neck",
  BEACH_CHECKPOINT_2: "Legacy beach loop 2 · South Shore",
  BEACH_CHECKPOINT_3: "Legacy beach loop 3 · Central Wing",
  BEACH_CHECKPOINT_4: "Lifeguard beach · swimmer pickup curb",
  BOB_MARINA: "Redban Net Loft · Bob’s workshop arrival",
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
  MARINA_CROSSING: "Redban Marina · departure pier",
});

const DINER = "shoreline-diner";
const TRAILER = "vk-lot-3";
const DEED_TRAILER = "vk-lot-15";

// Provisional route rings use fractions of existing drivable road paths.
// They are defaults for playtest, never persisted as author-saved markers.
const ROUTE_RINGS = Object.freeze({
  BEACH_CHECKPOINT_1: ["blue-south-neck", .62],
  BEACH_CHECKPOINT_2: ["blue-south-er", .71],
  BEACH_CHECKPOINT_3: ["blue-central-wing", .71],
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

// Jake works outside on the warehouse's left-side apron. The older marina
// collider doesn't describe the whole visual compound, so a direct path from
// the distant gable entry can visibly cross the warehouse. Keep the existing
// parking position and approach; pick a source on the same open side instead.
function marinaHandoffOrigin(ctx,site,arrival){
  if(!site||!arrival?.parkingBox)return arrival?.handoffFrom;
  const scale=site.scale??1,rot=site.rotY??0,c=Math.cos(rot),s=Math.sin(rot);
  const [ox,,oz]=site.pos;
  const left=REDBAN_PERSONNEL_DOOR.compoundX-PRESETS.redban.marina.width/2;
  const world=(x,z)=>({x:ox+(x*c+z*s)*scale,z:oz+(-x*s+z*c)*scale});
  const localX=p=>((p.x-ox)*c-(p.z-oz)*s)/scale;
  const h=arrival.parkingBox.heading,rx=Math.cos(h),rz=-Math.sin(h);
  const beside=from=>{
    const side=(from.x-arrival.x)*rx+(from.z-arrival.z)*rz>=0?1:-1;
    return {x:arrival.x+rx*side*1.65,z:arrival.z+rz*side*1.65};
  };
  const clearPath=(a,b)=>{
    const n=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.25));
    for(let i=0;i<=n;i++){
      const p={x:a.x+(b.x-a.x)*i/n,z:a.z+(b.z-a.z)*i/n};
      if(localX(p)>left-.45||!ctx.footClear(p.x,p.z))return false;
    }
    return true;
  };
  // Local anchors follow the model if the author moves, scales or rotates it.
  // The first pose is a free apron position, ~3m from the parked vehicle side.
  const starts=[world(left-1.6,REDBAN_PERSONNEL_DOOR.compoundZ-2),
    world(left-1.6,REDBAN_PERSONNEL_DOOR.compoundZ-1.3),
    world(left-1.4,REDBAN_PERSONNEL_DOOR.compoundZ-8.5),
    arrival.passengerCurb].filter(Boolean);
  for(const from of starts){
    const at=beside(from);
    if(clearPath(from,at)&&clearPath(from,arrival.passengerCurb??at))return from;
  }
  // An edited map may move the parking to the opposite side. Use the nearby
  // validated curb, never send the parcel worker through the old gable wall.
  return arrival.passengerCurb??arrival.handoffFrom;
}

// Both the Workshop runner and map authoring tools consume these IDs. A saved
// pin takes precedence. Building defaults read authored positions by ID or, for
// the marina, from the sole placed prefab; a missing anchor never points at an
// unrelated building. This module does not write anything to the map.
export function taxiDepotLocation(map) {
  const lot = map?.objects?.find((site) => isStoryTaxiDepot(map, site));
  if (!lot) return null;
  const [x, , z] = lot.pos;
  const authoredSpots = getEffectiveParkingSpots(lot);
  const stalls = (authoredSpots.length ? authoredSpots : depotSpots)
    .map((spot) => localOffsetToWorldSpot(lot, spot));
  return { x, z, radius: 6 * (lot.scale ?? 1), buildingId: lot.id, stalls };
}

export function viceKeyLocations(map, layout) {
  if (map?.regionId !== "vice-key-1") return {};
  const roads = sampleDriveableRoads(map);
  const ctx=missionSiteContext(map,layout);
  const object = (id) => map.objects?.find((site) => site.id === id && !site.deleted);
  const diner = object(DINER), surf = object(RAY_SURF_BUILDING_ID), trailer = object(TRAILER), marina = soleDocksideMarina(map);
  const roadBy = (site, id) => (roads.has(id) ? nearestRoad(site, [roads.get(id)]) : null)
    ?? nearestRoad(site, roads.values());
  const dinerRoad = roadBy(diner, "blue-west-inner");
  const hotel=object("laurel-inn"),bob=object("vk-lot-90"),fish=object("vk-lot-91"),bait=object("vk-lot-198");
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
  const parkingKeys=new Set(["ROSA_DINER","RAY_SURF","BOB_MARINA","TRAVIS_TRAILER","JAKE_MARINA","JAKE_DINER_BACK","STEPHANIE_DINER","MARINA_CROSSING","BEACH_CHECKPOINT_4"]);
  function set(key, fallback, radius, site = null) {
    const resolved = storyPoint(map, "vicekey." + key.toLowerCase(), null);
    if (!resolved && (!fallback || !isOnLandOrBridge(fallback.x, fallback.z, 0, map))) return;
    const { x, z } = resolved ?? fallback;
    const curb = resolved ? curbAt({x,z},site,map) : fallback?.passengerCurb ?? curbAt({x,z},site,map);
    let point={x,z,...(fallback?.buildingId?{buildingId:fallback.buildingId}:{}),...(curb?{passengerCurb:curb}:{})};
    if(parkingKeys.has(key)){
      const siteTarget=site&&(ctx.doors.get(site.id)??{x:site.pos[0],z:site.pos[2]});
      if(!resolved&&fallback?.parkingBox)point={...point,parkingBox:fallback.parkingBox,handoffFrom:fallback.handoffFrom,...(fallback.roadAccess?{roadAccess:fallback.roadAccess}:{})};
      else point=parkingMetadata(ctx,{x,z,...(point.buildingId?{buildingId:point.buildingId}:{})},siteTarget??curb);
    }
    locations[key] = {...point,radius};
  }

  // Physical arrivals follow the actual frontage and collision-clear route.
  const dinerArrival=venueArrival(ctx,diner)??roadOffset(dinerRoad,14);
  set("ROSA_DINER",dinerArrival,4.5,diner);
  set("RAY_SURF",venueArrival(ctx,surf)??surfRoad,5,surf);
  set("BOB_MARINA",venueArrival(ctx,bob)??roadOffset(marinaRoad,7),5,bob??marina);
  set("BOB_TEST_DRIVE", roadOffset(marinaRoad, 18), 4.8);
  set("TRAVIS_TRAILER", storyPoint(map, "travis.return", trailerRoad), 5, trailer);
  set("JAKE_MARINA", venueArrival(ctx,marina)??roadOffset(marinaRoad,7), 5, marina);
  if(locations.JAKE_MARINA)locations.JAKE_MARINA.handoffFrom=marinaHandoffOrigin(ctx,marina,locations.JAKE_MARINA);
  set("JAKE_DINER_BACK", dinerRear, 4.5);
  set("STEPHANIE_DINER",dinerArrival,4.5,diner);
  set("MARINA_CROSSING",marinaDeparture(ctx,marina),4.5);
  const rescue=beachRescueLocations(ctx,surf);
  set("BEACH_RESCUE",rescue.rescue,1.25);
  set("BEACH_CHECKPOINT_4",rescue.pickup,4.5);
  const porch=trailer&&ctx.doors.get(trailer.id);
  set("TRAVIS_PORCH",porch&&ctx.footClear(porch.x,porch.z)?{...porch,buildingId:trailer.id}:undefined,1.5,trailer);
  // Site-bound indoor objective carries both a navigable outdoor entrance
  // and the actual room-local action point. A removed/mismatched site is
  // explicitly missing, not silently redirected to another building.
  for(const [key,site,type,region] of [
    ["VENUE_DINER",diner,"diner"],
    ["VENUE_HOTEL",hotel,"laurelLobby","Reception guest approach"],
    ["VENUE_REDBAN",marina,"redbanHangar","Redban office"],
    ["VENUE_BAIT",bait,"sundialBait","Service counter"],
    ["VENUE_BOB",bob,"bobGarage","Workbench"],
    ["VENUE_SURF",surf,"surf"],
    ["VENUE_FISH",fish,"fishPacking","Receiving desk"],
  ]){
    const target=venueTarget(ctx,site,type,region);
    if(target)locations[key]=target;
  }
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
