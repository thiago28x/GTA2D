import * as THREE from "three";
import { isCanopyGrain } from "./canopy-grain.js";

const isMesh = obj => obj.isMesh && !obj.isInstancedMesh && !obj.isSkinnedMesh;
function eligible(mesh) {
  const m = mesh.material;
  return isMesh(mesh) && mesh.children.length === 0 && mesh.layers.mask === 1 &&
    mesh.frustumCulled && mesh.renderOrder === 0 &&
    !mesh.customDepthMaterial && !mesh.customDistanceMaterial && !mesh.morphTargetInfluences &&
    mesh.onBeforeRender === THREE.Object3D.prototype.onBeforeRender &&
    mesh.onBeforeShadow === THREE.Object3D.prototype.onBeforeShadow &&
    m?.isMeshLambertMaterial && m.visible && !m.transparent && m.opacity === 1 &&
    m.depthWrite && m.depthTest && !m.alphaTest && !m.alphaHash && !m.polygonOffset &&
    m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;
}

// Instancing's stock normal transform assumes orthogonal basis vectors.
function canInstance(matrix) {
  const e = matrix.elements;
  const x = Math.hypot(e[0], e[1], e[2]);
  const y = Math.hypot(e[4], e[5], e[6]);
  const z = Math.hypot(e[8], e[9], e[10]);
  return matrix.determinant() > 0 &&
    Math.abs(e[0]*e[4]+e[1]*e[5]+e[2]*e[6]) < x*y*1e-5 &&
    Math.abs(e[0]*e[8]+e[1]*e[9]+e[2]*e[10]) < x*z*1e-5 &&
    Math.abs(e[4]*e[8]+e[5]*e[9]+e[6]*e[10]) < y*z*1e-5;
}

// Retain the binding to shared geometry, not a second set of render meshes.
// During a shake only, the original culling root takes over from its cell.
function rememberPart(source, mesh) {
  const entry = source.entry;
  if (!entry?.shakeable) return;
  if (mesh === source.obj) {
    entry.treeLayers = mesh.layers.mask;
    return;
  }
  (entry.treeParts ??= []).push({
    parent: mesh.parent, geometry: mesh.geometry, material: mesh.material,
    matrix: mesh.matrix, cast: mesh.castShadow, receive: mesh.receiveShadow,
  });
}

export function enterTreeMotion(entry) {
  if (!entry.setFoliageVisibility) return;
  if (entry.motion) {
    entry.motion.users++;
    return;
  }
  const visibility = entry.setFoliageVisibility;
  visibility(false);
  entry.setFoliageVisibility = () => {};
  const meshes = [];
  if (entry.treeLayers) entry.obj.layers.mask = entry.treeLayers;
  for (const part of entry.treeParts ?? []) {
    const mesh = new THREE.Mesh(part.geometry, part.material);
    mesh.castShadow = part.cast;
    mesh.receiveShadow = part.receive;
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(part.matrix);
    part.parent.add(mesh);
    mesh.updateMatrixWorld(true);
    meshes.push(mesh);
  }
  entry.motion = { users: 1, visibility, meshes };
}

export function exitTreeMotion(entry) {
  const motion = entry.motion;
  if (!motion || --motion.users) return;
  for (const mesh of motion.meshes) mesh.removeFromParent();
  if (entry.treeLayers) entry.obj.layers.disableAll();
  entry.setFoliageVisibility = motion.visibility;
  entry.setFoliageVisibility(entry.obj.visible);
  entry.motion = null;
}

