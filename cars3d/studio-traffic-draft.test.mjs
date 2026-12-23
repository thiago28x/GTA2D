import assert from "node:assert/strict";
import { test } from "node:test";
import { VEHICLE_SPECS } from "../shared/vehicle-catalog.js";
import { createTrafficWeightSolver, computeTrafficShares, solveTrafficWeight, MAX_TRAFFIC_WEIGHT } from "../shared/traffic-population.js";
import { hasBaseTraffic, setTrafficDraftWeight, trafficDraftSpawnWeight } from "./studio-traffic-draft.js";
test("dragging default traffic to zero disables it; a newly granted car has working zone weight immediately",()=>{
  const defaultCar=VEHICLE_SPECS.redHatchback,added=VEHICLE_SPECS.kittTransAm,draft={};
  assert(hasBaseTraffic(defaultCar));assert(!hasBaseTraffic(added));
  assert(trafficDraftSpawnWeight(defaultCar,undefined,null,null)>0);
  setTrafficDraftWeight(draft,defaultCar,0);
  assert.deepEqual(draft[defaultCar.id],{weight:0});
  assert.equal(trafficDraftSpawnWeight(defaultCar,draft[defaultCar.id],null,null),0);
  setTrafficDraftWeight(draft,defaultCar,2.5);assert.deepEqual(draft[defaultCar.id],{weight:2.5});
  assert.equal(trafficDraftSpawnWeight(added,undefined,null,"housing-rich"),0);
  setTrafficDraftWeight(draft,added,3);
  assert.deepEqual(draft[added.id],{weight:3,traffic:true});
  assert(trafficDraftSpawnWeight(added,draft[added.id],null,"housing-rich")>0);
  setTrafficDraftWeight(draft,added,0);assert(!Object.hasOwn(draft,added.id));
  assert.equal(trafficDraftSpawnWeight(added,undefined,null,"housing-rich"),0);
});
function oldSolver(ids,id,target,zones,weightFor){
  const shareAt=weight=>computeTrafficShares(ids,zones,(other,z)=>weightFor(other,other===id?weight:null,z)).get(id)||0;
  let lo=0,hi=1;
  while(shareAt(hi)<target&&hi<100000)hi*=2;
  for(let i=0;i<48;i++){const mid=(lo+hi)/2;if(shareAt(mid)<target)lo=mid;else hi=mid;}
  return Math.round((lo+hi)/2*1000)/1000;
}
test("one per-drag denominator solve preserves attainable weights and bounds unreachable targets",()=>{
  const ids=Array.from({length:120},(_,i)=>i),zones=Array.from({length:8},(_,i)=>({zoneId:i,weight:1/8}));
  function weightFor(id,trial,zone){return (id+zone)%5===0?0:(trial??(1+id%8))*(1+(zone%2));}
  const solve=createTrafficWeightSolver(ids,7,zones,weightFor);
  for(const share of [.01,.02,.04,.08,.16,.32]){
    assert.equal(solve(share),oldSolver(ids,7,share,zones,weightFor));
  }
  assert.equal(solve(1),MAX_TRAFFIC_WEIGHT);assert.equal(solve(0),0);
  assert.equal(solveTrafficWeight(ids,999,.5,zones,weightFor),0);
  assert.equal(solveTrafficWeight(ids,7,NaN,zones,weightFor),0);
  let calls=0;
  const counted=createTrafficWeightSolver(ids,7,zones,(...args)=>{calls++;return weightFor(...args);});
  for(const share of [.01,.02,.04,.08,.16,.32])counted(share);
  assert(calls<5000, `only target weight probes after one roster precompute, got ${calls}`);
});
