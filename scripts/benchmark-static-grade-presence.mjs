// CPU-only benchmark of immutable grade-presence caching with identical coast indices.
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
const {registerStaticCoastline}=await import("../shared/coastline-index.js");
const {hasTerrainGrade,landHeight}=await import("../shared/island-math.js");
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

let seed=11930;
const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2"]){
  const raw=JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8"));
  const a=normalizeIslandMap(raw),b=structuredClone(a);
  registerStaticCoastline(a.terrain,{cacheGradePresence:false});registerStaticCoastline(b.terrain);
  const points=Array.from({length:18000},()=>[rng()*1000-500,rng()*650-325]);
  const keys=Object.keys(a.terrain.heightEdits??{});
  if(keys.length)for(let i=0;i<2000;i++){
    const [ix,iz]=keys[i%keys.length].split(",").map(Number);points.push([ix*2+rng()*4-2,iz*2+rng()*4-2]);
  }
  const query=map=>{let sum=0;for(const [x,z] of points)sum+=landHeight(x,z,map);return sum;};
  let positive=0;
  for(const [x,z] of points){assert.equal(landHeight(x,z,a),landHeight(x,z,b));if(landHeight(x,z,b)>0)positive++;}
  const old=[],next=[];
  for(let i=0;i<5;i++){let start=performance.now();const sumA=query(a);old.push(performance.now()-start);start=performance.now();const sumB=query(b);next.push(performance.now()-start);assert.equal(sumA,sumB);}
  const oldGrade=[],newGrade=[];
  for(let i=0;i<5;i++)for(const [map,out] of [[a,oldGrade],[b,newGrade]]) {
    let sum=0,start=performance.now();
    for(let j=0;j<500000;j++)sum+=hasTerrainGrade(map);
    out.push(performance.now()-start);assert.equal(sum,hasTerrainGrade(map)?500000:0);
  }
  const row={name,gradeChecks:{count:500000,oldMedianMs:+median(oldGrade).toFixed(3),fastMedianMs:+median(newGrade).toFixed(3)},points:points.length,positive,oldMedianMs:+median(old).toFixed(3),fastMedianMs:+median(next).toFixed(3)};
  if(hasTerrainGrade(a)&&a.terrain.polygon?.length>=3){
    const slow=[],fast=[];let triangles;
    for(let i=0;i<3;i++){
      const a=normalizeIslandMap(raw),b=structuredClone(a);
      let start=performance.now();registerStaticCoastline(a.terrain,{cacheGradePresence:false});const before=cap(a);slow.push(performance.now()-start);
      start=performance.now();registerStaticCoastline(b.terrain);const after=cap(b);fast.push(performance.now()-start);
      compare(before.geometry,after.geometry);triangles=after.geometry.index.count/3;
      before.geometry.dispose();before.material.dispose();after.geometry.dispose();after.material.dispose();
    }
    row.terrainCap={triangles,oldMedianMs:+median(slow).toFixed(2),fastMedianMs:+median(fast).toFixed(2),exactAttributeBytes:true};
  }
  console.log(JSON.stringify(row));
}
