import { getPierDefs, isOnLandOrBridge } from "./island-math.js";
import {
  getAllowedVehicleIdsForSpot, isPierParkingTarget, isSeaplaneParkingModel,
  localOffsetToWorldSpot, normalizeParkingSpots, pickVehicleForParkingSpot, pierParkingSpot,
} from "./parking-spots.js";
import { getVehicleSpec, pickWeightedVehicle } from "./vehicle-catalog.js";
import { getYacht } from "./yachts.js";
import { faceBerthOffshore, pierSeawardSign } from "./pier-shore.js";

export function boatSize(spec) {
  const yacht = getYacht(spec.id);
  if (yacht) return { width: yacht.width + 0.20, length: yacht.length + 0.30 };
  if (isSeaplaneParkingModel(spec)) return { width: 7.5, length: 7 };
  const radius = spec.radius || 1.3;
  return { width: Math.max(1.8, radius * 1.6), length: Math.max(3.5, radius * 3) };
}

export function pierParkingSize(spot) {
  const size = { width: 1.8, length: 3.5 };
  for (const id of getAllowedVehicleIdsForSpot(pierParkingSpot(spot))) {
    const dims = boatSize(getVehicleSpec(id));
    size.width = Math.max(size.width, dims.width);
    size.length = Math.max(size.length, dims.length);
  }
  return size;
}

export function parkingFootprintsOverlap(a, aSize, b, bSize, padding = 0) {
  const axes = ({ heading }) => [[Math.cos(heading), -Math.sin(heading)], [Math.sin(heading), Math.cos(heading)]];
  const aAxes = axes(a), bAxes = axes(b);
  const dot = ([x, z], [u, v]) => x * u + z * v;
  const d = [b.x - a.x, b.z - a.z];
  const reach = (axis, dims, basis) =>
    (dims.width * Math.abs(dot(axis, basis[0])) + dims.length * Math.abs(dot(axis, basis[1]))) * 0.5;
  return [...aAxes, ...bAxes].every(axis =>
    Math.abs(dot(axis, d)) < reach(axis, aSize, aAxes) + reach(axis, bSize, bAxes) + padding);
}

// Treat all of the berth (not merely its center) as water. Pier decks and bridges
// use the same surface checks as watercraft gameplay.
export function isPierParkingClear(pose, size, map) {
  if (![pose.x, pose.z, pose.heading].every(Number.isFinite)) return false;
  if (getPierDefs(map, true).some(pier => parkingFootprintsOverlap(pose, size,
    { x: pier.x, z: pier.zCenter, heading: pier.rotY }, pier, 0.1))) return false;
  const c = Math.cos(pose.heading), s = Math.sin(pose.heading);
  const w = size.width * 0.5 + 0.1, l = size.length * 0.5 + 0.1;
  for (const u of [-w, 0, w]) for (const v of [-l, 0, l]) {
    if (isOnLandOrBridge(pose.x + c * u + s * v, pose.z - s * u + c * v, 0, map)) return false;
  }
  return true;
}

export function pierParkingPose(entry, spot, map) {
  return faceBerthOffshore(localOffsetToWorldSpot(entry, spot), map);
}

export function facingPierBerth(entry, spot, map) {
  const yaw = pierParkingPose(entry, spot, map).heading - entry.rotY;
  return { ...spot, headingOffset: Math.atan2(Math.sin(yaw), Math.cos(yaw)) };
}

export function findOpenPierBerth(entry, spot, otherSpots, map) {
  const pier = getPierDefs(map, true).find(p => p.id === entry.id);
  if (!pier) return null;
  const scale = entry.scale || 1;
  const width = pier.width / scale, length = pier.length / scale;
  const c = Math.cos(entry.rotY), s = Math.sin(entry.rotY);
  const centerX = ((pier.x - entry.pos[0]) * c - (pier.zCenter - entry.pos[2]) * s) / scale;
  const centerZ = ((pier.x - entry.pos[0]) * s + (pier.zCenter - entry.pos[2]) * c) / scale;
  const out = pierSeawardSign(pier, map);
  const size = pierParkingSize(spot);
  const others = otherSpots.map(other => ({
    ...pierParkingPose(entry, other, map), size: pierParkingSize(other),
  }));
  const round = n => Math.round(n * 100) / 100;
  for (const extra of [0.5, 2, 5, 9]) {
    for (const along of [length * 0.24, length * 0.50, length * 0.03, -length * 0.18]) {
      for (const side of [1, -1]) {
        const offset = [round(centerX + side * (width / 2 + (size.width / 2 + extra) / scale)), round(centerZ + along * out)];
        if (offset.some(n => Math.abs(n) > 80)) continue;
        const candidate = { offset, headingOffset: out > 0 ? 0 : Math.PI };
        const { headingOffset } = facingPierBerth(entry, candidate, map);
        const pose = localOffsetToWorldSpot(entry, { offset, headingOffset });
        if (!isPierParkingClear(pose, size, map) || others.some(other =>
          parkingFootprintsOverlap(pose, size, other, other.size, 0.35))) continue;
        return { offset, headingOffset };
      }
    }
  }
  return null;
}

