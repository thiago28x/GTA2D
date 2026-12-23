import { mock,test,expect } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const { EditorRoadPlotOverlay }=await import("../../game3d/editor-road-plot-overlay.js");

test("stationary, paused, and revised road-lot overlays preserve exact visibility and avoid repeated solver or mesh work",()=>{
  const root=new THREE.Group(), overlay=new EditorRoadPlotOverlay(root), road={}, map={terrain:{}};
  const plots=[{x:4,z:4,tx:1,tz:0,px:0,pz:1,width:13,depth:12,status:"free",zoneId:"housing-rich"}];
  const counts={free:1,blocked:0};
  let calls=0;
  const state={ road,map,revision:0,recordVersion:1,enabled:true,paused:false,
    resolve: ()=>{calls++; return {plots,counts};} };
  expect(overlay.sync(state)).toBe(counts);
  const first=root.children[0];
  let disposals=0;
  first.geometry.addEventListener("dispose",()=>disposals++);
  for(let i=0;i<120;i++) expect(overlay.sync(state)).toBe(counts);
  expect(calls).toBe(1);
  expect(root.children[0]).toBe(first);
  expect(overlay.sync({...state,paused:true,revision:1})).toBe(null);
  expect(root.visible).toBe(false);
  expect(calls).toBe(1);
  expect(disposals).toBe(0);
  expect(overlay.sync({...state,revision:1})).toBe(counts);
  expect(calls).toBe(2);
  expect(disposals).toBe(1);
  expect(root.visible).toBe(true);
  expect(overlay.sync({...state,enabled:false})).toBe(null);
  expect(root.children).toHaveLength(0);
});
