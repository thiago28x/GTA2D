import {test,expect} from "bun:test";
import raw from "../../data/island-maps/vice-key-1.json" with {type:"json"};
import {normalizeIslandMap} from "../../shared/island-map-schema.js";
import {resolveMapGround,pointInParts} from "../../shared/ground-resolver.js";
import {isTrailerParkingTarget,trailerParkingWorld,trailerBayPoints,TRAILER_BAY_WIDTH,TRAILER_BAY_LENGTH} from "../../shared/trailer-parking.js";
import {validatePropertyPlacements} from "../../shared/property-map-validation.js";
import {listProperties} from "../../shared/property-catalog.js";
import {resolveBuildingParkingSpot} from "../../shared/building-parking.js";
const map=normalizeIslandMap(raw,"vice-key-1");
test("all Map 1 trailers have safe full-size parking or deliberately no bay",()=>{
  const entries=map.objects.filter(e=>!e.deleted&&isTrailerParkingTarget(e));
  const ground=resolveMapGround(map);
  expect(entries.length).toBe(11);
  expect(entries.filter(e=>e.trailerParking===false).map(e=>e.id).sort()).toEqual(["vk-lot-192","vk-lot-79"]);
  for(const e of entries){
    const bay=trailerParkingWorld(e);
    expect(resolveBuildingParkingSpot(e,{map})).toEqual(bay);
    if(!bay)continue;
    expect(bay.width).toBe(TRAILER_BAY_WIDTH);
    expect(bay.length).toBe(TRAILER_BAY_LENGTH);
    expect(trailerBayPoints(bay).every(([x,z])=>pointInParts(x,z,ground.owners.find(o=>o.id===e.id).lot)&&!pointInParts(x,z,ground.roadReserve,.12))).toBe(true);
    expect(ground.driveways.some(d=>d.objectId===e.id&&d.material==="gravel")).toBe(true);
    const deed=listProperties(map).find(p=>p.placementId===e.id);
    if(deed){expect(deed.garagePoint.spawnHeading).toBeCloseTo(bay.heading);expect(deed.garagePoint.spawnX).toBeCloseTo(bay.x);expect(deed.garagePoint.spawnZ).toBeCloseTo(bay.z);}
  }
  expect(validatePropertyPlacements(map)).toEqual([]);
});
test("unsafe parking override is rejected before map save",()=>{
  const changed={...map,objects:map.objects.map(e=>e.id==="vk-lot-78"?{...e,trailerParking:{x:0,z:20,heading:0}}:e)};
  expect(validatePropertyPlacements(changed).some(s=>s.includes("vk-lot-78")&&s.includes("trailer parking"))).toBe(true);
});
