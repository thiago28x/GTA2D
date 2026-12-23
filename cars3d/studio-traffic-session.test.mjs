import assert from "node:assert/strict";
import { test } from "node:test";
import { createTrafficAuthoringSession,trafficDraftSignature } from "./studio-traffic-session.js";
const rev=c=>c.repeat(64);
const receipt=(r,overrides)=>({ok:true,revision:rev(r),overrides:structuredClone(overrides)});
const tick=()=>Promise.resolve().then(()=>Promise.resolve());
test("newer queued traffic snapshots use prior confirmed revision and never overlap source writes",async()=>{
  const calls=[],releases=[];
  const session=createTrafficAuthoringSession({},{
    read:()=>receipt("a",{}),write:payload=>{calls.push(payload);return new Promise(resolve=>releases.push(resolve));}
  });
  assert(!session.writable);assert((await session.refresh()).ok);assert(session.writable);
  session.draft.a={weight:1};const first=session.save();
  session.draft.b={weight:2};const second=session.save();
  assert.equal(calls.length,1);assert.equal(calls[0].expectedRevision,rev("a"));
  assert.deepEqual(calls[0].overrides,{a:{weight:1}});
  releases[0](receipt("b",calls[0].overrides));await tick();assert((await first).superseded);
  await tick();assert.equal(calls.length,2);assert.equal(calls[1].expectedRevision,rev("b"));
  assert.deepEqual(calls[1].overrides,{a:{weight:1},b:{weight:2}});
  releases[1](receipt("c",calls[1].overrides));assert((await second).ok);
  assert.equal(session.revision,rev("c"));assert(!session.dirty);assert.equal(session.pending,0);
});
test("another tab's changed revision blocks writes, preserves unsaved draft until explicit reload",async()=>{
  let server=receipt("a",{a:{weight:1}}),writes=0;
  const session=createTrafficAuthoringSession({},{
    read:async()=>server,write:async payload=>{
      writes++;if(payload.expectedRevision!==server.revision)throw Object.assign(Error("conflict"),{code:"revision_conflict"});
      return server=receipt("c",payload.overrides);
    }
  });
  await session.refresh();session.draft.a.weight=2;server=receipt("b",{a:{weight:3}});
  assert(!(await session.save()).ok);assert(session.conflict);assert(!session.writable);
  assert.equal(session.draft.a.weight,2);assert.equal(writes,1);
  assert(!(await session.save()).ok);assert.equal(writes,1);
  await session.refresh();assert(session.conflict);assert.equal(session.draft.a.weight,2);
  assert((await session.refresh({discard:true})).ok);assert(!session.conflict);assert(session.writable);
  assert.equal(session.draft.a.weight,3);assert(!session.dirty);assert.equal(session.revision,rev("b"));
});
test("ambiguous response recovered from server's exact draft; malformed revision read fails closed",async()=>{
  let saved=receipt("a",{}),fail=true;
  const session=createTrafficAuthoringSession({},{
    read:()=>saved,write:async payload=>{saved=receipt("b",payload.overrides);if(fail)throw Error("response lost");return saved;}
  });
  await session.refresh();session.draft.a={weight:0};
  assert(!(await session.save()).ok);assert(session.dirty);
  assert((await session.refresh()).ok);assert(!session.dirty);assert(session.writable);
  assert.equal(session.revision,rev("b"));
  const invalid=createTrafficAuthoringSession({},{read:()=>({ok:true,revision:"bad",overrides:{}}),write:()=>{throw Error("not called");}});
  assert(!(await invalid.refresh()).ok);assert(!invalid.writable);assert(!(await invalid.save()).ok);
  assert.equal(trafficDraftSignature({b:{weight:2},a:{weight:0}}),trafficDraftSignature({a:{weight:0},b:{weight:2}}));
});
