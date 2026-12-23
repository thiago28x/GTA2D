// Static CPU geometry/visibility census; no browser, GPU, texture pixels,
// simulation or FPS. Uses actual builders and the runtime batching/culling.
import fs from "node:fs";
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
const {batchStaticCity}=await import("../game3d/static-batches.js");
const {batchFoliageInstances,batchSeededFoliage,batchSmallGroundFoliage}=await import("../game3d/foliage-instances.js");
const {DrawDistanceManager}=await import("../game3d/culling.js");
const {isPointInPolygon2D,distanceToPolygonEdges2D,landHeight}=await import("../shared/island-math.js");
const {WORLD_SIGN_LAYER}=await import("../buildings3d/world-sign.js");
const spatialGeometryCenters=process.env.CENSUS_SPATIAL_CENTERS==="1";
const spatialCellMeters=Number(process.env.CENSUS_SPATIAL_CELL??48);
const smallGroundFoliage=process.env.CENSUS_SMALL_GROUND==="1";
const ids=process.argv.slice(2).length?process.argv.slice(2):["vice-key-1","rust-harbor-3"];

function triangles(mesh){
  const g=mesh.geometry;
  const max=g.index?.count??g.attributes.position?.count??0;
  const start=g.drawRange.start,end=Math.min(max,start+g.drawRange.count),instances=mesh.isInstancedMesh?mesh.count:1;
  let tris=0,draws=0;
  if(Array.isArray(mesh.material)){
    for(const group of g.groups){
      const count=Math.max(0,Math.min(end,group.start+group.count)-Math.max(start,group.start));
      if(count&&mesh.material[group.materialIndex]?.visible){tris+=Math.floor(count/3)*instances;draws++;}
    }
  }else if(mesh.material?.visible&&end>start){
    tris=Math.floor((end-start)/3)*instances;draws++;
  }
  return {triangles:tris,draws:instances?draws:0};
}
function frustum(camera){
  camera.updateMatrixWorld();
  return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
}
try {
for(const name of ids){
  seed=77317;
  const raw=JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8"));
  const map=normalizeIslandMap(raw);
  registerStaticCoastline(map.terrain);
  const start=performance.now();
  const island=buildIslandTerrain(map);
  const world=populateIslandWorld(island.poleColliders,{spawnLocalParkedCars:false,map,cityDetail:{trim:true,tinyShadows:true}});
  const scene=new THREE.Scene();
  scene.add(island.group,world.group);
  const isletWorldGroup = new THREE.Group();
  isletWorldGroup.name="IsletObjects";
  if(map.terrain.islets?.length){
    const onIslet=(x,z)=>map.terrain.islets.some(([outer])=>isPointInPolygon2D(x,z,outer)||distanceToPolygonEdges2D(x,z,outer)<12);
    for(const child of [...world.group.children])if(onIslet(child.position.x,child.position.z))isletWorldGroup.add(child);
    scene.add(isletWorldGroup);
  }
  scene.updateMatrixWorld(true);
  const buildMs=performance.now()-start;
  const entries=[...island.cullables,...world.cullables],entryByObj=new Map(entries.map(e=>[e.obj,e]));
  const objectById=new Map(map.objects.map(o=>[o.id,o]));
  function category(mesh){
    if(mesh.userData.smallGroundFoliageBatch)return "ground-foliage/batched";
    if(mesh.name==="Static foliage instances"||mesh.name==="Static seeded foliage cell")return "tree/batched foliage";
    for(let o=mesh;o&&o!==scene;o=o.parent){
      const e=entryByObj.get(o);
      if(e){
        const authored=objectById.get(o.userData.stableId);
        return e.tier+"/"+(authored?.assetType||o.userData.buildingArchetype||o.name||"unnamed");
      }
      if(["IslandLandGroup","RoadNetwork","UtilityPoles","Pedestrian routes","IslandIsletsGroup"].includes(o.name))return "island/"+o.name;
      if(o===island.group)return "island/uncategorized or merged";
      if(o===world.group||o===isletWorldGroup)return "world/uncategorized or merged";
    }
    return "unassigned";
  }
  function census({filter=()=>true,all=false}={}){
    let total={triangles:0,draws:0,meshObjects:0},rows=new Map(),attrs=new Set();
    const walk=all?"traverse":"traverseVisible";
    scene[walk](mesh=>{
      if(!mesh.isMesh||mesh.layers.mask===0||!filter(mesh))return;
      const n=triangles(mesh);
      if(!n.draws)return;
      total.triangles+=n.triangles;total.draws+=n.draws;total.meshObjects++;
      const key=category(mesh);
      let row=rows.get(key);
      if(!row)rows.set(key,row={category:key,triangles:0,draws:0,meshObjects:0});
      row.triangles+=n.triangles;row.draws+=n.draws;row.meshObjects++;
      const g=mesh.geometry;
      if(g.index)attrs.add(g.index);
      for(const a of Object.values(g.attributes))attrs.add(a);
      if(mesh.instanceMatrix)attrs.add(mesh.instanceMatrix);
      if(mesh.instanceColor)attrs.add(mesh.instanceColor);
    });
    total.geometryMiB=+(Array.from(attrs).reduce((n,a)=>n+(a.array?.byteLength??0),0)/1048576).toFixed(2);
    return {...total,topTriangles:[...rows.values()].sort((a,b)=>b.triangles-a.triangles).slice(0,12),
      topDraws:[...rows.values()].sort((a,b)=>b.draws-a.draws).slice(0,8)};
  }
  const pre=census();
  const batchStart=performance.now();
  batchStaticCity(island,world,{optimizeViceKey:name==="vice-key-1",cityMaterialBatching:true,spatialGeometryCenters,spatialCellMeters});
  const sources=world.cullables.filter(e=>e.tier==="tree"&&e.obj.parent===world.group).map(entry=>({entry,obj:entry.obj}));
  const foliage=[batchFoliageInstances(world.group,sources.filter(({obj})=>obj.userData.palmVariant),{cellSize:24}),batchSeededFoliage(world.group,sources)];
  if(smallGroundFoliage)foliage.push(batchSmallGroundFoliage(world.group,world.cullables,{map}));
  const batchMs=performance.now()-batchStart;
  scene.updateMatrixWorld(true);
  const post=census();
  const distance=new DrawDistanceManager(2);distance.addMany(entries);
  const poses=name==="vice-key-1"?[[172.6,65.94,Math.PI/4],[72,55,Math.PI],[0,0,Math.PI/4],[-179,8,Math.PI*1.5]]:
    [[0,0,Math.PI/4],[-181,32,Math.PI],[115,-40,Math.PI/4],[210,60,Math.PI*1.5]];
  const views=[];
  const samples=[...poses.map(p=>[...p,"drive",18,10.5]),[...poses[0],"top",65,40],[...poses[0],"horizon",8,20]];
  for(const [x,z,azimuth,viewType,tilt,dist] of samples){
    distance.update(x,z);for(const b of foliage)b.flush();
    const y=landHeight(x,z,map),el=tilt*Math.PI/180,target=new THREE.Vector3(x,y,z);
    const camera=new THREE.PerspectiveCamera(54,2181/766,.5,500);
    camera.position.set(x+dist*Math.cos(el)*Math.sin(azimuth),y+dist*Math.sin(el),z+dist*Math.cos(el)*Math.cos(azimuth));
    camera.lookAt(x-Math.sin(azimuth)*5,y+1.05,z-Math.cos(azimuth)*5);
    camera.layers.enable(1);
    const normal=new THREE.PerspectiveCamera().copy(camera,false);normal.far=84;normal.layers.disable(1);normal.updateProjectionMatrix();
    const colorF=frustum(camera),normalF=frustum(normal);
    const shadow=new THREE.OrthographicCamera(-68,68,68,-68,5,230),worldTime=11/24,solar=Math.PI*2*(worldTime-.25);
    const dir=new THREE.Vector3(Math.cos(solar),Math.sin(solar),Math.sin(Math.PI*2*worldTime)*.30).normalize();
    shadow.position.copy(target).addScaledVector(dir,110);shadow.lookAt(target);
    const shadowF=frustum(shadow);
    const intersects=(f,mesh)=>!mesh.frustumCulled||f.intersectsObject(mesh);
    const color=census({filter:m=>camera.layers.test(m.layers)&&intersects(colorF,m)});
    const normals=census({filter:m=>normal.layers.test(m.layers)&&intersects(normalF,m)});
    const shadows=census({filter:m=>m.castShadow&&camera.layers.test(m.layers)&&intersects(shadowF,m)});
    const signs=census({filter:m=>m.layers.isEnabled(WORLD_SIGN_LAYER)&&intersects(colorF,m)});
    views.push({x,z,azimuth,viewType,color,normals,shadows,signs,
      combinedTriangles:color.triangles+normals.triangles+shadows.triangles+signs.triangles,
      combinedDraws:color.draws+normals.draws+shadows.draws+signs.draws});
  }
  console.log(JSON.stringify({name,spatialGeometryCenters,spatialCellMeters,smallGroundFoliage,buildMs:+buildMs.toFixed(2),batchMs:+batchMs.toFixed(2),pre,post,views}));
}

} catch (err) {
  console.error("Static scene census failed:", err.message, String(err.stack).split("\n").slice(1,8).join("\n"));
  process.exitCode=1;
}
