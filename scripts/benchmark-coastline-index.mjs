// Offline CPU only; no render, GPU or real FPS measurement.
import fs from "node:fs";
import {performance} from "node:perf_hooks";
import {normalizeIslandMap,landParts} from "../shared/island-map-schema.js";
import {registerStaticCoastline,coastRayCandidates,coastMarginCandidates} from "../shared/coastline-index.js";
import {registerStaticColliders} from "../shared/static-collider-index.js";
import {buildIslandStaticLayout} from "../shared/island-layout.js";
import {isOnLandOrBridge,landHeight,surfaceHeight} from "../shared/island-math.js";
import {stepVehicle,DEFAULT_VEHICLE_SPEC} from "../shared/vehicle-physics.js";
import {getVehicleSpec} from "../shared/vehicle-catalog.js";
let seed=129081;
const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)].toFixed(2);
for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2"]){
  const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8")));
  const fast=structuredClone(map),fixture=registerStaticColliders(buildIslandStaticLayout({map}).colliders);
  const rings=landParts(fast.terrain).flat();
  const coast=rings.flat();
  const start=performance.now();
  registerStaticCoastline(fast.terrain);
  for(const ring of rings)coastRayCandidates(ring,0);
  const buildMs=(performance.now()-start).toFixed(2);
  const points=Array.from({length:10000},(_,i)=>{
    const c=coast[i%coast.length],b=fixture[i%fixture.length];
    return i%3===0?[rng()*600-300,rng()*240-120]:
      i%3===1?[c[0]+(rng()-.5)*10,c[1]+(rng()-.5)*10]:
      [b.x+(rng()-.5)*8,b.z+(rng()-.5)*8];
  });
  const main=fast.terrain.polygon;
  const ray=points.reduce((n,[x,z])=>n+(coastRayCandidates(main,z)?.length??main.length),0)/points.length;
  const margin=points.reduce((n,[x,z])=>n+(coastMarginCandidates(main,x,z,1.6)?.length??main.length),0)/points.length;
  function run(m,mode){
    let checks=0,t=performance.now();
    for(const [x,z] of points){
      if(mode==="terrain"){
        checks+=Number(isOnLandOrBridge(x,z,1.6,m))+landHeight(x,z,m)+surfaceHeight(x,z,m);
      }else{
        const state={x,z,heading:.2,speed:12,bumpVx:0,bumpVz:0};
        const spec=mode==="car"?DEFAULT_VEHICLE_SPEC:getVehicleSpec("pierPressure");
        checks+=Number(stepVehicle(state,{up:true},.016,fixture,spec,m).collided);
      }
    }
    return [performance.now()-t,checks];
  }
  const result={map:name,mainEdges:main.length,meanRayCandidates:ray.toFixed(2),meanMarginCandidates:margin.toFixed(2),buildMs};
  for(const mode of ["terrain","car","boat"]){
    run(map,mode);run(fast,mode);
    const a=[],b=[];
    for(let i=0;i<5;i++){
      const[l,lc]=run(map,mode),[h,hc]=run(fast,mode);
      if(!Object.is(lc,hc))throw Error("Mismatch "+mode);
      a.push(l);b.push(h);
    }
    result[mode]={linearMs:median(a),indexedMs:median(b)};
  }
  console.log(JSON.stringify(result));
}
