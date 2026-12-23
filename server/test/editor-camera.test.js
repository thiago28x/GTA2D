import { expect,test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import {
  EditorCameraMemory, DEFAULT_EDITOR_CAMERA, applyEditorCameraPose, editorCameraPose, setEditorCameraView, projectEditorCamera,
} from "../../game3d/editor-camera.js";

function memory() {
  const values=new Map(), timers=[];
  const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
  const controller=new EditorCameraMemory({
    key:id=>"map."+id,storage:()=>storage,
    setTimer:fn=>{timers.push(fn);return timers.length-1;},clearTimer:()=>{},
  });
  return {controller,timers,values};
}
test("camera timers capture exact island tags and stale callbacks can't rewrite the latest coordinates",()=>{
  const {controller,timers,values}=memory();
  const at = (x) => ({...DEFAULT_EDITOR_CAMERA,x});
  controller.schedule("vice",at(10));
  controller.flush("vice",at(20));
  controller.schedule("rust",at(31));
  controller.schedule("rust",at(32));
  for(const fire of timers) fire();
  expect(JSON.parse(values.get("map.vice")).x).toBe(20);
  expect(JSON.parse(values.get("map.rust")).x).toBe(32);
  controller.schedule("rust",at(33));
  expect(controller.restore("new")).toEqual(DEFAULT_EDITOR_CAMERA);
  expect(JSON.parse(values.get("map.rust")).x).toBe(33);
});
test("two islands can persist the same position; invalid saved fields restore the per-island default and clamp valid inputs",()=>{
  const {controller,values}=memory();
  controller.flush("one",DEFAULT_EDITOR_CAMERA);
  controller.flush("two",DEFAULT_EDITOR_CAMERA);
  expect(values.get("map.one")).toBe(values.get("map.two"));
  values.set("map.bad",JSON.stringify({x:null,z:12,elevation:9,halfH:-50,azimuth:false}));
  expect(controller.restore("bad")).toEqual({ ...DEFAULT_EDITOR_CAMERA,z:12,elevation:1.45,halfH:1 });
});
test("camera presets and orthographic projection preserve the current target except on Overview",()=>{
  const state={target:new THREE.Vector3()};
  applyEditorCameraPose(state,{...DEFAULT_EDITOR_CAMERA,x:11,z:-4});
  setEditorCameraView(state,"top");
  expect(editorCameraPose(state)).toEqual({ ...DEFAULT_EDITOR_CAMERA,x:11,z:-4,elevation:1.45,halfH:42,azimuth:0 });
  const camera=new THREE.OrthographicCamera();
  projectEditorCamera(camera,state,1200,600);
  expect([camera.left,camera.right,camera.top,camera.bottom]).toEqual([-84,84,42,-42]);
  expect(new THREE.Vector3(11,0,-4).project(camera).toArray().slice(0,2).map(v=>Math.round(v))).toEqual([0,0]);
  setEditorCameraView(state,"overview");
  expect(editorCameraPose(state)).toEqual(DEFAULT_EDITOR_CAMERA);
});
