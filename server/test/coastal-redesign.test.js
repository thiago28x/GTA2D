import {box,overlaps,streetGeometry} from "../../scripts/fit-vice-key-streets.mjs";
import {getHarborAsset} from "../../shared/rust-harbor.js";
import {PRESETS} from "../../buildings3d/recipes.js";
import {detailHouseRecipe} from "../../buildings3d/house-details.js";
import {sampleFoliageBrush} from "../../shared/foliage-brush.js";
import { sampleWalkway } from "../../shared/island-walks.js";
import { expect, test } from "bun:test";
import { getRoadLayout, getLampSpots, roadFurnitureColliders } from "../../shared/road-furniture.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { isOnLandOrBridge, landHeight } from "../../shared/island-math.js";
import { getRoadTypeSpec, closestPointOnSegment2D } from "../../shared/road-network.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { REGIONS } from "../../shared/regions.js";
import { loadRegionMap } from "../world/map-loader.js";

for (const id of ["vice-key-1", "mangrove-bay-2"]) {
  test(id + ": native streets, no static road vehicles, and lights use road poles", () => {
    const map = loadRegionMap(id);
    const { sampledRoads, poles, junctions } = getRoadLayout(map);
    const { initialParkedVehicles, buildingAnchors } = buildIslandStaticLayout({ map });
    expect(initialParkedVehicles.every(v => getVehicleSpec(v.modelId).category === "watercraft")).toBe(true);
    expect(map.objects.some(o => !o.deleted && (o.category === "car" || o.assetType === "streetlight"))).toBe(false);
    expect(sampledRoads.every(r => r.road.sidewalk !== "boardwalk")).toBe(true);
    expect(buildingAnchors.length).toBeGreaterThan(35);
    expect(map.terrain.walkways.length).toBeGreaterThan(10);
    expect(map.terrain.walkways.every(w => w.surface !== "boardwalk")).toBe(true);
    const lights = getLampSpots(map, poles);
    expect(lights.length).toBeGreaterThan(15);
    expect(lights.length).toBe(poles.length);
    expect(roadFurnitureColliders(map).length).toBe(poles.length);
    for (const light of lights) {
      expect(light.onUtilityPole).toBe(true);
      const closest = Math.min(...sampledRoads.flatMap(r => r.samples.slice(1).map((p,i)=>
        closestPointOnSegment2D(light.x,light.z,...r.samples[i],...p).dist)));
      expect(closest).toBeLessThan(7);
    }
    expect(getRoadTypeSpec("lane").width).toBeLessThan(getRoadTypeSpec("residential").width);
    const closes = sampledRoads.filter(({road})=>road.id.startsWith("mb-")&&road.culDeSacEnd);
    if (id === "mangrove-bay-2") expect(closes.length).toBe(6);
    else {
      const beachLane = sampledRoads.filter(({ id }) => id === "vk-jake-beach-lane");
      expect(sampledRoads.filter(({ id }) => id !== "vk-jake-beach-lane")).toHaveLength(24);
      expect(beachLane).toHaveLength(1);
      expect(beachLane[0].road).toMatchObject({ type: "dirt", sidewalk: "none", poles: false });
      expect(beachLane[0].samples.every(point => isOnLandOrBridge(...point, 0, map))).toBe(true);
      expect(junctions.some(({ arms }) => arms.some(({ roadId }) => roadId === beachLane[0].id))).toBe(true);
    }
    for (const road of closes) {
      expect(junctions.filter(j=>j.arms.some(a=>a.roadId===road.id)).length,road.id).toBe(1);
      expect(road.samples.every(p=>isOnLandOrBridge(...p,0,map)),road.id).toBe(true);
    }
  });
}

test("graded islands have gentle inland relief without raising their coastline", () => {
  const flatIslands = new Set(["vice-key-1", "mangrove-bay-2"]);
  for (const {id} of REGIONS) {
    const map=loadRegionMap(id);
    const t=map.terrain;
    expect(t.polygon.every(p=>landHeight(...p,map)===0),id).toBe(true);
    if (flatIslands.has(id)) {
      expect(t.elevationZones?.length ?? 0, id).toBe(0);
      continue;
    }
    expect(t.elevationZones?.length,id).toBeGreaterThan(0);
    expect(t.elevationZones.some(({bounds:[l,t,r,b]})=>landHeight((l+r)*.5,(t+b)*.5,map)>1),id).toBe(true);
  }
});

test("Vice Key's four districts are substantial and mostly contiguous", () => {
  const m=loadRegionMap("vice-key-1"), {cells,protected:reserved}=m.zones;
  const ids=["housing-budget","commercial-budget","commercial-premium","housing-rich"];
  const sizes=new Map();
  for(const id of ids){
    const pending=new Set(Object.keys(cells).filter(k=>cells[k]===id));
    const total=pending.size;let largest=0;
    sizes.set(id,total);
    while(pending.size){
      const first=pending.values().next().value,queue=[first]; pending.delete(first);
      for(let i=0;i<queue.length;i++){
        const [x,z]=queue[i].split(",").map(Number);
        for(const [a,b] of [[x-1,z],[x+1,z],[x,z-1],[x,z+1]]){
          const k=a+","+b;if(pending.delete(k))queue.push(k);
        }
      }
      largest=Math.max(largest,queue.length);
    }
    expect(total,id).toBeGreaterThan(70);
    expect(largest/total,id).toBeGreaterThan(.85);
  }
  expect(sizes.get("commercial-premium")).toBeLessThan(sizes.get("commercial-budget"));
  expect(Object.values(reserved).filter(k=>k==="civic").length).toBeGreaterThanOrEqual(18);
});

