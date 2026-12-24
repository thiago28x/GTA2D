import {expect,mock,test} from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import fs from "node:fs";
mock.module("three",()=>THREE);
const {buildProceduralHouse,releaseProceduralHouseTextures}=await import("../../buildings3d/generator.js");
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
test("all procedural palette textures declared private are released exactly once, not shared palette assets or clones",()=>withTextureEvents(events=>{
  const owners=[],members=new Map();
  for(const def of ASSETS.flatMap(section=>section.items??[]).filter(d=>d.type?.startsWith("house:"))){
    const first=createAssetObject(def.type,9001),second=createAssetObject(def.type,9001);
    if(!first||!second)continue;
    for(const {obj} of [first,second]){
      owners.push(obj);
      for(const t of textures(obj))members.set(t,(members.get(t)??0)+1);
    }
  }
  let released=0;
  for(const obj of owners) {
    const clone=obj.clone(true);
    expect(releaseProceduralHouseTextures(clone)).toBe(0);
    clone.removeFromParent();
    released+=releaseProceduralHouseTextures(obj);
    expect(releaseProceduralHouseTextures(obj)).toBe(0);
  }
  expect(released).toBeGreaterThan(100);
  expect(events.size).toBe(released);
  for(const [t,count] of events){expect(count).toBe(1);expect(members.get(t)??0).toBeLessThanOrEqual(1);}
  console.log({owners:owners.length,released});
}));
test("preview ghost clones preserve original texture ownership and independent replacement keeps its resources",()=>withTextureEvents(events=>{
  const a=buildProceduralHouse(PRESETS.policeStation),b=buildProceduralHouse(PRESETS.policeStation);
  const firstTextures=textures(a.group),secondTextures=textures(b.group);
  a.group.traverse(o=>{if(o.isMesh)o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone();});
  // The editor removes the ghost and its cloned materials, then releases its
  // explicit private textures independent of the replacement's resources.
  for(const m of [...firstTextures])expect(events.has(m)).toBe(false);
  expect(releaseProceduralHouseTextures(a.group)).toBeGreaterThan(0);
  for(const m of secondTextures)expect(events.has(m)).toBe(false);
  const eventCount=events.size;
  a.dispose();expect(events.size).toBe(eventCount);
  b.dispose();expect(events.size).toBeGreaterThan(eventCount);
  for(const n of events.values())expect(n).toBe(1);
}));
test("legacy default VP1 world release retains default clone textures until whole world disposal",()=>withTextureEvents(events=>{
  const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../../data/island-maps/vice-key-1.json",import.meta.url),"utf8")));
  // Actual current authored VP1 has no default source lots. Exercise the
  // legacy/generated-base path via an in-memory fixture only.
  map.terrain.authoredOnly=false;
  const world=populateIslandWorld([], {map,spawnLocalParkedCars:false,applyMapObjects:false});
  const source=world.group.children.find(o=>o.userData.isBuilding&&textures(o).size>0);
  expect(source).toBeDefined();
  const clone=source.clone(true);world.group.add(clone);
  const owned=textures(source);
  // A map edit removing a clone must not release any original texture.
  clone.removeFromParent();expect(releaseProceduralHouseTextures(clone)).toBe(0);
  for(const t of owned)expect(events.has(t)).toBe(false);
  // Map switch removes the complete old world, then releases its roots.
  world.group.removeFromParent();
  let count=0;
  for(const obj of world.group.children)count+=releaseProceduralHouseTextures(obj);
  expect(count).toBeGreaterThan(100);
  expect(events.size).toBe(count);
  for(const n of events.values())expect(n).toBe(1);
  console.log({worldRoots:world.group.children.length,released:count});
}));
