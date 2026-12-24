import {test,mock} from "bun:test";
import assert from "node:assert/strict";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const {EditorTerrainPreview,buildEditorTerrainGeometry}=await import("../../game3d/editor-terrain-preview.js");
const {coastRayCandidates}=await import("../../shared/coastline-index.js");
const {landHeight}=await import("../../shared/island-math.js");
const map={regionId:"vice-key-1",terrain:{polygon:[[-50,-40],[50,-40],[50,40],[-50,40]],holes:[[[-10,-10],[-10,10],[10,10],[10,-10]]],islets:[[[[70,0],[90,0],[90,20],[70,20]]]],heightEdits:{"-40,-40":3,"40,40":-2}}};
test("editor preview preserves authored shore vertices and holes, uses real coarse grade samples, never registers mutable editor data",()=>{
 const before=JSON.stringify(map),material=new THREE.MeshBasicMaterial();
 const {main,islets}=buildEditorTerrainGeometry(map,material);
 for(const [geometry,rings] of [[main,[map.terrain.polygon,...map.terrain.holes]],[islets,map.terrain.islets[0].length?[map.terrain.islets[0][0]]:[]]]){
  const p=geometry.attributes.position;
  const coords=new Set();
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),z=p.getZ(i);coords.add(x+","+z);
   assert.ok(Math.abs(p.getY(i)-landHeight(x,z,map))<0.0001);
  }
  for(const ring of rings)for(const [x,z] of ring)assert.ok(coords.has(x+","+z));
 }
 const mesh=new THREE.Mesh(main,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
 const ray=new THREE.Raycaster(new THREE.Vector3(0,100,0),new THREE.Vector3(0,-1,0));
 assert.equal(ray.intersectObject(mesh).length,0);
 assert.equal(JSON.stringify(map),before);
 assert.equal(coastRayCandidates(map.terrain.polygon,0),null);
 main.dispose();islets.dispose();material.dispose();mesh.material.dispose();
});
test("fast terrain restores actual group, honors islet switch and disposes replaced geometry even across live map edits",()=>{
 const scene=new THREE.Scene(),group=new THREE.Group(),actual=new THREE.Group(),isletGroup=new THREE.Group();
 scene.add(group);group.add(actual);actual.add(isletGroup);
 const island={group,editorLandGroup:actual,isletGroup},p=new EditorTerrainPreview(scene),next=structuredClone(map);
 isletGroup.visible=false;
 p.render(island,next,()=>{assert.equal(actual.visible,false);assert.equal(p.group.visible,true);assert.equal(p.islets.visible,false);});
 assert.equal(actual.visible,true);assert.equal(p.group.visible,false);
 let disposed=0;p.main.geometry.addEventListener("dispose",()=>disposed++);
 next.terrain.polygon[0][0]-=10;p.invalidate();
 assert.throws(()=>p.render(island,next,()=>{assert.equal(actual.visible,false);throw Error("draw");},{live:true}),/draw/);
 assert.equal(disposed,1);assert.equal(actual.visible,true);assert.equal(p.group.visible,false);
 isletGroup.visible=true;p.render(island,next,()=>assert.equal(p.islets.visible,true),{live:true});
 p.render(island,next,()=>assert.equal(actual.visible,true),{enabled:false});
 p.reset();assert.equal(p.lastActual,null);assert.equal(p.lastMap,null);assert.equal(p.main,null);
 p.render(island,next,()=>assert.ok(p.main),{live:true});
 p.dispose();assert.equal(p.group.parent,null);
});

test("Fast live outline option uses only exact authored ring vertices and grade samples, resets to coarse away from drag",()=>{
 const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
 const coarse=buildEditorTerrainGeometry(map,material),outline=buildEditorTerrainGeometry(map,material,{outlineOnly:true});
 assert.ok(outline.main.attributes.position.count<coarse.main.attributes.position.count);
 const positions=outline.main.attributes.position,expected=new Set([...map.terrain.polygon,...map.terrain.holes[0]].map(p=>p.join(",")));
 for(let i=0;i<positions.count;i++){
  const x=positions.getX(i),z=positions.getZ(i);
  assert.ok(expected.has(x+","+z));
  assert.ok(Math.abs(positions.getY(i)-landHeight(x,z,map))<0.0001);
 }
 const mesh=new THREE.Mesh(outline.main,material);
 assert.equal(new THREE.Raycaster(new THREE.Vector3(0,100,0),new THREE.Vector3(0,-1,0)).intersectObject(mesh).length,0);
 const scene=new THREE.Scene(),group=new THREE.Group(),actual=new THREE.Group();group.add(actual);scene.add(group);
 const p=new EditorTerrainPreview(scene),island={group,editorLandGroup:actual};
 p.render(island,map,()=>{assert.equal(p.main.geometry.attributes.position.count,outline.main.attributes.position.count);},{live:true,outlineOnly:true});
 p.render(island,map,()=>{assert.equal(p.main.geometry.attributes.position.count,coarse.main.attributes.position.count);},{live:false,outlineOnly:true});
 p.dispose();coarse.main.dispose();coarse.islets.dispose();outline.main.dispose();outline.islets.dispose();material.dispose();
});
