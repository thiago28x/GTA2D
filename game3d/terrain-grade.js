import * as THREE from "three";
import { landHeight } from "../shared/island-math.js";

// The building root sits at the highest point under its rigid surfaces.
// Stretch the existing supports down from their tops, keeping the yard at
// its original datum. Recompute from authored dimensions after every edit.
export function fitHouseFoundation(root, map) {
  const {x,z} = root.position;
  const center = landHeight(x,z,map);
  if (!root.userData.fitFoundation) return center;

  const scale = root.scale.y;
  const supports = [], props = [];
  const point = new THREE.Vector3();
  let high = center;
  root.updateWorldMatrix(true,true);
  root.traverse(part => {
    if (part.userData.groundY !== undefined) props.push(part);
    if (!part.userData.footing) return;
    const {width,depth,height} = part.geometry.parameters;
    const nx = Math.ceil(width*scale/1.5), nz = Math.ceil(depth*scale/1.5);
    let low = Infinity;
    for (let i=0; i<=nx; i++) for (let j=0; j<=nz; j++) {
      point.set(width*(i/nx-.5),0,depth*(j/nz-.5)).applyMatrix4(part.matrixWorld);
      const y = landHeight(point.x,point.z,map);
      low = Math.min(low,y);
      // A carport post should reach the ground without lifting the entire house.
      if (part.userData.footing === "slab") high = Math.max(high,y);
    }
    supports.push({part,height,low});
  });

  // Small clearance for the triangulated terrain between height samples.
  if (high > center || supports.some(s => s.low < center)) high += 0.03;
  for (const {part,height,low} of supports) {
    // The triangular grass mesh can sit slightly below the sampled height
    // even on a plateau near a slope. Bury the bottom edge, never the top.
    const extension = Math.max(0, high-low + (high > 0 ? 0.08 : 0))/scale;
    part.scale.y = 1 + extension/height;
    part.position.y = (height-extension)/2;
  }
  for (const prop of props) {
    point.setFromMatrixPosition(prop.matrixWorld);
    const ground = landHeight(point.x,point.z,map);
    prop.position.y = prop.userData.groundY + (ground-high)/scale;
  }
  return high;
}

function patchNoise(x,z) {
  const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz;
  const k=fx*fx*(3-2*fx),j=fz*fz*(3-2*fz);
  const v=(a,b)=>{
    let n=Math.imul(a+1298,1597334677)^Math.imul(b-930,3812015801);
    n=Math.imul(n^(n>>>15),2246822519);return ((n^(n>>>13))>>>0)/4294967295;
  };
  return (v(ix,iz)*(1-k)+v(ix+1,iz)*k)*(1-j)+(v(ix,iz+1)*(1-k)+v(ix+1,iz+1)*k)*j;
}

