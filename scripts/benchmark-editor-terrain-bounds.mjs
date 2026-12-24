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





const {refreshPlainEditorTerrainBounds}=await import("../game3d/editor-terrain-bounds.js");
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
for(const name of ["vice-key-1","rust-harbor-3"]){
 const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8")));
 const island=buildIslandTerrain(map,null,{editorTerrainChunks:true}),caps=[];
 island.editorLandGroup.traverse(node=>{if(node.name==="Graded ground")caps.push(node.geometry);});
 const a=caps.map(g=>g.clone()),b=caps.map(g=>g.clone()),old=[],fast=[];
 for(let i=0;i<100;i++){
   for(let j=0;j<a.length;j++)for(let k=0;k<70;k++){
     const pos=a[j].attributes.position,at=Math.floor(Math.random()*pos.count),h=(Math.random()-.5)*18;
     pos.setY(at,h);b[j].attributes.position.setY(at,h);
   }
   for(const opt of i%2?[true,false]:[false,true]){
     const start=performance.now();for(const g of opt?b:a){if(opt)assert.equal(refreshPlainEditorTerrainBounds(g),true);else{g.computeBoundingBox();g.computeBoundingSphere();}}
     (opt?fast:old).push(performance.now()-start);
   }
   for(let j=0;j<a.length;j++){
     assert.deepEqual(a[j].boundingBox.min.toArray(),b[j].boundingBox.min.toArray());
     assert.deepEqual(a[j].boundingBox.max.toArray(),b[j].boundingBox.max.toArray());
     assert.deepEqual(a[j].boundingSphere.center.toArray(),b[j].boundingSphere.center.toArray());
     assert.equal(a[j].boundingSphere.radius,b[j].boundingSphere.radius);
   }
 }
 console.log(JSON.stringify({name,vertices:caps.reduce((n,g)=>n+g.attributes.position.count,0),updates:100,fullBoundsMedianMs:+median(old).toFixed(3),scalarBoundsMedianMs:+median(fast).toFixed(3),exact:true}));
 for(const g of [...a,...b])g.dispose();island.dispose();
}
