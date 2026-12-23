import assert from "node:assert/strict";
import { test } from "node:test";
import { flowBlockerLookup } from "./editor-flow-warning-data.js";
test("indexed warning lookup agrees with first exact match across authored-size map and bin boundaries",()=>{
  const objects=Array.from({length:2232},(_,i)=>({name:"Object "+i,pos:[i*.071-80,0,i*.107-120],deleted:i%13===0}));
  // Multiple overlapping named objects must retain original authoring order.
  objects.unshift({name:"First",pos:[-1.0001,0,-2.00999]},{name:"Second",pos:[-.9999,0,-2.00001]},{name:"Deleted",deleted:true,pos:[-1,0,-2]});
  const old=b=>objects.find(o=>!o.deleted&&o.name&&Math.abs(o.pos?.[0]-b.x)<.01&&Math.abs(o.pos?.[2]-b.z)<.01);
  const indexed=flowBlockerLookup(objects,300),small=flowBlockerLookup(objects,1);
  const points=objects.flatMap(o=>[{x:o.pos[0],z:o.pos[2]},{x:o.pos[0]+.00999,z:o.pos[2]-.00999},{x:o.pos[0]+.01001,z:o.pos[2]}]);
  points.push({x:-1,z:-2},{x:500,z:500});
  for(const point of points){assert.equal(indexed(point),old(point));assert.equal(small(point),old(point));}
  assert.equal(indexed({x:-1,z:-2})?.name,"First");
  assert.equal(indexed(null),undefined);
});