function makeBatch(parent, records, dirty) {
  const first = records[0].mesh;
  const mesh = new THREE.InstancedMesh(first.geometry, first.material, records.length);
  mesh.name = "Static foliage instances";
  mesh.castShadow = first.castShadow;
  mesh.receiveShadow = first.receiveShadow;
  const attribute = mesh.instanceMatrix;
  if (records.some(r => r.source.entry)) attribute.setUsage(THREE.DynamicDrawUsage);
  const data = attribute.array;
  const slots = [];
  let low = Infinity, high = -1;
  function put(record, index) {
    mesh.setMatrixAt(index, record.transform);
    slots[index] = record;
    record.slot = index;
  }
  records.forEach(put);
  // A stable bound for the complete cell is safe for any active subset.
  mesh.computeBoundingSphere();
  mesh.count = 0;
  for (const record of records) {
    record.slot = -1;
    if (record.source.obj.visible) put(record, mesh.count++);
  }
  slots.length = mesh.count;
  mesh.visible = mesh.count > 0;
  parent.add(mesh);
  mesh.updateWorldMatrix(true, false);
  mesh.matrixAutoUpdate = false;
  mesh.matrixWorldAutoUpdate = false;
  const batch = {
    mesh,
    set(record, show) {
      if ((record.slot >= 0) === show) return;
      let slot;
      if (show) {
        slot = mesh.count++;
        put(record, slot);
      } else {
        slot = record.slot;
        const last = --mesh.count;
        if (slot !== last) {
          data.copyWithin(slot * 16, last * 16, (last + 1) * 16);
          slots[slot] = slots[last];
          slots[slot].slot = slot;
        }
        slots.pop();
        record.slot = -1;
        if (slot === last) slot = -1; // Reducing count alone doesn't upload.
      }
      mesh.visible = mesh.count > 0;
      if (slot >= 0) {
        low = Math.min(low, slot);
        high = Math.max(high, slot);
        dirty.add(batch);
      }
    },
    upload() {
      // Preserve a pending range for a cell the renderer hasn't seen yet.
      const pending = attribute.updateRanges[0];
      if (pending) {
        low = Math.min(low, pending.start / 16);
        high = Math.max(high, (pending.start + pending.count) / 16 - 1);
        attribute.clearUpdateRanges();
      }
      attribute.addUpdateRange(low * 16, (high - low + 1) * 16);
      attribute.needsUpdate = true;
      low = Infinity;
      high = -1;
    },
  };
  return batch;
}

// Call after authored placement/foundations and static per-root merging.
// Roots (including editor IDs), original culling rules and shadow flags survive.
// Singletons and unsupported materials use the existing per-root merge path.
export function batchFoliageInstances(parent, sources, { cellSize = 24, minRoots = 3 } = {}) {
  const groups = new Map();
  const batches = [];
  const dirty = new Set();
  parent.updateWorldMatrix(true, true);
  const inverse = parent.matrixWorld.clone().invert();
  for (const source of sources) {
    const { obj } = source;
    if (!obj.visible || !obj.parent || obj.userData.deletedByMap || obj.renderOrder !== 0) continue;
    // Culled roots may begin in adjacent cells; use their anchors so that
    // leaves and trunk of a source share the same spatial ownership.
    const p = obj.matrixWorld.elements;
    const cell = Math.floor(p[12] / cellSize) + "/" + Math.floor(p[14] / cellSize);
    obj.traverseVisible(mesh => {
      if (!eligible(mesh)) return;
      for (let node = mesh; node !== obj; node = node.parent) {
        if (node.renderOrder !== 0 || node.userData.movable) return;
      }
      const transform = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
      if (!canInstance(transform)) return;
      const key = [cell, mesh.geometry.id, mesh.material.id, mesh.castShadow, mesh.receiveShadow].join("/");
      let group = groups.get(key);
      if (!group) groups.set(key, group = { records: [], roots: new Set() });
      group.roots.add(obj);
      group.records.push({ mesh, source, transform, slot: -1 });
    });
  }
  const bindings = new Map();
  for (const { records, roots } of groups.values()) {
    if (roots.size < minRoots) continue;
    const batch = makeBatch(parent, records, dirty);
    batches.push(batch.mesh);
    for (const record of records) {
      const { mesh, source } = record;
      if (source.entry) {
        let parts = bindings.get(source.entry);
        if (!parts) bindings.set(source.entry, parts = []);
        parts.push({ batch, record });
      }
      rememberPart(source, mesh);
      if (mesh === source.obj) {
        // Keep the culling root and metadata, but submit only its GPU instance.
        mesh.layers.disableAll();
      } else {
        mesh.removeFromParent();
      }
    }
  }
  for (const [entry, parts] of bindings) {
    entry.setFoliageVisibility = visible => {
      for (const { batch, record } of parts) batch.set(record, visible);
    };
  }
  return {
    batches,
    flush() {
      for (const batch of dirty) batch.upload();
      dirty.clear();
    },
    dispose() {
      for (const mesh of batches) {
        mesh.removeFromParent();
        mesh.dispose();
      }
      dirty.clear();
    },
  };
}

