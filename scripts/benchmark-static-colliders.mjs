// Offline CPU benchmark only. Usage: node scripts/benchmark-static-colliders.mjs
import fs from "node:fs";
import { performance } from "node:perf_hooks";
import { buildIslandStaticLayout } from "../shared/island-layout.js";
import { normalizeIslandMap } from "../shared/island-map-schema.js";
import { registerStaticColliders, staticColliderCandidates } from "../shared/static-collider-index.js";
import { canMoveTo, stepVehicle, DEFAULT_VEHICLE_SPEC } from "../shared/vehicle-physics.js";
import { canPlayerMoveTo } from "../shared/player-physics.js";
let seed=17421;
const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)].toFixed(2);
for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2"]){
  const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8")));
  const linear=buildIslandStaticLayout({map}).colliders;
  const indexed=registerStaticColliders([...linear]);
  const start=performance.now();
  staticColliderCandidates(indexed,0,0,1.44);
  const buildMs=(performance.now()-start).toFixed(2);
  const points=Array.from({length:20000},(_,i)=>{
    const c=linear[i%linear.length];
    return i%3===0 ? [rng()*600-300,rng()*240-120] :
      [c.x+(rng()-.5)*(c.halfW+15)*2,c.z+(rng()-.5)*(c.halfD+15)*2];
  });
  const meanCandidates=points.reduce((n,[x,z])=>n+staticColliderCandidates(indexed,x,z,1.44).length,0)/points.length;
  function run(arr,mode){
    let checks=0; const t=performance.now();
    for(const [x,z] of points) {
      if(mode==="point"){
        checks+=canMoveTo(x,z,arr,1.44,0,map,{allowWater:true});
        checks+=canPlayerMoveTo(x,z,arr,[],.42,.7,{interior:true});
      }else{
        const state={x,z,heading:.2,speed:12,bumpVx:0,bumpVz:0};
        checks+=stepVehicle(state,{up:true},.016,arr,DEFAULT_VEHICLE_SPEC,map).collided;
      }
    }
    return [performance.now()-t,checks];
  }
  const result={name,colliders:linear.length,meanCandidates:meanCandidates.toFixed(2),buildMs};
  for(const mode of ["point","step"]){
    run(linear,mode); run(indexed,mode);
    const a=[],b=[];
    for(let i=0;i<5;i++){
      const[l,lc]=run(linear,mode),[h,hc]=run(indexed,mode);
      if(lc!==hc)throw Error("Mismatch");
      a.push(l);b.push(h);
    }
    result[mode]={linearMs:median(a),indexedMs:median(b)};
  }
  console.log(JSON.stringify(result));
}
