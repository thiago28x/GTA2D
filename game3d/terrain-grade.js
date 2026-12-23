import * as THREE from "three";
import { beginEditorTerrainUpload } from "./editor-terrain-upload.js";
import { refreshPlainEditorTerrainBounds } from "./editor-terrain-bounds.js";
import { HEIGHT_EDIT_CELL, hasTerrainGrade, landHeight, sparseTerrainSupportBounds } from "../shared/island-math.js";

function footingBounds(part) {
  const geometry = part.geometry;
  if (!geometry?.attributes?.position?.count) return null;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  const width = bounds.max.x - bounds.min.x;
  const depth = bounds.max.z - bounds.min.z;
  const height = bounds.max.y - bounds.min.y;
  if (![width, depth].every(n => Number.isFinite(n) && n > 1e-6) || !Number.isFinite(height)) return null;
  return { bounds, width, depth, height };
}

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

    // A rebuilt, non-indexed, or transformed footing is still a support.
    // Three.js constructor parameters can be absent or no longer describe it.
    const shape = footingBounds(part);
    if (!shape) return;
    // Remove only our previous extension. A mesh can also be rebuilt or
    // repositioned by the editor between two grading passes.
    const previous = part.userData.foundationExtraScale ?? 0;
    const origin = {
      position: part.position.clone().add(point.set(0, shape.bounds.max.y * previous, 0).applyQuaternion(part.quaternion)),
      scaleY: part.scale.y - previous,
    };
    const axes = part.matrixWorld.elements;
    const verticalUnit = axes[5] / part.scale.y;
    if (!Number.isFinite(verticalUnit) || verticalUnit <= 1e-6) return;
    if (part.material) {
      const mats = Array.isArray(part.material) ? part.material : [part.material];
      for (const m of mats) {
        if (m && !m.polygonOffset) {
          m.polygonOffset = true;
          m.polygonOffsetFactor = -1;
          m.polygonOffsetUnits = -1;
        }
      }
    }
    const { bounds, width, depth } = shape;
    const nx = Math.max(1, Math.ceil(width * Math.hypot(axes[0], axes[1], axes[2]) / 1.5));
    const nz = Math.max(1, Math.ceil(depth * Math.hypot(axes[8], axes[9], axes[10]) / 1.5));
    let low = Infinity;
    for (let i=0; i<=nx; i++) for (let j=0; j<=nz; j++) {
      // The support top never moves relative to the building: regrading
      // samples the same footprint even after a previous extension.
      point.set(bounds.min.x + width*i/nx, bounds.max.y, bounds.min.z + depth*j/nz).applyMatrix4(part.matrixWorld);
      const y = landHeight(point.x,point.z,map);
      low = Math.min(low,y);
      // A carport post should reach the ground without lifting the entire house.
      if (part.userData.footing === "slab") high = Math.max(high,y);
    }
    supports.push({part,shape,origin,verticalUnit,low});
  });

  // Clearance for the triangulated terrain between height samples.
  if (high > center || supports.some(s => s.low < center)) high += 0.06;
  for (const {part,shape,origin,verticalUnit,low} of supports) {
    // Keep the authored top attached to the model, even for off-center
    // geometry and scaled/nested supports. Bury only the bottom edge.
    const extension = Math.max(0, high-low + (high > 0 ? 0.08 : 0));
    // A flat replacement can still set the grade, but has no volume to stretch.
    const extraScale = shape.height > 1e-6 ? extension / (verticalUnit * shape.height) : 0;
    part.scale.y = origin.scaleY + extraScale;
    point.set(0, -shape.bounds.max.y * extraScale, 0).applyQuaternion(part.quaternion);
    part.position.copy(origin.position).add(point);
    // Keep the reversible offset on the mesh so editor duplicates made
    // from already-graded objects can also restore their authored shape.
    if (extraScale) part.userData.foundationExtraScale = extraScale;
    else delete part.userData.foundationExtraScale;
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
export function buildGradedCap(shapes, map, material, brushPreview = false, { optimizeSparseEdges = true } = {}) {
  const flat = new THREE.ShapeGeometry(shapes).rotateX(Math.PI/2);
  const attr = flat.attributes.position, index = flat.index;
  const pos = [], uv = [], colors=[], normals = [], indices = [], verts = new Map();
  const tint=new THREE.Color();
  // The sculpt grid is sparse. On a flat base only cells adjacent to a
  // positive edit can be nonzero; skip string keys and coastline queries
  // everywhere else. Build this index per mesh build, never cache across
  // mutable editor brush/undo operations.
  const terrain = map?.terrain;
  let raisedCells = null;
  if (terrain?.polygon && !terrain.elevationZones?.length && !terrain.flattenZones?.length) {
    raisedCells = new Map();
    for (const [key, value] of Object.entries(terrain.heightEdits ?? {})) {
      if (value <= 0) continue;
      const [ix, iz] = key.split(",").map(Number);
      for (const x of [ix - 1, ix]) {
        if (!raisedCells.has(x)) raisedCells.set(x, new Set());
        raisedCells.get(x).add(iz - 1);
        raisedCells.get(x).add(iz);
      }
    }
  }
  const mayBeRaised = (x, z) => !raisedCells || raisedCells.get(Math.floor(x / HEIGHT_EDIT_CELL))?.has(Math.floor(z / HEIGHT_EDIT_CELL)) === true;
  const heightAt = (x,z) => mayBeRaised(x,z) ? landHeight(x,z,map) : 0;
  function vertex([x,z]) {
    // Shared midpoints must share vertices/normals across the old faces.
    const key = x.toFixed(5)+","+z.toFixed(5);
    if (verts.has(key)) return verts.get(key);
    const i = pos.length/3;
    verts.set(key,i);
    const y = heightAt(x,z);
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
    const dx = (heightAt(x+.18,z)-heightAt(x-.18,z))/.36;
    const dz = (heightAt(x,z+.18)-heightAt(x,z-.18))/.36;
    const len = Math.hypot(dx,1,dz);
    normals.push(-dx/len,1/len,-dz/len);
    return i;
  }
  const distance = (a,b) => (a[0]-b[0])**2+(a[1]-b[1])**2;
  // Keep the exact shoreline when painting. Only reduce inland slope sampling.
  const maxEdgeSq = (brushPreview ? 16 : 3.3) ** 2;
  const fineGrade = !brushPreview && map?.regionId === "vice-key-1";
  const sparseBounds = fineGrade && optimizeSparseEdges ? sparseTerrainSupportBounds(map?.terrain) : null;
  const mids = new Map();
  function gradeY(x,z) {
    const key = x.toFixed(5)+","+z.toFixed(5);
    if (mids.has(key)) return mids.get(key);
    const y = heightAt(x,z);
    mids.set(key,y);
    return y;
  }
  function gradeEdge(a,b,distanceSq) {
    if (!fineGrade || distanceSq < 0.75**2) return false;
    // If both endpoints lie beyond the same support edge, the midpoint
    // does too. Every old cached grade sample is exactly +0 there.
    if (sparseBounds && ((a[0]<sparseBounds[0] && b[0]<sparseBounds[0]) ||
      (a[1]<sparseBounds[1] && b[1]<sparseBounds[1]) ||
      (a[0]>sparseBounds[2] && b[0]>sparseBounds[2]) ||
      (a[1]>sparseBounds[3] && b[1]>sparseBounds[3]))) return false;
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
      else if (fineGrade) {
        // Same stable priority as the old filter/sort, without allocating
        // short arrays and sorting for every flat terrain triangle.
        let best = -1;
        if (gradeEdge(a,b,ab)) { edge = [a,b,c]; best = ab; }
        if (gradeEdge(b,c,bc) && bc > best) { edge = [b,c,a]; best = bc; }
        if (gradeEdge(c,a,ca) && ca > best) edge = [c,a,b];
      }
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

// Refine only near the painted samples. Work from the rendered surface so
// neither the objects' ground anchors nor the surrounding slopes can move.
export function cutGrassGeometry(base, cuts) {
  const tiles = new Set();
  const tile = (x,z) => Math.floor(x/4)*1024 + Math.floor(z/4);
  for (const key of Object.keys(cuts)) {
    const [x,z] = key.split(",").map(n => Number(n)/2);
    // A 3.3 m terrain edge can span a sample with both ends outside it.
    for (const dx of [-2,2]) for (const dz of [-2,2]) tiles.add(tile(x+dx,z+dz));
  }
  const attributes = Object.entries(base.attributes).map(([name, attr]) => ({
    name, size: attr.itemSize, values: Array.from(attr.array),
  }));
  const pos = attributes.find(a => a.name === "position").values;
  const indices = [], mids = new Map();
  function midpoint(a,b) {
    const key = Math.min(a,b) + "," + Math.max(a,b);
    if (mids.has(key)) return mids.get(key);
    const id = pos.length / 3;
    for (const {size,values} of attributes) {
      for (let i=0; i<size; i++) values.push((values[a*size+i]+values[b*size+i])/2);
    }
    mids.set(key,id);
    return id;
  }
  function lengthSq(a,b) {
    const x = pos[a*3], z = pos[a*3+2], u = pos[b*3], v = pos[b*3+2];
    return (x-u)**2 + (z-v)**2;
  }
  function needsSplit(a,b,distanceSq) {
    return distanceSq > 0.5**2 &&
      tiles.has(tile((pos[a*3]+pos[b*3])/2,(pos[a*3+2]+pos[b*3+2])/2));
  }
  function triangle(a,b,c) {
    const ab = lengthSq(a,b), bc = lengthSq(b,c), ca = lengthSq(c,a);
    if (!needsSplit(a,b,ab) && !needsSplit(b,c,bc) && !needsSplit(c,a,ca)) {
      indices.push(a,b,c);
      return;
    }
    // Always bisect the longest edge, including on the border of a tile.
    const longest = Math.max(ab,bc,ca);
    if (longest === bc) [a,b,c] = [b,c,a];
    else if (longest === ca) [a,b,c] = [c,a,b];
    const m = midpoint(a,b);
    triangle(a,m,c);
    triangle(m,b,c);
  }
  const source = base.index.array;
  for (let i=0; i<source.length; i+=3) triangle(source[i],source[i+1],source[i+2]);

  // Interpolate back to the original surface at the edge of the brush.
  const lowered = [];
  for (let i=0; i<pos.length; i+=3) {
    const x = pos[i], z = pos[i+2], y = pos[i+1];
    if (!tiles.has(tile(x,z))) continue;
    const u = Math.floor(x*2), v = Math.floor(z*2);
    const fx = x*2-u, fz = z*2-v;
    const height = (a,b) => Math.min(y, cuts[a + "," + b] ?? y);
    const near = height(u,v)*(1-fx) + height(u+1,v)*fx;
    const far = height(u,v+1)*(1-fx) + height(u+1,v+1)*fx;
    pos[i+1] = near*(1-fz) + far*fz;
    if (pos[i+1] < y - 1e-6) lowered.push(i);
  }
  const geo = new THREE.BufferGeometry();
  for (const {name,size,values} of attributes) geo.setAttribute(name,new THREE.Float32BufferAttribute(values,size));
  geo.setIndex(indices);
  // Preserve the smooth authored normals everywhere outside the cut.
  const normals = geo.attributes.normal;
  geo.deleteAttribute("normal");
  geo.computeVertexNormals();
  const adjusted = geo.attributes.normal.array;
  for (const i of lowered) normals.array.set(adjusted.subarray(i,i+3),i);
  geo.setAttribute("normal",normals);
  return geo;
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

// Update graded cap vertex heights and analytical normals in-place for live
// sculpt preview without reallocating the terrain mesh.
export function updateGradedCapHeights(geometry, map, bounds = null) {
  const pos = geometry?.attributes?.position;
  const norm = geometry?.attributes?.normal;
  if (!pos) return false;
  const minX = bounds ? bounds.minX - 4 : -Infinity;
  const maxX = bounds ? bounds.maxX + 4 : Infinity;
  const minZ = bounds ? bounds.minZ - 4 : -Infinity;
  const maxZ = bounds ? bounds.maxZ + 4 : Infinity;
  const patches = bounds?.patches;
  let changed = false;
  const upload=beginEditorTerrainUpload(geometry,bounds);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    if (x < minX || x > maxX || z < minZ || z > maxZ) continue;
    if (patches && !patches.some(p => x >= p.minX - 4 && x <= p.maxX + 4 &&
      z >= p.minZ - 4 && z <= p.maxZ + 4)) continue;
    const y = landHeight(x, z, map);
    if (Math.abs(y - pos.getY(i)) > 1e-6 || bounds) {
      pos.setY(i, y);
      if (norm) {
        const dx = (landHeight(x + 0.18, z, map) - landHeight(x - 0.18, z, map)) / 0.36;
        const dz = (landHeight(x, z + 0.18, map) - landHeight(x, z - 0.18, map)) / 0.36;
        const len = Math.hypot(dx, 1, dz);
        norm.setXYZ(i, -dx / len, 1 / len, -dz / len);
      }
      upload?.mark(i);
      changed = true;
    }
  }
  if (changed) {
    if(upload)upload.finish();
    else{
      pos.needsUpdate = true;
      if (norm) norm.needsUpdate = true;
    }
    if(!upload||!refreshPlainEditorTerrainBounds(geometry)){
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
    }
  }
  return changed;
}

// Roads are generated at closely spaced stations already. Warp the surface,
// paint and pavement together using the same world-XZ samples at their seams.
const NEGATIVE_ZERO_COORD = Symbol("negative-zero-coordinate");
const exactCoordKey = value => Object.is(value,-0) ? NEGATIVE_ZERO_COORD : value;

export function drapeMeshes(root, map, baseHeight = 0, clearance = 0, { reuseHeightSamples = false, heightAt = landHeight } = {}) {
  if (!hasTerrainGrade(map)) return;
  root.updateWorldMatrix(true,true);
  const p = new THREE.Vector3(), inv = new THREE.Matrix4();
  // Graded road strips duplicate world XZ on different box faces. A
  // per-mesh sample memo preserves original geometry and vertex order. It
  // never survives a mesh or a synchronous drape; reuse only empty buckets.
  const xSamples = reuseHeightSamples ? new Map() : null, zPool=[];
  root.traverse(mesh=>{
    if (!mesh.isMesh || !mesh.geometry?.attributes.position) return;
    const g = mesh.geometry, pos = g.attributes.position;
    inv.copy(mesh.matrixWorld).invert();
    xSamples?.clear();
    let sampleBucketCount=0;
    let moved = false;
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
      let lift;
      if(xSamples){
        const x=exactCoordKey(p.x),z=exactCoordKey(p.z);
        let samples=xSamples.get(x);
        if(!samples){
          samples=zPool[sampleBucketCount]??(zPool[sampleBucketCount]=new Map());
          sampleBucketCount++;samples.clear();xSamples.set(x,samples);
        }
        lift=samples.get(z);
        if(lift===undefined){lift=heightAt(p.x,p.z,map)-baseHeight+clearance;samples.set(z,lift);}
      }else lift=heightAt(p.x,p.z,map)-baseHeight+clearance;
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
