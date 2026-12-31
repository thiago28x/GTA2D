import assert from "node:assert/strict";
import { test } from "node:test";
import { createInteriorTransition } from "../../game3d/interior-transition.js";

function fixture() {
  const overlay = { style: {} };
  const timers = new Map();
  let next = 0;
  const transition = createInteriorTransition({ overlay,
    schedule(fn, ms) { const id = next++; timers.set(id, { fn, ms }); return id; },
    unschedule(id) { timers.delete(id); },
  });
  const fire = id => { const timer = timers.get(id); timers.delete(id); timer?.fn(); };
  return { overlay, transition, timers, fire };
}
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const flush = () => Promise.resolve();

test("The first visit stays covered until both the fade and room module finish", async () => {
  for (const fadeFirst of [true, false]) {
    const { overlay, transition, timers, fire } = fixture();
    const room = deferred();
    let swaps = 0;
    transition.run("enter", () => swaps++, null, { ready: room.promise });
    assert.equal(timers.get(0).ms, 210);
    if (fadeFirst) fire(0);
    else { room.resolve(); await flush(); }
    assert.equal(transition.pending, true);
    assert.equal(swaps, 0);
    assert.equal(overlay.style.opacity, "1");
    if (fadeFirst) { room.resolve(); await flush(); }
    else fire(0);
    assert.equal(swaps, 1);
    assert.equal(overlay.style.opacity, "0");
  }
});

test("WELCOME or a new visit supersedes both the pending fade and import", async () => {
  const { overlay, transition, fire } = fixture();
  const oldRoom = deferred(), newRoom = deferred(), calls = [];
  transition.run("enter", () => calls.push("old"), null, {
    ready: oldRoom.promise, onError: () => calls.push("old error"),
  });
  fire(0);
  transition.cancel();
  transition.run("enter", () => calls.push("new"), null, { ready: newRoom.promise });
  oldRoom.reject(new Error("old import"));
  await flush();
  assert.deepEqual(calls, []);
  assert.equal(overlay.style.opacity, "1");
  newRoom.resolve(); await flush();
  fire(1);
  assert.deepEqual(calls, ["new"]);
});

test("An asset failure leaves the authoritative visit covered until the server replaces it", async () => {
  for (const failedBuild of [false, true]) {
    const { overlay, transition, fire } = fixture();
    const room = deferred(), error = new Error("interior unavailable"), failures = [];
    transition.run("enter", () => { throw error; }, null, {
      ready: room.promise, onError: err => failures.push(err),
    });
    fire(0);
    if (failedBuild) room.resolve(); else room.reject(error);
    await flush();
    assert.deepEqual(failures, [error]);
    assert.equal(transition.pending, true);
    assert.equal(overlay.style.opacity, "1");
    let exitPose;
    transition.run("exit", pose => { exitPose = pose; }, { x: -23 });
    fire(1);
    assert.deepEqual(exitPose, { x: -23 });
    assert.equal(overlay.style.opacity, "0");
  }
});
