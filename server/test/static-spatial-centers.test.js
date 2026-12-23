import {expect,mock,test} from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const {batchStaticCity}=await import("../../game3d/static-batches.js");

function fixture(){
  const group=new THREE.Group();
  const road=new THREE.Group();road.name="World-coordinate road strips";
  group.add(road);
  const mat=new THREE.MeshLambertMaterial({color:0x555555});
  const accent=new THREE.MeshLambertMaterial({color:0xff0000});
  for(const center of [-108,12,132]){
    for(const offset of [-2,2]){
      const geo=new THREE.BoxGeometry(2,1,3).translate(center+offset,0,0);
      const piece=new THREE.Mesh(geo,offset<0?mat:accent);
      piece.castShadow=true;piece.receiveShadow=true;
      // Geometry is world-coordinate-like: the transform origin is 0 for
      // all strips, just as in the authored road strip builder.
      road.add(piece);
    }
  }
  const long=new THREE.Mesh(new THREE.BoxGeometry(100,1,2).translate(0,0,20),mat);
  long.name="long outlier";
  long.castShadow=true;long.receiveShadow=true;road.add(long);
  const lodRoot=new THREE.Group();lodRoot.name="LOD root";lodRoot.position.z=60;
  const near=new THREE.Group(),far=new THREE.Group();far.visible=false;
  for(const r of [near,far])r.add(new THREE.Mesh(new THREE.BoxGeometry(2,2,2),mat));
  lodRoot.add(near,far);group.add(lodRoot);
  return {group,cullables:[{obj:lodRoot,lodNear:near,lodFar:far,x:0,z:60,tier:"fence"}],long,near,far};
}
function tuples(group){
  group.updateMatrixWorld(true);
  const rows=[],pos=new THREE.Vector3(),normal=new THREE.Vector3(),normalMatrix=new THREE.Matrix3();
  group.traverseVisible(obj=>{
    if(!obj.isMesh)return;
    const g=obj.geometry;
    normalMatrix.getNormalMatrix(obj.matrixWorld);
    for(let i=0;i<(g.index?.count??g.attributes.position.count);i+=3){
      const tri=[];
      for(let j=0;j<3;j++){
        const k=g.index?.getX(i+j)??i+j;
        pos.fromBufferAttribute(g.attributes.position,k).applyMatrix4(obj.matrixWorld);
        normal.fromBufferAttribute(g.attributes.normal,k).applyNormalMatrix(normalMatrix);
        const c=obj.material.color, attr=g.attributes.color;
        const vals=[...pos,...normal,g.attributes.uv.getX(k),g.attributes.uv.getY(k),
          c.r*(attr?attr.getX(k):1),c.g*(attr?attr.getY(k):1),c.b*(attr?attr.getZ(k):1)];
        tri.push(vals.map(x=>x.toFixed(6)).join(","));
      }
      rows.push(tri.join("|"));
    }
  });
  return rows.sort();
}
function visibleTriangles(group){
  const camera=new THREE.OrthographicCamera(-10,10,10,-10,.1,100);
  camera.position.set(-108,30,0);camera.up.set(0,0,-1);camera.lookAt(-108,0,0);camera.updateMatrixWorld();
  const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  let triangles=0;
  group.traverseVisible(o=>{if(o.isMesh&&frustum.intersectsObject(o))triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;});
  return triangles;
}
test("world-coordinate meshes batch by real bounds without changing triangle positions, winding, normals, UVs or LOD",()=>{
  const before=fixture(), legacy=fixture(), corrected=fixture();
  const expected=tuples(before.group);
  const empty=()=>({group:new THREE.Group(),cullables:[]});
  const oldDispose=batchStaticCity(legacy,empty(),{spatialGeometryCenters:false});
  const dispose=batchStaticCity(corrected,empty(),{spatialGeometryCenters:true,spatialCellMeters:24});
  expect(tuples(legacy.group)).toEqual(expected);
  expect(tuples(corrected.group)).toEqual(expected);
  expect(visibleTriangles(corrected.group)).toBeLessThan(visibleTriangles(legacy.group));
  expect(corrected.long.parent).not.toBeNull();
  expect(corrected.long.castShadow).toBe(true);
  expect(corrected.long.receiveShadow).toBe(true);
  expect(corrected.near.visible).toBe(true);
  expect(corrected.far.visible).toBe(false);
  const generated=corrected.group.children.filter(m=>m.isMesh);
  expect(generated.length).toBeGreaterThan(1);
  for(const m of generated){
    expect(m.castShadow).toBe(true);expect(m.receiveShadow).toBe(true);
  }
  const disposals=generated.map(m=>{
    let n=0;m.geometry.addEventListener("dispose",()=>n++);
    return ()=>n;
  });
  dispose();dispose();oldDispose();
  for(const count of disposals)expect(count()).toBe(1);
});

test("nonstandard material batching and transparent meshes keep legacy semantics",()=>{
  const make=()=>{
    const group=new THREE.Group(), mat=new THREE.MeshLambertMaterial({depthWrite:false});
    for(const x of [-100,100])group.add(new THREE.Mesh(new THREE.BoxGeometry(2,2,2).translate(x,0,0),mat));
    const transparent=new THREE.Mesh(new THREE.BoxGeometry(2,2,2),new THREE.MeshLambertMaterial({transparent:true}));
    group.add(transparent);
    return {group,cullables:[],transparent};
  };
  const old=make(),next=make(),empty=()=>({group:new THREE.Group(),cullables:[]});
  batchStaticCity(old,empty(),{spatialGeometryCenters:false});
  batchStaticCity(next,empty()); // New default.
  expect(tuples(next.group)).toEqual(tuples(old.group));
  expect(next.group.children.length).toBe(old.group.children.length);
  expect(next.transparent.parent).toBe(next.group);
});
