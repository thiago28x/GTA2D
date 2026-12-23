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

const {EditorTerrainPreview}=await import("../game3d/editor-terrain-preview.js");
const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2"]){
 const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8")));
 const scene=new THREE.Scene(),island=buildIslandTerrain(map,null,{editorTerrainChunks:true});scene.add(island.group);
 const p=new EditorTerrainPreview(scene),detail=count(island.editorLandGroup);
 let fast,initialMs;let t=performance.now();p.render(island,map,()=>{initialMs=performance.now()-t;fast=count(p.group);});
 assert.deepEqual(count(island.editorLandGroup),detail);
 const full=[],coarse=[],outline=[];let outlineCount;
 for(let i=0;i<3;i++){
  const next=structuredClone(map);next.terrain.polygon[0][0]+=(i+1)*.2;
  globalThis.gc?.();t=performance.now();island.rebuildTerrain(next);full.push(performance.now()-t);
  globalThis.gc?.();p.invalidate();t=performance.now();p.render(island,next,()=>{},{live:true});coarse.push(performance.now()-t);
  globalThis.gc?.();p.invalidate();t=performance.now();p.render(island,next,()=>{outlineCount=count(p.group);},{live:true,outlineOnly:true});outline.push(performance.now()-t);
 }
 console.log(JSON.stringify({name,detail,fast,initialMs:+initialMs.toFixed(2),fullRebuildMedianMs:+median(full).toFixed(2),coarseRebuildMedianMs:+median(coarse).toFixed(2),outline: outlineCount,outlineRebuildMedianMs:+median(outline).toFixed(2)}));
 p.dispose();island.dispose();
}
