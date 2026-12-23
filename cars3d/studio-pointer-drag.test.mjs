import assert from "node:assert/strict";
import { test } from "node:test";
import { createStudioPointerDrag } from "./studio-pointer-drag.js";
test("pointer owner coalesces high-rate moves and commits exact final coordinate once",()=>{
  let frame,queued=0,commits=0,rollbacks=0,releases=0;
  const values=[],drag=createStudioPointerDrag({requestFrame:fn=>{frame=fn;return ++queued;},cancelFrame:()=>{frame=null;}});
  const options={pointerId:1,clientX:0,apply:x=>values.push(x),commit:()=>commits++,rollback:()=>rollbacks++,release:()=>releases++};
  assert(drag.start(options));assert(!drag.start({...options,pointerId:2}));
  assert(!drag.move(2,999));assert(!drag.end(2,999));
  for(let x=1;x<=40;x++)assert(drag.move(1,x));
  assert.equal(queued,1);assert.deepEqual(values,[0]);frame();
  assert.deepEqual(values,[0,40]);
  drag.move(1,41);assert(drag.end(1,42));
  assert.deepEqual(values,[0,40,42]);assert.equal(commits,1);assert.equal(rollbacks,0);assert.equal(releases,1);
  assert(!drag.cancelPointer(1));assert(!drag.active);
});
test("pointer cancellation or dialog close restores draft and never commits",()=>{
  let commit=0,rollback=0,release=0;
  const drag=createStudioPointerDrag({requestFrame:()=>1,cancelFrame:()=>{}});
  const opts={pointerId:7,clientX:0,apply:()=>{},commit:()=>commit++,rollback:()=>rollback++,release:()=>release++};
  drag.start(opts);drag.move(7,10);assert(drag.cancelPointer(7));
  drag.start(opts);assert(drag.cancel());
  assert.equal(commit,0);assert.equal(rollback,2);assert.equal(release,2);
});
