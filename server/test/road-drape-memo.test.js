import {test,mock} from "bun:test";
import assert from "node:assert/strict";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const {drapeMeshes}=await import("../../game3d/terrain-grade.js");
const {landHeight}=await import("../../shared/island-math.js");
const bytes=a=>Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength);
function pair(){
  const root=new THREE.Group();
  // Exact duplicate XZ box faces and an independently transformed child.
  const a=new THREE.Mesh(new THREE.BoxGeometry(4,1.1,8,4,2,8),new THREE.MeshLambertMaterial());
  const b=new THREE.Mesh(new THREE.BoxGeometry(3,1.6,5,3,2,5),new THREE.MeshLambertMaterial());
  a.position.set(-2,1,3);a.rotation.y=.4;
  b.position.set(8,2,1);b.rotation.set(.13,-.4,.15);b.scale.set(1.2,.9,1.5);
  root.add(a,b);
  const next=root.clone(true);
  for(const mesh of next.children)mesh.geometry=mesh.geometry.clone();
  return [root,next];
}
function compare(a,b){
  for(let i=0;i<a.children.length;i++){
    const x=a.children[i].geometry,y=b.children[i].geometry;
    assert.deepEqual(Object.keys(x.attributes),Object.keys(y.attributes));
    for(const name of Object.keys(x.attributes))assert.equal(bytes(x.attributes[name]).compare(bytes(y.attributes[name])),0);
    assert.equal(bytes(x.index).compare(bytes(y.index)),0);
    assert.deepEqual(x.boundingBox,y.boundingBox);assert.deepEqual(x.boundingSphere,y.boundingSphere);
  }
}
test("exact per-mesh sample memo keeps duplicate faces, transformed meshes, normals and bounds byte-identical",()=>{
  const [a,b]=pair();
  const map={terrain:{polygon:[[-100,-100],[100,-100],[100,100],[-100,100]],
    heightEdits:{"0,0":1,"-2,1":5,"-1,2":-3,"1,1":3,"4,1":2}}};
  let old=0,next=0;
  const source=(x,z,m)=>{old++;return landHeight(x,z,m);},memo=(x,z,m)=>{next++;return landHeight(x,z,m);};
  drapeMeshes(a,map,0,.035,{heightAt:source});drapeMeshes(b,map,0,.035,{heightAt:memo,reuseHeightSamples:true});
  compare(a,b);assert.ok(next<old);
  map.terrain.heightEdits["0,0"]=9;
  drapeMeshes(a,map,.2,.05,{heightAt:source});drapeMeshes(b,map,.2,.05,{heightAt:memo,reuseHeightSamples:true});
  compare(a,b);assert.ok(next<old);
  console.log({originalCalls:old,memoCalls:next});
});
test("exact signed-zero and NaN lift propagation are unchanged from the linear path",()=>{
  const [a,b]=pair(),map={terrain:{heightEdits:{"0,0":1}}};
  const f=(x,z)=>Object.is(x,-0)?-0:Object.is(z,-0)?+0:(x>0?NaN:-.5);
  const originalError=console.error;
  // Three warns about intentionally synthetic NaN positions in bounding-box
  // tests. Capture only this fixture's warning noise, then compare raw bytes.
  try{
    console.error=()=>{};
    drapeMeshes(a,map,0,0,{heightAt:f});drapeMeshes(b,map,0,0,{heightAt:f,reuseHeightSamples:true});
    compare(a,b);
  }finally{console.error=originalError;}
});
