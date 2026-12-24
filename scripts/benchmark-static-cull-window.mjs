// CPU-only comparative culling over actual authored scene builders.
// Canvas shims avoid image decoding, WebGL, playtesting and FPS inference.
import fs from "node:fs";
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
const {buildIslandTerrain}=await import("../game3d/island.js");
const {populateIslandWorld}=await import("../game3d/world.js");
const {DrawDistanceManager}=await import("../game3d/culling.js");

const ids = process.argv.slice(2).length ? process.argv.slice(2) : ["vice-key-1","rust-harbor-3","mangrove-bay-2"];
const median = values => [...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
for (const id of ids) {
  seed=77317;
  const raw=JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+id+".json",import.meta.url),"utf8"));
  const map=normalizeIslandMap(raw);
  if(map.regionId!==id)throw new Error("Map identity mismatch");
  const island=buildIslandTerrain(map);
  const world=populateIslandWorld(island.poleColliders,{spawnLocalParkedCars:false,map,cityDetail:{trim:true,tinyShadows:true}});
  const scene=new THREE.Scene();
  scene.add(island.group,world.group);
  const entries = [...island.cullables,...world.cullables];
  const defaultManager = new DrawDistanceManager();
  const optManager = new DrawDistanceManager(2,{staticWindowMeters:8});
  defaultManager.addMany(entries); optManager.addMany(entries);
  const points = map.terrain.polygon;
  const xRange = Math.max(...points.map(p=>Math.abs(p[0])));
  const zRange = Math.max(...points.map(p=>Math.abs(p[1])));
  const path=Array.from({length:5000},(_,i)=>[Math.sin(i/720)*xRange*.75, Math.cos(i/412)*zRange*.75]);
  function run(manager){
    manager.update(0,0,{isOverview:true});
    const start=performance.now();
    for (const [x,z] of path) manager.update(x,z);
    return performance.now()-start;
  }
  run(defaultManager);run(optManager);
  const plain=[],windowed=[];
  for(let i=0;i<7;i++){
    if(i%2){ windowed.push(run(optManager));plain.push(run(defaultManager)); }
    else { plain.push(run(defaultManager));windowed.push(run(optManager)); }
  }
  let candidateTotal=0;
  for (const [x,z] of path){optManager.update(x,z);candidateTotal+=optManager._staticWindowEntries.length;}
  console.log(JSON.stringify({id,entries:entries.length,queries:path.length,avgWindowCandidates:candidateTotal/path.length,
    plainMs:median(plain),windowedMs:median(windowed)}));
}
