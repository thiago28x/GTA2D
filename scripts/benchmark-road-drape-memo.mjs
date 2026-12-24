// Exact road drape sample reuse and full CPU-only rebuild benchmark.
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
const {landHeight}=await import("../shared/island-math.js");

const bytes=a=>Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength);
const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
function matState(m){
  if(!m)return null;
  return [m.type,m.color?.getHex(),m.opacity,m.transparent,m.side,m.depthWrite,m.depthTest,m.polygonOffset,
    m.polygonOffsetFactor,m.polygonOffsetUnits,m.map?.image?.width,m.map?.image?.height,m.vertexColors];
}
function compare(a,b){
  const aa=[],bb=[];a.traverse(o=>aa.push(o));b.traverse(o=>bb.push(o));
  assert.equal(aa.length,bb.length);let triangles=0,meshCount=0;
  for(let i=0;i<aa.length;i++){
    const x=aa[i],y=bb[i];
    assert.deepEqual([x.type,x.name,x.position.toArray(),x.quaternion.toArray(),x.scale.toArray(),x.layers.mask,x.visible,x.renderOrder,x.castShadow,x.receiveShadow],
      [y.type,y.name,y.position.toArray(),y.quaternion.toArray(),y.scale.toArray(),y.layers.mask,y.visible,y.renderOrder,y.castShadow,y.receiveShadow]);
    if(!x.isMesh&&!x.isLine)continue;
    meshCount++;
    assert.deepEqual([].concat(x.material).map(matState),[].concat(y.material).map(matState));
    const ag=x.geometry,bg=y.geometry;
    assert.deepEqual(Object.keys(ag.attributes),Object.keys(bg.attributes));assert.deepEqual(ag.groups,bg.groups);assert.deepEqual(ag.drawRange,bg.drawRange);
    assert.equal(Boolean(ag.index),Boolean(bg.index));
    if(ag.index)assert.equal(bytes(ag.index).compare(bytes(bg.index)),0);
    for(const name of Object.keys(ag.attributes))assert.equal(bytes(ag.attributes[name]).compare(bytes(bg.attributes[name])),0);
    if(x.isInstancedMesh){assert.equal(x.count,y.count);assert.equal(bytes(x.instanceMatrix).compare(bytes(y.instanceMatrix)),0);}
    if(x.isMesh)triangles+=(ag.index?.count??ag.attributes.position.count)/3*(x.isInstancedMesh?x.count:1);
  }
  return {meshCount,triangles};
}

for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2"]){
  const raw=JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8"));
  const mapA=normalizeIslandMap(raw),mapB=structuredClone(mapA);
  let oldCalls=0,newCalls=0;
  seed=77317;const a=buildIslandTerrain(mapA,null,{reuseDrapeSamples:false,drapeHeightAt:(x,z,map)=>{oldCalls++;return landHeight(x,z,map);}});
  seed=77317;const b=buildIslandTerrain(mapB,null,{reuseDrapeSamples:true,drapeHeightAt:(x,z,map)=>{newCalls++;return landHeight(x,z,map);}});
  compare(a.roadGroup,b.roadGroup);compare(a.poleGroup,b.poleGroup);
  const old=[],fast=[];let result;
  for(let i=0;i<5;i++){
    oldCalls=newCalls=0;
    for(const [island,map,out] of (i%2?[[b,mapB,fast],[a,mapA,old]]:[[a,mapA,old],[b,mapB,fast]])){
      globalThis.gc?.();seed=77317;const start=performance.now();island.rebuildRoads(map);out.push(performance.now()-start);
    }
    result=compare(a.roadGroup,b.roadGroup);compare(a.poleGroup,b.poleGroup);
    assert.deepEqual(a.poleColliders,b.poleColliders);
  }
  console.log(JSON.stringify({name,oldCalls,newCalls,...result,oldMedianMs:+median(old).toFixed(2),memoMedianMs:+median(fast).toFixed(2),exact:true}));
  a.dispose();b.dispose();
}
