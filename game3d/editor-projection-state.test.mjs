import assert from "node:assert/strict";
import { test } from "node:test";
import { createEditorProjectionFrame,positionProjectionChanged,sameProjectionValues,cachedGroundHeight } from "./editor-projection-state.js";
test("stationary camera and 100 static objects over 100 preview frames only project once each",()=>{
  const camera={matrixWorldInverse:{elements:Array(16).fill(1)},projectionMatrix:{elements:Array(16).fill(2)}};
  const tracker=createEditorProjectionFrame(),nodes=Array.from({length:100},()=>({}));
  let projections=0;
  for(let frame=0;frame<100;frame++){
    const epoch=tracker.update(camera,800,500);
    nodes.forEach((memo,i)=>{if(positionProjectionChanged(memo,epoch,i,0,10))projections++;});
  }
  assert.equal(projections,100);
  const old=tracker.update(camera,800,500);
  assert(positionProjectionChanged(nodes[5],old,5,0.0001,10));
  assert(!positionProjectionChanged(nodes[5],old,5,0.0001,10));
  camera.matrixWorldInverse.elements[15]=0.999999;
  const moved=tracker.update(camera,800,500);
  assert.notEqual(moved,old);
  assert(nodes.every((memo,i)=>positionProjectionChanged(memo,moved,i,0,10)));
  const resized=tracker.update(camera,801,500);
  assert.notEqual(resized,moved);
  camera.projectionMatrix.elements[0]=2.000001;
  assert.notEqual(tracker.update(camera,801,500),resized);
});
test("pin ground queries are exact per coordinate and map identity, route cache includes draft identity",()=>{
  let calls=0;const height=(x,z,map)=>{calls++;return x+z+map.offset;};
  const cache={},map={offset:8},route=[],pins=[];
  for(let i=0;i<100;i++)assert.equal(cachedGroundHeight(cache,map,1,2,height),11);
  assert.equal(calls,1);
  assert.equal(cachedGroundHeight(cache,map,1.01,2,height),11.01);
  assert.equal(cachedGroundHeight(cache,{offset:9},1.01,2,height),12.01);
  assert.equal(calls,3);
  assert(sameProjectionValues([1,50,route,pins,"pin",map,undefined,undefined,undefined],[1,50,route,pins,"pin",map,undefined,undefined,undefined]));
  assert(!sameProjectionValues([1,50,route,pins,"pin",map,undefined,undefined,undefined],[1,50,route,pins,"pin",map,"pin",1,2]));
  assert(!sameProjectionValues([1,50,route,pins,"pin",map],[1,51,route,pins,"pin",map]));
});

test("fence endpoints retain exact projections across hover redraws, but camera/height/terrain/point changes invalidate",async()=>{
  const {createEditorPointProjectionCache}=await import("./editor-projection-state.js");
  const cache=createEditorPointProjectionCache(),terrain={},point=[1,2];
  let calculations=0;
  const project=(x,z,h)=>{calculations++;return[x+h,z+h];};
  const first=cache.read(point,.5,1,terrain,project);
  for(let i=0;i<100;i++)assert.equal(cache.read(point,.5,1,terrain,project),first);
  assert.equal(calculations,1);
  assert.deepEqual(cache.read(point,0,1,terrain,project),[1,2]);
  cache.read(point,.5,2,terrain,project);
  cache.read(point,.5,2,{},project);
  point[0]=4;
  assert.deepEqual(cache.read(point,.5,2,terrain,project),[4.5,2.5]);
  assert.equal(calculations,5);
  cache.clear();cache.read(point,.5,2,terrain,project);
  assert.equal(calculations,6);
});
