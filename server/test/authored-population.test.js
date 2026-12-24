import {test,expect} from "bun:test";
import {loadRegionMap} from "../world/map-loader.js";
import {normalizeIslandMap,validateIslandMap} from "../../shared/island-map-schema.js";
import {NpcManager} from "../../shared/npc-manager.js";
import {emptyPopulation,paintPopulation,normalizePopulation,populationCellKey,hasHumanOverride,planPopulation,MAX_WILDLIFE,MAX_AUTHORED_PEOPLE,WILDLIFE} from "../../shared/population-authoring.js";
import {visiblePedestrianRows,createSnapshotFrame} from "../../shared/room-snapshot-frame.js";
import {unpackPedestrian} from "../../shared/police-wire.js";
const style=(preset,count=1,schedule="always",behavior="wander")=>({preset,count,schedule,behavior});
const anchor=(id,x,z,preset,schedule="always",behavior="stand")=>({id,x,z,preset,schedule,behavior,heading:Math.PI/2});
const island=()=>({regionId:"vice-key-1",terrain:{polygon:[[-60,-40],[60,-40],[60,40],[-60,40]],beachStrokes:[{radius:6,points:[-45,39,45,39]}]},objects:[],roads:{paths:[]}});
test("map authoring schema round trips both independent layers and exact anchors",()=>{
 const population=emptyPopulation();population.anchors.push(anchor("first",10,12,"bouncer_club","night"));
 expect(paintPopulation(population,8,8,8,"humans",style("mix_beach",2))).toBe(true);
 expect(paintPopulation(population,8,8,8,"wildlife",style("wildlife_deer"))).toBe(true);
 expect(hasHumanOverride(population,8,8)).toBe(true);
 const map=normalizeIslandMap({...loadRegionMap("vice-key-1"),population});
 expect(validateIslandMap(JSON.parse(JSON.stringify(map))).map.population).toEqual(normalizePopulation(population));
 expect(paintPopulation(population,8,8,8,"humans",null)).toBe(true);
 expect(hasHumanOverride(population,8,8)).toBe(false);
 expect(population.wildlife["0,0"].preset).toBe("wildlife_deer");
 expect(validateIslandMap({...map,population:{...population,anchors:[anchor("invalid",0,0,"not-real")]}}).ok).toBe(false);
 expect(validateIslandMap({...map,population:{...population,wildlife:{"0,0":style("mix_beach")}}}).ok).toBe(false);
 expect(normalizeIslandMap({...map,population:emptyPopulation()}).population).toBeUndefined();
});
test("paint is deterministic, stable, bounded and separate from anchor count",()=>{
 const p=emptyPopulation();p.anchors=[anchor("guard",2,2,"bouncer_club")];
 for(let x=-20;x<20;x++)for(let z=-4;z<4;z++){p.humans[x+","+z]=style("mix_beach",4);p.wildlife[x+","+z]=style("wildlife_dog",4);}
 const a=planPopulation(p),b=planPopulation(p);
 expect(a).toEqual(b);expect(a.people).toHaveLength(MAX_AUTHORED_PEOPLE);expect(a.wildlife).toHaveLength(MAX_WILDLIFE);
 expect(a.people[0].preset).toBe("bouncer_club");expect(a.capped).toBeGreaterThan(0);
 expect(new Set([...a.people,...a.wildlife].map(v=>v.id)).size).toBe(MAX_AUTHORED_PEOPLE+MAX_WILDLIFE);
});
test("painted cells suppress automatic road and beach spawns, not wildlife-only cells",()=>{
 const base={...loadRegionMap("vice-key-1"),population:undefined};const original=new NpcManager({map:base});original.spawnDefaultPopulation({police:0,drivers:0});
 const target=original.npcs.find(n=>n.routineId==="stroll");const p=emptyPopulation();
 p.humans[populationCellKey(target.x,target.z)]=style("mix_beach",0);
 const m=new NpcManager({map:{...base,population:p}});m.spawnDefaultPopulation({police:0,drivers:0});
 expect(m.npcs.length).toBeLessThan(original.npcs.length);
 expect(m.npcs.every(n=>!hasHumanOverride(p,n.x,n.z))).toBe(true);
 const b=emptyPopulation();for(let x=-2;x<=1;x++)b.humans[x+",2"]=style("mix_beach",0);
 const beach=new NpcManager({map:{...island(),population:b}});beach.spawnBeachPopulation();
 expect(beach.npcs.every(n=>!hasHumanOverride(b,n.x,n.z))).toBe(true);
 const w=emptyPopulation();w.wildlife[populationCellKey(target.x,target.z)]=style("wildlife_dog");
 const wm=new NpcManager({map:{...base,population:w}});wm.spawnDefaultPopulation({police:0,drivers:0});
 expect(wm.npcs.map(n=>[n.x,n.z,n.presetId])).toEqual(original.npcs.map(n=>[n.x,n.z,n.presetId]));
});
test("exact night actors, day zone, collision rejection, bounded decorative wildlife and wire visibility",()=>{
 const p=emptyPopulation();
 p.anchors=[anchor("guard1",-10,0,"bouncer_club","night"),anchor("guard2",-7,0,"bouncer_club","night"),anchor("blocked",0,0,"bouncer_club"),anchor("water",80,0,"wildlife_alligator","always","wander"),anchor("badwater",90,0,"wildlife_dog")];
 p.humans["1,0"]=style("mix_beach",2,"day");p.wildlife["2,0"]=style("wildlife_deer",1);
 const map={...island(),population:p};
 const manager=new NpcManager({map,colliders:[{x:0,z:0,halfW:2,halfD:2}]});
 manager.syncNightWorkers(false);expect(manager.npcs.filter(n=>n.authoredPopulation)).toHaveLength(2);
 expect(manager.authoredPlan.rejected).toBe(2);expect(manager.wildlife).toHaveLength(2);
 manager.syncNightWorkers(true);const guards=manager.npcs.filter(n=>n.authoredPopulation);
 expect(guards.map(n=>[n.x,n.z,n.heading,n.presetId])).toEqual([[-10,0,Math.PI/2,"bouncer_club"],[-7,0,Math.PI/2,"bouncer_club"]]);
 manager.syncNightWorkers(true);expect(manager.npcs.filter(n=>n.authoredPopulation)).toHaveLength(2);
 for(let i=0;i<600;i++)manager.update(.05);
 expect(guards.every(n=>n.pose==="idle"&&n.heading===Math.PI/2)).toBe(true);
 for(const w of manager.wildlife){expect(Math.abs(w.x-w.authoredPopulation.bounds.x)).toBeLessThanOrEqual(w.authoredPopulation.bounds.half);expect(Math.abs(w.z-w.authoredPopulation.bounds.z)).toBeLessThanOrEqual(w.authoredPopulation.bounds.half);}
 expect(manager.npcs.every(n=>!Object.hasOwn(WILDLIFE,n.presetId))).toBe(true);
 const police={people:manager,fallenResponders:[],overboardPilots:[]};
 const rows=visiblePedestrianRows(police,{x:0,z:0},()=>true,200,null);
 const cached=visiblePedestrianRows(police,{x:0,z:0},()=>true,200,createSnapshotFrame(10).police);
 expect(cached).toEqual(rows);
 expect(rows.map(unpackPedestrian).filter(a=>Object.hasOwn(WILDLIFE,a.presetId))).toHaveLength(2);
 manager.syncNightWorkers(false);expect(manager.npcs.filter(n=>n.authoredPopulation)).toHaveLength(2);
});
test("all shipped wildlife assets are single-primitive vertex-colored GLBs",async()=>{
 for(const {file} of Object.values(WILDLIFE)){
  const buffer=await Bun.file(new URL("../../assets/wildlife/"+file,import.meta.url)).arrayBuffer(),dv=new DataView(buffer);
  expect(dv.getUint32(0,true)).toBe(0x46546c67);
  const size=dv.getUint32(12,true),doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,size)));
  expect(doc.meshes).toHaveLength(1);expect(doc.meshes[0].primitives).toHaveLength(1);
  const prim=doc.meshes[0].primitives[0];expect(prim.attributes.COLOR_0).toBeDefined();expect(doc.accessors[prim.indices].count/3).toBeLessThan(1500);
 }
});
