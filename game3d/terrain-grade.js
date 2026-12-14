import * as THREE from "three";
import { landHeight } from "../shared/island-math.js";

// Split ground faces along long edges before sampling the height field. This
// preserves every original coastline/hole edge without a rectangular mask.
export function buildGradedCap(shapes, map, material) {
  const flat = new THREE.ShapeGeometry(shapes).rotateX(Math.PI/2);
  const attr = flat.attributes.position, index = flat.index;
  const pos = [], uv = [], normals = [], indices = [], verts = new Map();
  function vertex([x,z]) {
    // Shared midpoints must share vertices/normals across the old faces.
    const key = x.toFixed(5)+","+z.toFixed(5);
    if (verts.has(key)) return verts.get(key);
    const i = pos.length/3;
    verts.set(key,i);
    const y = landHeight(x,z,map);
    pos.push(x,y,z);
    uv.push(x/4,z/4);
    const dx = (landHeight(x+.18,z,map)-landHeight(x-.18,z,map))/.36;
    const dz = (landHeight(x,z+.18,map)-landHeight(x,z-.18,map))/.36;
    const len = Math.hypot(dx,1,dz);
    normals.push(-dx/len,1/len,-dz/len);
    return i;
  }
  const distance = (a,b) => (a[0]-b[0])**2+(a[1]-b[1])**2;
  function tri(a,b,c) {
    const ab=distance(a,b),bc=distance(b,c),ca=distance(c,a),max=Math.max(ab,bc,ca);
    if (max > 3.3**2) {
      if (bc>ab && bc>=ca) return tri(b,c,a);
      if (ca>ab && ca>bc) return tri(c,a,b);
      const m=[(a[0]+b[0])/2,(a[1]+b[1])/2];
      tri(a,m,c); tri(m,b,c); return;
    }
    // ShapeGeometry rotated X by +pi/2 faces down; terrain faces up.
    indices.push(vertex(a),vertex(c),vertex(b));
  }
  for (let i=0;i<index.count;i+=3) {
    const points = [i,i+1,i+2].map(k=>[attr.getX(index.getX(k)),attr.getZ(index.getX(k))]);
    tri(...points);
  }
  flat.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo,material);
  mesh.receiveShadow=true;
  mesh.name="Graded ground";
  return mesh;
}

// Roads are generated at closely spaced stations already. Warp the surface,
// paint and pavement together using the same world-XZ samples at their seams.
export function drapeMeshes(root, map, baseHeight = 0) {
  if (!map?.terrain?.elevationZones?.length) return;
  root.updateWorldMatrix(true,true);
  const p = new THREE.Vector3(), inv = new THREE.Matrix4();
  root.traverse(mesh=>{
    if (!mesh.isMesh || !mesh.geometry?.attributes.position) return;
    const g = mesh.geometry, pos = g.attributes.position;
    inv.copy(mesh.matrixWorld).invert();
    let moved = false;
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
      const lift=landHeight(p.x,p.z,map)-baseHeight;
      if(Math.abs(lift)<1e-6)continue;
      p.y+=lift; p.applyMatrix4(inv);
      pos.setXYZ(i,p.x,p.y,p.z);
      moved=true;
    }
    if(moved){
      pos.needsUpdate=true;
      g.computeVertexNormals();
      g.computeBoundingSphere();
      g.computeBoundingBox();
    }
  });
}