test("Vice Key's nine shortcut paths meet different roads and stay off buildings", () => {
  const m=loadRegionMap("vice-key-1");
  const roads=getRoadLayout(m).sampledRoads;
  const {colliders}=buildIslandStaticLayout({map:m});
  const paths=m.terrain.walkways.filter(w=>w.id.startsWith("vk-polish-crosscut-"));
  expect(paths).toHaveLength(9);
  const d=(x,z,road)=>Math.min(...road.samples.slice(1).map((p,i)=>
    closestPointOnSegment2D(x,z,...road.samples[i],...p).dist))-road.width/2;
  const nearest=(x,z)=>roads.map(r=>[r.id,d(x,z,r)]).sort((a,b)=>a[1]-b[1])[0];
  for(const w of paths){
    const a=nearest(...w.points[0]),b=nearest(...w.points.at(-1));
    expect(a[0],w.id).not.toEqual(b[0]);
    expect(a[1],w.id).toBeLessThan(2);
    expect(b[1],w.id).toBeLessThan(2);
    for(const [x,z] of sampleWalkway(w.points)){
      expect(isOnLandOrBridge(x,z,.75,m),w.id).toBe(true);
      expect(colliders.some(c=>Math.abs(c.x-x)<c.halfW+.60&&Math.abs(c.z-z)<c.halfD+.60),w.id).toBe(false);
    }
  }
});

test("Vice Key parking is empty, adjacent to streets, and surrounded by sidewalks", () => {
  const map=loadRegionMap("vice-key-1");
  const {sampledRoads}=getRoadLayout(map);
  expect(sampledRoads.every(r=>r.road.sidewalk==="standard")).toBe(true);
  const spaces=map.objects.filter(o=>o.category==="flat"&&!o.deleted&&/^vk-street-(drive|guest)-/.test(o.id));
  expect(spaces.filter(o=>o.assetType==="house:rh-porch-walk").length).toBeGreaterThan(45);
  expect(spaces.filter(o=>o.assetType==="house:rh-guestpair").length).toBeGreaterThan(3);
  for(const o of spaces){
    const [, ,z]=o.pos,x=o.pos[0];
    const clearance=sampledRoads.flatMap(r=>r.samples.slice(1).map((b,i)=>
      closestPointOnSegment2D(x,z,...r.samples[i],...b).dist-r.width/2))
      .reduce((m,d)=>Math.min(m,d),Infinity);
    expect(clearance,o.id).toBeGreaterThan(2.3);
    expect(clearance,o.id).toBeLessThan(7);
    expect(isOnLandOrBridge(x,z,2,map),o.id).toBe(true);
    expect(map.objects.some(p=>p.id===o.parentId&&!p.deleted&&p.category==="building"),o.id).toBe(true);
  }
  expect(buildIslandStaticLayout({map}).initialParkedVehicles.every(v => getVehicleSpec(v.modelId).category === "watercraft")).toBe(true);
  expect(map.objects.filter(o=>!o.deleted&&o.id.startsWith("vk-street-road-green-")).length).toBeGreaterThan(130);
  expect(map.objects.find(o=>o.id==="laurel-inn").assetType).toBe("house:colony_deco_street");
});

test("Vice Key house aprons do not replace parking or spill into one another", () => {
  const m=loadRegionMap("vice-key-1");
  const geometry=streetGeometry(m);
  const parents=new Set();
  const aprons=m.objects.filter(o=>o.id.startsWith("vk-home-pad-")&&!o.deleted);
  const useBox=o=>{
    const p=getHarborAsset(o.assetType);
    return box(o.pos[0],o.pos[2],p.w*o.scale,p.d*o.scale,o.rotY);
  };
  const parking=m.objects.filter(o=>/^vk-street-(drive|guest)-/.test(o.id)&&!o.deleted).map(useBox);
  const checked=[];
  for(const o of aprons){
    const q=useBox(o);
    expect(parents.has(o.parentId),o.id).toBe(false);
    parents.add(o.parentId);
    expect(m.objects.some(b=>b.id===o.parentId&&b.category==="building"&&!b.deleted)).toBe(true);
    expect(parking.some(p=>overlaps(p,q,.16)),o.id).toBe(false);
    expect(checked.some(p=>overlaps(p,q,.16)),o.id).toBe(false);
    expect(geometry.strips.some(p=>overlaps(p,q,.05)),o.id).toBe(false);
    checked.push(q);
  }
  expect(aprons.length).toBe(118);
  expect(m.objects.filter(o=>o.assetType?.startsWith("house:detailed_")&&!o.deleted).length).toBeGreaterThan(110);
  expect(m.objects.filter(o=>o.id.startsWith("vk-home-yard-")&&!o.deleted).length).toBeGreaterThan(240);
  const brush=m.objects.filter(o=>o.id.startsWith("vk-home-brush-")&&!o.deleted);
  const bins=new Set(brush.map(o=>Math.floor((o.pos[0]+240)/90)));
  expect(bins.size).toBe(6);
  expect(brush.length).toBeGreaterThan(230);
});

test("preview-style variation preserves house dimensions and brush sampling is repeatable", () => {
  const base=PRESETS.ref6;
  const a=detailHouseRecipe(base,23945);
  expect(a.mainWing).toEqual(base.mainWing);
  expect(a.features.doorAwning).toBe(true);
  expect(a.features.tvAntenna).toBe(true);
  expect(a.features.yardBase).toBe(false);
  expect(detailHouseRecipe(base,23945)).toEqual(a);
  const a1=sampleFoliageBrush(12,-8,4,{random:()=>.25});
  const a2=sampleFoliageBrush(12,-8,4,{random:()=>.25});
  expect(a1).toEqual(a2);
  expect(Math.hypot(a1.x-12,a1.z+8)).toBeLessThan(4);
});
