import { expect, test } from "bun:test";
import { EditorRebuilds, canReplayEditorShape } from "../../game3d/editor-rebuilds.js";

function fixture() {
  const calls = [], timers = new Set();
  let busy = false;
  const queue = new EditorRebuilds({
    terrain: () => calls.push("terrain"),
    roads: () => calls.push("roads"),
    ground: snapshot => calls.push(snapshot),
  }, () => busy, {
    schedule(run) { timers.add(run); return run; },
    cancel(run) { timers.delete(run); },
  });
  function tick(active = false) {
    busy = active;
    for (const run of [...timers]) {
      timers.delete(run);
      run();
    }
  }
  return { queue, calls, tick };
}

test("mixed edits reconcile in dependency order and yield to a new gesture between layers", () => {
  const { queue, calls, tick } = fixture();
  queue.request("ground", "old");
  queue.request("roads");
  queue.request("terrain");
  queue.request("roads");
  tick(true);
  expect(calls).toEqual([]);
  tick();
  expect(calls).toEqual(["terrain"]);
  tick(true);
  queue.request("ground", "latest");
  tick();
  tick();
  tick();
  expect(calls).toEqual(["terrain", "roads", "latest"]);
});

test("a dependent tool may flush a layer once, and switching islands discards stale jobs", () => {
  const { queue, calls, tick } = fixture();
  queue.request("roads");
  queue.request("ground", "previous map");
  queue.flush("roads");
  tick(true);
  queue.reset();
  tick();
  queue.request("ground", "new map");
  tick();
  expect(calls).toEqual(["roads", "new map"]);
});

test("only separately reconciled parked cars allow authored shape replay with defaults", () => {
  const terrain = { authoredOnly: true };
  const car = { id: "parked-car-7", category: "car" };
  expect(canReplayEditorShape(terrain, terrain, [car])).toBe(true);
  expect(canReplayEditorShape(terrain, terrain, [car, { category: "building" }])).toBe(false);
  expect(canReplayEditorShape(terrain, terrain, [{ ...car, id: "generated" }])).toBe(false);
  expect(canReplayEditorShape({}, terrain, [car])).toBe(false);
  expect(canReplayEditorShape(terrain, {}, [])).toBe(false);
});

test("a superseded ground computation never publishes partial or obsolete scenery", () => {
  const published = [];
  const queue = new EditorRebuilds({
    *ground(state) {
      yield;
      published.push(state);
    },
  }, () => false, { now: () => 10, schedule: () => 1, cancel() {} });
  queue.request("ground", "old");
  expect(queue.flush("ground", 8)).toBe(false);
  queue.request("ground", "replacement");
  queue.flush("ground");
  expect(published).toEqual(["replacement"]);
});
