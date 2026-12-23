import { mock, test, expect } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three", () => THREE);
const { updateGradedCapHeights } = await import("../../game3d/terrain-grade.js");
const { EditorSculptPreview } = await import("../../game3d/editor-sculpt-preview.js");

test("24 dab geometry refreshes become one exact union without touching unpainted space", () => {
  const positions = [], normals = [];
  for (let x = -15; x <= 15; x++) for (let z = -15; z <= 15; z++) {
    positions.push(x, .03125, z);
    normals.push(0, 1, 0);
  }
  const actual = new THREE.BufferGeometry();
  actual.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  actual.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  const reference = actual.clone();
  const map = { terrain: { heightEdits: { "0,0": 2 }, baseElevation: .5 } };
  const queue = new EditorSculptPreview();
  const island = {};
  for (let i = 0; i < 24; i++) {
    const side = i % 2 ? -1 : 1;
    const c = i % 4 + 8;
    const patch = { minX: c * side - 1, maxX: c * side + 1, minZ: c * side - 1, maxZ: c * side + 1 };
    updateGradedCapHeights(reference, map, patch);
    queue.add(island, patch);
  }
  let calls = 0;
  expect(queue.flush(island, area => { calls++; updateGradedCapHeights(actual, map, area); })).toBe(true);
  expect(queue.flush(island, () => calls++)).toBe(false);
  expect(calls).toBe(1);
  expect(actual.getAttribute("position").array).toEqual(reference.getAttribute("position").array);
  expect(actual.getAttribute("normal").array).toEqual(reference.getAttribute("normal").array);
  expect(actual.boundingSphere.radius).toBe(reference.boundingSphere.radius);
});

test("old map or island work is dropped and release drains the final footprint exactly once", () => {
  const queue = new EditorSculptPreview(), old = {}, current = {};
  const first = { minX: 2, maxX: 5, minZ: 0, maxZ: 3 };
  const last = { minX: 20, maxX: 25, minZ: 10, maxZ: 12 };
  const updates = [];
  queue.add(old, first);
  expect(queue.flush(current, region => updates.push(region))).toBe(false);
  queue.add(old, first);
  queue.add(current, last);
  expect(queue.flush(current, region => updates.push(region))).toBe(true);
  expect(updates).toEqual([last]);
});
