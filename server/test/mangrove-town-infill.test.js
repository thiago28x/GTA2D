import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { validateIslandMap } from "../../shared/island-map-schema.js";
import { isOnLandOrBridge, isOnPier } from "../../shared/island-math.js";
import { protectionAt } from "../../shared/island-zones.js";
import { resolveMapGround } from "../../shared/ground-resolver.js";
import { canPlayerMoveTo, vehicleObstacle } from "../../shared/player-physics.js";
import { sampleWalkway } from "../../shared/island-walks.js";

const json = name => JSON.parse(readFileSync(new URL("../../data/"+name,import.meta.url)));
const raw = json("island-maps/mangrove-bay-2.json");
const plan = json("mangrove-mission-sites.json");
const npcIds = new Set(json("npcs.json").npcs.map(npc=>npc.id));
const checked = validateIslandMap(raw,plan.regionId);
const map = checked.map;
const newObject = o => /^(?:zone-infill-|mb2-(?:west|east)-)/.test(o.id);
const additions = map.objects.filter(newObject);
const newIds = new Set(additions.map(o=>o.id));
const base = {...map,objects:map.objects.filter(o=>!newObject(o))};
const layout = buildIslandStaticLayout({map});
const vehicles = layout.initialParkedVehicles.map(vehicleObstacle);
const walkable = (x,z) => canPlayerMoveTo(x,z,layout.colliders,vehicles,.42,.55,{map});
const clearance = (c,x,z) => Math.hypot(Math.max(0,Math.abs(c.x-x)-c.halfW), Math.max(0,Math.abs(c.z-z)-c.halfD));

test("all seven Mangrove infill lots keep their buildings, approaches and explicit empty parking lists", () => {
  expect(checked.ok).toBe(true);
  const expected = ["mb-laundry","mb-home","mb-ridge","fishStand","juiceStand","ref1","trailer_gulfstream"];
  const buildings = additions.filter(o=>o.category==="building");
  expect(buildings.map(o=>o.assetType)).toEqual(expected.map(id=>"house:"+id));
  const ground = resolveMapGround(map);
  for (const lot of buildings) {
    expect(lot.parkingSpots).toEqual([]);
    expect(layout.buildingAnchors.some(a=>a.id===lot.id)).toBe(true);
    expect(ground.getOwner(lot.id)?.driveway?.target).toHaveLength(2);
  }
  expect(layout.initialParkedVehicles.some(v=>v.modelId==="airboat"&&Math.hypot(v.x-69.75,v.z-65.6)<5)).toBe(true);
});

test("infill does not reroll the existing car or boat parking", () => {
  for(const seed of [7,42,7777,9183]){
    expect(buildIslandStaticLayout({map,seed}).initialParkedVehicles)
      .toEqual(buildIslandStaticLayout({map:base,seed}).initialParkedVehicles);
  }
});

test("the Chapter 2 sites remain clear planning reservations, not runtime anchors", () => {
  expect(plan.status).toBe("planning-only");
  for(const site of plan.sites){
    expect(npcIds.has(site.npcId)).toBe(true);
    const [x,z] = site.position;
    if(site.nearbyObjectId) expect(map.objects.some(o=>o.id===site.nearbyObjectId&&!o.deleted)).toBe(true);
    if(site.walkwayId) expect(map.terrain.walkways.some(w=>w.id===site.walkwayId)).toBe(true);
    if(site.reserve) expect(protectionAt(map.zones,x,z)).toBe(site.reserve);
    if(site.surface==="pier") expect(isOnPier(x,z,0,map)).toBe(true);
    else expect(isOnLandOrBridge(x,z,0,map)).toBe(site.surface==="land");
    expect(layout.colliders.some(c=>clearance(c,x,z)<=site.radius)).toBe(false);
    for(const o of additions){
      expect(Math.hypot(o.pos[0]-x,o.pos[2]-z)).toBeGreaterThan(site.radius+1.5);
    }
  }
});

test("new footpaths remain inland and additions stay outside the named public walks", () => {
  const paths = map.terrain.walkways;
  const publicWalks = paths.filter(p=>["lowbank-west","lowbank-cove","lowbank-east"].includes(p.id));
  expect(publicWalks).toHaveLength(3);
  for(const path of paths.filter(p=>/^mb2-/.test(p.id))){
    const points=sampleWalkway(path.points,.5);
    expect(points.length).toBeGreaterThanOrEqual(2);
    for(const [x,z] of points) expect(walkable(x,z)).toBe(true);
  }
  for(const path of publicWalks) for(const [x,z] of sampleWalkway(path.points,1)){
    expect(layout.colliders.some(c=>newIds.has(c.ownerId)&&clearance(c,x,z)<path.width/2)).toBe(false);
  }
});

test("mission pedestrian routes work with the merged map and actual parked vehicles", () => {
  const approaches = {
    "carl-crooked-post": [[47,110.4],[53.5,110.4]],
    "kai-east-landing": [[96,44],[96,46],[96,48.2]],
    "travis-working-yard": [[-98,34],[-95.7,41],[-93,46],[-88,50],[-93.5,51],[-84.5,59.5],[-75,67]],
    "alvarez-market": [[-34.44,-23.98],[-37,-29]],
    "ramon-roadside": [[-43.236,-11.736],[-51,-13]],
  };
  for (const [id,route] of Object.entries(approaches)) {
    for(let i=1;i<route.length;i++){
      const [ax,az]=route[i-1],[bx,bz]=route[i];
      const steps=Math.ceil(8*Math.hypot(bx-ax,bz-az));
      for(let j=0;j<=steps;j++){
        const t=j/steps,x=ax+(bx-ax)*t,z=az+(bz-az)*t;
        if(!walkable(x,z)) throw Error(id+" approach blocked at "+x.toFixed(2)+","+z.toFixed(2));
      }
    }
  }
});
