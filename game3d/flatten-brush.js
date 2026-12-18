import * as THREE from "three";
import { landHeight, onCustomLand } from "../shared/island-math.js";
import { closestPointOnSegment2D } from "../shared/road-network.js";

// Store absolute ceilings on a half-metre grid. Painting the same spot twice
// must never dig it deeper or move the objects that supplied the heights.
const clearance = 0.04;

export function paintGrassCuts(terrain, segments, roots) {
  const mask = new Map();
  const bounds = new THREE.Box3();
  for (const { path, radius, shift } of segments) {
    for (let i = path.length > 1 ? 1 : 0; i < path.length; i++) {
      const a = path[i - 1] ?? path[i], b = path[i];
      const left = Math.ceil((Math.min(a.x,b.x) - radius) * 2);
      const right = Math.floor((Math.max(a.x,b.x) + radius) * 2);
      const back = Math.ceil((Math.min(a.z,b.z) - radius) * 2);
      const front = Math.floor((Math.max(a.z,b.z) + radius) * 2);
      for (let x = left; x <= right; x++) for (let z = back; z <= front; z++) {
        if (closestPointOnSegment2D(x/2,z/2,a.x,a.z,b.x,b.z).dist > radius) continue;
        mask.set(x + "," + z, shift ? null : Infinity);
      }
      bounds.expandByPoint(new THREE.Vector3(left/2, -Infinity, back/2));
      bounds.expandByPoint(new THREE.Vector3(right/2, Infinity, front/2));
    }
  }

  // Project actual triangles onto the stroke. This follows rotated pads,
  // openings and sloping pavement without treating roofs as a flat plot.
  const box = new THREE.Box3();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const instance = new THREE.Matrix4();
  function sampleMesh(mesh) {
    if (!mesh.isMesh || mesh.material?.visible === false) return;
    if (!mesh.isInstancedMesh) return project(mesh, mesh.matrixWorld);
    for (let i=0; i<mesh.count; i++) {
      mesh.getMatrixAt(i, instance);
      project(mesh, instance.premultiply(mesh.matrixWorld));
    }
  }
  function project(mesh, matrix) {
    const geo = mesh.geometry, pos = geo.attributes.position;
    if (!pos?.count) return;
    if (!geo.boundingBox) geo.computeBoundingBox();
    box.copy(geo.boundingBox).applyMatrix4(matrix);
    if (!box.intersectsBox(bounds)) return;
    const index = geo.index;
    const read = (v,i) => v.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(matrix);
    for (let i = 0, n = index?.count ?? pos.count; i < n; i += 3) {
      read(a,i); read(b,i+1); read(c,i+2);
      const bx = b.x-a.x, bz = b.z-a.z, cx = c.x-a.x, cz = c.z-a.z;
      const det = bx*cz - bz*cx;
      // Supports extend underground. Only their upper faces need clearance.
      if (Math.abs(det) < 1e-8 || (mesh.userData.footing && det > 0)) continue;
      const left = Math.ceil(2 * Math.max(bounds.min.x, Math.min(a.x,b.x,c.x)));
      const right = Math.floor(2 * Math.min(bounds.max.x, Math.max(a.x,b.x,c.x)));
      const back = Math.ceil(2 * Math.max(bounds.min.z, Math.min(a.z,b.z,c.z)));
      const front = Math.floor(2 * Math.min(bounds.max.z, Math.max(a.z,b.z,c.z)));
      for (let x = left; x <= right; x++) for (let z = back; z <= front; z++) {
        const key = x + "," + z, current = mask.get(key);
        if (current == null) continue;
        const dx = x/2-a.x, dz = z/2-a.z;
        const u = (dx*cz-dz*cx)/det, v = (dz*bx-dx*bz)/det;
        if (u < -1e-6 || v < -1e-6 || u+v > 1.000001) continue;
        const y = a.y + u*(b.y-a.y) + v*(c.y-a.y);
        if (y < current) mask.set(key, y);
      }
    }
  }
  if (segments.some(s => !s.shift)) {
    for (const root of roots) {
      if (!root) continue;
      root.updateWorldMatrix(true, true);
      root.traverseVisible(sampleMesh);
    }
  }

  const cuts = { ...terrain.grassCuts };
  let changed = false;
  const map = { terrain };
  for (const [key, y] of mask) {
    if (y === null) {
      if (key in cuts) { delete cuts[key]; changed = true; }
      continue;
    }
    if (!Number.isFinite(y)) continue;
    const [x,z] = key.split(",").map(n => Number(n)/2);
    // Keep the exposed coastline intact and stay above the sand rim.
    if (!onCustomLand(x,z,0.5,terrain)) continue;
    const target = Math.max(-0.16, Math.round((y - clearance)*1000)/1000);
    if (target >= (cuts[key] ?? Infinity) || target >= landHeight(x,z,map)) continue;
    cuts[key] = target;
    changed = true;
  }
  return changed ? cuts : null;
}
