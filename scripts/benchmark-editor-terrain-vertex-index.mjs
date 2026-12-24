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
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)],CELL=16;
function build(pos){
 const grid=new Map();
 for(let i=0;i<pos.count;i++){
   const x=Math.floor(pos.getX(i)/CELL),z=Math.floor(pos.getZ(i)/CELL),key=x+","+z;
   let list=grid.get(key);if(!list)grid.set(key,list=[]);list.push(i);
 }
 return grid;
}
function query(grid,bounds){
 const set=new Set();
 for(const p of bounds.patches??[bounds]){
  const x0=Math.floor((p.minX-4)/CELL),x1=Math.floor((p.maxX+4)/CELL),z0=Math.floor((p.minZ-4)/CELL),z1=Math.floor((p.maxZ+4)/CELL);
  for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++)for(const i of grid.get(x+","+z)??[])set.add(i);
 }
 return [...set].sort((a,b)=>a-b);
}
function filter(pos,bounds,candidates){
 const selected=[],xs=bounds.minX-4,xe=bounds.maxX+4,zs=bounds.minZ-4,ze=bounds.maxZ+4;
 for(let n=0;n<(candidates?.length??pos.count);n++){
   const i=candidates?candidates[n]:n,x=pos.getX(i),z=pos.getZ(i);
   if(x<xs||x>xe||z<zs||z>ze)continue;
   if(bounds.patches&&!bounds.patches.some(p=>x>=p.minX-4&&x<=p.maxX+4&&z>=p.minZ-4&&z<=p.maxZ+4))continue;
   selected.push(i);
 }
 return selected;
}
for(const name of ["vice-key-1","rust-harbor-3"]){
 const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8")));
 const island=buildIslandTerrain(map,null,{editorTerrainChunks:true}),caps=[];
 island.editorLandGroup.traverse(node=>{if(node.name==="Graded ground")caps.push(node.geometry.attributes.position);});
 const centers=map.roads.paths.flatMap(r=>r.points).filter(([x,z])=>Math.abs(x)<450&&Math.abs(z)<450&&onCustomLand(x,z,15,map.terrain));
 const start=performance.now(),grids=caps.map(build),buildMs=performance.now()-start;
 const full=[],opt=[];let scanCount=0,selectedCount=0,candidateCount=0;
 for(let i=0;i<120;i++){
   const [x,z]=centers[Math.floor(i/120*centers.length)],r=[6,12,20,40][i%4];
   const p={minX:x-r,maxX:x+r,minZ:z-r,maxZ:z+r};
   const q={minX:x+r+4,maxX:x+r+12,minZ:z-r,maxZ:z+r};
   const bounds=i%2?{minX:p.minX,maxX:q.maxX,minZ:p.minZ,maxZ:p.maxZ,patches:[p,q]}:p;
   let a,b;for(const indexed of i%2?[true,false]:[false,true]){
     const t=performance.now();
     const out=caps.map((pos,j)=>{
       const items=indexed?query(grids[j],bounds):null;
       if(indexed)candidateCount+=items.length;
       else scanCount+=pos.count;
       return filter(pos,bounds,items);
     });
     (indexed?opt:full).push(performance.now()-t);if(indexed)b=out;else a=out;
   }
   assert.deepEqual(a,b);selectedCount+=a.reduce((n,indices)=>n+indices.length,0);
 }
 console.log(JSON.stringify({name,vertices:caps.reduce((n,p)=>n+p.count,0),buildMs:+buildMs.toFixed(3),gridCells:grids.reduce((n,g)=>n+g.size,0),linearMedianMs:+median(full).toFixed(3),indexedMedianMs:+median(opt).toFixed(3),scanCount,candidateCount,selectedCount,exact:true}));
 island.dispose();
}
