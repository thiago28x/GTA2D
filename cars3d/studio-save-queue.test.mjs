import assert from "node:assert/strict";
import { test } from "node:test";
import { createStudioSaveQueue } from "./studio-save-queue.js";
const tick=()=>Promise.resolve().then(()=>Promise.resolve());
test("ordered source writes snapshot values, replace only queued same-resource changes and retain latest outcome",async()=>{
  const calls=[],releases=[];
  const queue=createStudioSaveQueue((payload,meta,key)=>{calls.push({payload,meta,key});return new Promise((resolve,reject)=>releases.push({resolve,reject}));});
  const payload={id:"A",maxSpeed:10};
  const first=queue.enqueue("A",payload,{field:"speed"});payload.maxSpeed=999;
  const second=queue.enqueue("A",{id:"A",maxSpeed:20});
  const third=queue.enqueue("A",{id:"A",maxSpeed:30,accel:5});
  const unrelated=queue.enqueue("B",{id:"B",accel:9});
  assert.equal(queue.pending,3);assert.equal(calls.length,1);assert.equal(calls[0].payload.maxSpeed,10);
  assert((await second).coalesced);
  releases[0].reject(Error("old ambiguous failure"));
  const stale=await first;assert(stale.superseded);assert(!stale.ok);
  await tick();assert.equal(calls.length,2);assert.deepEqual(calls[1].payload,{id:"A",maxSpeed:30,accel:5});
  releases[1].resolve({ok:true});
  assert((await third).ok);await tick();assert.equal(calls.length,3);assert.equal(calls[2].key,"B");
  releases[2].resolve({ok:true});assert((await unrelated).ok);
  assert.equal(queue.pending,0);assert.equal(queue.failed,0);
});
test("retry after failed confirmation is sent; confirmed duplicate skipped; explicit reset and revision reload permit same payload",async()=>{
  let calls=0,fail=true;
  const queue=createStudioSaveQueue(async()=>{calls++;if(fail)throw Error("failure");return {ok:true};});
  const payload={id:"a",accel:2};
  assert(!(await queue.enqueue("a",payload)).ok);assert.equal(queue.failed,1);
  fail=false;assert((await queue.enqueue("a",payload)).ok);assert.equal(calls,2);assert.equal(queue.failed,0);
  assert((await queue.enqueue("a",payload)).skipped);assert.equal(calls,2);
  assert((await queue.enqueue("a",payload,null,{force:true})).ok);assert.equal(calls,3);
  queue.forget("a");assert((await queue.enqueue("a",payload)).ok);assert.equal(calls,4);
});
test("ambiguous newer failure invalidates previous confirmed signature, so explicit revert is written",async()=>{
  let calls=0,fail=false;
  const queue=createStudioSaveQueue(async()=>{calls++;if(fail)throw Error("response lost");return {ok:true};});
  await queue.enqueue("a",{weight:1});fail=true;await queue.enqueue("a",{weight:2});fail=false;
  assert((await queue.enqueue("a",{weight:1})).ok);assert.equal(calls,3);
});
