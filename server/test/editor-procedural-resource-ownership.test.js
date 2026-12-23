import {expect,mock,test} from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import fs from "node:fs";
mock.module("three",()=>THREE);
const {buildProceduralHouse,releaseProceduralHouseTextures,pruneUnrenderedProceduralHouseEditorResources,retainProceduralHouseEditorResources,releaseProceduralHouseEditorResources,adoptProceduralHouseEditorBatchResources,proceduralHouseEditorResourceStats}=await import("../../buildings3d/generator.js");
const {createAssetObject,ASSETS}=await import("../../game3d/editor-assets.js");
const {populateIslandWorld}=await import("../../game3d/world.js");
const {normalizeIslandMap}=await import("../../shared/island-map-schema.js");
const {PRESETS}=await import("../../buildings3d/recipes.js");
const noop=()=>{};
function makeCanvas(){
  const canvas={width:32,height:32};const ctx=new Proxy({
    canvas,createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h}),
    getImageData:(_x,_y,w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h}),
    measureText:text=>({width:String(text).length*8,actualBoundingBoxAscent:8,actualBoundingBoxDescent:2}),
    getTransform:()=>({a:1,b:0,c:0,d:1,e:0,f:0}),getLineDash:()=>[],
  },{get:(o,k)=>k in o?o[k]:noop,set:(o,k,v)=>(o[k]=v,true)});
  canvas.getContext=()=>ctx;return canvas;
}
function withTextureEvents(callback){
  const origDoc=globalThis.document,origImage=globalThis.Image,origPath=globalThis.Path2D,origDispose=THREE.Texture.prototype.dispose;
  const events=new Map();
  globalThis.Image=class{width=1;height=1;addEventListener(){}removeEventListener(){}set src(_v){}};
  globalThis.Path2D=class {constructor(){return new Proxy(this,{get:()=>noop});}};
  globalThis.document={createElement:tag=>tag==="img"?new Image():makeCanvas(),createElementNS:(_ns,tag)=>tag==="img"?new Image():makeCanvas()};
  THREE.Texture.prototype.dispose=function(){events.set(this,(events.get(this)??0)+1);origDispose.call(this);};
  try{callback(events);}finally{globalThis.document=origDoc;globalThis.Image=origImage;globalThis.Path2D=origPath;THREE.Texture.prototype.dispose=origDispose;}
}
function textures(root){
  const out=new Set();
  root.traverse(o=>{if(o.isMesh)for(const m of [].concat(o.material??[]))for(const t of Object.values(m))if(t?.isTexture)out.add(t);});
  return out;
}

