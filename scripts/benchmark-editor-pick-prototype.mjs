// Actual authored editor-like scene: record-local batches, no gameplay static
// city merging, and exact real objects masked only during Fast proxy draw.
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
const {populateIslandWorld}=await import("../game3d/world.js");

const {batchEditableModel}=await import("../game3d/static-batches.js");
const {EditorMotionPreview}=await import("../game3d/editor-motion-preview.js");
const {assetByType}=await import("../game3d/editor-assets.js");
const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
function census(roots,frustum=null){
  let triangles=0,draws=0,nodes=0,meshes=0;
  for(const root of roots)root.traverseVisible(o=>{
    nodes++;
    if(!o.isMesh||!o.layers.mask||(frustum&&o.frustumCulled&&!frustum.intersectsObject(o)))return;
    const g=o.geometry,count=g.index?.count??g.attributes.position.count,start=g.drawRange.start,end=Math.min(count,start+g.drawRange.count),instances=o.isInstancedMesh?o.count:1;
    if(!instances)return;
    if(Array.isArray(o.material)){
      for(const group of g.groups){
        const n=Math.max(0,Math.min(end,group.start+group.count)-Math.max(start,group.start));
        if(n&&o.material[group.materialIndex]?.visible){draws++;triangles+=Math.floor(n/3)*instances;}
      }
    }else if(o.material?.visible&&end>start){draws++;triangles+=Math.floor((end-start)/3)*instances;}
    meshes++;
  });
  return {triangles,draws,nodes,meshes};
}
for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2"]){
  seed=77317;
  const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8")));
  const start=performance.now(),island=buildIslandTerrain(map,null,{editorTerrainChunks:true});
  const world=populateIslandWorld(island.poleColliders,{spawnLocalParkedCars:true,map,applyMapObjects:true});
  const scene=new THREE.Scene();scene.add(island.group,world.group);
  const records=new Map(),byId=new Map(map.objects.map(o=>[o.id,o])),entries=new Map(world.cullables.map(e=>[e.obj,e]));
  const batches=[];let seq=0;
  for(const obj of world.group.children){
    const authored=byId.get(obj.userData.stableId),tier=entries.get(obj)?.tier;
    let category=authored?.category??assetByType.get(authored?.assetType)?.category;
    if(!category)category=obj.userData.isBuilding||tier==="building"?"building":
      tier==="tree"||tier==="grass"||tier==="foliage"?"foliage":
      obj.userData.groundPad||/ground|driveway|terrace|parking/i.test(obj.name)?"flat":"prop";
    const id=obj.userData.stableId??"fixture-"+(++seq);
    records.set(id,{id,obj,category,deleted:!obj.visible||Boolean(obj.userData.deletedByMap)});
    if(category==="building"||category==="foliage")batches.push(...batchEditableModel(obj));
  }
  scene.updateMatrixWorld(true);

  const roots=world.group.children.filter(o=>o.visible);
  const camera=new THREE.OrthographicCamera(-120,120,70,-70,.5,1000);
  const x=name==="vice-key-1"?172:0,z=name==="vice-key-1"?66:0;
  camera.position.set(x+65,85,z+65);camera.lookAt(x,0,z);camera.updateMatrixWorld();
  const rays=[],bounds=new THREE.Box3(),sphere=new THREE.Sphere(),lo=new THREE.Vector3(),hi=new THREE.Vector3();
  function candidates(ray,all){
    const out=[];
    for(const root of all){
      let unknown=false;bounds.makeEmpty();
      root.traverse(node=>{
        if(unknown)return;
        if(!node.isMesh){if(node.raycast!==THREE.Object3D.prototype.raycast)unknown=true;return;}
        if(node.raycast!==THREE.Mesh.prototype.raycast||node.isInstancedMesh||node.isSkinnedMesh){unknown=true;return;}
        const g=node.geometry;if(!g){unknown=true;return;}
        if(g.boundingSphere===null)g.computeBoundingSphere();
        sphere.copy(g.boundingSphere).applyMatrix4(node.matrixWorld);
        if(!Number.isFinite(sphere.radius)||!Number.isFinite(sphere.center.lengthSq())||sphere.radius<0){unknown=true;return;}
        const r=sphere.radius+1e-8*(1+sphere.radius+Math.abs(sphere.center.x)+Math.abs(sphere.center.y)+Math.abs(sphere.center.z));
        lo.copy(sphere.center).addScalar(-r);hi.copy(sphere.center).addScalar(r);
        bounds.expandByPoint(lo);bounds.expandByPoint(hi);
      });
      if(unknown||(!bounds.isEmpty()&&ray.intersectsBox(bounds)))out.push(root);
    }
    return out;
  }
  for(let i=0;i<9;i++)for(let j=0;j<9;j++){
    const rc=new THREE.Raycaster();rc.setFromCamera({x:(i-4)/4,y:(j-4)/4},camera);
    rays.push(rc);
  }
  let kept=0;const exact=[];
  for(const rc of rays){
    const c=candidates(rc.ray,roots);kept+=c.length;
    const a=rc.intersectObjects(roots,true),b=rc.intersectObjects(c,true);
    assert.deepEqual(b.map(h=>[h.object.id,h.distance,h.faceIndex,h.point.toArray()]),a.map(h=>[h.object.id,h.distance,h.faceIndex,h.point.toArray()]));
  }
  const orig=[],fast=[];
  for(let repeat=0;repeat<5;repeat++)for(const broad of repeat%2?[true,false]:[false,true]){
    const start=performance.now();for(const rc of rays)rc.intersectObjects(broad?candidates(rc.ray,roots):roots,true);
    (broad?fast:orig).push((performance.now()-start)/rays.length);
  }
  console.log(JSON.stringify({name,roots:roots.length,avgCandidates:kept/rays.length,originalMs:median(orig),dynamicBroadphaseMs:median(fast),exact:true}));
  for(const resource of batches)resource.dispose();island.dispose();for(const car of world.parkedCars)car.dispose();
}
