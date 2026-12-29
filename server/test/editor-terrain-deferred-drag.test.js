import { mock, test, expect } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three", () => THREE);
const { TerrainEditorController } = await import("../../game3d/editor-terrain.js");

function fixture() {
  let terrain = { polygon: [[0.21, 0.38], [10, 0], [10, 10], [0, 10]], beachWidths: [8, 10, 12, 14] };
  const events = [];
  const editor = new TerrainEditorController({
    scene: new THREE.Scene(),
    getTerrain: () => terrain,
    setPolygon(poly) {
      if (poly.length !== terrain.polygon.length) terrain.beachWidths = poly.map(() => 22);
      terrain.polygon = poly;
    },
    onTerrainLiveChange: () => events.push("full-preview"),
    onTerrainDragPreview: () => events.push("outline"),
    onTerrainDragCommit: () => events.push("full-final"),
    onTerrainDragCancel: () => events.push("restore"),
    onTerrainCommit: () => events.push("history"),
    onSelectionChange: () => events.push("ui"),
  });
  editor.setActive(true);
  events.length = 0;
  return { editor, events, get terrain() { return terrain; }, replace(t) { terrain = t; } };
}
const pointer = { pointerId: 7 };
const pick = { x: .21, z: .38 };
const options = { gridSnap: 1, cameraHalfH: 25 };

test("a couple of pixels of release jitter do not move the coast at low zoom", () => {
  const { editor, terrain, events } = fixture();
  const original = terrain.polygon;
  const down = { ...pointer, clientX: 80, clientY: 120 };
  editor.handlePointerDown(down, pick, options);
  editor.handlePointerMove({ ...down, clientX: 82 }, { x: 3, z: 2 }, options);
  editor.handlePointerUp(pointer.pointerId);
  expect(terrain.polygon).toBe(original);
  expect(events).not.toContain("history");
});

test("live pulls move the exact control polygon, coalesce overlay work and rebuild only on release", () => {
  const { editor, events, terrain } = fixture();
  editor.setPullRadius(16);
  expect(editor.handlePointerDown(pointer, pick, options)).toBe(true);
  events.length = 0;
  for (let i = 1; i <= 25; i++) editor.handlePointerMove(pointer, { x: i / 3, z: i / 4 }, options);
  expect(terrain.polygon[0]).toEqual([8, 6]);
  expect(terrain.polygon[1]).not.toEqual([10, 0]);
  expect(events).not.toContain("full-preview");
  expect(events).not.toContain("ui");
  expect(editor.flushVertexDragPreview()).toBe(true);
  expect(editor.flushVertexDragPreview()).toBe(false);
  expect(editor.handlePointerUp(3)).toBe(false);
  expect(editor.handlePointerUp(7)).toBe(true);
  expect(events.filter(e => e === "ui")).toHaveLength(1);
  expect(events.slice(-2)).toEqual(["full-final", "history"]);
});

test("no-op round trip or wrong-pointer cancel never creates a history item", () => {
  const { editor, events, terrain } = fixture();
  const original = terrain.polygon;
  editor.handlePointerDown(pointer, pick, options);
  editor.handlePointerMove(pointer, pick, options);
  expect(terrain.polygon).toBe(original);
  editor.handlePointerMove(pointer, { x: 5, z: 3 }, options);
  expect(editor.cancelVertexDrag(5)).toBe(false);
  editor.handlePointerMove(pointer, pick, options);
  expect(editor.handlePointerUp(7)).toBe(true);
  expect(terrain.polygon).toBe(original);
  expect(events).not.toContain("full-final");
  expect(events).not.toContain("history");
});

test("cancelled shift insertion restores exact shoreline widths and cannot touch a replacement map", () => {
  const f = fixture();
  const original = f.terrain.polygon;
  expect(f.editor.handlePointerDown({ ...pointer, shiftKey: true }, { x: 5, z: 0 }, options)).toBe(true);
  expect(f.terrain.polygon).toHaveLength(5);
  expect(f.terrain.beachWidths).toEqual([22, 22, 22, 22, 22]);
  expect(f.editor.cancelVertexDrag(7)).toBe(true);
  expect(f.terrain.polygon).toBe(original);
  expect(f.terrain.beachWidths).toEqual([8, 10, 12, 14]);
  expect(f.events).not.toContain("history");
  f.editor.handlePointerDown(pointer, pick, options);
  const replacement = { polygon: [[2, 2], [4, 2], [4, 4]], beachWidths: [7, 7, 7] };
  f.replace(replacement);
  expect(f.editor.handlePointerMove(pointer, { x: 5, z: 5 }, options)).toBe(false);
  expect(f.editor.cancelVertexDrag(7)).toBe(true);
  expect(f.terrain).toEqual({ polygon: [[2, 2], [4, 2], [4, 4]], beachWidths: [7, 7, 7] });
});