const {batchEditableModel}=await import("../../game3d/static-batches.js");
function resources(root){
 const result=new Set(textures(root));
 root.traverse(o=>{if(o.isMesh){result.add(o.geometry);for(const m of [].concat(o.material??[]))result.add(m);}});
 return result;
}
function observe(values){
 const events=new Map();
 for(const r of values)r?.addEventListener("dispose",()=>events.set(r,(events.get(r)??0)+1));
 return events;
}
test("tracked source and clone defer private geometry/material/texture retirement until last owner, with exact batch ownership",()=>withTextureEvents(textureEvents=>{
 const built=buildProceduralHouse(PRESETS.policeStation,{trackEditorResources:true}),root=built.group;
 const pre=proceduralHouseEditorResourceStats(root);
 expect(pre.resources).toBeGreaterThan(0);
 const batch=batchEditableModel(root);
 expect(adoptProceduralHouseEditorBatchResources(root,batch)).toBe(true);
 const pruned=pruneUnrenderedProceduralHouseEditorResources(root),post=proceduralHouseEditorResourceStats(root);
 expect(post.resources).toBe(pre.resources+batch.length-pruned);
 expect(post.resources).toBeGreaterThan(0);
 expect(pruneUnrenderedProceduralHouseEditorResources(root)).toBe(0);
 const clone=root.clone(true);
 expect(retainProceduralHouseEditorResources(root,clone)).toBe(true);
 expect(retainProceduralHouseEditorResources(root,clone)).toBe(true);
 expect(proceduralHouseEditorResourceStats(clone).refs).toBe(2);
 const watched=resources(root),events=observe(watched),batchEvents=observe(batch);
 expect(releaseProceduralHouseTextures(root)).toBe(0);
 expect(releaseProceduralHouseEditorResources(root)).toBe(true);
 expect(releaseProceduralHouseEditorResources(root)).toBe(true);
 expect(proceduralHouseEditorResourceStats(clone).refs).toBe(1);
 expect(events.size).toBe(0);expect(textureEvents.size).toBe(0);
 expect(resources(clone).size).toBeGreaterThan(0);
 expect(releaseProceduralHouseEditorResources(clone)).toBe(true);
 expect(releaseProceduralHouseEditorResources(clone)).toBe(true);
 built.dispose();
 expect(textureEvents.size).toBe(post.textures);
 expect(events.size).toBe(post.resources+post.textures);
 expect(batchEvents.size).toBe(batch.length);
 for(const n of events.values())expect(n).toBe(1);
 for(const n of textureEvents.values())expect(n).toBe(1);
 for(const n of batchEvents.values())expect(n).toBe(1);
 console.log({pre,post,pruned,batch:batch.length,released:events.size});
}));
test("independent tracked preview-style swaps do not dispose shared/cached resources, and gameplay stays untracked",()=>withTextureEvents(events=>{
 const a=buildProceduralHouse(PRESETS.policeStation,{trackEditorResources:true}),b=buildProceduralHouse(PRESETS.policeStation,{trackEditorResources:true});
 const ra=resources(a.group),rb=resources(b.group),shared=[...ra].filter(r=>rb.has(r)),observed=observe(new Set([...ra,...rb]));
 const first=proceduralHouseEditorResourceStats(a.group);
 // Actual editor ghosts clone every material before display. Those are
 // independent and disposed by the preview owner, not the builder scope.
 const ghostMats=new Set();
 a.group.traverse(o=>{if(o.isMesh){
  const ghost=m=>{const v=m.clone();ghostMats.add(v);return v;};
  o.material=Array.isArray(o.material)?o.material.map(ghost):ghost(o.material);
 }});
 const ghostEvents=observe(ghostMats);for(const m of ghostMats)m.dispose();
 a.dispose();a.dispose();
 for(const n of ghostEvents.values())expect(n).toBe(1);
 for(const r of shared)expect(observed.has(r)).toBe(false);
 for(const r of rb)expect(observed.has(r)).toBe(false);
 expect(observed.size).toBe(first.resources+first.textures);
 b.dispose();
 for(const n of observed.values())expect(n).toBe(1);
 const ordinary=buildProceduralHouse(PRESETS.policeStation);
 expect(proceduralHouseEditorResourceStats(ordinary.group)).toBeNull();
 expect(releaseProceduralHouseEditorResources(ordinary.group)).toBe(false);
 ordinary.dispose();
 for(const prefix of ["house:mb-","house:rh-"]){
   const direct=ASSETS.flatMap(s=>s.items??[]).find(a=>a.type?.startsWith(prefix)&&a.category==="building");
   expect(direct).toBeDefined();
   const a=createAssetObject(direct.type,1,undefined,undefined,undefined,undefined,{trackEditorResources:true});
   const b=createAssetObject(direct.type,1,undefined,undefined,undefined,undefined,{trackEditorResources:true});
   expect(proceduralHouseEditorResourceStats(a.obj)).toBeNull();
   expect(proceduralHouseEditorResourceStats(b.obj)).toBeNull();
   const values=resources(b.obj),shared=observe([...resources(a.obj)].filter(r=>values.has(r)));
   expect(releaseProceduralHouseEditorResources(a.obj)).toBe(false);
   expect(releaseProceduralHouseEditorResources(b.obj)).toBe(false);
   expect(shared.size).toBe(0);
 }
}));
test("actual authored Vice Key added procedural world opts in; retiring all roots releases uniquely owned resources and default gameplay leaves none tracked",()=>withTextureEvents(events=>{
 const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../../data/island-maps/vice-key-1.json",import.meta.url),"utf8")));
 const world=populateIslandWorld([], {map,spawnLocalParkedCars:false,applyMapObjects:true,trackEditorResources:true});
 const owners=world.group.children.filter(o=>proceduralHouseEditorResourceStats(o));
 expect(owners.length).toBeGreaterThan(0);
 const batches=[],watched=new Map();
 let eligible=0,after=0,privateTextures=0;
 for(const o of owners){
  const before=proceduralHouseEditorResourceStats(o);eligible+=before.resources;privateTextures+=before.textures;
  const owned=batchEditableModel(o);batches.push(...owned);
  expect(adoptProceduralHouseEditorBatchResources(o,owned)).toBe(true);
  pruneUnrenderedProceduralHouseEditorResources(o);
  after+=proceduralHouseEditorResourceStats(o).resources;
  for(const resource of resources(o))watched.set(resource,(watched.get(resource)??0)+1);
 }
 const disposeEvents=observe(watched.keys());
 const first=owners[0],alias=first.clone(true);world.group.add(alias);retainProceduralHouseEditorResources(first,alias);
 world.group.removeFromParent();
 for(const o of owners)expect(releaseProceduralHouseEditorResources(o)).toBe(true);
 releaseProceduralHouseEditorResources(alias);
 for(const n of disposeEvents.values())expect(n).toBe(1);
 for(const [resource,count] of watched)if(count>1)expect(disposeEvents.has(resource)).toBe(false);
 expect(events.size).toBe(privateTextures);
 expect(disposeEvents.size).toBe(after+[...events.keys()].filter(t=>watched.has(t)).length);
 for(const r of batches)expect(disposeEvents.get(r)).toBe(1);
 world.group.clear();
 // A second actual world uses some shared cached resources from this one;
 // none of those should have been retired by the private ownership path.
 const next=populateIslandWorld([], {map,spawnLocalParkedCars:false,applyMapObjects:true,trackEditorResources:true});
 const nextOwners=next.group.children.filter(o=>proceduralHouseEditorResourceStats(o));
 expect(nextOwners.length).toBe(owners.length);
 let shared=0;
 for(const o of nextOwners)for(const r of resources(o))if(watched.has(r)){
   shared++;expect(disposeEvents.has(r)).toBe(false);
 }
 for(const o of nextOwners)expect(releaseProceduralHouseEditorResources(o)).toBe(true);
 for(const [resource,count] of watched)if(count>1)expect(disposeEvents.has(resource)).toBe(false);
 expect(shared).toBeGreaterThan(0);
 console.log({owners:owners.length,eligible,after,privateNonBatch:after-batches.length,batchResources:batches.length,privateTextures,released:disposeEvents.size,sharedAcrossWorlds:shared});
}));
