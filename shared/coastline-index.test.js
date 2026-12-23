import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {normalizeIslandMap,landParts} from "./island-map-schema.js";
import {registerStaticCoastline,coastRayCandidates,coastMarginCandidates} from "./coastline-index.js";
import {isPointInPolygon2D,onCustomLand,isOnLandOrBridge,landHeight,surfaceHeight,sculptHeightCap,boatRampSurfaceHeight} from "./island-math.js";
import {isPlayerInWater,stepPlayerOnFoot} from "./player-physics.js";
import {stepVehicle,isVehicleInWater} from "./vehicle-physics.js";
import {getVehicleSpec} from "./vehicle-catalog.js";
const dir=new URL("../data/island-maps/",import.meta.url);
let seed=920153;
const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const state=(x,z,heading,speed)=>({x,z,heading,speed,vx:0,vz:0,bumpVx:0,bumpVz:0,elevY:0,animPhase:0});
const same=(a,b)=>assert.deepEqual(a,b);

test("registered coast acceleration is exactly equal at all ring boundaries, margins, land and boat transitions",()=>{
  let points=0,steps=0,indexedRings=0,collisionSteps=0;
  for(const file of fs.readdirSync(dir).filter(f=>f.endsWith(".json")&&f!=="regions-status.json")){
    const linear=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL(file,dir),"utf8")));
    const indexed=structuredClone(linear);
    registerStaticCoastline(indexed.terrain);
    const rings=landParts(linear.terrain).flat(), fastRings=landParts(indexed.terrain).flat();
    const queries=[];
    for(let n=0;n<rings.length;n++){
      const ring=rings[n], fast=fastRings[n];
      if(coastRayCandidates(fast,0))indexedRings++;
      for(let i=0;i<ring.length;i++){
        const [ax,az]=ring[i], [bx,bz]=ring[(i+1)%ring.length], dx=bx-ax,dz=bz-az;
        const len=Math.hypot(dx,dz)||1,mx=(ax+bx)/2,mz=(az+bz)/2;
        for(const margin of [0,1.6,4,4.001])for(const sign of [-1,1]){
          const x=mx-sign*dz/len*margin,z=mz+sign*dx/len*margin;
          assert.equal(isPointInPolygon2D(x,z,fast),isPointInPolygon2D(x,z,ring));
          assert.equal(onCustomLand(x,z,margin,indexed.terrain),onCustomLand(x,z,margin,linear.terrain));
          queries.push([x,z,margin]);
        }
        // Exact vertices, and the two sides of the ray comparison seam.
        for(const delta of [0,-1e-10,1e-10]){
          assert.equal(isPointInPolygon2D(ax,az+delta,fast),isPointInPolygon2D(ax,az+delta,ring));
        }
      }
    }
    for(let i=0;i<400;i++)queries.push([rng()*700-350,rng()*500-250,rng()*5]);
    for(const road of linear.roads?.paths??[])for(const p of road.points??[])queries.push([...p,1.6]);
    for(const ramp of linear.objects.filter(o=>!o.deleted&&o.assetType==="prop:boat-launch-ramp")){
      for(const along of [-2.7,0,.86,3,4,6.7])for(const across of [-2,0,2]){
        const c=Math.cos(ramp.rotY),s=Math.sin(ramp.rotY),scale=ramp.scale||1;
        queries.push([ramp.pos[0]+(across*c+along*s)*scale,ramp.pos[2]+(-across*s+along*c)*scale,.42]);
      }
    }
    for(const [x,z,margin] of queries){
      assert.equal(isOnLandOrBridge(x,z,margin,indexed),isOnLandOrBridge(x,z,margin,linear));
      assert.equal(isPlayerInWater(x,z,margin,indexed),isPlayerInWater(x,z,margin,linear));
      assert.equal(isVehicleInWater(x,z,indexed),isVehicleInWater(x,z,linear));
      assert.equal(landHeight(x,z,indexed),landHeight(x,z,linear));
      assert.equal(surfaceHeight(x,z,indexed),surfaceHeight(x,z,linear));
      assert.equal(sculptHeightCap(x,z,indexed.terrain),sculptHeightCap(x,z,linear.terrain));
      assert.equal(boatRampSurfaceHeight(x,z,indexed,margin),boatRampSurfaceHeight(x,z,linear,margin));
      points++;
    }
    for(let i=0;i<160;i++){
      const [x,z]=queries[Math.floor(rng()*queries.length)];
      const heading=rng()*Math.PI*2, input={up:true,right:rng()>.6,sprint:true};
      for(const id of ["speedboat","pierPressure","redHatchback"]){
        const spec=getVehicleSpec(id),a=state(x,z,heading,12),b={...a};
        for(let j=0;j<8;j++){
          const ra=stepVehicle(a,input,.033,[],spec,indexed),rb=stepVehicle(b,input,.033,[],spec,linear);
          same(ra,rb);same(a,b);collisionSteps+=Number(ra.collided);steps++;
        }
      }
      const a=state(x,z,heading,0),b={...a};
      for(let j=0;j<8;j++){
        same(stepPlayerOnFoot(a,input,.033,{map:indexed,azimuth:heading}),
          stepPlayerOnFoot(b,input,.033,{map:linear,azimuth:heading}));
        same(a,b);steps++;
      }
    }
  }
  assert.ok(indexedRings>=10);
  assert.ok(collisionSteps>100);
  console.log({indexedRings,points,steps,collisionSteps});
});

test("explicit registration, mutable editor non-registration, and re-register on same-length replacement",()=>{
  const ring=Array.from({length:80},(_,i)=>[Math.cos(i/80*Math.PI*2)*20,Math.sin(i/80*Math.PI*2)*20]);
  const untouched=structuredClone(ring);
  assert.equal(coastRayCandidates(ring,0),null);
  registerStaticCoastline({polygon:ring});
  assert.ok(coastRayCandidates(ring,0).length<ring.length);
  assert.equal(coastMarginCandidates(ring,-100,-100,1.6).length,0);
  assert.equal(coastMarginCandidates(ring,0,0,5),null);
  for(let i=0;i<ring.length;i++)ring[i][1]+=100;
  registerStaticCoastline({polygon:ring});
  assert.equal(isPointInPolygon2D(0,0,ring),false);
  assert.equal(isPointInPolygon2D(0,100,ring),true);
  assert.equal(isPointInPolygon2D(0,0,untouched),true);
  for(let i=0;i<untouched.length;i++)untouched[i][1]+=100;
  assert.equal(isPointInPolygon2D(0,0,untouched),false);
  assert.equal(isPointInPolygon2D(0,100,untouched),true);
});
