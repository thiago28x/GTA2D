import * as THREE from "three";
import { HOLIDAY_CAR_MODELS } from "../shared/holiday-car-models.js";
import { buildHolidayExotic } from "./holiday-exotics.js";
import { buildHolidayClassic } from "./holiday-classics.js";

// Merge rigid road meshes by actual material, preserving UVs, lamp materials
// and visibility boundaries. Wheel materials are vertex-painted into matte
// rubber and metallic rim batches; their independent steer/spin pivots remain.
function optimizeRoadMeshes(group,body,wheels) {
  const removedMaterials=new Set(),removedGeometries=new Set();
  const wheelMaterials=[
    new THREE.MeshStandardMaterial({vertexColors:true,roughness:.86,metalness:.06,side:THREE.DoubleSide}),
    new THREE.MeshStandardMaterial({vertexColors:true,roughness:.38,metalness:.48,side:THREE.DoubleSide}),
  ];
  function consolidate(root,wheel=false){
    const bins=new Map(),nested=[];
    function visit(o){
      if(o.userData.animatedVisibility&&o!==root){nested.push(o);return;}
      if(!o.isMesh){for(const c of o.children)visit(c);return;}
      const mat=o.material,g=o.geometry;
      if(Array.isArray(mat)||!g?.attributes?.position||!g.attributes.normal||o.isInstancedMesh||o.isSkinnedMesh)return;
      const target=wheel&&mat.isMeshStandardMaterial&&!mat.map?wheelMaterials[mat.roughness>.72?0:1]:mat;
      const key=target.id+":"+Number(o.castShadow)+":"+Number(o.receiveShadow);
      const bin=bins.get(key)??{target,meshes:[],paint:target!==mat&&wheel};bin.meshes.push(o);bins.set(key,bin);
    }
    visit(root);
    const inverse=root.matrixWorld.clone().invert(), p=new THREE.Vector3(),n=new THREE.Vector3();
    for(const {target,meshes,paint} of bins.values()){
      if(meshes.length<2&&!paint)continue;
      const position=[],normal=[],uv=[],color=[],idx=[];
      for(const mesh of meshes){
        const g=mesh.geometry,a=g.attributes,mat=mesh.material;
        const matrix=new THREE.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld),normalMatrix=new THREE.Matrix3().getNormalMatrix(matrix),base=position.length/3;
        for(let i=0;i<a.position.count;i++){
          position.push(...p.fromBufferAttribute(a.position,i).applyMatrix4(matrix).toArray());
          normal.push(...n.fromBufferAttribute(a.normal,i).applyNormalMatrix(normalMatrix).toArray());
          uv.push(a.uv?.getX(i)??0,a.uv?.getY(i)??0);
          if(target.vertexColors){
            const c=a.color&&mat.vertexColors?[a.color.getX(i),a.color.getY(i),a.color.getZ(i)]:[1,1,1];
            color.push(...(paint?c.map((v,j)=>v*[mat.color.r,mat.color.g,mat.color.b][j]):c));
          }
        }
        if(g.index)for(const i of g.index.array)idx.push(base+i);
        else for(let i=0;i<a.position.count;i++)idx.push(base+i);
        removedMaterials.add(mat);removedGeometries.add(g);mesh.removeFromParent();
      }
      const g=new THREE.BufferGeometry();
      g.setAttribute("position",new THREE.Float32BufferAttribute(position,3));
      g.setAttribute("normal",new THREE.Float32BufferAttribute(normal,3));
      g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
      if(target.vertexColors)g.setAttribute("color",new THREE.Float32BufferAttribute(color,3));
      g.setIndex(idx);g.computeBoundingSphere();
      const merged=new THREE.Mesh(g,target);merged.castShadow=meshes[0].castShadow;merged.receiveShadow=meshes[0].receiveShadow;
      root.add(merged);
    }
    for(const boundary of nested)consolidate(boundary,wheel);
  }
  group.updateMatrixWorld(true);
  consolidate(body);
  for(const wheel of wheels)consolidate(wheel,true);
  group.traverse(o=>{if(o.isMesh){removedMaterials.delete(o.material);removedGeometries.delete(o.geometry);}});
  for(const mat of removedMaterials)mat.dispose();
  for(const geometry of removedGeometries)geometry.dispose();
  for(const mat of wheelMaterials)if(!wheels.some(w=>w.children.some(m=>m.material===mat)))mat.dispose();
}

// Build the same edition art at road tessellation; keep native +X wheel/spin
// conventions and +/-Z steer pivots. Root and suspension groups match all
// ordinary world vehicles (both +X studio and +Z game orientation).
export function buildHolidayRoadCar(id,{forwardAxis="x"}={}) {
  const entry=HOLIDAY_CAR_MODELS[id];
  if(!entry)throw new Error("Unknown collector vehicle: "+id);
  const built=buildHolidayExotic(id,{road:true})??buildHolidayClassic(id,{road:true});
  optimizeRoadMeshes(built.group,built.bodyGroup,built.wheels);
  const root=new THREE.Group();root.name=entry.name;
  root.add(built.group);
  if(forwardAxis==="z")built.group.rotation.y=-Math.PI/2;
  built.bodyGroup.name="SprungBody";
  const frontX=Math.max(...built.wheels.map(w=>w.position.x));
  const rearX=Math.min(...built.wheels.map(w=>w.position.x));
  const wheels=built.wheels.map(mesh=>{
    const pivot=new THREE.Group();pivot.name="WheelPivot";
    pivot.position.copy(mesh.position);
    built.group.add(pivot);mesh.position.set(0,0,0);pivot.add(mesh);
    return {pivot,mesh,isFront:Math.abs(pivot.position.x-frontX)<.02,radius:pivot.position.y};
  });
  const meta={...entry,wheelBase:frontX-rearX,trackWidth:Math.max(...wheels.map(w=>w.pivot.position.z))-Math.min(...wheels.map(w=>w.pivot.position.z))};
  Object.assign(root.userData,{carMeta:meta,bodyGroup:built.bodyGroup,wheels,editionId:id});
  return {group:root,bodyGroup:built.bodyGroup,wheels,meta,lights:built.lights,dispose:built.dispose};
}
