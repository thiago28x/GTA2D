import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { EditorRevisions } from "../game3d/editor-revisions.js";
import { historyChanges } from "../game3d/editor-history.js";
import { normalizeIslandMap } from "../shared/island-map-schema.js";

const median = values => values.sort((a,b) => a-b)[Math.floor(values.length / 2)];
for (const id of ["vice-key-1", "rust-harbor-3"]) {
  const raw = JSON.parse(readFileSync(new URL(`../data/island-maps/${id}.json`, import.meta.url)));
  const initial = normalizeIslandMap(raw,id);
  const moveIndex = initial.objects.findIndex(row => !row.deleted && Array.isArray(row.pos));
  const snapshots = [initial];
  for (let i = 1; i < 80; i++) {
    const objects = initial.objects.slice();
    const row = objects[moveIndex], pos = row.pos.slice();
    pos[0] += i * .065;
    objects[moveIndex] = { ...row, pos };
    snapshots.push({ ...initial, objects });
  }
  function old() {
    let previous;
    return snapshots.map(state => {
      const changes = previous ? historyChanges(JSON.parse(previous),state) : null;
      const json = previous = JSON.stringify(state);
      return { changes, json };
    });
  }
  function next() {
    const history = new EditorRevisions();
    const result = snapshots.map(state => {
      const change = history.prepare(state);
      assert(history.commit(change));
      return { changes: change.changes, json: change.json() };
    });
    return { result, history };
  }
  const reference = old(), actual = next();
  assert.deepEqual(actual.result, reference);
  const a = [], b = [];
  for (let i = 0; i < 7; i++) {
    let start = performance.now();
    old();
    a.push(performance.now()-start);
    start = performance.now();
    next();
    b.push(performance.now()-start);
  }
  console.log(JSON.stringify({
    map: id, objects: initial.objects.length, ...actual.history.textInventory(),
    legacyMedianMs: +median(a).toFixed(1), compactMedianMs: +median(b).toFixed(1),
  }));
}
