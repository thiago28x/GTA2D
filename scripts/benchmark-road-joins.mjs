// CPU-only exact road layout join benchmark (upstream sampling not timed).
import fs from "node:fs";
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {registerHooks} from "node:module";
registerHooks({resolve(specifier,ctx,next){
  if(specifier==="three")return {url:new URL("../game3d/vendor/three.module.min.js",import.meta.url).href,shortCircuit:true};
  return next(specifier,ctx);
}});
const {joinedRoadSections}=await import("../game3d/road-joins.js");
const {normalizeIslandMap}=await import("../shared/island-map-schema.js");
const {getRoadLayout}=await import("../shared/road-furniture.js");
const {bridgeProfiles}=await import("../shared/island-math.js");
const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2"]){
  const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8")));
  const {sampledRoads}=getRoadLayout(map),bridges=bridgeProfiles(map);
  const old=[],fast=[];let rows=0;
  for(let i=0;i<5;i++){
    let start=performance.now();const a=joinedRoadSections(sampledRoads,bridges,{indexed:false});old.push(performance.now()-start);
    start=performance.now();const b=joinedRoadSections(sampledRoads,bridges);fast.push(performance.now()-start);
    assert.deepEqual(a,b);rows=[...a.values()].reduce((n,l)=>n+l.rows.length,0);
  }
  console.log(JSON.stringify({name,roads:sampledRoads.length,rows,oldMedianMs:+median(old).toFixed(2),indexedMedianMs:+median(fast).toFixed(2),exact:true}));
}
