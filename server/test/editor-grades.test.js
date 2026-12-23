import { mock, test, expect } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { EditorRecordIndex } from "../../game3d/editor-record-index.js";
mock.module("three", () => THREE);
const { EditorGrades, captureEditorPose, applyEditorAxisPose, restoreEditorPose, changedEditorRecords } = await import("../../game3d/editor-grades.js");

test("stationary camera frames scan no records; edited poses and new map/records reconcile exact grades", () => {
  const records = new EditorRecordIndex();
  const map = { terrain: { elevationZones: [{ x: 0, z: 0, radius: 100, height: 4 }] }, roads: {} };
  let surfaceReads = 0;
  const ground = { getOwner() { surfaceReads++; return { foundationHeight: 3.5 }; } };
  const moved = [];
  const context = { assets: new Map(), ground, onMoved: rec => moved.push(rec.id) };
  for(let i=0;i<2232;i++) records.set(i,{ id:i, obj:new THREE.Group(), category:"building", source:"added", foundation:"flatten" });
  const work = new EditorGrades();
  expect(work.sync(records,map,context)).toBe(2232);
  expect(surfaceReads).toBe(2232);
  expect(moved).toHaveLength(2232);
  expect(records.get(0).obj.position.y).toBe(3.5);
  for(let i=0;i<60;i++) expect(work.sync(records,map,context)).toBe(0);
  expect(surfaceReads).toBe(2232);
  const rec = records.get(14);
  rec.obj.position.x = 18;
  work.mark(rec);
  expect(work.sync(records,map,context)).toBe(1);
  expect(surfaceReads).toBe(2233);
  expect(rec.obj.position.y).toBe(3.5);
  const repaired = { id:14,obj:new THREE.Group(),category:"building",source:"added",foundation:"flatten" };
  records.set(14,repaired);
  expect(work.sync(records,map,context)).toBe(2232);
  expect(repaired.obj.position.y).toBe(3.5);
  const newSupport = { ...context, ground:{getOwner(){return { foundationHeight: 5 };}} };
  work.invalidate();
  expect(work.sync(records,map,newSupport)).toBe(2232);
  expect(repaired.obj.position.y).toBe(5);
});

test("successive horizontal gizmo samples preserve exact current grade and cancellation restores authored offset", () => {
  const obj = new THREE.Group();
  const rec = { obj };
  obj.position.set(1, 2.25, 3);
  obj.userData.editorGrade = 2;
  obj.rotation.y = 1.25;
  const start = captureEditorPose(rec), axis = new THREE.Vector3(1,0,0);
  obj.userData.editorGrade = 5; // Last live terrain fit.
  applyEditorAxisPose(start,axis,8);
  expect(obj.position.toArray()).toEqual([9,5.25,3]);
  obj.userData.editorGrade = 6.25;
  applyEditorAxisPose(start,axis,10);
  expect(obj.position.toArray()).toEqual([11,6.5,3]);
  restoreEditorPose(start);
  expect(obj.position.toArray()).toEqual([1,2.25,3]);
  expect(obj.userData.editorGrade).toBe(2);
  expect(obj.rotation.y).toBe(1.25);
});


test("gesture cleanup includes only authored changed records, not a grade change or an untouched lot member", () => {
  const moved = { obj:new THREE.Group() }, parked = { obj:new THREE.Group() };
  const original = [captureEditorPose(moved),captureEditorPose(parked)];
  moved.obj.userData.editorGrade = 5;
  moved.obj.position.y = 5;
  expect(changedEditorRecords(original,{vertical:true})).toEqual([]);
  moved.obj.position.y = 5.5;
  expect(changedEditorRecords(original,{vertical:true})).toEqual([moved]);
  moved.obj.position.x = 4;
  expect(changedEditorRecords(original)).toEqual([moved]);
  restoreEditorPose(original[0]);
  expect(changedEditorRecords(original,{vertical:true})).toEqual([]);
});
