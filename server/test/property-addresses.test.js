import { expect, test } from "bun:test";
import raw from "../../data/island-maps/vice-key-1.json" with {type:"json"};
import {listProperties,getProperty,propertyPlacementIds,propertyForPlacement} from "../../shared/property-catalog.js";
import {trailerParkingLocal} from "../../shared/trailer-parking.js";
import {validatePropertyPlacements} from "../../shared/property-map-validation.js";
import {normalizeIslandMap,validateIslandMap} from "../../shared/island-map-schema.js";
import {deriveDoors} from "../../shared/interiors.js";
import {buildIslandStaticLayout} from "../../shared/island-layout.js";
import {extractGaragesFromMap} from "../../shared/vehicle-ownership.js";

const region="vice-key-1", map=normalizeIslandMap(raw,region);
const story="vk-lot-15", starter="vk-lot-78";
const entry=id=>map.objects.find(o=>o.id===id);
const update=(id,patch)=>({...map,objects:map.objects.map(o=>o.id===id?{...o,...patch}:o)});
test("only explicitly authored physical Map 1 addresses are eligible; artwork, clone, and NPC addresses do not create deeds",()=>{
  const rows=listProperties(map);
  expect(rows.map(p=>p.placementId)).toEqual(propertyPlacementIds(region));
  expect(rows.length).toBe(10);
  expect(rows.filter(p=>p.storyOnly).map(p=>[p.placementId,p.capacity,p.cashPrice,p.heatPrice])).toEqual([[story,1,0,0]]);
  expect(rows.filter(p=>p.heatPrice>0).length).toBe(2);
  expect(rows.filter(p=>!p.heatPrice && p.capacity===2).length).toBe(2);
  expect(rows.filter(p=>/travis|jake|mansion/i.test(p.modelId))).toEqual([]);
  const outdoors=rows.filter(p=>p.storageKind==="outdoor");
  expect(outdoors.map(p=>p.placementId).sort()).toEqual([story,starter].sort());
  for(const p of outdoors) {
    expect(p.capacity).toBe(1);
    expect(p.garage.storageKind).toBe("outdoor");
    const bay=trailerParkingLocal(entry(p.placementId));
    expect(p.garage.spawnOffset).toEqual([bay.x,bay.z]);
    expect(p.garage.spawnHeadingOffset).toBe(bay.heading);
  }
  expect(rows.filter(p=>!p.storyOnly).map(p=>p.cashPrice).sort((a,b)=>a-b)[0]).toBe(7000);
  expect(listProperties({...map,regionId:"mangrove-bay-2"})).toEqual([]);
  expect(listProperties({...map,regionId:"mangrove-bay-2"},region)).toEqual([]);
  const placement=entry(starter),id=region+":"+starter;
  expect(getProperty(map,region,starter)).toBeNull();
  expect(getProperty(map,region,id)?.modelId).toBe("trailer_gulfstream");
  expect(getProperty({...map,objects:[...map.objects,placement]},region,id)).toBeNull();
  for(const changes of [{deleted:true},{category:"prop"},{source:"clone"},{interior:{enabled:false}},
      {assetType:"house:detailed_jake_blue_stilt"},{pos:[NaN,0,0]},{scale:0}]) {
    expect(propertyForPlacement({...placement,...changes},region)).toBeNull();
  }
  expect(propertyForPlacement({...placement,id:"new-copy"},region)).toBeNull();
});

test("stable IDs follow the moved front door and scaled/rotated driveway, not the display name/coordinates",()=>{
  const p=propertyForPlacement(entry("added-7-house-buttonwood-bend"),region);
  const rawEntry={...entry(p.placementId),pos:[29,0,31],rotY:Math.PI/2,scale:1.3,name:"Renamed look"};
  const moved=propertyForPlacement(rawEntry,region);
  expect(moved.id).toBe(p.id);expect(moved.doorId).toBe(p.doorId);expect(moved.garageId).toBe(p.garageId);
  expect(moved.garagePoint.spawnX).toBeCloseTo(29+1.3*p.garage.spawnOffset[1],8);
  expect(moved.garagePoint.spawnZ).toBeCloseTo(31-1.3*p.garage.spawnOffset[0],8);
  expect(moved.garagePoint.spawnHeading).toBeCloseTo(Math.PI/2+p.garage.spawnHeadingOffset,8);
  expect(moved.garage.spawnHeadingOffset).not.toBe(0);
});

test("authoritative exterior, private garage, driveway spawn and four metres of escape agree on every address",()=>{
  const doors=deriveDoors(buildIslandStaticLayout({map}).buildingAnchors);
  const garages=extractGaragesFromMap(map);
  expect(validatePropertyPlacements(map)).toEqual([]);
  for(const p of listProperties(map)) {
    const matching=doors.find(d=>d.doorId===p.doorId);
    expect([matching.type,matching.x,matching.z]).toEqual([p.modelId,p.x,p.z]);
    const garage=garages.find(g=>g.id===p.garageId);
    expect(garage.propertyId).toBe(p.id);expect(garage.garage.capacity).toBe(p.capacity);
    expect(garage.garage.allowedKinds).toEqual(["car"]);
  }
  expect(garages.find(g=>g.id==="vk-public-garage-1").garage.capacity).toBe(4);
});

test("deletion, blocked entrance/driveway, and standalone garage cannot be saved over a deed",()=>{
  const before=listProperties(map).find(p=>p.placementId===starter);
  for(const [patch,value] of [[{deleted:true},"missing"],[{garage:{enabled:true}},"separately"],[{pos:[999,0,999]},"obstructed"]]) {
    const errors=validatePropertyPlacements(update(starter,patch),{previousMap:map});
    expect(errors.some(s=>s.startsWith(starter+":") && s.includes(value))).toBe(true);
  }
  const block={source:"added",category:"building",assetType:"house:jacaranda_ranch",id:"bad-infill",
    pos:[before.garagePoint.spawnX,0,before.garagePoint.spawnZ],rotY:0,scale:1,seed:77};
  const overlaps=validatePropertyPlacements({...map,objects:[...map.objects,block]});
  expect(overlaps.some(s=>s.startsWith(starter+":") && s.includes("obstructed"))).toBe(true);
});
test("editor pricing round trips without granting a deed, changing its tier, selling the story home or minting slots",()=>{
  const pricing={cashPrice:7600,heatPrice:0};
  const checked=validateIslandMap(update(starter,{propertyPricing:pricing}),region);
  expect(checked.ok).toBe(true);
  expect(getProperty(checked.map,region,region+":"+starter).cashPrice).toBe(7600);
  for(const [id,invalid] of [[starter,{cashPrice:0,heatPrice:0}],[starter,{...pricing,heatPrice:10}],
    [starter,{...pricing,capacity:20}],[story,pricing],["unknown",pricing]]) {
    const draft=update(id==="unknown"?starter:id,{...(id==="unknown"?{id}:{}),propertyPricing:invalid});
    expect(validateIslandMap(draft,region).ok).toBe(false);
  }
});
