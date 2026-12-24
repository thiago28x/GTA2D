import { expect, test } from "bun:test";
import {
  EditorPerformance, EDITOR_PERFORMANCE_LAYERS, editorPerformanceText,
} from "../../game3d/editor-performance.js";

test("Fast starts cheap, leaves selected tools valid, and pauses optional active previews only during motion", () => {
  const editor = new EditorPerformance(null, { shadows: true, foliage: false });
  const initial = editor.state("objects", false);
  expect(initial.fast).toBe(true);
  expect(initial.scale).toBe(3);
  expect(initial.shadows).toBe(false);
  expect(initial.objectDetail).toBe(false);
  expect(initial.foliage).toBe(true);
  expect(editor.state("objects", false)).toBe(initial);
  const moving = editor.state("objects", true);
  expect([moving.traffic, moving.pedestrians, moving.flow, moving.labels]).toEqual([false, false, false, false]);
  expect(editor.checked("traffic")).toBe(true);
  expect(editor.state("objects", false).traffic).toBe(true);
  expect(editor.state("poles", true).poles).toBe(true);
  expect(editor.checked("poles")).toBe(false);
});

test("Fast and Detail layer overrides persist independently, with legacy render settings under Detail only", () => {
  const editor = new EditorPerformance(null, { shadows: false, foliage: false });
  expect(editor.set("shadows", true)).toBe(true);
  expect(editor.set("traffic", false)).toBe(true);
  expect(editor.select("detail")).toBe(true);
  const detail = editor.state("objects", false);
  expect(editor.state("objects", true)).toBe(detail);
  expect([detail.scale, detail.shadows, detail.foliage, detail.objectDetail, detail.traffic]).toEqual([2, false, false, true, true]);
  editor.set("poles", false);
  const restored = new EditorPerformance(JSON.parse(JSON.stringify(editor.snapshot())));
  expect(restored.select("fast")).toBe(true);
  expect([restored.checked("shadows"), restored.checked("traffic"), restored.checked("foliage")]).toEqual([true, false, true]);
  expect(restored.select("constructor")).toBe(false);
});

test("a future editor-only tool layer can run when essential without overwriting the saved layer preference", () => {
  const editor = new EditorPerformance({ layers: { fast: { peoplePaint: false } } });
  editor.register({ id: "peoplePaint", fast: true, essential: ["population"], pauseInFast: true });
  expect(editor.state("objects", false).peoplePaint).toBe(false);
  expect(editor.state("population", true).peoplePaint).toBe(true);
  expect(editor.snapshot().layers.fast.peoplePaint).toBe(false);
  expect(() => editor.register({ id: "constructor" })).toThrow("Invalid");
  for (const { label } of EDITOR_PERFORMANCE_LAYERS) {
    for (const locale of ["pt", "es", "it"]) expect(editorPerformanceText(label, locale)).not.toBe(label);
  }
});
