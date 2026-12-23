import { expect, test } from "bun:test";
import { EditorPointerSamples } from "../../game3d/editor-pointer-samples.js";

const sample = (x, pointerId = 4, keys = {}) => ({ clientX: x, clientY: x + 10, pointerId, ...keys });

test("high-rate absolute input keeps one current endpoint and its modifiers", () => {
  const samples = new EditorPointerSamples(), drag = { pointerId: 4 }, applied = [];
  for (let x = 0; x < 240; x++) samples.offer(drag, sample(x, 4, { altKey: x === 239 }));
  expect(samples.drain(drag, e => applied.push(e))).toBe(true);
  expect(samples.drain(drag, e => applied.push(e))).toBe(false);
  expect(applied).toEqual([sample(239, 4, { altKey: true })]);
});

test("a release before RAF takes its final coordinate; foreign release cannot drain", () => {
  const samples = new EditorPointerSamples(), drag = { pointerId: 4 }, applied = [];
  samples.offer(drag, sample(8));
  expect(samples.offer(drag, sample(90, 10))).toBe(false);
  expect(samples.drain(drag, e => applied.push(e), sample(45, 10))).toBe(false);
  expect(samples.drain(drag, e => applied.push(e), sample(22, 4, { shiftKey: true }))).toBe(true);
  expect(samples.drain(drag, e => applied.push(e))).toBe(false);
  expect(applied).toEqual([sample(22, 4, { shiftKey: true })]);
});

test("cancelled or previous-map gestures cannot affect a new scope with the same pointer", () => {
  const samples = new EditorPointerSamples(), first = { pointerId: 4 }, second = { pointerId: 4 };
  const applied = [], apply = e => applied.push(e);
  samples.offer(first, sample(8));
  expect(samples.drain(second, apply)).toBe(false);
  samples.offer(second, sample(14));
  samples.clear(10);
  expect(samples.drain(second, apply)).toBe(true);
  samples.offer(second, sample(19));
  samples.clear(4);
  expect(samples.drain(second, apply)).toBe(false);
  expect(applied).toEqual([sample(14)]);
});

test("a foreign pointer cannot interrupt a brush or parking owner, and recapture fences delayed loss",async()=>{
  const {editorPointerMayStart,shouldCancelEditorPointer}=await import("../../game3d/editor-pointer-samples.js");
  expect(editorPointerMayStart(9, null, {pointerId:4})).toBe(false);
  expect(editorPointerMayStart(4, undefined, {pointerId:null}, {pointerId:4})).toBe(true);
  const canvas={hasPointerCapture:id=>id===4};
  expect(shouldCancelEditorPointer(canvas,{type:"lostpointercapture",pointerId:4})).toBe(false);
  expect(shouldCancelEditorPointer(canvas,{type:"lostpointercapture",pointerId:9})).toBe(true);
  expect(shouldCancelEditorPointer(canvas,{type:"pointercancel",pointerId:4})).toBe(true);
});
