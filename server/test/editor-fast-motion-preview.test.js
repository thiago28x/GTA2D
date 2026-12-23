import {test,mock} from "bun:test";
import assert from "node:assert/strict";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const {EditorMotionPreview}=await import("../../game3d/editor-motion-preview.js");
function fixture(){
  const scene=new THREE.Scene(),root=new THREE.Group();root.position.set(3,0,-2);scene.add(root);
  const records=new Map();
  function record(id,category,obj){
    obj.userData.editorId=id;root.add(obj);records.set(id,{id,category,obj,deleted:false});return obj;
  }
  const mesh=(w=2,h=1,d=2,color="#cc927f")=>new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshLambertMaterial({color}));
  const building=record("building","building",new THREE.Group());
  building.position.set(11,3,-7);building.rotation.y=.31;building.scale.setScalar(1.2);
  const shell=mesh(5,3,4);shell.position.y=2;building.add(shell);
  const padBranch=new THREE.Group(),pad=mesh(7,.1,8,"#807c70");pad.userData.groundPad=true;
  const other=mesh(.5,1,.5);padBranch.add(pad,other);building.add(padBranch);
  const selected=record("selected","building",new THREE.Group());selected.add(mesh(4,4,4));selected.position.x=-8;
  const foliage=record("tree","foliage",new THREE.Group());foliage.add(mesh(2,5,2));foliage.position.x=22;
  const car=record("car","car",new THREE.Group());car.add(mesh(1,1,3));car.position.x=15;
  const flat=record("flat","flat",mesh(3,.1,5));flat.userData.groundPad=true;
  const hidden=record("hidden","prop",new THREE.Group());hidden.add(mesh());hidden.visible=false;
  const childSelection=record("nested","building",new THREE.Group()),nested=mesh();nested.userData.editorId="nested-picked";childSelection.add(nested);
  const complex=record("complex","building",new THREE.Group()),meshAncestor=mesh(),nestedPad=mesh();nestedPad.userData.groundPad=true;meshAncestor.add(nestedPad);complex.add(meshAncestor);
  return {scene,root,records,building,shell,pad,other,padBranch,selected,foliage,car,flat,hidden,childSelection,complex};
}
test("fast proxies preserve exact selected/flat/pad objects, original visibility, identity and proxy bounds",()=>{
  const f=fixture(),p=new EditorMotionPreview(f.scene),selected=new Set(["selected","nested-picked"]);
  const original=[...f.records.values()].map(r=>[r.id,r.obj,r.obj.position.toArray(),r.obj.quaternion.toArray(),r.obj.scale.toArray(),r.obj.visible]);
  const bounds=p.bounds(f.building);
  p.render(f.root,f.records,()=>{
    assert.equal(p.group.visible,true);
    assert.equal(f.building.visible,true);assert.equal(f.shell.visible,false);
    assert.equal(f.padBranch.visible,true);assert.equal(f.pad.visible,true);assert.equal(f.other.visible,false);
    assert.equal(f.selected.visible,true);assert.equal(f.flat.visible,true);
    assert.equal(f.foliage.visible,false);assert.equal(f.car.visible,false);assert.equal(f.hidden.visible,false);
    assert.equal(f.childSelection.visible,true);assert.equal(f.complex.visible,true);
    const instanced=[...p.batches.values()];
    assert.equal(instanced.reduce((n,m)=>n+m.count,0),3);
    const box=instanced.find(m=>m.geometry===p.box),matrix=new THREE.Matrix4();box.getMatrixAt(0,matrix);
    f.building.updateMatrix();
    const expected=new THREE.Matrix4().multiplyMatrices(f.building.matrix,new THREE.Matrix4().makeScale(bounds.size.x,bounds.size.y,bounds.size.z).setPosition(bounds.center));
    // Instance matrix is Float32; compare to exact expected float upload.
    assert.deepEqual(matrix.toArray(),Array.from(new Float32Array(expected.toArray())));
    const ray=new THREE.Raycaster(new THREE.Vector3(10,20,-10),new THREE.Vector3(0,-1,0));
    assert.deepEqual(ray.intersectObject(p.group,true),[]);
  },{selected,proxyMode:"all"});
  assert.equal(f.shell.visible,true);assert.equal(f.other.visible,true);assert.equal(p.group.visible,false);
  assert.deepEqual([...f.records.values()].map(r=>[r.id,r.obj,r.obj.position.toArray(),r.obj.quaternion.toArray(),r.obj.scale.toArray(),r.obj.visible]),original);
  p.render(f.root,f.records,()=>{assert.equal(f.building.visible,true);assert.equal(f.shell.visible,true);assert.equal(p.group.visible,false);},{selected,proxyMode:"none"});
  p.dispose();
});
test("reuse invalidates on selection, bounds revision, hidden layer and root replacement; exceptions restore state",()=>{
  const f=fixture(),p=new EditorMotionPreview(f.scene),selected=new Set(["selected","nested-picked"]);
  p.render(f.root,f.records,()=>{}, {selected,proxyMode:"all"});
  const oldMatrix=[...p.batches.values()][0].instanceMatrix.array.slice();
  p.render(f.root,f.records,()=>{}, {selected,proxyMode:"all",reuse:true});
  assert.deepEqual([...p.batches.values()][0].instanceMatrix.array,oldMatrix);
  selected.add("building");
  p.render(f.root,f.records,()=>assert.equal(f.shell.visible,true),{selected,proxyMode:"all",reuse:true});
  selected.delete("building");f.car.visible=false;
  assert.throws(()=>p.render(f.root,f.records,()=>{assert.equal(f.car.visible,false);assert.equal(f.shell.visible,false);throw Error("draw error");},{selected,proxyMode:"all",reuse:true}),/draw error/);
  assert.equal(f.car.visible,false);assert.equal(f.shell.visible,true);assert.equal(p.group.visible,false);
  f.car.visible=true;
  p.invalidateBounds(f.building);
  p.render(f.root,f.records,()=>assert.equal(f.car.visible,false),{selected,proxyMode:"all",reuse:true});
  p.render(f.root,f.records,()=>{assert.equal(f.shell.visible,true);assert.equal(f.foliage.visible,false);assert.equal(f.car.visible,true);},{selected,proxyMode:"foliage"});
  p.dispose();
});
test("reset releases batches, clears old world references and allows reuse",()=>{
 const f=fixture(),p=new EditorMotionPreview(f.scene);
 p.render(f.root,f.records,()=>{}, {proxyMode:"all",reuse:true});
 const n=p.batches.size;let disposed=0;
 for(const mesh of p.batches.values())mesh.addEventListener("dispose",()=>disposed++);
 p.reset();p.reset();assert.equal(disposed,n);assert.equal(p.batches.size,0);assert.equal(p.lastRoot,null);assert.equal(p.lastRecords,null);
 assert.equal(p.previewRoots.length,0);assert.equal(p.previewed.length,0);
 const next=fixture();
 p.render(next.root,next.records,()=>assert.ok(p.batches.size>0),{proxyMode:"all",reuse:true});
 p.dispose();
});
test("temporary hidden child visual layers never pollute the authoritative editor footprint cache",()=>{
 const f=fixture(),p=new EditorMotionPreview(f.scene);
 f.other.position.x=40;
 f.other.visible=false; // coordinator temporarily masks nested child category
 const masked=p.bounds(f.building,{cache:false});
 p.render(f.root,f.records,()=>{}, {proxyMode:"all",cacheBounds:false,reuse:true});
 assert.equal(p.cache.has(f.building),false);
 assert.equal(f.other.visible,false);
 f.other.visible=true;
 const actual=p.bounds(f.building);
 assert.ok(actual.size.x>masked.size.x+20);
 // A warm logical cache must remain unchanged when the same mask returns.
 const previous=actual;
 f.other.visible=false;
 p.render(f.root,f.records,()=>{}, {proxyMode:"all",cacheBounds:false,reuse:false});
 f.other.visible=true;
 assert.equal(p.bounds(f.building),previous);
 p.render(f.root,f.records,()=>{}, {proxyMode:"all",cacheBounds:true,reuse:true});
 assert.equal(p.lastCacheBounds,true);
 assert.equal(f.other.visible,true);
 p.dispose();
});