// Split ground faces along long edges before sampling the height field. This
// preserves every original coastline/hole edge without a rectangular mask.
export function buildGradedCap(shapes, map, material, brushPreview = false) {
  const flat = new THREE.ShapeGeometry(shapes).rotateX(Math.PI/2);
  const attr = flat.attributes.position, index = flat.index;
  const pos = [], uv = [], colors=[], normals = [], indices = [], verts = new Map();
  const tint=new THREE.Color();
  function vertex([x,z]) {
    // Shared midpoints must share vertices/normals across the old faces.
    const key = x.toFixed(5)+","+z.toFixed(5);
    if (verts.has(key)) return verts.get(key);
    const i = pos.length/3;
    verts.set(key,i);
    const y = landHeight(x,z,map);
    pos.push(x,y,z);
    uv.push(x/7,z/7);
    if(material.vertexColors){
      // Broad color changes turn the terrain into parcels and eroded verges,
      // while fine mottling keeps individual patches from reading as blobs.
      const warp=patchNoise(x*.029,z*.031)*9;
      const macro=patchNoise((x+warp)/27,(z-warp)/23);
      const detail=patchNoise(x*.12+14,z*.132-17);
      const grass=THREE.MathUtils.smoothstep(macro*.81+detail*.19,.36,.69);
      const industry=z<-45 || x>294 && z>187 && z<406;
      const lush=grass*(industry?.45:1);
      const light=.76+detail*.26;
      tint.setRGB(light*(.98-lush*.24),light*(.86+lush*.29),light*(.76-lush*.23));
      colors.push(tint.r,tint.g,tint.b);
    }
    if (brushPreview) return i;
    const dx = (landHeight(x+.18,z,map)-landHeight(x-.18,z,map))/.36;
    const dz = (landHeight(x,z+.18,map)-landHeight(x,z-.18,map))/.36;
    const len = Math.hypot(dx,1,dz);
    normals.push(-dx/len,1/len,-dz/len);
    return i;
  }
  const distance = (a,b) => (a[0]-b[0])**2+(a[1]-b[1])**2;
  // Keep the exact shoreline when painting. Only reduce inland slope sampling.
  const maxEdgeSq = (brushPreview ? 16 : 3.3) ** 2;
  const fineGrade = !brushPreview && map?.regionId === "vice-key-1";
  const mids = new Map();
  function gradeY(x,z) {
    const key = x.toFixed(5)+","+z.toFixed(5);
    if (mids.has(key)) return mids.get(key);
    const y = landHeight(x,z,map);
    mids.set(key,y);
    return y;
  }
  function gradeEdge(a,b,distanceSq) {
    if (!fineGrade || distanceSq < 0.75**2) return false;
    const delta = Math.abs(gradeY((a[0]+b[0])/2,(a[1]+b[1])/2) -
      (gradeY(...a) + gradeY(...b))/2);
    return delta > 0.024;
  }
  function tri(a,b,c,depth = 0) {
    const ab=distance(a,b), bc=distance(b,c), ca=distance(c,a);
    const largest=Math.max(ab,bc,ca);
    // First enforce the normal edge size. Then split curvature only in a
    // short, bounded second pass. Coastline points and the height field stay fixed.
    let edge;
    if (depth < 20) {
      if (largest > maxEdgeSq) edge = largest === ab ? [a,b,c] : largest === bc ? [b,c,a] : [c,a,b];
      else if (fineGrade) edge = [
        gradeEdge(a,b,ab) && [a,b,c,ab], gradeEdge(b,c,bc) && [b,c,a,bc],
        gradeEdge(c,a,ca) && [c,a,b,ca],
      ].filter(Boolean).sort((left,right) => right[3] - left[3])[0];
    }
    if (edge) {
      const [u,v,w] = edge;
      const m=[(u[0]+v[0])/2,(u[1]+v[1])/2];
      tri(u,m,w,depth+1); tri(m,v,w,depth+1); return;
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
  if(colors.length)geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  if (brushPreview) geo.computeVertexNormals();
  else geo.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
  const mesh = new THREE.Mesh(geo,material);
  mesh.receiveShadow=true;
  mesh.name="Graded ground";
  return mesh;
}

// Share the cap attributes so no coastline edges, grade, or shading change.
// Only the triangle indices are partitioned; culling uses tight patch bounds.
export function chunkGradedCap(mesh, cell = 96) {
  const group = new THREE.Group();
  group.name = "Editor terrain chunks";
  const { index, attributes } = mesh.geometry;
  const { position } = attributes;
  const buckets = new Map();
  const point = new THREE.Vector3();
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
    const x = Math.floor((position.getX(a) + position.getX(b) + position.getX(c)) / (3 * cell));
    const z = Math.floor((position.getZ(a) + position.getZ(b) + position.getZ(c)) / (3 * cell));
    const key = x + "," + z;
    let bucket = buckets.get(key);
    if (!bucket) buckets.set(key, bucket = { indices: [], bounds: new THREE.Box3() });
    bucket.indices.push(a, b, c);
    bucket.bounds.expandByPoint(point.fromBufferAttribute(position, a));
    bucket.bounds.expandByPoint(point.fromBufferAttribute(position, b));
    bucket.bounds.expandByPoint(point.fromBufferAttribute(position, c));
  }
  for (const { indices, bounds } of buckets.values()) {
    const geometry = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(attributes)) geometry.setAttribute(name, attribute);
    geometry.setIndex(indices);
    geometry.boundingBox = bounds;
    geometry.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
    const chunk = new THREE.Mesh(geometry, mesh.material);
    chunk.receiveShadow = mesh.receiveShadow;
    chunk.matrixAutoUpdate = false;
    group.add(chunk);
  }
  return group;
}

// Roads are generated at closely spaced stations already. Warp the surface,
// paint and pavement together using the same world-XZ samples at their seams.
export function drapeMeshes(root, map, baseHeight = 0, clearance = 0) {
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
      const lift=landHeight(p.x,p.z,map)-baseHeight+clearance;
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
