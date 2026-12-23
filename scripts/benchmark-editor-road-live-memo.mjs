// Repeat actual authored node movements within one in-memory drag; compare
// identical schematic buffers before/after immutable terrain sample reuse.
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
const {EditorRoadPreview}=await import("../game3d/editor-road-preview.js");
const bytes=a=>Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength);
function compare(a,b){
  assert.equal(bytes(a.index).compare(bytes(b.index)),0);
  for(const k of Object.keys(a.attributes))assert.equal(bytes(a.attributes[k]).compare(bytes(b.attributes[k])),0);
}
const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2"]){
  const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8")));
  const scene=new THREE.Scene(),group=new THREE.Group(),roadGroup=new THREE.Group();scene.add(group);group.add(roadGroup);
  const island={group,roadGroup};
  const a=new EditorRoadPreview(scene,{reuseLiveTerrain:false}),b=new EditorRoadPreview(scene,{reuseLiveTerrain:true});
  const old=[],fast=[];const [x,z]=map.roads.paths[0].points[0];
  for(let i=0;i<31;i++){
    map.roads.paths[0].points[0]=[x+i*.35,z+i*.2];
    for(const [preview,times] of i%2?[[b,fast],[a,old]]:[[a,old],[b,fast]]){
      preview.invalidate();const start=performance.now();preview.render(island,map,()=>{},{live:true});times.push(performance.now()-start);
    }
    compare(a.mesh.geometry,b.mesh.geometry);
  }
  const coldOld=old.shift(),coldNew=fast.shift(),unique=b.liveSampling.count;
  b.render(island,map,()=>{},{enabled:false,live:false});assert.equal(b.liveSampling.count,0);
  console.log(JSON.stringify({name,moves:30,coldOldMs:+coldOld.toFixed(2),coldMemoMs:+coldNew.toFixed(2),
    originalMedianMs:+median(old).toFixed(2),memoMedianMs:+median(fast).toFixed(2),uniqueMemoSamples:unique,exact:true}));
  a.dispose();b.dispose();
}
