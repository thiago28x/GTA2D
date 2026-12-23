import { expect, test } from "bun:test";
import { EditorFrameScheduler } from "../../game3d/editor-frame-scheduler.js";

function fixture(step) {
  let now = 0, next = 0, visible = true;
  const frames = new Map(), timers = new Map();
  const scheduler = new EditorFrameScheduler({ step, visible:()=>visible, now:()=>now,
    requestFrame:fn=>{ const id=next++;frames.set(id,fn);return id; },
    cancelFrame:id=>frames.delete(id),
    setTimer:(fn,ms)=>{ const id=next++;timers.set(id,{fn,at:now+ms});return id; },
    clearTimer:id=>timers.delete(id),
  });
  function advance(ms) {
    now += ms;
    for (const [id,{fn,at}] of timers) if (at <= now) { timers.delete(id); fn(); }
  }
  function paint(ms = 16) {
    advance(ms);
    for (const [id,fn] of [...frames]) { frames.delete(id);fn(now); }
  }
  return { scheduler, frames, timers, advance, paint, visible:nextValue=>{visible=nextValue;} };
}

test("100 raw invalidations batch into one frame, then no work while idle", () => {
  let count = 0;
  const f = fixture(() => { count++; });
  for (let i = 0; i < 100; i++) f.scheduler.request();
  expect(f.frames.size).toBe(1);
  f.paint();
  expect(count).toBe(1);
  expect(f.frames.size).toBe(0);
  expect(f.timers.size).toBe(0);
  for (let i = 0; i < 240; i++) f.paint();
  expect(count).toBe(1);
});

test("preview settles once after the deadline and a new interaction supersedes its timer", () => {
  const calls = [];
  const f = fixture((now,dt) => {
    calls.push([now,dt]);
    return calls.length === 1 ? {wakeAt:140} : undefined;
  });
  f.scheduler.request();
  f.paint();
  expect(f.timers.size).toBe(1);
  f.advance(80);
  expect(f.frames.size).toBe(0);
  f.advance(50);
  expect(f.frames.size).toBe(1);
  f.paint();
  expect(calls).toEqual([[16,0],[162,0]]);
  expect(f.frames.size + f.timers.size).toBe(0);

  const other = fixture(() => ({wakeAt:90}));
  other.scheduler.request();
  other.paint();
  other.scheduler.request();
  expect(other.frames.size).toBe(1);
  expect(other.timers.size).toBe(0);
});

test("held controls keep stepping, background stops, and resize resumes without a dt jump", () => {
  const calls=[];
  let held=true;
  const f=fixture((now,dt)=>{calls.push(dt);return {continuous:held};});
  f.scheduler.request();
  f.paint();
  f.paint(25);
  f.paint(240);
  expect(calls).toEqual([0,.025,.05]);
  f.visible(false);
  f.scheduler.suspend();
  f.scheduler.request();
  f.paint(14_000);
  expect(calls).toHaveLength(3);
  expect(f.frames.size).toBe(0);
  f.visible(true);
  held=false;
  f.scheduler.request();
  f.paint();
  expect(calls.at(-1)).toBe(0);
  expect(f.frames.size).toBe(0);
});
