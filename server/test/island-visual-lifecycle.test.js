import {expect,mock,test} from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const {buildIslandTerrain}=await import("../../game3d/island.js");
const {harborFinish}=await import("../../buildings3d/harbor-finishes.js");

function canvas() {
  const c={width:32,height:32};
  const ctx=new Proxy({canvas:c,getTransform:()=>new DOMMatrixMock(),measureText:()=>({width:8})},{
    get:(o,key)=>key in o?o[key]:(()=>{}),set:(o,key,value)=>(o[key]=value,true),
  });
  c.getContext=()=>ctx;
  return c;
}
function DOMMatrixMock() { return {a:1,b:0,c:0,d:1,e:0,f:0}; }
globalThis.document={createElement:()=>canvas()};

function watch(resource) {
  let count=0;
  resource.addEventListener("dispose",()=>count++);
  return ()=>count;
}

test("rebuild and switch release island-owned terrain, masks, materials and ocean, not shared finishes",()=>{
  const polygon=[[-25,-25],[25,-25],[25,25],[-25,25]];
  const terrain={halfLen:60,polygon,beachWidths:[2,2,2,2],
    elevationZones:[{bounds:[-4,-4,4,4],height:3,feather:5}],walkways:[]};
  const map={regionId:"rust-harbor-3",terrain,roads:{paths:[]}};
  const island=buildIslandTerrain(map,null,{editorTerrainChunks:true});
  const scene=new THREE.Scene();scene.add(island.group);
  const original=island.group.getObjectByName("Graded ground").geometry;
  const origDisposed=watch(original);
  island.updateGrassCuts({ ...map,terrain:{...terrain,grassCuts:{"0,0":0}}});
  const cut=island.group.getObjectByName("Graded ground").geometry;
  expect(cut).not.toBe(original);
  const cutDisposed=watch(cut);
  island.setTerrainChunksVisible(true);
  const chunks=island.group.getObjectByName("Editor terrain chunks");
  const chunkDisposed=chunks.children.map(m=>watch(m.geometry));
  island.rebuildTerrain(map);
  expect(origDisposed()).toBe(1);
  expect(cutDisposed()).toBe(1);
  for(const count of chunkDisposed)expect(count()).toBe(1);

  const cap=island.group.getObjectByName("Graded ground");
  const capDisposed=watch(cap.geometry);
  const shared=harborFinish("grass"), sharedDisposed=watch(shared);
  const matDisposed=watch(cap.material);
  const shader={uniforms:{},fragmentShader:"",vertexShader:""};
  cap.material.onBeforeCompile(shader);
  const maskDisposed=watch(shader.uniforms.beachMask.value);
  const tideDisposed=watch(shader.uniforms.beachTide.value);
  const sandDisposed=watch(shader.uniforms.beachSand.value);
  const roadMat=watch(island.ocean.material);
  const oceanGeo=watch(island.ocean.geometry);
  const edgeTex=watch(island.water.sharedUniforms.uEdges.value);

  island.dispose();island.dispose();
  expect(scene.children).toHaveLength(0);
  for(const count of [capDisposed,matDisposed,maskDisposed,tideDisposed,sandDisposed,roadMat,oceanGeo,edgeTex])expect(count()).toBe(1);
  expect(sharedDisposed()).toBe(0);
  const replacement=buildIslandTerrain(map,null,{editorTerrainChunks:true});
  expect(harborFinish("grass")).toBe(shared);
  replacement.dispose();
  expect(sharedDisposed()).toBe(0);
});
