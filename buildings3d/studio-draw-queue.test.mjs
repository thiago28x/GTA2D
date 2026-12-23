import { describe, expect, test } from "bun:test";
import { addOwnedPreviewStage, createStudioDrawQueue, releasePreviewStage } from "./studio-draw-queue.js";

function fixture() {
  let seq = 0, draws = 0;
  const scheduled = new Map();
  const queue = createStudioDrawQueue({
    requestFrame(fn) { scheduled.set(++seq, fn); return seq; },
    cancelFrame(id) { scheduled.delete(id); },
    draw() { draws++; },
  });
  return {
    queue, scheduled, draws: () => draws,
    tick() {
      const next = scheduled.entries().next().value;
      if (next) { scheduled.delete(next[0]); next[1](); }
    },
  };
}

describe("standalone building preview draw ownership", () => {
  test("high-rate pointer move updates render only one frame", () => {
    const f = fixture();
    for (let i = 0; i < 100; i++) f.queue.request();
    expect(f.scheduled.size).toBe(1);
    expect(f.draws()).toBe(0);
    f.tick();
    expect(f.draws()).toBe(1);
    expect(f.scheduled.size).toBe(0);
  });

  test("interior simulation owns single draw after its tick, no parallel RAF", () => {
    const f = fixture();
    f.queue.request();
    f.queue.setContinuous(true);
    expect(f.scheduled.size).toBe(0);
    for (let i = 0; i < 10; i++) {
      f.queue.request();
      f.queue.request();
      expect(f.queue.flush(true)).toBe(true);
    }
    expect(f.draws()).toBe(10);
    expect(f.scheduled.size).toBe(0);
    f.queue.setContinuous(false);
    expect(f.scheduled.size).toBe(1);
    f.tick();
    expect(f.draws()).toBe(11);
  });

  test("hidden previews cancel queued work; showing again redraws once", () => {
    const f = fixture();
    f.queue.request();
    f.queue.setVisible(false);
    expect(f.scheduled.size).toBe(0);
    for (let i = 0; i < 100; i++) f.queue.request();
    expect(f.queue.flush(true)).toBe(false);
    expect(f.scheduled.size).toBe(0);
    expect(f.draws()).toBe(0);
    f.queue.setVisible(true);
    f.tick();
    expect(f.draws()).toBe(1);
  });

  test("only fresh stage allocations and per-instance buffers are disposed; shared model resources untouched", () => {
    const counts = {};
    const resource = key => ({ dispose() { counts[key] = (counts[key] || 0) + 1; } });
    const shared = { geometry: resource("sharedGeo"), material: resource("sharedMat") };
    const instanced = { isInstancedMesh: true, ...shared, dispose: resource("instance").dispose };
    const stage = { geometry: resource("stageGeo"), material: [resource("stageMat")] };
    const root = {
      userData: {}, children: [shared, instanced],
      add(mesh) { this.children.push(mesh); },
      traverse(fn) { for (const node of this.children) fn(node); },
    };
    addOwnedPreviewStage(root, stage);
    expect(root.children.at(-1)).toBe(stage);
    releasePreviewStage(root);
    expect(counts).toEqual({ stageGeo: 1, stageMat: 1, instance: 1 });
    expect(root.userData.ownedPreviewStage).toEqual([]);
  });
});

import { createStudioRecipeUpdateQueue } from "./studio-draw-queue.js";
test("recipe inputs coalesce latest mesh and bounds work; stale recipe never rebuilds", () => {
  let seq = 0, recipe = { sign: "" };
  const queued = new Map(), updates = [];
  const queue = createStudioRecipeUpdateQueue({
    requestFrame(fn) { queued.set(++seq, fn); return seq; },
    cancelFrame(id) { queued.delete(id); },
    isCurrent: r => r === recipe,
    apply(update) { updates.push({ ...update, sign: update.recipe.sign }); },
  });
  const tick = () => { const [id, fn] = queued.entries().next().value; queued.delete(id); fn(); };
  for (let i = 0; i < 45; i++) {
    recipe.sign = String(i);
    queue.request(recipe, { rebuild: true });
    queue.request(recipe, { fit: true });
  }
  expect(queued.size).toBe(1);
  tick();
  expect(updates).toEqual([{ recipe, rebuild: true, fit: true, sign: "44" }]);
  queue.request(recipe, { rebuild: true });
  recipe = { sign: "NEW" };
  tick();
  expect(updates).toHaveLength(1);
  queue.request(recipe, { fit: true });
  expect(queue.flush()).toBe(true);
  expect(queued.size).toBe(0);
  expect(updates.at(-1)).toEqual({ recipe, rebuild: false, fit: true, sign: "NEW" });
});