// Seeded plants with different branch geometry can't instance together. Bake
// compatible, small opaque pieces once and change only the index prefix when
// individual root visibility changes. Keep the cells smaller than a city block.
export function batchSeededFoliage(parent, sources, { cellSize = 24, minRoots = 3 } = {}) {
  const groups = new Map(), dirty = new Set(), batches = [], owned = [];
  const materialBySide = new Map();
  parent.updateWorldMatrix(true, true);
  const inverse = parent.matrixWorld.clone().invert();
  const ignore = mesh => {
    const m = mesh.material;
    return !eligible(mesh) || (m.map && (!isCanopyGrain(m.map) || !mesh.geometry.attributes.uv)) || m.lightMap || m.aoMap || m.envMap || m.specularMap ||
      m.emissiveMap || m.emissive.getHex() || m.fog !== true || !(m.side === THREE.FrontSide || m.side === THREE.DoubleSide) ||
      m.shadowSide !== null || m.alphaToCoverage || m.dithering || !m.toneMapped ||
      m.blending !== THREE.NormalBlending || m.depthFunc !== THREE.LessEqualDepth || m.clippingPlanes?.length || m.precision !== null ||
      !m.colorWrite || m.stencilWrite || m.premultipliedAlpha || m.forceSinglePass ||
      (m.defines && Object.keys(m.defines).length) || m.flatShading;
  };
  for (const source of sources) {
    const { obj } = source;
    if (!obj.visible || !obj.parent || obj.userData.deletedByMap || obj.renderOrder !== 0) continue;
    const p = obj.matrixWorld.elements;
    const cell = Math.floor(p[12] / cellSize) + "/" + Math.floor(p[14] / cellSize);
    obj.traverseVisible(mesh => {
      if (ignore(mesh)) return;
      for (let node = mesh; node !== obj; node = node.parent) {
        if (node.renderOrder !== 0 || node.userData.movable) return;
      }
      const { geometry:g, material:m } = mesh;
      const n = g.index?.count ?? g.attributes.position.count;
      if (n > 1800 || n % 3 || g.drawRange.start || g.drawRange.count < n || !g.attributes.normal ||
          (m.vertexColors && g.attributes.color?.itemSize !== 3)) return;
      const transform = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
      if (transform.determinant() <= 0) return;
      const key = [cell, m.side, mesh.castShadow, mesh.receiveShadow].join("/");
      let group = groups.get(key);
      if (!group) groups.set(key, group = new Map());
      if (!group.has(source)) group.set(source, []);
      group.get(source).push({ mesh, transform, n });
    });
  }
  for (const group of groups.values()) {
    if (group.size < minRoots) continue;
    const first = group.values().next().value[0].mesh;
    let vertices = 0, nIndices = 0, map = null;
    for (const parts of group.values()) {
      for (const { mesh, n } of parts) {
        map ||= mesh.material.map;
        vertices += mesh.geometry.attributes.position.count;
        nIndices += n;
      }
    }
    const positions = new Float32Array(vertices * 3), normals = new Float32Array(vertices * 3), colors = new Float32Array(vertices * 3);
    const uv = map ? new Float32Array(vertices*2) : null;
    const IndexArray = vertices > 65535 ? Uint32Array : Uint16Array;
    const original = new IndexArray(nIndices);
    const live = new IndexArray(nIndices);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const index = new THREE.BufferAttribute(live, 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setIndex(index);
    if (uv) geometry.setAttribute("uv", new THREE.BufferAttribute(uv,2));
    const side = first.material.side;
    const materialKey = side*2 + Number(!!map);
    let material = materialBySide.get(materialKey);
    if (!material) {
      material = new THREE.MeshLambertMaterial({ vertexColors: true, side, map });
      materialBySide.set(materialKey, material);
      owned.push(material);
    }
    owned.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = "Static seeded foliage cell";
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    batches.push(mesh);
    parent.add(mesh);
    mesh.updateWorldMatrix(true, false);
    mesh.matrixAutoUpdate = false;
    mesh.matrixWorldAutoUpdate = false;
    const records = [];
    const v = new THREE.Vector3(), normalMatrix = new THREE.Matrix3();
    const activeBounds = new THREE.Box3();
    let fullSphere;
    let vertex = 0, offset = 0;
    function repack() {
      let count = 0;
      activeBounds.makeEmpty();
      for (const r of records) {
        if (!r.visible) continue;
        live.set(r.indices, count);
        count += r.indices.length;
        activeBounds.union(r.bounds);
      }
      activeBounds.getBoundingSphere(geometry.boundingSphere);
      if (count && fullSphere.radius < geometry.boundingSphere.radius) geometry.boundingSphere.copy(fullSphere);
      geometry.setDrawRange(0, count);
      mesh.visible = count !== 0;
      if (count !== 0) {
        index.clearUpdateRanges();
        index.addUpdateRange(0, count);
        index.needsUpdate = true;
      }
    }
    for (const [source, parts] of group) {
      const start = offset, bounds = new THREE.Box3();
      for (const part of parts) {
        const { geometry:g, material:m } = part.mesh;
        const {position,normal,color} = g.attributes;
        if (m.map) uv.set(g.attributes.uv.array, vertex*2);
        normalMatrix.getNormalMatrix(part.transform);
        for (let i = 0; i < position.count; i++) {
          const a = (vertex + i) * 3;
          v.fromBufferAttribute(position,i).applyMatrix4(part.transform).toArray(positions,a);
          bounds.expandByPoint(v);
          v.fromBufferAttribute(normal,i).applyNormalMatrix(normalMatrix).toArray(normals,a);
          v.set(m.color.r,m.color.g,m.color.b);
          if (m.vertexColors) { v.x *= color.getX(i); v.y *= color.getY(i); v.z *= color.getZ(i); }
          v.toArray(colors,a);
        }
        for (let i = 0; i < part.n; i++) original[offset++] = vertex + (g.index?.getX(i) ?? i);
        vertex += position.count;
        rememberPart(source, part.mesh);
        if (part.mesh === source.obj) part.mesh.layers.disableAll();
        else part.mesh.removeFromParent();
      }
      const record = { indices: original.subarray(start, offset), bounds, visible: source.obj.visible };
      records.push(record);
      if (source.entry) {
        const prev = source.entry.setFoliageVisibility;
        source.entry.setFoliageVisibility = visible => {
          prev?.(visible);
          if (record.visible !== visible) {
            record.visible = visible;
            dirty.add(repack);
          }
        };
      }
    }
    geometry.computeBoundingSphere();
    fullSphere = geometry.boundingSphere.clone();
    repack();
  }
  return {
    batches,
    flush() {
      for (const repack of dirty) repack();
      dirty.clear();
    },
    dispose() {
      for (const mesh of batches) mesh.removeFromParent();
      for (const resource of owned) resource.dispose();
      dirty.clear();
    },
  };
}

// Only these static decorative roots are known not to animate or be moved
// by gameplay. Other props keep their existing individual render/LOD path.
export function batchSmallGroundFoliage(parent, entries, { cellSize = 24, map = null } = {}) {
  const potIds = new Set((map?.objects ?? [])
    .filter(obj => !obj.deleted && obj.assetType === "shrubPot").map(obj => obj.id));
  const sources = entries.filter(entry => {
    const obj = entry?.obj;
    if (!obj || obj.parent !== parent || obj.userData.movable || obj.userData.deletedByMap) return false;
    return entry.tier === "grass" || (entry.tier === "prop" &&
      (potIds.has(obj.userData.stableId) || String(obj.userData.stableId ?? "").startsWith("foliage-shrub-")));
  }).map(entry => ({ entry, obj: entry.obj }));
  // Both batchers require at least three placements; skip whole-world
  // matrix walks entirely on regions without relevant static plants.
  if (sources.length < 3) return { batches: [], flush() {}, dispose() {} };
  const instances = batchFoliageInstances(parent, sources, { cellSize });
  const seeded = batchSeededFoliage(parent, sources, { cellSize });
  for (const mesh of instances.batches) mesh.userData.smallGroundFoliageBatch = true;
  for (const mesh of seeded.batches) mesh.userData.smallGroundFoliageBatch = true;
  let disposed = false;
  return {
    batches: [...instances.batches, ...seeded.batches],
    flush() {
      if (disposed) return;
      instances.flush();
      seeded.flush();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      instances.dispose();
      seeded.dispose();
    },
  };
}
