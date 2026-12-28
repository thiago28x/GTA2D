import { expect, test } from "bun:test";
import { EditorRevisions } from "../../game3d/editor-revisions.js";
import { historyChanges } from "../../game3d/editor-history.js";

function fixture() {
  return {
    version: 2, regionId: "vice-key-1",
    terrain: { polygon: [[0,0], [10,0], [0,10]] }, roads: { paths: [{ id: "rd" }] },
    objects: [
      { id: "palm", name: "Palm", category: "foliage", source: "added", pos: [0, 0, 0] },
      { id: "pier", name: "Dock", category: "pier", source: "default", pos: [2, 0, 2] },
    ],
  };
}

function add(revisions, state, kind) {
  const change = revisions.prepare(state, kind);
  expect(revisions.commit(change)).toBe(true);
  return change;
}

test("sculpt undo and redo use the crossed stroke's footprint without changing map JSON", () => {
  const revisions = new EditorRevisions(), state = fixture();
  add(revisions, state);
  state.terrain.heightEdits = { "2,3": 1 };
  const bounds = { minX: 0, maxX: 8, minZ: 2, maxZ: 10 };
  const edit = revisions.prepare(state, "sculpt", bounds);
  revisions.commit(edit);
  bounds.minX = 42;
  const undo = revisions.step(-1);
  expect(undo.sculptBounds.minX).toBe(0);
  revisions.accept(undo);
  const redo = revisions.step(1);
  expect(redo.sculptBounds).toEqual(undo.sculptBounds);
  expect(redo.json).toBe(JSON.stringify(state));
});

test("compact captures preserve exact JSON and existing bidirectional flags for varied map edits", () => {
  const revisions = new EditorRevisions();
  const state = fixture();
  const variations = [
    s => s.objects[0].pos[0] = 5,
    s => s.objects.push({ id: "fresh", source: "added", category: "foliage", pos: [5,0,1] }),
    s => s.objects.reverse(),
    s => s.objects[0].deleted = true,
    s => s.objects.find(row => row.id === "pier").name = "Sundial",
    s => s.zones = { cells: { "0,2": "shop" } },
    s => s.ground = { overrides: [{ objectId: "palm" }] },
    s => s.objects.find(row => row.id === "palm").pos[1] = .5,
    s => s.terrain.heightEdits = { "0,0": 1 },
    s => s.roads.paths.push({ id: "new" }),
    s => s.storyAnchors = { test: [10,1,7] },
    s => s.objects.splice(0, 1),
  ];
  const saved = [add(revisions, state).json()];
  for (const alter of variations) {
    const before = JSON.parse(saved.at(-1));
    alter(state);
    const captured = add(revisions, state);
    expect(captured.json()).toBe(JSON.stringify(state));
    expect(captured.changes).toEqual(historyChanges(before, state));
    saved.push(captured.json());
  }
  for (let i = saved.length - 2; i >= 0; i--) {
    const step = revisions.step(-1);
    expect(step.json).toBe(saved[i]);
    expect(revisions.accept(step)).toBe(true);
  }
  for (let i = 1; i < saved.length; i++) {
    const step = revisions.step(1);
    expect(step.json).toBe(saved[i]);
    expect(revisions.accept(step)).toBe(true);
  }
});

test("no-op edit preserves redo and neither stale action nor rejected apply changes the cursor", () => {
  const revisions = new EditorRevisions(3), first = fixture();
  const second = structuredClone(first);
  second.objects[0].pos[0] = 3;
  add(revisions, first);
  add(revisions, second, "sculpt");
  const waiting = revisions.step(-1);
  expect(waiting.terrainStroke).toBe("sculpt");
  expect(revisions.canUndo).toBe(true); // Reading the candidate is not committing it.
  expect(revisions.accept(waiting)).toBe(true);
  expect(revisions.prepare(first)).toBe(null);
  expect(revisions.canRedo).toBe(true);
  const stale = revisions.prepare({ ...first, storyAnchors: {} });
  expect(revisions.accept(revisions.step(1))).toBe(true);
  expect(revisions.commit(stale)).toBe(false);
  revisions.reset();
  expect(revisions.accept(waiting)).toBe(false);
  expect(revisions.canUndo).toBe(false);
});

test("history freezes authored JSON then shares unchanged rows and bounds memory after a long drag session", () => {
  const revisions = new EditorRevisions(5), state = fixture();
  for (let i = 0; i < 500; i++) state.objects.push({ id: "palm" + i, category: "foliage", pos: [i, 0, 3] });
  for (let i = 0; i < 30; i++) { state.objects[0].pos[0] = i; add(revisions, state); }
  state.objects[0].pos[0] = 1000;
  const stats = revisions.textInventory();
  expect(stats.snapshots).toBe(5);
  expect(stats.rows).toBe(506);
  expect(stats.sharedCodeUnits).toBeLessThan(stats.jsonCodeUnits / 4);
  expect(JSON.parse(revisions.step(-1).json).objects[0].pos[0]).toBe(28);
});
