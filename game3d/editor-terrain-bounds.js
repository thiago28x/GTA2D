import * as THREE from "three";

// r170 computeBoundingSphere scans the same plain position array for its
// box again immediately after computeBoundingBox. Editor cap meshes have
// Float32 xyz attributes, no morph target and no normalized/interleaved data.
// Preserve the exact min/max, Box3 midpoint and Vector3 distance expression;
// only omit the redundant box scan. Unusual/invalid data uses Three's path.
export function refreshPlainEditorTerrainBounds(geometry){
  const pos=geometry?.attributes?.position,values=pos?.array;
  if(!(values instanceof Float32Array)||pos.itemSize!==3||pos.normalized||pos.isInterleavedBufferAttribute||
    values.length!==pos.count*3||!pos.count||geometry.morphAttributes?.position||
    pos.getX!==THREE.BufferAttribute.prototype.getX||pos.getY!==THREE.BufferAttribute.prototype.getY||pos.getZ!==THREE.BufferAttribute.prototype.getZ)return false;
  let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
  for(let i=0;i<values.length;i+=3){
    const x=values[i],y=values[i+1],z=values[i+2];
    minX=Math.min(minX,x);minY=Math.min(minY,y);minZ=Math.min(minZ,z);
    maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);maxZ=Math.max(maxZ,z);
  }
  if(![minX,minY,minZ,maxX,maxY,maxZ].every(Number.isFinite))return false;
  const box=geometry.boundingBox??=new THREE.Box3();
  box.min.set(minX,minY,minZ);box.max.set(maxX,maxY,maxZ);
  const sphere=geometry.boundingSphere??=new THREE.Sphere();
  box.getCenter(sphere.center);
  const {x:cx,y:cy,z:cz}=sphere.center;
  let radiusSq=0;
  for(let i=0;i<values.length;i+=3){
    const dx=cx-values[i],dy=cy-values[i+1],dz=cz-values[i+2];
    radiusSq=Math.max(radiusSq,dx*dx+dy*dy+dz*dz);
  }
  sphere.radius=Math.sqrt(radiusSq);
  return true;
}
