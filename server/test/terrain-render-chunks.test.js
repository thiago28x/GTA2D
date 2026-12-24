import {expect,mock,test} from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const {buildGameplayTerrainChunks}=await import("../../game3d/terrain-render-chunks.js");
const {batchStaticCity}=await import("../../game3d/static-batches.js");

function triangles(g,start=0,count=g.index.count){
  const rows=[];
  for(let i=start;i<start+count;i+=3)rows.push([g.index.getX(i),g.index.getX(i+1),g.index.getX(i+2)].join(","));
  return rows.sort();
}
function frustum(camera){
  camera.updateMatrixWorld();
  return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
}
test("opaque cap chunking preserves every triangle, winding, shared attribute, index and conservative frustum bound",()=>{
  const geometry=new THREE.PlaneGeometry(192,192,128,128).rotateX(-Math.PI/2);
  const pos=geometry.attributes.position;
  const colors=new Float32Array(pos.count*3).fill(.6);
  geometry.setAttribute("color",new THREE.BufferAttribute(colors,3));
  const material=new THREE.MeshLambertMaterial({vertexColors:true});
  const cap=new THREE.Mesh(geometry,material);
  cap.receiveShadow=true;
  const root=new THREE.Group();root.add(cap);
  const original=triangles(geometry),indexBytes=geometry.index.array.byteLength;
  const chunks=buildGameplayTerrainChunks(cap,{cellMeters:64});
  expect(chunks).not.toBeNull();
  root.add(chunks);
  expect(cap.visible).toBe(false);
  expect(geometry.index.array.byteLength).toBe(indexBytes);
  const union=[],ranges=new Set();
  for(const chunk of chunks.children){
    const g=chunk.geometry,{start,count}=g.drawRange;
    expect(g.index).toBe(geometry.index);
    expect(chunk.material).toBe(material);
    expect(chunk.receiveShadow).toBe(true);
    expect(chunk.castShadow).toBe(false);
    for(const name of Object.keys(geometry.attributes))expect(g.attributes[name]).toBe(geometry.attributes[name]);
    for(let i=start;i<start+count;i++){
      expect(ranges.has(i)).toBe(false);ranges.add(i);
      const p=new THREE.Vector3().fromBufferAttribute(pos,g.index.getX(i));
      expect(g.boundingBox.containsPoint(p)).toBe(true);
      expect(g.boundingSphere.containsPoint(p)).toBe(true);
    }
    union.push(...triangles(g,start,count));
  }
  expect(ranges.size).toBe(geometry.index.count);
  expect(union.sort()).toEqual(original);
  expect(triangles(geometry)).toEqual(original);
  // The ordinary static merge must not coalesce shared attributes into
  // duplicated buffers even with the complete city batching enabled.
  const before=chunks.children.map(c=>c.geometry);
  batchStaticCity({group:root,cullables:[]},{group:new THREE.Group(),cullables:[]},{optimizeViceKey:true,cityMaterialBatching:true});
  expect(chunks.children.map(c=>c.geometry)).toEqual(before);
  const camera=new THREE.PerspectiveCamera(54,1.7,.5,84);
  camera.position.set(0,5,10);camera.lookAt(0,0,-5);
  root.updateMatrixWorld(true);
  const f=frustum(camera);
  const drawn=chunks.children.filter(c=>f.intersectsObject(c)).reduce((n,c)=>n+c.geometry.drawRange.count,0);
  expect(drawn).toBeGreaterThan(0);
  expect(drawn).toBeLessThan(geometry.index.count);
  const overview=new THREE.OrthographicCamera(-110,110,110,-110,.1,500);
  overview.position.set(0,200,0);overview.up.set(0,0,-1);overview.lookAt(0,0,0);
  const over=frustum(overview);
  expect(chunks.children.filter(c=>over.intersectsObject(c)).reduce((n,c)=>n+c.geometry.drawRange.count,0)).toBe(geometry.index.count);
});

test("small, non-opaque, grouped or otherwise unsupported cap keeps original mesh",()=>{
  const tiny=new THREE.Mesh(new THREE.PlaneGeometry(8,8),new THREE.MeshLambertMaterial());
  expect(buildGameplayTerrainChunks(tiny)).toBeNull();
  const g=new THREE.PlaneGeometry(192,192,128,128),index=g.index;
  const transparent=new THREE.Mesh(g,new THREE.MeshLambertMaterial({transparent:true}));
  expect(buildGameplayTerrainChunks(transparent)).toBeNull();
  transparent.material.transparent=false;
  g.addGroup(0,g.index.count,0);
  expect(buildGameplayTerrainChunks(transparent)).toBeNull();
  expect(g.index).toBe(index);
  expect(transparent.visible).toBe(true);
});
