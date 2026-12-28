import {test,mock} from "bun:test";
import assert from "node:assert/strict";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import {createRoadPath} from "../../shared/road-network.js";
mock.module("three",()=>THREE);
const {RoadEditorController}=await import("../../game3d/editor-roads.js");
function fixture(){
  let roads=[createRoadPath({id:"road",name:"Road",type:"suburb",smooth:true,points:[[0,0],[20,0],[40,0]]})];
  const original=roads[0],events=[];
  const ctrl=new RoadEditorController({scene:new THREE.Scene(),getCamera:()=>null,getRoads:()=>roads,setRoads:next=>roads=next,
    onRoadsLiveChange:()=>events.push("full-live-build"),onRoadsCommit:()=>events.push("history"),
    onRoadDragPreview:()=>events.push("preview"),onRoadDragCommit:()=>events.push("final-build"),
    onRoadDragCancel:()=>events.push("cancel"),onSelectionChange:()=>events.push("overlay-ui")});
  ctrl.setActive(true);events.length=0;
  return {ctrl,original,events,replace:next=>{roads=next;}};
}
const down={button:0,pointerId:31},move={pointerId:31};
const start=ctrl=>assert.equal(ctrl.handlePointerDown(down,{x:0,z:0},{gridSnap:1}),true);
const point=(ctrl,x,z)=>assert.equal(ctrl.handlePointerMove(move,{x,z},{gridSnap:1}),true);
test("off-centre clicks and release jitter select a vertex without snapping or committing",()=>{
  const {ctrl,original,events}=fixture();
  const press={...down,clientX:100,clientY:200};
  ctrl.handlePointerDown(press,{x:.6,z:.2},{gridSnap:1});
  assert.equal(ctrl.selectedNodeIndex,0);
  events.length=0;
  ctrl.handlePointerMove(press,{x:.6,z:.2},{gridSnap:1});
  ctrl.handlePointerMove({...press,clientX:102},{x:.8,z:.2},{gridSnap:1});
  ctrl.handlePointerUp(31);
  assert.deepEqual(original.points[0],[0,0]);
  assert.deepEqual(events,[]);
  // A real drag must keep sampling even when it returns inside the threshold.
  ctrl.handlePointerDown(press,{x:.6,z:.2},{gridSnap:1});
  ctrl.handlePointerMove({...press,clientX:120},{x:4,z:0},{gridSnap:1});
  ctrl.handlePointerMove(press,{x:.6,z:.2},{gridSnap:1});
  ctrl.handlePointerUp(31);
  assert.deepEqual(original.points[0],[1,0]);
  assert.deepEqual(events.slice(-2),["final-build","history"]);
});
test("many pointer moves update exact spline, flush overlay once and final build before one history operation",()=>{
  const {ctrl,original,events}=fixture();
  start(ctrl);events.length=0;
  for(let i=1;i<=20;i++)point(ctrl,-i,6+i);
  assert.deepEqual(original.points[0],[-20,26]);
  assert.equal(events.filter(x=>x==="preview").length,20);
  assert.equal(events.includes("full-live-build"),false);
  assert.equal(events.includes("overlay-ui"),false);
  assert.equal(ctrl.flushRoadDragPreview(),true);assert.equal(ctrl.flushRoadDragPreview(),false);
  assert.equal(events.filter(x=>x==="overlay-ui").length,1);
  const handle=ctrl.nodeHandles.find(h=>h.roadId===original.id&&h.nodeIndex===0);
  assert.equal(handle.mesh.position.x,-20);assert.equal(handle.mesh.position.z,26);
  assert.equal(ctrl.handlePointerUp(99),false);assert.equal(ctrl.handlePointerUp(31),true);
  assert.deepEqual(events.slice(-2),["final-build","history"]);assert.equal(events.filter(x=>x==="history").length,1);
  assert.equal(ctrl.handlePointerUp(31),false);
});
test("cancel, return to origin, tool switch and map replacement never commit or sweep intermediate road points",()=>{
  const {ctrl,original,events,replace}=fixture();
  start(ctrl);events.length=0;
  point(ctrl,-8,12);assert.equal(ctrl.cancelNodeDrag(99),false);assert.equal(ctrl.cancelNodeDrag(31),true);
  assert.deepEqual(original.points[0],[0,0]);assert.ok(events.includes("cancel"));
  assert.equal(events.includes("final-build"),false);assert.equal(events.includes("history"),false);assert.equal(events.includes("full-live-build"),false);
  start(ctrl);events.length=0;point(ctrl,-8,12);point(ctrl,0,0);ctrl.handlePointerUp(31);
  assert.deepEqual(original.points[0],[0,0]);assert.ok(events.includes("cancel"));assert.equal(events.includes("history"),false);
  start(ctrl);events.length=0;point(ctrl,-8,12);ctrl.setTool("draw");
  assert.deepEqual(original.points[0],[0,0]);assert.equal(ctrl.draggingNode,null);assert.equal(events.includes("history"),false);
  ctrl.setTool("select");start(ctrl);events.length=0;point(ctrl,-8,12);
  const newer=createRoadPath({id:"road",name:"New region road",type:"suburb",points:[[100,100],[120,100]]});
  replace([newer]);assert.equal(ctrl.handlePointerUp(31),true);
  assert.deepEqual(newer.points[0],[100,100]);assert.ok(events.includes("cancel"));
  assert.equal(events.includes("history"),false);assert.equal(events.includes("final-build"),false);
});
