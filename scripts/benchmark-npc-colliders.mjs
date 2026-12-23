import fs from "node:fs";
import assert from "node:assert/strict";
import { normalizeIslandMap } from "../shared/island-map-schema.js";
import { buildIslandStaticLayout } from "../shared/island-layout.js";
import { NpcManager,resolveNpcCollisions } from "../shared/npc-manager.js";
import { registerStaticColliders,staticColliderCandidates } from "../shared/static-collider-index.js";
let seed=6284;
const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
const data=[];
for(const file of fs.readdirSync("data/island-maps").filter(f=>f.endsWith(".json")&&f!=="regions-status.json")){
  const map=normalizeIslandMap(JSON.parse(fs.readFileSync("data/island-maps/"+file)));
  const linear=buildIslandStaticLayout({map}).colliders;
  const indexed=registerStaticColliders([...linear]);
  const points=[];
  if(!linear.length)continue;
  for(let i=0;i<5000;i++){
    const c=linear[i%linear.length],r=.2+rng()*2.8;
    const x=i%3===0?rng()*600-300:c.x+(rng()-.5)*(c.halfW+6)*2;
    const z=i%3===0?rng()*240-120:c.z+(rng()-.5)*(c.halfD+6)*2;
    points.push([x,z,r]);
    assert.deepEqual(resolveNpcCollisions(x,z,indexed,r),resolveNpcCollisions(x,z,linear,r));
  }
  data.push({file,map,linear,indexed,points,active:staticColliderCandidates(indexed,0,0,.42)!==null});
}
let sum=0;
const bench=(d,key)=>{
  const start=performance.now();
  for(let loop=0;loop<20;loop++)for(const [x,z,r] of d.points){const p=resolveNpcCollisions(x,z,d[key],r);sum+=p.x+p.z;}
  return (performance.now()-start)/(20*d.points.length)*1000;
};
for(const d of data){
  // Full deterministic manager state parity with actual authored routes.
  const make=colliders=>{const m=new NpcManager({map:d.map,colliders,seed:2027});m.spawnDefaultPopulation({drivers:0});m.spawnBeachPopulation();return m;};
  const a=make(d.linear),b=make(d.indexed);
  for(let tick=0;tick<300;tick++){
    const args={players:[{x:-30+tick*.1,z:12,heading:0,isInVehicle:false}]};
    if(tick===150){a.syncNightWorkers(true);b.syncNightWorkers(true);}
    a.update(.05,args);b.update(.05,args);assert.deepEqual(a.npcs,b.npcs);
  }
  const n=a.npcs.length;
  const old=[],fast=[];
  for(let i=0;i<7;i++){
    if(i%2){fast.push(bench(d,"indexed"));old.push(bench(d,"linear"));}
    else{old.push(bench(d,"linear"));fast.push(bench(d,"indexed"));}
  }
  const full=(colliders)=>{
    const m=make(colliders);let t=performance.now();
    for(let tick=0;tick<220;tick++)m.update(.05,{players:[{x:-30+tick*.1,z:12,heading:0,isInVehicle:false}]});
    return (performance.now()-t)/220;
  };
  const fullOld=[],fullNew=[];
  for(let i=0;i<5;i++){
    if(i%2){fullNew.push(full(d.indexed));fullOld.push(full(d.linear));}
    else{fullOld.push(full(d.linear));fullNew.push(full(d.indexed));}
  }
  console.log(JSON.stringify({map:d.file,colliders:d.linear.length,indexed:d.active,population:n,pointUsOld:median(old),pointUsNew:median(fast),tickMsOld:median(fullOld),tickMsNew:median(fullNew)}));
}
console.log("exact parity",data.length,"maps",data.length*5000,"points",data.length*300,"complete NPC ticks",sum);
