import {test,mock,expect} from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const {refreshPlainEditorTerrainBounds}=await import("../../game3d/editor-terrain-bounds.js");
function mesh(values){
 const g=new THREE.BufferGeometry();
 g.setAttribute("position",new THREE.Float32BufferAttribute(values,3));return g;
}
function exact(a,b){
 for(const [x,y] of [[a.boundingBox.min,b.boundingBox.min],[a.boundingBox.max,b.boundingBox.max],[a.boundingSphere.center,b.boundingSphere.center]])
   for(const k of ["x","y","z"])expect(Object.is(x[k],y[k])).toBe(true);
 expect(Object.is(a.boundingSphere.radius,b.boundingSphere.radius)).toBe(true);
}
test("plain editor terrain exact bounds including signed zero, extrema movement and empty/nonfinite/unusual fallback",()=>{
 for(const coords of [[-0,+0,-0,+0,-0,+0],[1,2,3,-10,20,-30,4,-5,6]]){
  const a=mesh(coords),b=a.clone();a.computeBoundingBox();a.computeBoundingSphere();
  expect(refreshPlainEditorTerrainBounds(b)).toBe(true);exact(a,b);
  a.attributes.position.setY(0,-19);b.attributes.position.setY(0,-19);
  a.computeBoundingBox();a.computeBoundingSphere();expect(refreshPlainEditorTerrainBounds(b)).toBe(true);exact(a,b);
  b.morphAttributes.position=[b.attributes.position.clone()];expect(refreshPlainEditorTerrainBounds(b)).toBe(false);
 }
 expect(refreshPlainEditorTerrainBounds(mesh([]))).toBe(false);
 expect(refreshPlainEditorTerrainBounds(mesh([0,NaN,0]))).toBe(false);
 expect(refreshPlainEditorTerrainBounds(mesh([0,Infinity,0]))).toBe(false);
 const normalized=mesh([0,0,0]);normalized.attributes.position.normalized=true;
 expect(refreshPlainEditorTerrainBounds(normalized)).toBe(false);
 const custom=mesh([0,0,0]);custom.attributes.position.getX=()=>3;
 expect(refreshPlainEditorTerrainBounds(custom)).toBe(false);
});
