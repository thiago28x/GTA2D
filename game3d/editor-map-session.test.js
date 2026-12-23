import test from "node:test";
import assert from "node:assert/strict";
import { EditorMapSession, prepareEditorImport } from "./editor-map-session.js";

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const map = regionId => ({ regionId });
const microtask = () => new Promise(resolve => queueMicrotask(resolve));

test("switches commit latest exact region only; cannot save a transitional map", async () => {
  const session = new EditorMapSession(), applied = [];
  const apply = data => applied.push(data.regionId);
  await session.load("A", map, apply);
  const b = deferred(), c = deferred();
  const slower = session.load("B", () => b.promise, apply);
  await microtask();
  assert.equal(session.loadedMapId, "A");
  assert.equal(session.canSave("A"), false);
  assert.throws(() => session.save("A", () => {}));
  assert.throws(() => session.save("B", () => {}));
  const newer = session.load("C", () => c.promise, apply);
  c.resolve(map("C"));
  await newer;
  b.resolve(map("B"));
  assert.equal(await slower, null);
  assert.deepEqual(applied, ["A", "C"]);
  assert.equal(session.canSave("C"), true);
  assert.equal(session.canSave("A"), false);
});

test("wrong or failed map cannot replace committed map; cancellation leaves draft editable", async () => {
  const session = new EditorMapSession();
  await session.load("A", map, () => {});
  await assert.rejects(session.load("B", () => map("C"), () => assert.fail("must not apply")));
  assert.equal(session.canSave("A"), true);
  await assert.rejects(session.load("B", () => Promise.reject(Error("offline")), () => {}));
  assert.equal(session.canSave("A"), true);
  const pending = deferred();
  const promise = session.load("B", () => pending.promise, () => assert.fail("must not apply"));
  await microtask();
  session.cancelLoad();
  pending.resolve(map("B"));
  assert.equal(await promise, null);
  assert.equal(session.canSave("A"), true);
});

test("ordered saves; old acknowledgement cannot clear a new queued edit", async () => {
  const session = new EditorMapSession(), order = [];
  await session.load("A", map, () => {});
  const first = deferred(), second = deferred();
  const a = session.save("A", () => { order.push(1); return first.promise; });
  const b = session.save("A", () => { order.push(2); return second.promise; });
  await microtask();
  assert.deepEqual(order, [1]);
  assert.equal(a.isCurrent(), false);
  first.resolve("old");
  assert.equal(await a.promise, "old");
  await microtask();
  assert.deepEqual(order, [1, 2]);
  assert.equal(a.isCurrent(), false);
  second.resolve("new");
  assert.equal(await b.promise, "new");
  assert.equal(b.isCurrent(), true);
});

test("returning to the same island waits for the prior accepted write", async () => {
  const session = new EditorMapSession();
  await session.load("A", map, () => {});
  let disk = 1;
  const pending = deferred();
  const save = session.save("A", async () => { await pending.promise; disk = 2; });
  await microtask();
  await session.load("B", map, () => {});
  assert.equal(save.isCurrent(), false);
  const read = session.load("A", id => ({ ...map(id), disk }), data => data.disk);
  await microtask();
  assert.equal(session.loading, true);
  pending.resolve();
  await save.promise;
  assert.equal(await read, 2);
  assert.equal(session.canSave("A"), true);
  assert.equal(save.isCurrent(), false);
});

test("failed write doesn't poison later write and partial apply blocks saves", async () => {
  const session = new EditorMapSession();
  await session.load("A", map, () => {});
  const a = session.save("A", () => { throw Error("write failed"); });
  const b = session.save("A", () => "next");
  await assert.rejects(a.promise);
  assert.equal(await b.promise, "next");
  await assert.rejects(session.load("B", map, () => { throw Error("render failed"); }));
  assert.equal(session.canSave("A"), false);
  assert.equal(session.canSave("B"), false);
});

test("imports only selected region, with legacy unscoped V1 compatibility", () => {
  const here = "vice-key-1", other = "mangrove-bay";
  assert.equal(prepareEditorImport({regionId:here, objects:[]},here).regionId,here);
  assert.equal(prepareEditorImport({app:"turbo-heat-map-editor",objects:[]},here).regionId,here);
  assert.equal(prepareEditorImport({app:"turbo-heat-map-editor",mapId:here,objects:[]},here).regionId,here);
  for (const raw of [
    {regionId:other,objects:[]},
    {regionId:here,mapId:other,objects:[]},
    {mapId:other,objects:[]},
    {app:"turbo-heat-map-editor",regionId:other,objects:[]},
    {app:"turbo-heat-map-editor",mapId:other,objects:[]},
    {regionId:"__proto__",objects:[]},
    {regionId:"constructor",objects:[]},
    {objects:[]},
  ]) assert.throws(()=>prepareEditorImport(raw,here));
});
