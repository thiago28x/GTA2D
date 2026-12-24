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
const {freezeEditorLocalMatrix,freezeEditorStaticMatrices}=await import("../game3d/editor-static-matrices.js");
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
  const preview=new EditorMotionPreview(scene),selected=new Set();
  for(const category of ["building","car"]){
    const rec=[...records.values()].find(r=>r.category===category&&!r.deleted&&r.obj.visible);
    if(rec)selected.add(rec.id);
  }
  const selectedRoots=[...selected].map(id=>records.get(id).obj);
  const buildMs=performance.now()-start;
  const camera=new THREE.OrthographicCamera(-120,120,70,-70,.5,1000);
  const x=name==="vice-key-1"?172:0,z=name==="vice-key-1"?66:0;
  camera.position.set(x+65,85,z+65);camera.lookAt(x,0,z);camera.updateMatrixWorld();
  const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const allDetail=census([world.group]),closeDetail=census([world.group],frustum),locked=census([island.group]);
  let allFast,closeFast,proxyCount,coldMs;
  const pstart=performance.now();
  preview.render(world.group,records,()=>{
    coldMs=performance.now()-pstart;scene.updateMatrixWorld(true);
    for(const root of selectedRoots)assert.equal(root.visible,true);
    allFast=census([world.group,preview.group]);closeFast=census([world.group,preview.group],frustum);
    proxyCount=preview.previewRoots.length;
  },{selected,spatial:true,proxyMode:"all"});
  assert.deepEqual(census([world.group]),allDetail);
  // CPU simulation of a reused draw's real scene traversal/matrix update.
  // No actual WebGL or FPS; expensive shader passes are not timed.
  const fullTimes=[],fastTimes=[],maskTimes=[];
  for(let i=0;i<5;i++)for(const fast of i%2?[true,false]:[false,true]){
    const st=performance.now();
    for(let n=0;n<10;n++){
      const draw=()=>{scene.updateMatrixWorld(true);census([world.group,preview.group],frustum);};
      if(fast)preview.render(world.group,records,draw,{selected,spatial:true,proxyMode:"all",reuse:true});
      else draw();
    }
    (fast?fastTimes:fullTimes).push((performance.now()-st)/10);
  }
  for(let i=0;i<5;i++){
    const st=performance.now();
    for(let n=0;n<100;n++)preview.render(world.group,records,()=>{},{selected,spatial:true,proxyMode:"all",reuse:true});
    maskTimes.push((performance.now()-st)/100);
  }
  const regularMatrix=[], frozenMatrix=[];
  const regularWorld=[];
  scene.updateMatrixWorld();
  island.group.traverse(o=>regularWorld.push([o,[...o.matrixWorld.elements]]));
  for(let sample=0;sample<9;sample++){
    const st=performance.now();
    for(let frame=0;frame<30;frame++)scene.updateMatrixWorld();
    regularMatrix.push((performance.now()-st)/30);
  }
  const freezeStart=performance.now();
  freezeEditorLocalMatrix(scene);
  freezeEditorStaticMatrices(island.group,island.ocean);
  scene.updateMatrixWorld();
  const freezeMs=performance.now()-freezeStart;
  for(const [node,matrix] of regularWorld)assert.deepEqual(node.matrixWorld.elements,matrix);
  const first=selectedRoots[0];
  if(first){
    const old=first.position.x;
    first.position.x+=9;
    scene.updateMatrixWorld();
    assert(Math.abs(first.matrixWorld.elements[12]-first.position.x)<1e-8);
    first.position.x=old;
    scene.updateMatrixWorld();
  }
  for(let sample=0;sample<9;sample++){
    const st=performance.now();
    for(let frame=0;frame<30;frame++)scene.updateMatrixWorld();
    frozenMatrix.push((performance.now()-st)/30);
  }
  console.log(JSON.stringify({name,records:records.size,selected:selected.size,proxyCount,buildMs:+buildMs.toFixed(2),coldProxyMs:+coldMs.toFixed(2),
    detail:allDetail,fast:allFast,closeDetail,closeFast,locked,detailTraversalMs:+median(fullTimes).toFixed(3),fastTraversalMs:+median(fastTimes).toFixed(3),reusedMaskMs:+median(maskTimes).toFixed(3),
    regularMatrixMs:+median(regularMatrix).toFixed(3),frozenMatrixMs:+median(frozenMatrix).toFixed(3),
    freezeMs:+freezeMs.toFixed(3),lockedMatrices:regularWorld.length}));
  preview.dispose();for(const resource of batches)resource.dispose();island.dispose();for(const car of world.parkedCars)car.dispose();
}
