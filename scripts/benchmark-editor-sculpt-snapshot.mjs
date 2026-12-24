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


const {editorPreviewSampleMap}=await import("../game3d/editor-preview-map.js");
const {applyHeightBrushDab}=await import("../game3d/height-brush.js");
const {updateGradedCapHeights}=await import("../game3d/terrain-grade.js");
const {onCustomLand}=await import("../shared/island-math.js");
const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
const bytes=a=>Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength);
function exactGeo(a,b){
 for(const k of ["position","normal"])assert.equal(bytes(a.attributes[k]).compare(bytes(b.attributes[k])),0);
 assert.deepEqual(a.boundingBox?.min.toArray(),b.boundingBox?.min.toArray());
 assert.deepEqual(a.boundingBox?.max.toArray(),b.boundingBox?.max.toArray());
 assert.deepEqual(a.boundingSphere?.center.toArray(),b.boundingSphere?.center.toArray());
 assert.equal(a.boundingSphere?.radius,b.boundingSphere?.radius);
}
for(const name of ["vice-key-1","rust-harbor-3"]){
 const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8")));
 const island=buildIslandTerrain(map,null,{editorTerrainChunks:true});
 const caps=[];island.editorLandGroup.traverse(node=>{if(node.name==="Graded ground")caps.push(node.geometry);});
 assert.ok(caps.length);
 const center=map.roads.paths.flatMap(r=>r.points).find(([x,z])=>Math.abs(x)<450&&Math.abs(z)<450&&onCustomLand(x,z,20,map.terrain));
 assert.ok(center);
 const opts=Array.from({length:24},(_,i)=>({x:center[0]+i*.6,z:center[1]+i*.4,radius:12+(i%3)*4,strength:.65,mode:["raise","lower","smooth","flatten"][i%4],targetHeight:3}));
 const reference=caps.map(g=>g.clone()),optimized=caps.map(g=>g.clone());
 let terrain=map.terrain;
 const brushOriginal=[],brushSnapshot=[],meshOriginal=[],meshSnapshot=[];
 for(let i=0;i<opts.length;i++){
  const o=opts[i];let a,b;
  for(const fast of i%2?[true,false]:[false,true]){
   const t=performance.now(),res=applyHeightBrushDab(terrain,{...o,useSamplingSnapshot:fast});
   (fast?brushSnapshot:brushOriginal).push(performance.now()-t);
   if(fast)b=res;else a=res;
  }
  assert.deepEqual(b,a);
  if(!a.changed)continue;
  terrain={...terrain,heightEdits:a.heightEdits,grassCuts:a.grassCuts};
  const next={...map,terrain};
  for(const fast of i%2?[true,false]:[false,true]){
   const begin=performance.now(),sample=fast?editorPreviewSampleMap(next):next;
   for(const geometry of fast?optimized:reference)updateGradedCapHeights(geometry,sample,a.bounds);
   (fast?meshSnapshot:meshOriginal).push(performance.now()-begin);
  }
  for(let n=0;n<reference.length;n++)exactGeo(reference[n],optimized[n]);
 }
 console.log(JSON.stringify({name,vertices:caps.reduce((n,g)=>n+g.attributes.position.count,0),dabs:opts.length,changed:meshOriginal.length,brushOriginalMs:+median(brushOriginal).toFixed(3),brushSnapshotMs:+median(brushSnapshot).toFixed(3),meshOriginalMs:+median(meshOriginal).toFixed(3),meshSnapshotMs:+median(meshSnapshot).toFixed(3),exact:true}));
 for(const g of [...reference,...optimized])g.dispose();island.dispose();
}
