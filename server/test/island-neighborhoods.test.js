import {expect,test} from "bun:test";
import {REGIONS} from "../../shared/regions.js";
import {ZONE_BY_ID,zoneCellCount} from "../../shared/island-zones.js";
import {loadRegionMap} from "../world/map-loader.js";
import {buildIslandStaticLayout} from "../../shared/island-layout.js";
import {sampleWalkway} from "../../shared/island-walks.js";
import {canPlayerMoveTo,vehicleObstacle} from "../../shared/player-physics.js";
import {getRoadLayout} from "../../shared/road-furniture.js";
import {isOnLandOrBridge,onCustomLand} from "../../shared/island-math.js";

const civic=["house:hospital","house:policeStation","house:fireStation"];

for(const r of REGIONS){
  test(r.name+" has native civic buildings, zoned neighborhoods and valid new emergency parking",()=>{
    const map=loadRegionMap(r.id);
    const layout=buildIslandStaticLayout({map});
    const zones=new Set(Object.values(map.zones?.cells??{}));
    expect(zoneCellCount(map.zones)).toBeGreaterThan(50);
    expect(zones.size).toBeGreaterThanOrEqual(4);
    expect(zones.has("civic")).toBe(true);
    for(const type of civic){
      const found=map.objects.filter(o=>o.source==="added"&&!o.deleted&&o.assetType===type);
      expect(found.length).toBeGreaterThanOrEqual(1);
      expect(found.some(o=>layout.colliders.some(c=>c.x===o.pos[0]&&c.z===o.pos[2]))).toBe(true);
    }
    for(const o of map.objects.filter(o=>o.id.startsWith("zn-")&&o.assetType?.startsWith("car:"))){
      expect(layout.initialParkedVehicles.some(v=>v.modelId===o.assetType.slice(4)&&v.x===o.pos[0]&&v.z===o.pos[2]),o.id).toBe(true);
    }
  });
}

test("civic and keep-open zones are reserved rather than residential/commercial auto-populate",()=>{
  for(const x of ["civic","greenbelt","industrial"])expect(ZONE_BY_ID[x].mode).toBe("reserved");
});

test("Mangrove's new road, tidal walks, piers and fishing businesses are accessible",()=>{
  const map=loadRegionMap("mangrove-bay-2");
  const l=buildIslandStaticLayout({map});
  const vehicles=l.initialParkedVehicles.map(vehicleObstacle);
  expect(map.objects.some(o=>o.id==="mb-fishing-coop"&&o.assetType==="house:mb-coop")).toBe(true);
  expect(map.objects.some(o=>o.id==="mb-last-ferry-galley"&&o.assetType==="house:mb-chowder")).toBe(true);
  expect(map.objects.filter(o=>o.id.startsWith("mb-public-pier-"))).toHaveLength(3);
  expect(map.terrain.walkways).toHaveLength(3);
  for(const w of map.terrain.walkways)for(const [x,z] of sampleWalkway(w.points)){
    expect(onCustomLand(x,z,.28,map.terrain),w.id).toBe(true);
    expect(canPlayerMoveTo(x,z,l.colliders,vehicles,.45,.55,{allowWater:true,map}),w.id).toBe(true);
  }
  const {sampledRoads,junctions}=getRoadLayout(map);
  const road=sampledRoads.find(r=>r.road.id==="mb-lowbank-road");
  expect(road.samples.every(([x,z])=>isOnLandOrBridge(x,z,.1,map))).toBe(true);
  expect(junctions.filter(j=>j.arms.some(a=>a.roadId==="mb-lowbank-road")).length).toBeGreaterThanOrEqual(2);
});
