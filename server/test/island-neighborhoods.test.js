import {expect,test} from "bun:test";
import {REGIONS} from "../../shared/regions.js";
import {ZONE_BY_ID,ZONE_TYPES,zoneCellCount,districtAt,protectionAt} from "../../shared/island-zones.js";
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
    const requiredDistricts=["commercial-budget","commercial-premium","housing-budget","housing-rich"];
    for(const id of requiredDistricts) expect(zones.has(id),id).toBe(true);
    expect([...zones].every(id=>ZONE_TYPES.some(z=>z.id===id))).toBe(true);
    expect(Object.values(map.zones.protected)).toContain("civic");
    const totals=Object.values(map.zones.cells).reduce((m,id)=>(m[id]=(m[id]??0)+1,m),{});
    for(const [id,area] of Object.entries(totals))if(requiredDistricts.includes(id)&&id!=="commercial-premium"){
      expect(totals["commercial-premium"]).toBeLessThan(area);
      expect(area/requiredDistricts.reduce((n,id)=>n+totals[id],0)).toBeGreaterThan(.18);
    }
    const premium=new Set(Object.keys(map.zones.cells).filter(k=>map.zones.cells[k]==="commercial-premium"));
    const count=premium.size;
    let largest=0;
    while(premium.size){
    const first=premium.values().next().value, queue=[first];premium.delete(first);
    for(let i=0;i<queue.length;i++){
      const [x,z]=queue[i].split(",").map(Number);
      for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const k=`${x+dx},${z+dz}`;if(premium.delete(k))queue.push(k);
      }
    }
    largest=Math.max(largest,queue.length);
    }
    expect(largest/count).toBeGreaterThanOrEqual(.85);
    // Active story/civic locations are authored, not mandated on unfinished islands.
    const requiredCivic = r.id==="mangrove-bay-2"?civic.slice(0,2):r.id==="emerald-keys-9"?[]:civic;
    for(const type of civic){
      const found=map.objects.filter(o=>o.source==="added"&&!o.deleted&&o.assetType===type);
      if(requiredCivic.includes(type))expect(found.length,type).toBeGreaterThanOrEqual(1);
      for(const o of found)expect(layout.colliders.some(c=>c.x===o.pos[0]&&c.z===o.pos[2]),o.id).toBe(true);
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
  const tidalWalks = map.terrain.walkways.filter(w => w.id.startsWith("lowbank-"));
  expect(tidalWalks).toHaveLength(3);
  for(const w of tidalWalks)for(const [x,z] of sampleWalkway(w.points)){
    expect(onCustomLand(x,z,.28,map.terrain),w.id).toBe(true);
    expect(canPlayerMoveTo(x,z,l.colliders,vehicles,.45,.55,{allowWater:true,map}),w.id).toBe(true);
  }
  const {sampledRoads,junctions}=getRoadLayout(map);
  const road=sampledRoads.find(r=>r.road.id==="mb-lowbank-road");
  expect(road.samples.every(([x,z])=>isOnLandOrBridge(x,z,.1,map))).toBe(true);
  expect(junctions.filter(j=>j.arms.some(a=>a.roadId==="mb-lowbank-road")).length).toBeGreaterThanOrEqual(2);
});

for (const [id, fixtures] of Object.entries({
  "mangrove-bay-2": ["cove-rope", "tideglass", "netwalk-cottage", "zone-infill-03"],
  "pelican-strip-4": ["value-motor-court", "beach-watch", "lagoon-mobile", "south-villa"],
})) {
  test(id + " has a visible example of each district without building in a reserve", () => {
    const map = loadRegionMap(id);
    for (const [i, name] of fixtures.entries()) {
      const fixture = map.objects.find(o => o.id === (name.startsWith("zone-infill-")?name:"fd-"+name));
      expect(fixture, name).toBeDefined();
      const [x, , z] = fixture.pos;
      expect(districtAt(map.zones, x, z), name).toBe(
        ["commercial-budget", "commercial-premium", "housing-budget", "housing-rich"][i]
      );
      expect(Boolean(protectionAt(map.zones, x, z)), name).toBe(false);
    }
  });
}
