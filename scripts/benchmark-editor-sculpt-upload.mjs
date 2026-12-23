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




const {onCustomLand}=await import("../shared/island-math.js");
const {editorPreviewSampleMap}=await import("../game3d/editor-preview-map.js");
const {updateGradedCapHeights}=await import("../game3d/terrain-grade.js");
const {registerEditorTerrainUpload}=await import("../game3d/editor-terrain-upload.js");
const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
const bytes=a=>Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength);
for(const name of ["vice-key-1","rust-harbor-3"]){
 const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8")));
 const island=buildIslandTerrain(map,null,{editorTerrainChunks:true}),caps=[];
 island.editorLandGroup.traverse(node=>{if(node.name==="Graded ground")caps.push(node.geometry);});
 const original=caps.map(g=>g.clone()),partial=caps.map(g=>g.clone());
 for(const g of partial)registerEditorTerrainUpload(g);
 const centers=map.roads.paths.flatMap(r=>r.points).filter(([x,z])=>Math.abs(x)<450&&Math.abs(z)<450&&onCustomLand(x,z,15,map.terrain));
 const fullBytes=[],partialBytes=[],calls=[],baseCpu=[],partialCpu=[];
 for(let i=0;i<120;i++){
   const [x,z]=centers[Math.floor(i/120*centers.length)],r=[6,12,20,40][i%4];
   const bounds={minX:x-r,maxX:x+r,minZ:z-r,maxZ:z+r};
   const terrain={...map.terrain,heightEdits:{...map.terrain.heightEdits,[Math.floor(x/2)+","+Math.floor(z/2)]:2+i%4}};
   const sample=editorPreviewSampleMap({...map,terrain});
   let base=0,planned=0,n=0;
   const changed=[[],[]];
   for(const enabled of i%2?[true,false]:[false,true]){
     const start=performance.now(),list=enabled?partial:original;
     for(const g of list)changed[enabled?1:0].push(updateGradedCapHeights(g,sample,bounds));
     (enabled?partialCpu:baseCpu).push(performance.now()-start);
   }
   assert.deepEqual(changed[0],changed[1]);
   for(let j=0;j<partial.length;j++){
     const a=original[j],b=partial[j];
     for(const k of ["position","normal"]){
       assert.equal(bytes(a.attributes[k]).compare(bytes(b.attributes[k])),0);
       if(changed[0][j]){
         base+=a.attributes[k].array.byteLength;
         const ranges=b.attributes[k].updateRanges;
         assert.ok(ranges.length>0&&ranges.length<=8);
         planned+=ranges.reduce((n,r)=>n+r.count*b.attributes[k].array.BYTES_PER_ELEMENT,0);
         n+=ranges.length;
         // Simulate the Three post-upload callback, not actual WebGL.
         b.attributes[k].onUploadCallback();
       }
     }
     assert.deepEqual(a.boundingBox?.min.toArray(),b.boundingBox?.min.toArray());
     assert.deepEqual(a.boundingBox?.max.toArray(),b.boundingBox?.max.toArray());
     assert.deepEqual(a.boundingSphere?.center.toArray(),b.boundingSphere?.center.toArray());
     assert.equal(a.boundingSphere?.radius,b.boundingSphere?.radius);
   }
   if(base){fullBytes.push(base);partialBytes.push(planned);calls.push(n);}
 }
 console.log(JSON.stringify({name,updates:fullBytes.length,fullMedianBytes:median(fullBytes),partialMedianBytes:median(partialBytes),partialMedianCalls:median(calls),totalFullBytes:fullBytes.reduce((a,b)=>a+b,0),totalPartialBytes:partialBytes.reduce((a,b)=>a+b,0),baseCpuMedianMs:+median(baseCpu).toFixed(3),partialCpuMedianMs:+median(partialCpu).toFixed(3),exact:true}));
 for(const g of [...original,...partial])g.dispose();island.dispose();
}
