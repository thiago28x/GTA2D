// CPU-only benchmark of repeated immutable road-layout queries and exact
// early coastline registration during real authored terrain cap generation.
import fs from "node:fs";
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {registerHooks} from "node:module";
registerHooks({resolve(specifier,ctx,next){
  if(specifier==="three")return {url:new URL("../game3d/vendor/three.module.min.js",import.meta.url).href,shortCircuit:true};
  return next(specifier,ctx);
}});
const THREE=await import("three");
const {normalizeIslandMap}=await import("../shared/island-map-schema.js");
const {getRoadLayout,registerStaticRoadLayout}=await import("../shared/road-furniture.js");
const {registerStaticCoastline}=await import("../shared/coastline-index.js");
const {hasTerrainGrade}=await import("../shared/island-math.js");
const {buildGradedCap,cutGrassGeometry}=await import("../game3d/terrain-grade.js");
const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
function cap(map){
  const toVectors=ring=>ring.map(([x,z])=>new THREE.Vector2(x,z));
  const shape=new THREE.Shape(toVectors(map.terrain.polygon));
  for(const hole of map.terrain.holes??[])shape.holes.push(new THREE.Path(toVectors(hole)));
  const mesh=buildGradedCap([shape],map,new THREE.MeshLambertMaterial({vertexColors:map.regionId==="rust-harbor-3"}));
  if(map.terrain.grassCuts){
    const prior=mesh.geometry;
    mesh.geometry=cutGrassGeometry(prior,map.terrain.grassCuts);
    prior.dispose();
  }
  return mesh;
}
const bytes=a=>Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength);
function compare(a,b){
  assert.deepEqual(Object.keys(a.attributes),Object.keys(b.attributes));
  assert.equal(bytes(a.index).compare(bytes(b.index)),0);
  for(const key of Object.keys(a.attributes))assert.equal(bytes(a.attributes[key]).compare(bytes(b.attributes[key])),0);
}
for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2"]){
  const raw=JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8"));
  const map=normalizeIslandMap(raw),cached=structuredClone(map);
  registerStaticCoastline(map.terrain);registerStaticCoastline(cached.terrain);
  getRoadLayout(map); // warm bridge/cell computations
  registerStaticRoadLayout(cached);
  const t=performance.now(),first=getRoadLayout(cached),firstMs=performance.now()-t;
  assert.deepEqual(first,getRoadLayout(map));
  const uncached=[],hits=[];
  for(let i=0;i<5;i++){
    let start=performance.now();
    getRoadLayout(map);uncached.push(performance.now()-start);
    start=performance.now();
    for(let j=0;j<1000;j++)assert.equal(getRoadLayout(cached),first);
    hits.push((performance.now()-start)/1000);
  }
  const row={name,roadLayout:{roads:first.sampledRoads.length,poles:first.poles.length,
    uncachedMedianMs:+median(uncached).toFixed(3),firstCachedMs:+firstMs.toFixed(3),cacheHitMedianMs:+median(hits).toFixed(5)}};
  if(hasTerrainGrade(map)&&map.terrain.polygon?.length>=3){
    const slow=[],fast=[];let triangles;
    for(let i=0;i<3;i++){
      // New map objects/rings each round. The two branches use the same
      // exact procedural input, with and without early coastline registration.
      const a=normalizeIslandMap(raw),b=structuredClone(a);
      let start=performance.now();const old=cap(a);slow.push(performance.now()-start);
      start=performance.now();registerStaticCoastline(b.terrain);const next=cap(b);fast.push(performance.now()-start);
      compare(old.geometry,next.geometry);triangles=next.geometry.index.count/3;
      old.geometry.dispose();old.material.dispose();next.geometry.dispose();next.material.dispose();
    }
    row.terrainCap={triangles,originalMedianMs:+median(slow).toFixed(2),earlyCoastMedianMs:+median(fast).toFixed(2),exactAttributeBytes:true};
  }
  console.log(JSON.stringify(row));
}
