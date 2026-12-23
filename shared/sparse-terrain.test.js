import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {normalizeIslandMap,landParts} from "./island-map-schema.js";
import {registerStaticCoastline} from "./coastline-index.js";
import {landHeight,surfaceHeight,isOnLandOrBridge,boatRampSurfaceHeight} from "./island-math.js";
import {isPlayerInWater,stepPlayerOnFoot} from "./player-physics.js";
import {isVehicleInWater,stepVehicle} from "./vehicle-physics.js";
import {getVehicleSpec} from "./vehicle-catalog.js";
const read=name=>normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+name+".json",import.meta.url),"utf8")));
const state=(x,z,h,speed)=>({x,z,heading:h,speed,vx:0,vz:0,bumpVx:0,bumpVz:0,elevY:0,animPhase:0});
let seed=81209;
const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
function compare(a,b,x,z){
  assert.equal(landHeight(x,z,a),landHeight(x,z,b));
  assert.equal(surfaceHeight(x,z,a),surfaceHeight(x,z,b));
  assert.equal(isOnLandOrBridge(x,z,1.6,a),isOnLandOrBridge(x,z,1.6,b));
  assert.equal(isPlayerInWater(x,z,1.6,a),isPlayerInWater(x,z,1.6,b));
  assert.equal(isVehicleInWater(x,z,a),isVehicleInWater(x,z,b));
  assert.equal(boatRampSurfaceHeight(x,z,a,.42),boatRampSurfaceHeight(x,z,b,.42));
}
test("sparse-only zero height exact shore, sculpt edge and trajectories against same coast index",()=>{
  let points=0,steps=0;
  for(const name of ["vice-key-1","rust-harbor-3","mangrove-bay-2"]){
    const a=read(name),b=structuredClone(a);
    registerStaticCoastline(a.terrain,{sparseZeroFastPath:false});registerStaticCoastline(b.terrain);
    const samples=[];
    for(const key of Object.keys(a.terrain.heightEdits??{})){
      const [ix,iz]=key.split(",").map(Number);
      for(const dx of [-2.0000001,-2,-1.75,-1,-.000001,0,.000001,1,1.75,2,2.0000001])
        for(const dz of [-2.0000001,-2,-1.75,-1,-.000001,0,.000001,1,1.75,2,2.0000001])
          samples.push([ix*2+dx,iz*2+dz]);
    }
    for(const ring of landParts(a.terrain).flat())for(let i=0;i<ring.length;i++){
      const [x,z]=ring[i],[nx,nz]=ring[(i+1)%ring.length];
      samples.push([x,z],[(x+nx)/2,(z+nz)/2],[(x+nx)/2,(z+nz)/2-.001],[(x+nx)/2,(z+nz)/2+.001]);
    }
    for(let i=0;i<2000;i++)samples.push([rng()*1000-500,rng()*700-350]);
    for(const [x,z] of samples){compare(a,b,x,z);points++;}
    for(let i=0;i<80;i++){
      const [x,z]=samples[Math.floor(rng()*samples.length)],h=rng()*Math.PI*2,input={up:true,right:rng()>.6,sprint:true};
      for(const id of ["speedboat","pierPressure","redHatchback"]){
        const va=state(x,z,h,12),vb={...va},spec=getVehicleSpec(id);
        for(let j=0;j<8;j++){assert.deepEqual(stepVehicle(va,input,.033,[],spec,a),stepVehicle(vb,input,.033,[],spec,b));assert.deepEqual(va,vb);steps++;}
      }
      const pa=state(x,z,h,0),pb={...pa};
      for(let j=0;j<8;j++){assert.deepEqual(stepPlayerOnFoot(pa,input,.033,{map:a,azimuth:h}),stepPlayerOnFoot(pb,input,.033,{map:b,azimuth:h}));assert.deepEqual(pa,pb);steps++;}
    }
  }
  console.log({points,steps});
});
test("signed zero, NaN, negative, positive and synthetic outer/holes/islet edit parity; mutable maps stay live",()=>{
  const terrain={polygon:[[-50,-50],[50,-50],[50,50],[-50,50]],holes:[[[-10,-10],[10,-10],[10,10],[-10,10]]],
    islets:[[[[80,-30],[130,-30],[130,30],[80,30]]]],
    heightEdits:{"-20,-10":-3,"-19,-10":3,"-18,-10":NaN,"-17,-10":-0,"-16,-10":0,"-15,-10":Infinity,"0,0":8,"50,0":8}};
  const a={terrain},b=structuredClone(a);registerStaticCoastline(b.terrain);
  for(let x=-55;x<=135;x+=.25)for(let z=-32;z<=32;z+=.5) assert.equal(landHeight(x,z,a),landHeight(x,z,b));
  for(const x of [-Infinity,Infinity,NaN,-0,+0,-40,-34])for(const z of [-Infinity,Infinity,NaN,-0,+0,-20])assert.equal(landHeight(x,z,a),landHeight(x,z,b));
  assert.equal(landHeight(-40,-20,b),+0);assert.equal(landHeight(-34,-20,b),+0);
  assert.equal(landHeight(0,0,b),+0);assert.ok(landHeight(100,0,b)>0);
  // Editor unregistered map: replacement of same edit value remains live.
  terrain.heightEdits["-20,-10"]=2;
  assert.ok(landHeight(-40,-20,a)>0);
});
