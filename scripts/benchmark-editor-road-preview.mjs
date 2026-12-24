// Authored editor road geometry and Fast live schematic benchmark; no browser/FPS.
import fs from "node:fs";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {performance} from "node:perf_hooks";
registerHooks({resolve(specifier,ctx,next){
  if(specifier==="three")return {url:new URL("../game3d/vendor/three.module.min.js",import.meta.url).href,shortCircuit:true};
  return next(specifier,ctx);
}});
const noop=()=>{};
// Builders use seeded authored models, plus a few cosmetic random choices.
// Keep those choices identical between independent census runs.
let seed=77317;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
function makeCanvas(){
  const canvas={width:32,height:32};
  const context=new Proxy({
    canvas,createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h}),
    getImageData:(_x,_y,w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h}),
    measureText:text=>({width:String(text).length*8,actualBoundingBoxAscent:8,actualBoundingBoxDescent:2}),
    getTransform:()=>({a:1,b:0,c:0,d:1,e:0,f:0}),
    getLineDash:()=>[],
  },{get:(o,key)=>key in o?o[key]:noop,set:(o,key,v)=>(o[key]=v,true)});
  canvas.getContext=()=>context;
  return canvas;
}
globalThis.Path2D=class { constructor(){ return new Proxy(this,{get:(_o,_key)=>noop}); } };
globalThis.Image=class {
  width=1; height=1;
  addEventListener(){} removeEventListener(){}
  set src(_v){} // Do not fetch or decode external artwork in this CPU census.
};
globalThis.document={
  createElement:tag=>tag==="img"?new Image():makeCanvas(),
  createElementNS:(_ns,tag)=>tag==="img"?new Image():makeCanvas(),
};
const THREE=await import("three");
const {normalizeIslandMap}=await import("../shared/island-map-schema.js");
const {registerStaticCoastline}=await import("../shared/coastline-index.js");
const {buildIslandTerrain}=await import("../game3d/island.js");

const {EditorRoadPreview,buildEditorRoadGeometry}=await import("../game3d/editor-road-preview.js");
function count(root){
  let triangles=0,draws=0,nodes=0;
  root.traverseVisible(o=>{
    nodes++;
    if(!o.isMesh)return;
    const g=o.geometry,n=g.index?.count??g.attributes.position.count;
    if(Array.isArray(o.material)){
      for(const group of g.groups){if(o.material[group.materialIndex]?.visible){triangles+=group.count/3;draws++;}}
    }else if(o.material?.visible){triangles+=n/3;draws++;}
  });
  return {triangles,draws,nodes};
}
const bytes=a=>Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength);
const compare=(a,b)=>{
  assert.equal(bytes(a.index).compare(bytes(b.index)),0);
  for(const k of Object.keys(a.attributes))assert.equal(bytes(a.attributes[k]).compare(bytes(b.attributes[k])),0);
};
const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2"]){
  const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8")));
  seed=77317;const island=buildIslandTerrain(map,null,{editorTerrainChunks:true});
  const scene=new THREE.Scene();scene.add(island.group);const preview=new EditorRoadPreview(scene);
  const detail=count(island.roadGroup);
  let fast,initialMs;
  const st=performance.now();preview.render(island,map,()=>{initialMs=performance.now()-st;fast=count(preview.group);});
  assert.deepEqual(detail,count(island.roadGroup));
  const keep=new Set([map.roads.paths[0].id]);let selectedDetail,selectedFast;
  preview.render(island,map,()=>{selectedDetail=count(island.roadGroup);selectedFast=count(preview.group);},{keepRoadIds:keep});
  const full=[],live=[];
  for(let i=0;i<3;i++){
    const next=structuredClone(map);
    // In-memory fixture only. Move one actual authored control node.
    next.roads.paths[0].points[0][0]+=(i+1)*.35;
    globalThis.gc?.();seed=77317;let start=performance.now();island.rebuildRoads(next);full.push(performance.now()-start);
    globalThis.gc?.();preview.invalidate();start=performance.now();preview.render(island,next,()=>{},{live:true});live.push(performance.now()-start);
    const settled=buildEditorRoadGeometry(island.editorRoadSource);
    compare(preview.mesh.geometry,settled);settled.dispose();
  }
  console.log(JSON.stringify({name,detail,fast,selectedDetail,selectedFast,initialMs:+initialMs.toFixed(2),fullRebuildMedianMs:+median(full).toFixed(2),liveSchematicMedianMs:+median(live).toFixed(2),exactLiveVsSettledSchematic:true}));
  preview.dispose();island.dispose();
}
