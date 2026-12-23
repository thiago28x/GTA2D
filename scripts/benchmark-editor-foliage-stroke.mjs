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


const {EditorMotionPreview}=await import("../game3d/editor-motion-preview.js");
const {assetByType}=await import("../game3d/editor-assets.js");
const {sampleRoadCurve}=await import("../shared/road-network.js");
const {EditorRoadFootprints,createFoliageClearance,createFoliageEraseQuery}=await import("../game3d/editor-foliage.js");
const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2"]){
 seed=77317;
 const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8")));
 const footprints=new EditorRoadFootprints(),island=buildIslandTerrain(map,footprints,{editorTerrainChunks:true});
 const world=populateIslandWorld(island.poleColliders,{spawnLocalParkedCars:false,map,applyMapObjects:true});
 const scene=new THREE.Scene();scene.add(island.group,world.group);
 const records=[],byId=new Map(map.objects.map(o=>[o.id,o])),entries=new Map(world.cullables.map(e=>[e.obj,e]));
 let seq=0;
 for(const obj of world.group.children){
    const authored=byId.get(obj.userData.stableId),tier=entries.get(obj)?.tier;
    let category=authored?.category??assetByType.get(authored?.assetType)?.category;
    if(!category)category=obj.userData.isBuilding||tier==="building"?"building":
      tier==="tree"||tier==="grass"||tier==="foliage"?"foliage":"prop";
    records.push({id:obj.userData.stableId??"fixture-"+(++seq),obj,category,deleted:!obj.visible||Boolean(obj.userData.deletedByMap)});
 }
 scene.updateMatrixWorld(true);
 const preview=new EditorMotionPreview(scene);
 const vegetation=records.filter(r=>r.category==="foliage"&&!r.deleted);
 const source=vegetation.filter(r=>!preview.bounds(r.obj).empty),cand=[];
 const isFoliage=r=>r.category==="foliage";
 // Candidate starts reflect actual authored palm/leafy local dimensions,
 // scales, and seeded placement around existing roads/vegetation. Model
 // construction is unchanged; use those exact local bounds for pose trials.
 const all=map.roads.paths.flatMap(r=>r.points);
 for(let i=0;i<300;i++){
   const from=source[i%source.length],p=i%2?all[i%all.length]:[from.obj.position.x,from.obj.position.z];
   cand.push({bounds:preview.bounds(from.obj),x:p[0]+(Math.random()-.5)*50,z:p[1]+(Math.random()-.5)*50,yaw:Math.random()*Math.PI*2,scale:from.obj.scale.clone()});
 }
 const boundCache=new WeakMap(),candidates=cand.map(c=>{
   const o=new THREE.Group();o.scale.copy(c.scale);boundCache.set(o,c.bounds);return o;
 });
 const bounds=o=>boundCache.get(o)??preview.bounds(o);
 function doStroke(indexed,count,cold=false){
   const r=cold?Object.assign(new EditorRoadFootprints(),{pavement:footprints.pavement,trees:footprints.trees}):footprints;
   const t=performance.now();
   const place=createFoliageClearance(r,records,bounds,isFoliage,{indexed});
   const setup=performance.now()-t,out=[];
   for(let i=0;i<count;i++){
    const o=candidates[i],c=cand[i];o.position.set(c.x,0,c.z);o.rotation.y=c.yaw;
    out.push([place(o),o.rotation.y]);
   }
   return {out,ms:performance.now()-t,setup};
 }
 // Cold/warm covers a one-click brush and a long stroke, incl index setup.
 for(const count of [1,30,300]){
   const baseline=[],optimized=[],setups=[];
   for(let repeat=0;repeat<6;repeat++){
    let a,b;for(const indexed of repeat%2?[true,false]:[false,true]){
      const r=doStroke(indexed,count,true);if(indexed){b=r;optimized.push(r.ms);setups.push(r.setup);}else{a=r;baseline.push(r.ms);}
    }
    assert.deepEqual(a.out,b.out);
   }
   const warm1=doStroke(false,count),warm2=doStroke(true,count);assert.deepEqual(warm1.out,warm2.out);
   console.log(JSON.stringify({name,pavement:footprints.pavement.length,records:records.length,foliage:vegetation.length,count,
    accepted:warm1.out.filter(([ok])=>ok).length,coldLinearMs:+median(baseline).toFixed(3),coldIndexedMs:+median(optimized).toFixed(3),coldIndexedSetupMs:+median(setups).toFixed(3),warmLinearMs:+warm1.ms.toFixed(3),warmIndexedMs:+warm2.ms.toFixed(3)}));
 }
 // Exact swept erase output, multiple samples and same-stroke deleted set.
 const path=map.roads.paths.map(r=>sampleRoadCurve(r.points,r.smooth,3)).sort((a,b)=>b.length-a.length)[0];
 const erasePath=path.slice(0,150).map(([x,z])=>({x:x+3,z:z+3}));
 function erase(indexed,points){
   const start=performance.now(),query=createFoliageEraseQuery(vegetation,{indexed}),deleted=new Set(),hits=[];
   let prev=null;
   for(const p of points){
    const old=prev??p,dx=p.x-old.x,dz=p.z-old.z,span2=dx*dx+dz*dz,r=12;
    const box={minX:Math.min(old.x,p.x)-r,maxX:Math.max(old.x,p.x)+r,minZ:Math.min(old.z,p.z)-r,maxZ:Math.max(old.z,p.z)+r};
    for(const rec of query(box)){
      if(deleted.has(rec.id))continue;
      const pos=rec.obj.position;
      if(pos.x<box.minX||pos.x>box.maxX||pos.z<box.minZ||pos.z>box.maxZ)continue;
      const t=span2?THREE.MathUtils.clamp(((pos.x-old.x)*dx+(pos.z-old.z)*dz)/span2,0,1):0;
      if((pos.x-(old.x+dx*t))**2+(pos.z-(old.z+dz*t))**2>r*r)continue;
      deleted.add(rec.id);hits.push(rec.id);
    }
    prev=p;
   }
   return {hits,ms:performance.now()-start};
 }
 for(const [label,points] of [["adjacent",erasePath],["large-jumps",cand.slice(0,150)]]){
 const e0=[],e1=[];
 for(let i=0;i<5;i++)for(const reverse of [false,true]){
   const first=erase(reverse,points),second=erase(!reverse,points);
   assert.deepEqual(first.hits,second.hits);
   (reverse?e1:e0).push(first.ms);(reverse?e0:e1).push(second.ms);
 }
 console.log(JSON.stringify({name,label,eraseDabs:points.length,eraseLinearMs:+median(e0).toFixed(3),eraseIndexedMs:+median(e1).toFixed(3),exact:true}));
 }
 preview.dispose();island.dispose();
}
