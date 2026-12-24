// CPU-only benchmark of sparse curvature edge rejection with identical coast indices.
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
function cap(map,optimizeSparseEdges){
  const toVectors=ring=>ring.map(([x,z])=>new THREE.Vector2(x,z));
  const shape=new THREE.Shape(toVectors(map.terrain.polygon));
  for(const hole of map.terrain.holes??[])shape.holes.push(new THREE.Path(toVectors(hole)));
  const mesh=buildGradedCap([shape],map,new THREE.MeshLambertMaterial({vertexColors:map.regionId==="rust-harbor-3"}),false,{optimizeSparseEdges});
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


for(const name of ["vice-key-1","rust-harbor-3"]){
  const raw=JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8"));
  const old=[],fast=[];let triangles;
  for(let i=0;i<5;i++) {
    const a=normalizeIslandMap(raw),b=structuredClone(a);
    registerStaticCoastline(a.terrain);registerStaticCoastline(b.terrain);
    let start=performance.now();const before=cap(a,false);old.push(performance.now()-start);
    start=performance.now();const after=cap(b,true);fast.push(performance.now()-start);
    compare(before.geometry,after.geometry);triangles=after.geometry.index.count/3;
    before.geometry.dispose();before.material.dispose();after.geometry.dispose();after.material.dispose();
  }
  console.log(JSON.stringify({name,triangles,oldMedianMs:+median(old).toFixed(2),fastMedianMs:+median(fast).toFixed(2),exactAttributeBytes:true}));
}
const raw=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/vice-key-1.json",import.meta.url),"utf8")));
const t={...raw.terrain,polygon:[[-35,-35],[35,-35],[35,35],[-35,35]],holes:[[[-5,-5],[5,-5],[5,5],[-5,5]]],
  islets:[],heightEdits:{"-9,-9":-3,"-8,-9":3,"-9,-8":4,"-8,-8":10,"7,6":7,"8,6":-4},grassCuts:undefined,elevationZones:[],flattenZones:[]};
const a={...raw,terrain:t},b=structuredClone(a);
registerStaticCoastline(a.terrain);registerStaticCoastline(b.terrain);
const before=cap(a,false),after=cap(b,true);compare(before.geometry,after.geometry);
console.log(JSON.stringify({name:"synthetic mixed sculpt and hole",triangles:before.geometry.index.count/3,exactAttributeBytes:true}));
before.geometry.dispose();before.material.dispose();after.geometry.dispose();after.material.dispose();
