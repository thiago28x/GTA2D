import { test,expect } from "bun:test";
import { EditorBrushInput } from "../../game3d/editor-brush-input.js";
const sample=(x,pointerId=8,shiftKey=false)=>({clientX:x,clientY:x/2,pointerId,shiftKey});
test("paint input keeps a bounded path in order, retaining its first and final coordinate and modifier",()=>{
  const queue=new EditorBrushInput(), pixels=[], stamps=[], projected=[], active={pointerId:8};
  queue.register("zones",{
    stroke:()=>active, preview:(p,e)=>pixels.push([p,e.shiftKey]), apply:(p,e)=>stamps.push([p,e.shiftKey]),
  });
  for(let i=0;i<41;i++) queue.queue("zones",sample(i,8,i===40));
  expect(queue.queue("zones",sample(99,7))).toBe(false);
  expect(queue.drain("terrain",()=>0)).toBe(false);
  expect(queue.pending).toBe(true);
  expect(queue.drain("zones",e=>{projected.push(e.clientX);return e.clientX+1;})).toBe(true);
  expect(stamps.length).toBeLessThanOrEqual(8);
  expect(stamps[0]).toEqual([1,false]);
  expect(stamps.at(-1)).toEqual([41,true]);
  expect(stamps.map(p=>p[0])).toEqual(stamps.map(p=>p[0]).sort((a,b)=>a-b));
  expect(projected).toHaveLength(stamps.length);
  expect(pixels).toEqual([[41,true]]);
  expect(queue.pending).toBe(false);
});
test("hover uses the latest sample, while old strokes and disabled systems cannot paint a new map",()=>{
  const queue=new EditorBrushInput(), hover=[], hits=[];
  let current=null, enabled=true;
  queue.register("terrain",{ active:()=>enabled, stroke:()=>current, preview:p=>hover.push(p), apply:p=>hits.push(p) });
  queue.queue("terrain",sample(1));
  queue.queue("terrain",sample(2));
  expect(queue.painting).toBe(false);
  queue.drain(null,e=>e.clientX);
  expect(hover).toEqual([2]);
  expect(hits).toEqual([]);
  current={pointerId:8};
  queue.queue("terrain",sample(8));
  expect(queue.painting).toBe(true);
  current={pointerId:8};
  expect(queue.drain(null,e=>e.clientX)).toBe(false);
  queue.queue("terrain",sample(15));
  enabled=false;
  expect(queue.drain(null,e=>e.clientX)).toBe(false);
  expect(hits).toEqual([]);
});

test("leaving a map finishes an accepted stroke before clearing the queue and will not paint incoming records", () => {
  const queue = new EditorBrushInput(), applied = [];
  let current = {pointerId:8}, map = "old";
  queue.register("foliage", {
    stroke:()=>current,
    apply:(point)=>applied.push(`${map}:${point}`),
    finish:()=>{
      if (!current) return;
      queue.drain("foliage",e=>e.clientX);
      current=null;
    },
  });
  queue.queue("foliage",sample(12));
  queue.finish();
  map="new";
  current={pointerId:8};
  queue.drain(null,e=>e.clientX);
  expect(applied).toEqual(["old:12"]);
  expect(queue.pending).toBe(false);
});

test("loss of capture finishes only the owning pointer and preserves accepted paint",()=>{
  const queue=new EditorBrushInput(), stamped=[];
  let scope={pointerId:8};
  queue.register("terrain",{
    stroke:()=>scope,apply:point=>stamped.push(point),
    finish:()=>{if(scope){queue.drain("terrain",event=>event.clientX);scope=null;}},
  });
  queue.queue("terrain",sample(15));
  queue.finish(4);
  expect(queue.pending).toBe(true);
  expect(stamped).toEqual([]);
  queue.finish(8);
  queue.finish(8);
  expect(stamped).toEqual([15]);
  expect(queue.pending).toBe(false);
});
