import { expect, test } from "bun:test";
import rawMap from "../../data/island-maps/vice-key-1.json" with {type:"json"};
import { normalizeIslandMap } from "../../shared/island-map-schema.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { deriveDoors, interiorTypeForAnchor } from "../../shared/interiors.js";
import { interactionAt } from "../../shared/interior-life.js";
import { createVisit } from "../../shared/interior-service.js";
import { canPlayerMoveTo } from "../../shared/player-physics.js";
import { withTravisOpeningAssets } from "../../shared/travis-opening-layout.js";
import { TRAVIS_INTERIOR, TRAVIS_MOTORHOME_ENTRY, TRAVIS_MOTORHOME_PRESET, TRAVIS_MOTORHOME_SCALE } from "../../shared/travis-interior-layout.js";
import { WAKE_TRAILER_ID } from "../../shared/wake-up-broke.js";

const base = normalizeIslandMap(rawMap,"vice-key-1");
test("the canonical Travis motorhome and story share the same scaled yard-side entrance",()=>{
  const map=withTravisOpeningAssets(base); // raw map keeps the generic double-wide; live story swaps the same lot
  const {buildingAnchors,colliders}=buildIslandStaticLayout({map});
  const anchor=buildingAnchors.find(a=>a.id===WAKE_TRAILER_ID);
  const door=deriveDoors([anchor])[0];
  expect(door.type).toBe(TRAVIS_MOTORHOME_PRESET);
  const dx=door.x-anchor.x,dz=door.z-anchor.z,t=anchor.rotY;
  const scale=anchor.scale*TRAVIS_MOTORHOME_SCALE;
  expect(dx*Math.cos(t)-dz*Math.sin(t)).toBeCloseTo(TRAVIS_MOTORHOME_ENTRY.x*scale);
  expect(dx*Math.sin(t)+dz*Math.cos(t)).toBeCloseTo(TRAVIS_MOTORHOME_ENTRY.approachZ*scale+.72);
  expect(canPlayerMoveTo(door.x,door.z,colliders,[],undefined,undefined,{map})).toBe(true);
  expect(interiorTypeForAnchor({...anchor,interior:{enabled:false}})).toBeNull();
  const story = withTravisOpeningAssets(base);
  expect(deriveDoors(buildIslandStaticLayout({map:story}).buildingAnchors).find(d=>d.doorId===door.doorId)).toEqual(door);
  expect(interiorTypeForAnchor({...anchor,presetKey:"trailer_double_wide"})).toBeNull();
});

test("the grime does not stop players from walking the full length of the trailer",()=>{
  const {position,obstacles,cast}=createVisit(TRAVIS_MOTORHOME_PRESET,"door:"+WAKE_TRAILER_ID);
  const {exit}=TRAVIS_INTERIOR;
  const step=.08, queue=[[0,0]], seen=new Set(["0,0"]), reached=new Set();
  let exitReachable=false;
  while(queue.length){
    const [i,j]=queue.pop(),x=position.x+i*step,z=position.z+j*step;
    expect(Math.abs(x)).toBeLessThan(3.50);
    expect(Math.abs(z)).toBeLessThan(1.33);
    if(x< -2.3)reached.add("bunk");
    if(x> 2.58)reached.add("cab");
    if(z< -.02&&x>.70&&x<2.11)reached.add("galley");
    if(interactionAt(TRAVIS_MOTORHOME_PRESET,cast,{x,z})?.kind==="exit")exitReachable=true;
    for(const [a,b] of [[0,1],[1,0],[0,-1],[-1,0]]){
      const u=i+a,v=j+b,key=u+","+v;
      if(seen.has(key))continue;
      seen.add(key);
      if(canPlayerMoveTo(position.x+u*step,position.z+v*step,obstacles,[],undefined,undefined,{interior:true}))queue.push([u,v]);
    }
  }
  expect(cast).toEqual([]);
  expect([...reached].sort()).toEqual(["bunk","cab","galley"]);
  expect(exitReachable).toBe(true);
  expect(interactionAt(TRAVIS_MOTORHOME_PRESET,cast,exit)).toEqual({kind:"exit"});
});
