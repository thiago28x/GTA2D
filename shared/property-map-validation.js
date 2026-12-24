// Full collision rebuild is for developer validation / map save, never per frame
// or per catalog request. Runtime recall separately checks transient obstructions.
import { buildIslandStaticLayout } from "./island-layout.js";
import { deriveDoors } from "./interiors.js";
import { listProperties, propertyPlacementIds } from "./property-catalog.js";
import { canPlayerMoveTo } from "./player-physics.js";
import { canMoveTo } from "./vehicle-physics.js";
import { roadFurnitureColliders, withStaticRoadLayout } from "./road-furniture.js";
import { registerStaticColliders } from "./static-collider-index.js";
import { isTrailerParkingTarget,trailerParkingWorld,trailerBayPoints } from "./trailer-parking.js";
import { resolveMapGround, pointInParts } from "./ground-resolver.js";

export function validatePropertyPlacements(map, { previousMap=null }={}) {
  const ids = propertyPlacementIds(map?.regionId);
  if (!ids.length) return [];
  return withStaticRoadLayout(map, () => validateMapProperties(map, previousMap, ids));
}

function validateMapProperties(map, previousMap, ids) {
  const errors=[], rows=listProperties(map), byId=new Map(rows.map(p=>[p.placementId,p]));
  const previousIds=previousMap ? listProperties(previousMap).map(p=>p.placementId) : ids;
  for (const id of previousIds) if (!byId.has(id))
    errors.push(id+": persistent deed address missing, duplicated, wrong exterior or interior disabled. Migrate deeds before removing it.");
  if (!rows.length) return errors;
  const {buildingAnchors,colliders,initialParkedVehicles}=buildIslandStaticLayout({map});
  const obstacles=registerStaticColliders(colliders.concat(roadFurnitureColliders(map)));
  const ground=resolveMapGround(map);
  if(ground)for(const entry of map.objects.filter(o=>!o.deleted&&isTrailerParkingTarget(o))){
    const bay=trailerParkingWorld(entry);
    if(!bay)continue;
    const lot=ground.owners.find(o=>o.id===entry.id)?.lot;
    if(!lot?.length || !trailerBayPoints(bay).every(([x,z])=>pointInParts(x,z,lot) &&
        !pointInParts(x,z,ground.roadReserve,.12) && canMoveTo(x,z,obstacles,.22,.25,map))){
      errors.push(entry.id+": trailer parking must fit on its lot, clear of road, sidewalk and obstructions.");
    }
  }
  const doors=new Map(deriveDoors(buildingAnchors).map(d=>[d.doorId,d]));
  const walk=(x,z)=>canPlayerMoveTo(x,z,obstacles,[],undefined,undefined,{map});
  for (const p of rows) {
    const id=p.placementId, g=p.garagePoint, door=doors.get(p.doorId);
    if (map.objects.some(o=>o.id===id && (o.garage?.enabled || o.dealership?.enabled))) {
      errors.push(id+": property garages cannot be sold separately or configured as a dealer.");
    }
    if (!door || door.type!==p.modelId || Math.hypot(door.x-p.x,door.z-p.z)>.01 || !walk(door.x,door.z))
      errors.push(id+": the correct home entrance must be walkable.");
    if (!walk(g.x,g.z)) errors.push(id+": garage interaction point is not walkable.");
    // Conservative real-car footprint and 4 m clearance, including marked
    // parking on this map. A transient player/traffic blocker is NOT a map error.
    for (let d=0; d<=4; d+=.5) {
      const x=g.spawnX+Math.sin(g.spawnHeading)*d,z=g.spawnZ+Math.cos(g.spawnHeading)*d;
      if (!canMoveTo(x,z,obstacles,1.9,.5,map) ||
          initialParkedVehicles.some(v=>Math.hypot(v.x-x,v.z-z)<4.0)) {
        errors.push(id+": driveway spawn/exit obstructed at "+d+" m. Keep at least 4 m of outward clearance."); break;
      }
    }
  }
  return errors;
}
