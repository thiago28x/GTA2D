import {test,expect} from "bun:test";
import assert from "node:assert/strict";
import {resolveGround,clearGroundCache,pointInParts} from "../../shared/ground-resolver.js";
import {buildIslandStaticLayout} from "../../shared/island-layout.js";
import {loadRegionMap} from "../world/map-loader.js";

const snapshot=g=>Object.fromEntries(Object.entries(g).filter(([k,v])=>typeof v!=="function"));
test("paint, erase, move, rotate and undo ordinary foliage reuse world geometry but update displacement exactly",()=>{
 clearGroundCache();
 const map=structuredClone(loadRegionMap("vice-key-1",{strict:true}));
 const base=resolveGround(map);
 // Pick an existing actual parking polygon and a valid interior point.
 let parking;
 for(const area of base.parkingPolygons)for(const polygon of area){
   const ring=polygon[0];
   const centroid=ring.reduce(([x,z],[a,b])=>[x+a/ring.length,z+b/ring.length],[0,0]);
   if(pointInParts(...centroid,area)){parking=centroid;break;}
 }
 expect(Boolean(parking)).toBe(true);
 const [x,z]=parking, tree={id:"folio-cache-test",source:"added",assetType:"palm",category:"foliage",pos:[x,0,z],scale:1,rotY:0};
 map.objects.push(tree);
 const painted=resolveGround(map);
 expect(painted.displacedFoliage.has(tree.id)).toBe(true);
 expect(painted.lots===base.lots).toBe(true);
 expect(painted.parkingPolygons===base.parkingPolygons).toBe(true);
 expect(base.displacedFoliage.has(tree.id)).toBe(false);
 tree.rotY+=1;tree.scale=1.2;
 expect(resolveGround(map)===painted).toBe(true);
 tree.pos=[9999,0,9999];
 const moved=resolveGround(map);
 expect(moved.displacedFoliage.has(tree.id)).toBe(false);
 expect(moved.lots===base.lots).toBe(true);
 tree.deleted=true;
 expect(resolveGround(map)===base).toBe(true);
 tree.deleted=false;tree.pos=[x,0,z];
 expect(resolveGround(map)===painted).toBe(true);
 const warmLayout=buildIslandStaticLayout({map});
 clearGroundCache();
 const cold=resolveGround(map);
 assert.deepEqual(snapshot(cold),snapshot(painted));
 assert.deepEqual(buildIslandStaticLayout({map}),warmLayout);
},20000);

test("exceptions, structure-shaped foliage, duplicate IDs and road/terrain edits cannot bypass ground validation",()=>{
 const map=structuredClone(loadRegionMap("vice-key-1",{strict:true}));
 const tree=map.objects.find(o=>o.category==="foliage"&&!o.deleted);
 clearGroundCache();
 const base=resolveGround(map);
 map.ground??={};map.ground.overrides??=[];
 map.ground.overrides.push({objectId:tree.id,suppress:true});
 const overridden=resolveGround(map);
 expect(overridden.lots===base.lots).toBe(false);
 expect(overridden.diagnostics.some(d=>d.type==="override-suppress"&&d.objectId===tree.id)).toBe(true);
 map.ground.overrides.pop();
 map.objects.push({...tree,id:"not-passive-shape",assetType:"house:fishStand",source:"added"});
 const structure=resolveGround(map);
 expect(Boolean(structure.getOwner("not-passive-shape"))).toBe(true);
 expect(structure.lots===base.lots).toBe(false);
 map.objects.pop();
 map.objects.push({...tree,assetType:"house:fishStand",source:"added"});
 const duplicate=resolveGround(map);
 expect(Boolean(duplicate.getOwner(tree.id))).toBe(true);
 expect(duplicate.lots===base.lots).toBe(false);
 map.objects.pop();
 map.roads.paths[0].points[1][0]+=.2;
 const road=resolveGround(map);
 expect(road.lots===base.lots).toBe(false);
 map.terrain.polygon[0][0]+=.05;
 const terrain=resolveGround(map);
 expect(terrain.lots===road.lots).toBe(false);
 clearGroundCache();assert.deepEqual(snapshot(resolveGround(map)),snapshot(terrain));
},20000);

test("population changes remain authoritative while only ground geometry is reused",async()=>{
 const {createPedestrianNetwork}=await import("../../shared/npc-manager.js");
 const map=structuredClone(loadRegionMap("vice-key-1",{strict:true}));
 clearGroundCache();
 const before=resolveGround(map),layout=buildIslandStaticLayout({map});
 const population=createPedestrianNetwork(map,layout.colliders).population;
 expect(population).toBeGreaterThan(7);
 // Future painting edits population settings rather than terrain geometry.
 map.pedestrians={...map.pedestrians,limit:7,roads:{...map.pedestrians.roads,[map.roads.paths[0].id]:0}};
 expect(resolveGround(map)===before).toBe(true);
 const latestLayout=buildIslandStaticLayout({map});
 expect(latestLayout.map.pedestrians.limit).toBe(7);
 expect(createPedestrianNetwork(latestLayout.map,latestLayout.colliders).population).toBe(7);
 assert.deepEqual(latestLayout.colliders,layout.colliders);
 assert.deepEqual(latestLayout.initialParkedVehicles,layout.initialParkedVehicles);
});
