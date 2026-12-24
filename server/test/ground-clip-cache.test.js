import {test,expect} from "bun:test";
import { createGroundSiteClipper, clearGroundClipCache } from "../../shared/ground-clip-cache.js";
import { resolveGround, clearGroundCache } from "../../shared/ground-resolver.js";
import {loadRegionMap} from "../world/map-loader.js";
import assert from "node:assert/strict";

const rect=(x=0)=>[[[[x,0],[x+1,0],[x+1,1],[x,1]]]];
test("partial clip cache uses exact mask/subject keys, owns values and is bounded",()=>{
 clearGroundClipCache();let calls=0;
 const intersect=site=>{calls++;return structuredClone(site);};
 const mask=rect(),subject=rect(-0);
 const clip=createGroundSiteClipper(mask,intersect);
 const first=clip(subject);
 first[0][0][0][0]=123;
 const again=clip(subject);
 expect(Object.is(again[0][0][0][0],-0)).toBe(true);
 expect(calls).toBe(1);
 again[0][0][0][0]=321;
 expect(Object.is(clip(subject)[0][0][0][0],-0)).toBe(true);
 // exact +/-0 and changed mask don't share a stored result.
 clip(rect(0));expect(calls).toBe(2);
 const other=createGroundSiteClipper(rect(2),intersect);
 other(subject);expect(calls).toBe(3);
 for(let i=10;i<530;i++)other(rect(i));
 const after=calls;other(subject);expect(calls).toBe(after+1);
 // Third distinct mask evicts the oldest, not an unbounded map history.
 createGroundSiteClipper(rect(3),intersect)(subject);
 const count=calls;
 createGroundSiteClipper(mask,intersect)(subject);
 expect(calls).toBe(count+1);
 clearGroundClipCache();
 const before=calls;
 createGroundSiteClipper(mask,intersect)(subject);
 expect(calls).toBe(before+1);
});

test("empty/failed intersections are retried and large inputs bypass the cache",()=>{
 clearGroundClipCache();let calls=0;
 const mask=rect();
 const clip=createGroundSiteClipper(mask,()=>{calls++;return calls===1?[]:rect();});
 expect(clip(rect())).toEqual([]);
 expect(clip(rect())).toEqual(rect());
 expect(clip(rect())).toEqual(rect());
 expect(calls).toBe(2);
 const huge=[[[...Array.from({length:60000},(_,i)=>[i,1])]]];
 const big=createGroundSiteClipper(huge,()=>{calls++;return rect();});
 big(rect());big(rect());expect(calls).toBe(4);
});

const snapshot=g=>Object.fromEntries(Object.entries(g).filter(([k,v])=>typeof v!=="function"));
test("cached complete ground edits match fresh cold builds including road changes and undo",()=>{
 clearGroundCache();
 const map=structuredClone(loadRegionMap("vice-key-1",{strict:true}));
 const first=resolveGround(map);
 const entry=map.objects.find(o=>o.id==="west-supplies");
 entry.pos[0]+=.3;entry.rotY+=.1;
 const moved=resolveGround(map);
 map.roads.paths[0].points[1][0]+=.2;
 const roadEdit=resolveGround(map);
 map.terrain.polygon[0][0]+=.05;
 const terrainEdit=resolveGround(map);
 // Full result contains cyclic site ownership references; strict equality
 // compares the entire deterministic data graph (not the bound functions).
 clearGroundCache();assert.deepEqual(snapshot(resolveGround(map)),snapshot(terrainEdit));
 map.terrain.polygon[0][0]-=.05;
 clearGroundCache();assert.deepEqual(snapshot(resolveGround(map)),snapshot(roadEdit));
 map.roads.paths[0].points[1][0]-=.2;
 clearGroundCache();assert.deepEqual(snapshot(resolveGround(map)),snapshot(moved));
 entry.pos[0]-=.3;entry.rotY-=.1;
 clearGroundCache();assert.deepEqual(snapshot(resolveGround(map)),snapshot(first));
},20000);
