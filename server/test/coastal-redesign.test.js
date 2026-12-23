import clip from "../../game3d/vendor/polygon-clipping.js";
import {resolveGround,partsArea} from "../../shared/ground-resolver.js";
import {PRESETS} from "../../buildings3d/recipes.js";
import {detailHouseRecipe} from "../../buildings3d/house-details.js";
import {sampleFoliageBrush} from "../../shared/foliage-brush.js";
import { sampleWalkway } from "../../shared/island-walks.js";
import { expect, test } from "bun:test";
import { getRoadLayout, getLampSpots, roadFurnitureColliders } from "../../shared/road-furniture.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import {canPlayerMoveTo} from "../../shared/player-physics.js";
import { isOnLandOrBridge, landHeight } from "../../shared/island-math.js";
import { getRoadTypeSpec, closestPointOnSegment2D } from "../../shared/road-network.js";
import { REGIONS } from "../../shared/regions.js";
import { loadRegionMap } from "../world/map-loader.js";

for (const id of ["vice-key-1", "mangrove-bay-2"]) {
  test(id + ": native streets, authored parking policy and lights use road poles", () => {
    const map = loadRegionMap(id);
    const { sampledRoads, poles, junctions } = getRoadLayout(map);
    const { buildingAnchors } = buildIslandStaticLayout({ map });
    expect(map.terrain.noParkedVehicles).toBe(true); // procedural shoulder parking disabled; authored parking and roadblocks valid
    expect(map.objects.some(o => !o.deleted && o.assetType === "streetlight")).toBe(false);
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
    if (id === "mangrove-bay-2") expect(closes.length).toBeGreaterThan(0);
    else {
      const beachLane = sampledRoads.filter(({ id }) => id === "vk-jake-beach-lane");
      expect(sampledRoads.length).toBeGreaterThan(0);
      expect(beachLane).toHaveLength(1);
      expect(beachLane[0].road).toMatchObject({ type: "sand", sidewalk: "none", poles: false });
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

test("Vice Key's authored shortcut paths meet different roads and stay off buildings", () => {
  const m=loadRegionMap("vice-key-1");
  const roads=getRoadLayout(m).sampledRoads;
  const {colliders}=buildIslandStaticLayout({map:m});
  const paths=m.terrain.walkways.filter(w=>w.id.startsWith("vk-polish-crosscut-"));
  expect(paths.length).toBeGreaterThan(0);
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
      expect(canPlayerMoveTo(x,z,colliders,[],.45,.55,{map:m}),w.id).toBe(true);
    }
  }
});

test("Vice Key authored parking is adjacent to streets and retains its parent buildings", () => {
  const map=loadRegionMap("vice-key-1");
  const {sampledRoads}=getRoadLayout(map);
  expect(sampledRoads.some(r=>r.road.sidewalk==="standard")).toBe(true);
  const spaces=map.objects.filter(o=>o.category==="flat"&&!o.deleted&&/^vk-street-(drive|guest)-/.test(o.id));
  expect(spaces.filter(o=>o.assetType==="house:rh-porch-walk").length).toBeGreaterThan(0);
  expect(spaces.filter(o=>o.assetType==="house:rh-guestpair").length).toBeGreaterThan(0);
  const ground=resolveGround(map);
  for(const o of spaces){
    const surface=ground.getSurface(o.id);
    if(!surface?.allowed?.length)continue; // completely clipped decoration is not a parking bay
    expect(partsArea(clip.intersection(surface.allowed,ground.roadReserve)),o.id).toBeLessThan(.0001);
    expect(partsArea(clip.difference(surface.allowed,ground.land)),o.id).toBeLessThan(.0001);
    // Nearly clipped historic paint is not a usable car bay; live vehicle placements
    // have their own strict road/footprint tests in island-maps and parking-spots.
    if(partsArea(surface.allowed)>1)expect(map.objects.some(p=>p.id===o.parentId&&!p.deleted&&p.category==="building"),o.id).toBe(true);
  }
  expect(map.terrain.noParkedVehicles).toBe(true);
});

test("Vice Key house aprons do not replace parking or spill into one another", () => {
  const m=loadRegionMap("vice-key-1");
  const ground=resolveGround(m);
  const parents=new Set();
  const aprons=m.objects.filter(o=>o.id.startsWith("vk-home-pad-")&&!o.deleted);
  const parking=m.objects.filter(o=>/^vk-street-(drive|guest)-/.test(o.id)&&!o.deleted);
  expect(aprons.length).toBeGreaterThan(0);
  const checked=[];
  for(const o of aprons){
    const surface=ground.getSurface(o.id);
    expect(surface?.allowed.length,o.id).toBeGreaterThan(0);
    expect(parents.has(o.parentId),o.id).toBe(false);
    parents.add(o.parentId);
    expect(m.objects.some(b=>b.id===o.parentId&&b.category==="building"&&!b.deleted)).toBe(true);
    const intersects=(parts)=>parts?.length?partsArea(clip.intersection(surface.allowed,parts)):0;
    expect(intersects(ground.roadReserve),o.id).toBeLessThan(.0001);
    for(const park of parking)expect(intersects(ground.getSurface(park.id)?.allowed),park.id).toBeLessThan(.0001);
    for(const other of checked)expect(intersects(other),o.id).toBeLessThan(.0001);
    checked.push(surface.allowed);
  }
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
