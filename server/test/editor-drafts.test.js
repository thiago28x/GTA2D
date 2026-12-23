import { expect, test } from "bun:test";
import { createEditorDraftStore, editorMapAlias } from "../../game3d/editor-drafts.js";

const A = "vice-key-1", B = "mangrove-bay-2";
const aliases = { main:A, "map-2":B };
const modern = id => "current." + id, recovery = id => "current.recovery." + id;
const fixture = (seed = []) => {
  const data = new Map(seed);
  const storage = { getItem:key => data.get(key) ?? null, setItem:(key,val)=>data.set(key,val), removeItem:key=>data.delete(key) };
  const store = createEditorDraftStore({ storage, namespace:"current", legacyNamespace:"old", aliases, autoSavePreference:"pref" });
  return { data, store };
};
const json = (regionId, id="tree-1") => JSON.stringify({ regionId,
  objects:[{ id, name:"Fixture tree", source:"added", assetType:"tree:palm", category:"foliage", pos:[4,0,3], rotY:0, scale:1 }] });

test("a draft mislabeled by an earlier map switch cannot enter or overwrite the current island", () => {
  const foreign = json(B, "foreign-tree");
  const { store, data } = fixture([[modern(A),foreign]]);
  expect(store.read(A)).toBeNull();
  expect(() => store.write(A, foreign)).toThrow("current island");
  expect(data.get(modern(A))).toBe(foreign);
  const valid = json(A);
  store.write(A,valid);
  expect(data.get(modern(A))).toBe(foreign);
  expect(data.get(recovery(A))).toBe(valid);
  expect(store.read(A)).toMatchObject({regionId:A,objects:[{id:"tree-1"}]});
  const update = json(A,"new-placement");
  store.write(A,update);
  store.clear(A);
  expect(store.read(A)).toBeNull();
  expect(data.get(modern(A))).toBe(foreign);
  expect(data.has(recovery(A))).toBe(false);
});

test("scoped legacy keys and alias IDs remain recoverable, but malformed/wrong IDs stay untouched", () => {
  const damaged = "{ malformed";
  const legacy = JSON.stringify({ app:"turbo-heat-map-editor", mapId:"map-2", objects:[] });
  const oldFromHere = JSON.stringify({ app:"turbo-heat-map-editor", objects:[] });
  const badClaim = JSON.stringify({ regionId:B, mapId:"main", objects:[] });
  const {store,data} = fixture([
    [modern(B),damaged],
    ["old."+B,badClaim],
    ["old.map-2",legacy],
    ["old",oldFromHere],
  ]);
  expect(store.read(B)?.regionId).toBe(B);
  expect(store.read(A)?.regionId).toBe(A);
  expect(editorMapAlias("map-2",aliases)).toBe(B);
  expect(editorMapAlias("constructor",aliases)).toBe("constructor");
  store.clear(B);
  expect(data.has("old.map-2")).toBe(false);
  expect(data.get("old")).toBe(oldFromHere);
  expect(data.get("old."+B)).toBe(badClaim);
  expect(data.get(modern(B))).toBe(damaged);
});

test("blocked storage allows manual Save File and does not pretend to have a draft", () => {
  const options={ namespace:"current",legacyNamespace:"old",aliases,autoSavePreference:"pref" };
  const blocked = { getItem(){ throw Error("blocked"); }, setItem(){ throw Error("blocked"); } };
  const store=createEditorDraftStore({...options,storage:blocked});
  expect(store.autoSaveEnabled()).toBe(false);
  expect(store.read(A)).toBeNull();
  expect(()=>store.clear(A)).not.toThrow();
  expect(()=>store.setAutoSaveEnabled(true)).not.toThrow();
  expect(()=>store.write(A,json(A))).toThrow("blocked");
  expect(createEditorDraftStore({...options,storage:null}).autoSaveEnabled()).toBe(false);
  const available = fixture();
  expect(available.store.autoSaveEnabled()).toBe(true);
  available.store.setAutoSaveEnabled(false);
  expect(available.store.autoSaveEnabled()).toBe(false);
});

test("a competing tab's ordinary save cannot erase the conflict draft, and a second conflict stays recoverable in its tab", () => {
  const options={namespace:"current",legacyNamespace:"old",aliases,autoSavePreference:"pref"};
  const data = new Map(), storage = {
    getItem:key=>data.get(key) ?? null,setItem:(key,val)=>data.set(key,val),removeItem:key=>data.delete(key),
  };
  const [winner, losing, other] = Array.from({length:3},()=>createEditorDraftStore({...options,storage}));
  winner.write(A,json(A,"winner"));
  expect(losing.writeConflict(A,json(A,"kept"))).toBe(true);
  winner.clear(A);
  winner.clearConflict(A);
  expect(losing.readConflict(A).objects[0].id).toBe("kept");
  expect(other.writeConflict(A,json(A,"other"))).toBe(false);
  expect(other.readConflict(A).objects[0].id).toBe("other");
  other.clearConflict(A);
  const fresh = createEditorDraftStore({...options,storage});
  expect(fresh.readConflict(A).objects[0].id).toBe("kept");
  expect(fresh.readConflict(B)).toBeNull();
  losing.clearConflict(A);
  expect(createEditorDraftStore({...options,storage}).readConflict(A)).toBeNull();
});