export function addAuthoredPierParking(vehicles, map, rng) {
  const overrides = new Map((map?.objects || []).filter(entry =>
    !entry.deleted && isPierParkingTarget(entry) && Array.isArray(entry.parkingSpots)
  ).map(entry => [entry.id, entry]));
  if (!overrides.size) return new Set();
  const claimed = new Set();
  const parked = vehicles.filter(v => {
    const s = getVehicleSpec(v.modelId);
    return s.category === "watercraft" || isSeaplaneParkingModel(s);
  });
  for (const pier of getPierDefs(map, true)) {
    const entry = overrides.get(pier.id);
    if (!entry) continue;
    claimed.add(entry.id);
    for (const raw of normalizeParkingSpots(entry.parkingSpots) || []) {
      const spot = pierParkingSpot(raw);
      if (spot.spawnChance <= 0 || rng() >= spot.spawnChance) continue;
      const picked = pickVehicleForParkingSpot(rng, spot);
      if (!picked) continue;
      const spec = getVehicleSpec(picked.modelId);
      const pose = pierParkingPose(entry, spot, map);
      const x = Math.round(pose.x * 100) / 100, z = Math.round(pose.z * 100) / 100;
      const heading = Math.round(pose.heading * 1000) / 1000;
      if (!isPierParkingClear({ x, z, heading }, boatSize(spec), map)) continue;
      if (parked.some(other => parkingFootprintsOverlap(pose, boatSize(spec), other,
        boatSize(getVehicleSpec(other.modelId)), 0.3))) continue;
      const vehicle = { modelId: picked.modelId, colorHex: picked.colorHex ?? null, x, z, heading,
        ownerId: entry.id, respawnDelay: spot.respawnDelay };
      vehicles.push(vehicle);
      parked.push(vehicle);
    }
  }
  return claimed;
}

/** Public stock for the saved Vice Key piers. Preserve authored placements;
 * use a safe extra berth only where one is otherwise missing. */
export function fillViceKeyPierSupply(vehicles,map,colliders,rng) {
  const piers=getPierDefs(map,true);
  const occupied=vehicles.filter(v=>{
    const spec=getVehicleSpec(v.modelId);
    return spec.category==="watercraft"||isSeaplaneParkingModel(spec);
  });
  const assigned=new Set();
  const close=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  for(const pier of piers){
    const rot=pier.rotY,c=Math.cos(rot),s=Math.sin(rot),out=pierSeawardSign(pier,map);
    const center={x:pier.x,z:pier.zCenter};
    const local=v=>close(v,center)<Math.max(8,pier.length*.5+3)&&piers.every(o=>o===pier||close(v,center)<=close(v,{x:o.x,z:o.zCenter}));
    const valid=(pose,spec,ignore=null)=>{
      const size=boatSize(spec);
      return isPierParkingClear(pose,size,map) &&
        !occupied.some(v=>v!==ignore&&parkingFootprintsOverlap(pose,size,v,boatSize(getVehicleSpec(v.modelId)),.35)) &&
        !colliders.some(o=>close(o,pose)<size.length+Math.hypot(o.halfW,o.halfD)&&
          parkingFootprintsOverlap(pose,size,{x:o.x,z:o.z,heading:o.heading||0},{width:o.halfW*2,length:o.halfD*2},.15));
    };
    const existing=occupied.find(v=>!assigned.has(v)&&getVehicleSpec(v.modelId).category==="watercraft"&&
      (v.ownerId===pier.id||local(v))&&valid(v,getVehicleSpec(v.modelId),v));
    if(existing){existing.pierSupplyId=pier.id;assigned.add(existing);continue;}
    const picked=pickWeightedVehicle(rng,{pool:"water",category:"watercraft"});
    let found=null;
    for(const modelId of new Set([picked?.modelId,"speedboat","jetSki"].filter(Boolean))){
      const spec=getVehicleSpec(modelId),{width}=boatSize(spec);
      if(spec.category!=="watercraft")continue;
      choose:for(const margin of [.5,.9,1.55,2.6])for(const a of [.24,.43,.12,.58,-.05,.73])for(const side of [1,-1]){
        const lateral=side*(pier.width*.5+width*.5+margin),along=pier.length*a*out;
        const x=Math.round((pier.x+c*lateral+s*along)*100)/100;
        const z=Math.round((pier.zCenter-s*lateral+c*along)*100)/100;
        const {heading}=faceBerthOffshore({x,z,heading:rot+(out<0?Math.PI:0)},map);
        const pose={x,z,heading:Math.round(heading*1000)/1000};
        if(!valid(pose,spec))continue;
        found={...pose,modelId,colorHex:picked?.modelId===modelId?picked.colorHex??null:null,pierSupplyId:pier.id};
        break choose;
      }
      // A pier can have both sides pinched by a shore edge or neighboring
      // dock. A crosswise berth just off its wet tip is still reachable.
      if(!found) tip:for(const clearance of [2.2,2.75,3.2,3.9,4.6])for(const lateral of [0,.85,-.85,1.7,-1.7]){
        const along=(pier.length*.5+clearance)*out;
        const x=Math.round((pier.x+c*lateral+s*along)*100)/100;
        const z=Math.round((pier.zCenter-s*lateral+c*along)*100)/100;
        for(const desired of [rot+Math.PI/2,rot+(out<0?Math.PI:0)]){
          const {heading}=faceBerthOffshore({x,z,heading:desired},map);
          const pose={x,z,heading:Math.round(heading*1000)/1000};
          if(!valid(pose,spec))continue;
          found={...pose,modelId,colorHex:picked?.modelId===modelId?picked.colorHex??null:null,pierSupplyId:pier.id};
          break tip;
        }
      }
      if(found)break;
    }
    if(found){vehicles.push(found);occupied.push(found);assigned.add(found);}
  }
}
