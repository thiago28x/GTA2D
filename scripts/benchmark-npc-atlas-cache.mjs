// Actual seeded default population; illustrative repeat interest churn with
// ordinary preset sharing only. Draw-free canvas, CPU/allocation census, no FPS.
import fs from "node:fs";
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {registerHooks} from "node:module";
import {installNpcPixelCanvas} from "./test-fixtures/npc-pixel-canvas.mjs";
registerHooks({resolve(specifier,ctx,next){
  if(specifier==="three")return {url:new URL("../game3d/vendor/three.module.min.js",import.meta.url).href,shortCircuit:true};
  return next(specifier,ctx);
}});
const THREE=await import("three");
const fixture=installNpcPixelCanvas(THREE,{raster:false});
const {NpcManager}=await import("../shared/npc-manager.js");
const {normalizeIslandMap}=await import("../shared/island-map-schema.js");
const {NpcRenderer}=await import("../game3d/npc-renderer.js");
const {buildNpc}=await import("../npcs3d/builders.js");
const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
function firstMat(group){let out;group.traverse(n=>{if(!out&&n.isMesh)out=n.material;});return out;}
function bytes(textures){let n=0;for(const t of textures)n+=t.image.width*t.image.height*4;return n;}
function run(map,frames,memo){
  const drawStart=fixture.stats.drawImages;
  const r=new NpcRenderer(new THREE.Scene(),map,{reuseNpcAtlases:memo});
  const times=[],textures=new Set();let peak=0,peakBytes=0,first=null,instances=0,previous=new Set();
  for(let i=0;i<frames.length;i++){
    const frame=frames[i],start=performance.now();r.sync(frame,[],i+1);times.push(performance.now()-start);
    const active=new Set(),materials=new Set(),current=new Set();
    for(const [id,entry] of r.entries){
      const mat=firstMat(entry.built.group);assert.ok(mat?.map);active.add(mat.map);textures.add(mat.map);materials.add(mat);
      current.add(id);if(!previous.has(id))instances++;
    }
    assert.equal(materials.size,r.entries.size);previous=current;
    peak=Math.max(peak,active.size);peakBytes=Math.max(peakBytes,bytes(active));
    if(i===0)first={actors:r.entries.size,textures:active.size,rawRgbaBytes:bytes(active)};
  }
  r.clear();if(r.atlasCache)assert.equal(r.atlasCache.entries.size,0);
  return {ms:times.reduce((a,b)=>a+b,0),initial:first,totalCreatedActors:instances,atlasAllocations:textures.size,rawRgbaAllocatedBytes:bytes(textures),peakLiveAtlases:peak,peakLiveRawRgbaBytes:peakBytes,atlasSourceDraws:fixture.stats.drawImages-drawStart};
}
try{
  for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2"]){
    const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8")));
    const manager=new NpcManager({map,seed:2027});manager.spawnDefaultPopulation();manager.spawnBeachPopulation();
    const population=manager.npcs.map(n=>({...n,floorY:0}));
    const eligible=population.filter(n=>!n.companionId&&!n.companionName&&!n.displayName);
    for(const id of new Set(population.map(n=>n.presetId))){const a=buildNpc(id);a.dispose();}
    // Actual initial seeded cohort, followed by explicit illustrative
    // interest eviction/reappearance waves; not a claim of live churn rate.
    const frames=[population,[],population,population.filter((_,i)=>i%2===0),population.filter((_,i)=>i%2===1),population];
    const old=[],fast=[];
    let a,b;
    for(let i=0;i<5;i++)for(const memo of i%2?[true,false]:[false,true]){
      globalThis.gc?.();
      const result=run(map,frames,memo);
      if(memo){fast.push(result.ms);b=result;}else{old.push(result.ms);a=result;}
    }
    assert.equal(a.totalCreatedActors,b.totalCreatedActors);
    console.log(JSON.stringify({name,population:population.length,eligible:eligible.length,presetCount:new Set(population.map(n=>n.presetId)).size,
      old:{...a,ms:+median(old).toFixed(2)},memo:{...b,ms:+median(fast).toFixed(2)}}));
  }
}finally{fixture.restore();}
