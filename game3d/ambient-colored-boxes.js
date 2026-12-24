import * as THREE from "three";

// Keep artist-authored cube sizes and painted faces, with one opaque
// submission per rigid held prop (or per actual moving lid).
const unit=new THREE.BoxGeometry(1,1,1);
const corners=unit.attributes.position.array, faceNormals=unit.attributes.normal.array;
const triangles=unit.index.array, verticesPerBox=unit.attributes.position.count;
unit.dispose(); // The temporary template was never uploaded to the GPU.

export function ambientColoredBoxes(parts,roughness=.87){
  const positions=new Float32Array(corners.length*parts.length), normals=new Float32Array(positions.length);
  const colors=new Float32Array(positions.length), index=new Uint16Array(triangles.length*parts.length);
  const color=new THREE.Color();
  for(let part=0;part<parts.length;part++){
    const [x,y,z,w,h,d,tint]=parts[part];
    color.set(tint);
    const start=part*corners.length;
    for(let i=0;i<corners.length;i+=3){
      const j=start+i;
      positions[j]=x+corners[i]*w;
      positions[j+1]=y+corners[i+1]*h;
      positions[j+2]=z+corners[i+2]*d;
      colors[j]=color.r;colors[j+1]=color.g;colors[j+2]=color.b;
    }
    normals.set(faceNormals,start);
    for(let i=0;i<triangles.length;i++)index[part*triangles.length+i]=part*verticesPerBox+triangles[i];
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.BufferAttribute(positions,3));
  geometry.setAttribute("normal",new THREE.BufferAttribute(normals,3));
  geometry.setAttribute("color",new THREE.BufferAttribute(colors,3));
  geometry.setIndex(new THREE.BufferAttribute(index,1));
  return new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness}));
}
