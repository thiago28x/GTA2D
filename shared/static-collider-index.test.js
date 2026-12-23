import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildIslandStaticLayout } from "./island-layout.js";
import { normalizeIslandMap } from "./island-map-schema.js";
import { registerStaticColliders, staticColliderCandidates, staticColliderCursor } from "./static-collider-index.js";
import { canMoveTo, stepVehicle, DEFAULT_VEHICLE_SPEC } from "./vehicle-physics.js";
import { canPlayerMoveTo, stepPlayerOnFoot } from "./player-physics.js";

function random(seed=1837) {
  return () => ((seed = (Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
}
const stateAt = (x,z,heading=0,speed=0) => ({x,z,heading,speed,bumpVx:0,bumpVz:0, vx:0,vz:0,elevY:0,animPhase:0});
const dir = new URL("../data/island-maps/",import.meta.url);

test("actual map collider lists give exactly the same walking, placement and sequential car push-out",()=>{
  const rng = random();
  let count=0, steps=0, indexedMaps=0, collisions=0;
  for(const file of fs.readdirSync(dir).filter(f=>f.endsWith(".json")&&f!=="regions-status.json")) {
    const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL(file,dir),"utf8")));
    const linear=buildIslandStaticLayout({map}).colliders;
    const indexed=registerStaticColliders([...linear]);
    if(staticColliderCandidates(indexed,0,0,1.44)) indexedMaps++;
    for(let i=0;i<1500;i++) {
      const c=linear[i%linear.length];
      const x=i%3===0 ? rng()*600-300 : c.x+(rng()-.5)*(c.halfW+6)*2;
      const z=i%3===0 ? rng()*240-120 : c.z+(rng()-.5)*(c.halfD+6)*2;
      const r=i%4===0 ? .42 : .34+rng()*3.75;
      const opts={allowWater:true,map,interior:i%3===0,elevY:i%4===0 ? 1.25 : 0,jumpY:i%5===0 ? .6 : 0};
      assert.equal(canMoveTo(x,z,indexed,r,0,map,{allowWater:true}),canMoveTo(x,z,linear,r,0,map,{allowWater:true}));
      assert.equal(canPlayerMoveTo(x,z,indexed,[],r,.7,opts),canPlayerMoveTo(x,z,linear,[],r,.7,opts));
      count+=2;
      if(i%3===0) {
        const input={up:rng()>.3,down:rng()>.8,left:rng()>.6,right:rng()>.6,sprint:rng()>.7};
        const heading=rng()*Math.PI*2, speed=(rng()-.15)*30;
        const a=stateAt(x,z,heading,speed),b={...a};
        const spec={...DEFAULT_VEHICLE_SPEC,radius:r};
        for(let j=0;j<6;j++) {
          const rb=stepVehicle(b,input,.016,linear,spec,map), ra=stepVehicle(a,input,.016,indexed,spec,map);
          assert.deepEqual(ra,rb); assert.deepEqual(a,b); if(rb.collided) collisions++;
        }
        const p=stateAt(x,z),q={...p};
        for(let j=0;j<6;j++) {
          const ra=stepPlayerOnFoot(p,input,.016,{colliders:indexed,map,...opts});
          const rb=stepPlayerOnFoot(q,input,.016,{colliders:linear,map,...opts});
          assert.deepEqual(ra,rb); assert.deepEqual(p,q);
        }
        steps+=12;
      }
    }
  }
  assert.ok(indexedMaps>=3); assert.ok(collisions>100);
  console.log({indexedMaps,count,steps,collisions});
});

test("cursor preserves array order as overlapping contacts push across cells; cache rebuilds on appended lamps",()=>{
  const linear=Array.from({length:80},(_,i)=>({x:100+i,z:100,halfW:.4,halfD:.4}));
  // First collider pushes east beyond original cell, then a later narrow pole
  // and a rotated wing can affect it at the new position. A lower array index
  // must still be skipped until next pass.
  linear[0]={x:18,z:0,halfW:0.5,halfD:3};
  linear[1]={x:14.8,z:0,halfW:1.5,halfD:4};
  linear[2]={x:17.9,z:0,halfW:.2,halfD:.2};
  linear[3]={x:19,z:0,halfW:4,halfD:5,rotY:Math.PI/3,drivingFootprint:{halfW:.4,halfD:2,offsetZ:0,wings:[{halfW:.7,halfD:.5,offsetX:.8,offsetZ:-.7}]}};
  const indexed=registerStaticColliders([...linear]);
  const cursor=staticColliderCursor(indexed,1.44);
  assert.equal(cursor(15.9,0,0),0);
  assert.equal(cursor(20,0,2),2);
  for(const startX of [14.99,15.9,16,16.01,17.2,18.2]) {
    const a=stateAt(startX,.02,Math.PI/2,20),b={...a};
    for(let j=0;j<12;j++) {
      assert.deepEqual(stepVehicle(a,{up:true,right:true},.1,indexed),stepVehicle(b,{up:true,right:true},.1,linear));
      assert.deepEqual(a,b);
    }
  }
  const lamp={x:-100,z:-100,halfW:.5,halfD:.5};
  assert.equal(staticColliderCandidates(indexed,-100,-100,1.44).length,0);
  linear.push(lamp); indexed.push(lamp);
  assert.deepEqual(staticColliderCandidates(indexed,-100,-100,1.44),[linear.length-1]);
  assert.equal(canMoveTo(-100,-100,indexed,1.44,0,null,{allowWater:true}),false);
  // Caller must explicitly re-register same-length map edits.
  indexed[indexed.length-1]={...lamp,x:-140};
  registerStaticColliders(indexed);
  assert.equal(staticColliderCandidates(indexed,-100,-100,1.44).length,0);
  assert.deepEqual(staticColliderCandidates(indexed,-140,-100,1.44),[linear.length-1]);
  assert.equal(staticColliderCandidates(indexed,0,0,4.01),null);
  assert.equal(staticColliderCandidates(linear,0,0,1.44),null);
});
