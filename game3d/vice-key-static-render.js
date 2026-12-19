import * as THREE from "three";

const CHUNK_METERS = 36;

// World-space roof/trim boxes often submit six faces even though five share
// one opaque material. Reorder whole index ranges; do not weld, change the
// assigned paint, or modify a source geometry shared with another object.
export function compactOpaqueBoxGroups(mesh) {
  const { geometry, material } = mesh;
  if (!mesh.isMesh || mesh.isInstancedMesh || mesh.name === "WindowGlass" ||
      mesh.layers.mask !== 1 || geometry?.type !== "BoxGeometry" ||
      !Array.isArray(material) || !geometry.index || mesh.renderOrder !== 0 ||
      geometry.drawRange.start !== 0 || geometry.drawRange.count < geometry.index.count ||
      mesh.customDepthMaterial || mesh.customDistanceMaterial ||
      material.some(m => !m?.isMeshLambertMaterial || m.transparent || !m.visible ||
        m.opacity !== 1 || !m.depthWrite || !m.depthTest ||
        m.side !== THREE.FrontSide || m.alphaTest > 0 || m.polygonOffset)) return false;

  let nextIndex = 0;
  const byMaterial = new Map();
  for (const group of geometry.groups) {
    const m = material[group.materialIndex];
    if (!m || group.start !== nextIndex || group.count < 3 || group.count % 3 ||
        nextIndex + group.count > geometry.index.count) return false;
    if (!byMaterial.has(m)) byMaterial.set(m, []);
    byMaterial.get(m).push(group);
    nextIndex += group.count;
  }
  if (nextIndex !== geometry.index.count || byMaterial.size >= geometry.groups.length) return false;

  const compact = geometry.clone();
  compact.clearGroups();
  const order = [];
  let materialIndex = 0;
  for (const groups of byMaterial.values()) {
    const start = order.length;
    for (const g of groups) {
      for (let i = g.start; i < g.start + g.count; i++) order.push(geometry.index.getX(i));
    }
    if (byMaterial.size > 1) compact.addGroup(start, order.length - start, materialIndex++);
  }
  compact.setIndex(order);
  const materials = Array.from(byMaterial.keys());
  mesh.geometry = compact;
  mesh.material = materials.length === 1 ? materials[0] : materials;
  return true;
}

// Keep the same existing instances but give each parcel of the batch a
// tighter bound. Both camera and shadow frustums can skip out-of-view parcels.
export function partitionLargeStaticInstances(mesh, chunkSize = CHUNK_METERS) {
  if (!mesh.isInstancedMesh || !mesh.userData.staticWorldFrustumBatch ||
      !mesh.parent || mesh.count < 12 || !mesh.frustumCulled ||
      mesh.children.length || mesh.morphTexture || Array.isArray(mesh.material) ||
      mesh.material.transparent) return [];

  const pose = new THREE.Matrix4();
  const worldCenter = new THREE.Vector3();
  const color = new THREE.Color();
  const cells = new Map();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, pose);
    worldCenter.setFromMatrixPosition(pose).applyMatrix4(mesh.matrixWorld);
    const key = `${Math.floor(worldCenter.x / chunkSize)}/${Math.floor(worldCenter.z / chunkSize)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(i);
  }
  if (cells.size < 2) return [];

  const batches = [];
  for (const indices of cells.values()) {
    const part = new THREE.InstancedMesh(mesh.geometry, mesh.material, indices.length);
    part.name = mesh.name;
    part.position.copy(mesh.position);
    part.quaternion.copy(mesh.quaternion);
    part.scale.copy(mesh.scale);
    part.matrix.copy(mesh.matrix);
    part.matrixAutoUpdate = mesh.matrixAutoUpdate;
    part.visible = mesh.visible;
    part.layers.mask = mesh.layers.mask;
    part.renderOrder = mesh.renderOrder;
    part.castShadow = mesh.castShadow;
    part.receiveShadow = mesh.receiveShadow;
    for (const [offset, i] of indices.entries()) {
      mesh.getMatrixAt(i, pose);
      part.setMatrixAt(offset, pose);
      if (mesh.instanceColor) {
        mesh.getColorAt(i, color);
        part.setColorAt(offset, color);
      }
    }
    part.computeBoundingSphere();
    batches.push(part);
  }
  const parent = mesh.parent;
  mesh.removeFromParent();
  parent.add(...batches);
  // Original instance buffers only, not the shared geometry or material.
  mesh.dispose();
  return batches;
}

export function optimizeViceKeyStaticRendering(root) {
  const instances = [];
  root.traverse(obj => {
    if (obj.isInstancedMesh && obj.userData.staticWorldFrustumBatch) instances.push(obj);
    else compactOpaqueBoxGroups(obj);
  });
  for (const mesh of instances) partitionLargeStaticInstances(mesh);
}
