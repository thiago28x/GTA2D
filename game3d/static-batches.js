import * as THREE from "three";
import { optimizeViceKeyStaticRendering } from "./vice-key-static-render.js";
import { uncachedNpcAtlas } from "./npc-atlas-cache.js";

// Distinct material objects are common in procedural buildings even when
// they reference the same immutable paint/texture. Only coalesce a conservative
// subset of ordinary opaque Lambert and solid Standard materials. The latter
// matters for garage door slats and frames that were otherwise unbatched.
export function equivalentStaticPaintKey(material) {
  const pbr = material?.isMeshStandardMaterial && !material.isMeshPhysicalMaterial;
  if ((!material?.isMeshLambertMaterial && !pbr) || !material.visible || material.transparent ||
      material.opacity !== 1 || !material.depthWrite || !material.depthTest ||
      !material.colorWrite || material.depthFunc !== THREE.LessEqualDepth ||
      material.blending !== THREE.NormalBlending || material.alphaTest ||
      material.alphaHash || material.alphaToCoverage || material.polygonOffset ||
      material.stencilWrite || material.vertexColors || material.premultipliedAlpha ||
      material.emissive.r || material.emissive.g || material.emissive.b ||
      material.emissiveMap || material.aoMap ||
      material.lightMap || material.normalMap || material.bumpMap || material.envMap ||
      material.displacementMap || material.alphaMap || material.clippingPlanes?.length ||
      Object.keys(material.userData).length ||
      (material.defines && Object.keys(material.defines).some(key => !(pbr && key === "STANDARD" && material.defines[key] === ""))) ||
      (pbr && (material.map || material.roughnessMap || material.metalnessMap)) ||
      material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile ||
      material.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey) return null;
  const { color, map } = material;
  return [pbr ? "standard" : "lambert", pbr && material.roughness, pbr && material.metalness,
    color.r, color.g, color.b, map?.id ?? "", material.side, material.shadowSide,
    material.flatShading, material.toneMapped, material.fog, material.precision,
    material.dithering, material.forceSinglePass].join("/");
}

// Bake static geometry into the local space of its visibility/LOD group.
// Copy attributes instead of modifying shared foliage and wire geometries.
function mergeMeshes(root, meshes, owned, vertexPaint) {
  let vertices = 0;
  let indices = 0;
  for (const { geometry: g } of meshes) {
    vertices += g.attributes.position.count;
    indices += g.index?.count ?? g.attributes.position.count;
  }

  const first = meshes[0];
  const mixed = vertexPaint && meshes.some(mesh => mesh.material !== first.material);
  const colors = mixed ? new Float32Array(vertices * 3) : null;
  const positions = new Float32Array(vertices * 3);
  const normals = new Float32Array(vertices * 3);
  const uvs = new Float32Array(vertices * 2);
  const index = vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
  const inverse = root.matrixWorld.clone().invert();
  const matrix = new THREE.Matrix4();
  const normalMatrix = new THREE.Matrix3();
  const v = new THREE.Vector3();
  let base = 0;
  let offset = 0;
  for (const mesh of meshes) {
    const g = mesh.geometry;
    const { position, normal, uv } = g.attributes;
    matrix.multiplyMatrices(inverse, mesh.matrixWorld);
    normalMatrix.getNormalMatrix(matrix);
    for (let i = 0; i < position.count; i++) {
      const out = (base + i) * 3;
      v.fromBufferAttribute(position, i).applyMatrix4(matrix);
      positions[out] = v.x; positions[out + 1] = v.y; positions[out + 2] = v.z;
      v.fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix);
      normals[out] = v.x; normals[out + 1] = v.y; normals[out + 2] = v.z;
      if (colors) {
        const c = mesh.material.color;
        colors[out] = c.r; colors[out + 1] = c.g; colors[out + 2] = c.b;
      }
      uvs[(base + i) * 2] = uv.getX(i);
      uvs[(base + i) * 2 + 1] = uv.getY(i);
    }
    const count = g.index?.count ?? position.count;
    for (let i = 0; i < count; i++) index[offset++] = base + (g.index ? g.index.getX(i) : i);
    base += position.count;
    mesh.removeFromParent();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  let material = first.material;
  if (colors) {
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    material = material.clone();
    material.color.setHex(0xffffff);
    material.vertexColors = true;
  }
  const merged = new THREE.Mesh(geo, material);
  merged.castShadow = first.castShadow;
  merged.receiveShadow = first.receiveShadow;
  merged.layers.mask = first.layers.mask;
  merged.renderOrder = first.renderOrder;
  merged.frustumCulled = first.frustumCulled;
  root.add(merged);
  if (owned) {
    owned.push(geo);
    if (colors) owned.push(material);
  }
}

function batchGroup(root, boundaries, spatial = false, owned = null, {
  editable = false, equivalentMaterials = false, styleKeys = new WeakMap(),
  spatialGeometryCenters = false, spatialCellMeters = 24,
} = {}) {
  const batches = new Map();
  const spatialCenter = new THREE.Vector3(), spatialSize = new THREE.Vector3();
  const lookup = (material) => {
    if (!styleKeys.has(material)) styleKeys.set(material, equivalentStaticPaintKey(material));
    return styleKeys.get(material);
  };
  function visit(obj) {
    // Terrain cells share the complete cap vertex/index buffers with
    // distinct draw ranges. Never bake those full attributes per cell.
    if (boundaries.has(obj) || obj.userData.terrainChunk || obj.userData.openableGarageDoor || !obj.visible || obj.renderOrder !== 0) return;
    if (!obj.isMesh) {
      for (const child of obj.children) visit(child);
      return;
    }
    // NightLighting assigns individual window materials after world creation.
    const { material, geometry } = obj;
    if ((obj.name === "WindowGlass" && !editable) || obj.children.length || obj.isInstancedMesh ||
        obj.isSkinnedMesh || obj.customDepthMaterial || obj.customDistanceMaterial || obj.morphTargetInfluences ||
        (!material?.isMeshLambertMaterial && !(equivalentMaterials && material?.isMeshStandardMaterial)) ||
        material.transparent || material.vertexColors ||
        !geometry.attributes.normal || !geometry.attributes.uv ||
        geometry.drawRange.start !== 0 || geometry.drawRange.count < (geometry.index?.count ?? geometry.attributes.position.count) ||
        obj.matrixWorld.determinant() <= 0) return;
    // Store plain paint as linear RGB per vertex. Textures, emissive parts
    // and nonstandard shading still batch strictly by material identity.
    const plain = material.isMeshLambertMaterial && !material.map && !material.emissive.getHex() && !material.emissiveMap &&
      !material.normalMap && !material.bumpMap && !material.envMap && !material.lightMap &&
      !material.aoMap && !material.alphaMap && !material.alphaTest && !material.polygonOffset &&
      !material.flatShading && material.depthWrite && material.depthTest && material.fog &&
      material.side === THREE.FrontSide && material.opacity === 1 && lookup(material) !== null &&
      material.shadowSide === null && material.toneMapped && !material.dithering && material.precision === null;
    const equivalent = !plain && equivalentMaterials ? lookup(material) : null;
    if (!material.isMeshLambertMaterial && equivalent === null) return;
    const materialKey = plain ? "paint" : equivalent === null ? "material:" + material.id : "equivalent:" + equivalent;
    let key = [materialKey, obj.layers.mask, obj.castShadow, obj.receiveShadow, obj.frustumCulled].join("/");
    // Keep long roads and ground decorations independently frustum-cullable.
    if (spatial) {
      const e = obj.matrixWorld.elements;
      let x = e[12], z = e[14], cellMeters = 24;
      const centered = spatialGeometryCenters &&
        material.opacity === 1 && material.depthWrite && material.depthTest && material.colorWrite &&
        material.blending === THREE.NormalBlending && material.depthFunc === THREE.LessEqualDepth &&
        !material.stencilWrite && !material.alphaHash && !material.alphaTest && !material.premultipliedAlpha &&
        material.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;
      if (centered) {
        cellMeters = spatialCellMeters;
        // Road strips and other procedural meshes can store already-world
        // coordinates in their vertex buffers, leaving their transform at
        // the origin. Their actual geometry center, not that origin, belongs
        // in the intended spatial batch.
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        const box = geometry.boundingBox;
        if (box && !box.isEmpty()) {
          box.getCenter(spatialCenter).applyMatrix4(obj.matrixWorld);
          box.getSize(spatialSize);
          const width = Math.abs(e[0])*spatialSize.x + Math.abs(e[4])*spatialSize.y + Math.abs(e[8])*spatialSize.z;
          const depth = Math.abs(e[2])*spatialSize.x + Math.abs(e[6])*spatialSize.y + Math.abs(e[10])*spatialSize.z;
          if ([spatialCenter.x,spatialCenter.z,width,depth].every(Number.isFinite)) {
            // A very long piece keeps its own bound rather than dragging
            // many small cell-local meshes into every frustum.
            if (width > spatialCellMeters*2 || depth > spatialCellMeters*2) return;
            x = spatialCenter.x;
            z = spatialCenter.z;
          }
        }
      }
      // Preserve the old origin/cell grouping for non-standard material
      // semantics whose painter/depth order may matter.
      key += "/" + (centered ? "center/" : "origin/") + Math.floor(x / cellMeters) + "/" + Math.floor(z / cellMeters);
    }
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(obj);
  }
  for (const child of root.children) visit(child);
  for (const [key, meshes] of batches) {
    if (meshes.length > 1) mergeMeshes(root, meshes, owned, key.startsWith("paint/"));
  }
}

// Editor batches stay inside one record, so movement, ray picking, and undo
// still operate on the same root. Ground pads are edited independently.
export function batchEditableModel(root) {
  root.updateWorldMatrix(true, true);
  const excluded = new Set();
  root.traverse(mesh => {
    // Foundation supports and loose props move independently after batching.
    if (mesh.userData.footing || mesh.userData.groundY !== undefined || mesh.userData.openableGarageDoor) excluded.add(mesh);
    if (mesh.userData.lawn) for (const prop of mesh.parent.children) excluded.add(prop);
    if (mesh !== root && (mesh.userData.groundPad || mesh.userData.picketFence || mesh.userData.editorId)) excluded.add(mesh);
  });
  const owned = [];
  batchGroup(root, excluded, false, owned, { editable: true });
  return owned;
}

// Run once after authored map edits in gameplay.
export function batchStaticCity(island, world, {
  optimizeViceKey = false, cityMaterialBatching = false,
  spatialGeometryCenters = true, spatialCellMeters = 48,
} = {}) {
  const owned = [];
  const styleKeys = new WeakMap();
  for (const { group, cullables } of [island, world]) {
    group.updateMatrixWorld(true);
    if (optimizeViceKey) optimizeViceKeyStaticRendering(group);
    const boundaries = new Set(group === island.group ? island.medianTrees : undefined);
    const eligible = new Set();
    if (group === island.group && island.isletGroup) boundaries.add(island.isletGroup);
    for (const { obj, lodNear, lodFar, buildingDetail, tier } of cullables) {
      if (tier === "building") eligible.add(obj);
      if (buildingDetail) {
        boundaries.add(buildingDetail);
        eligible.add(buildingDetail);
      }
      boundaries.add(obj);
      // Preserve individual trunk pivots inside multi-tree placements.
      if (obj.userData.treeCluster) for (const child of obj.children) boundaries.add(child);
      if (lodNear) boundaries.add(lodNear);
      if (lodFar) boundaries.add(lodFar);
      const trailerDetail = obj.children.find(child => child.userData.trailerCloseDetail);
      if (trailerDetail) boundaries.add(trailerDetail);
    }
    for (const root of boundaries) {
      if (root.parent && !root.userData.deletedByMap) {
        batchGroup(root, boundaries, false, owned, { equivalentMaterials: cityMaterialBatching && eligible.has(root), styleKeys });
      }
    }
    batchGroup(group, boundaries, true, owned, { styleKeys, spatialGeometryCenters, spatialCellMeters });
    // Both render passes otherwise recompose every static transform each frame.
    group.updateMatrixWorld(true);
    group.traverse(obj => {
      if (obj.userData.openableGarageDoor) return;
      let parent = obj.parent;
      while (parent) {
        if (parent.userData.openableGarageDoor) return;
        parent = parent.parent;
      }
      obj.matrixAutoUpdate = false;
      obj.matrixWorldAutoUpdate = false;
    });
  }
  return () => {
    for (const resource of owned) resource.dispose();
    owned.length = 0;
  };
}

// Street NPCs have a rigid hierarchy. Pack the tiny face/clothing textures
// and solid paints into one strip, then merge only within each animated joint.
// Run before equipping props, so the hand mounts stay independent.
export function batchNpcBody({ group, parts }, {atlasCache=null}={}) {
  const meshes = [];
  const tiles = new Map();
  let width = 0, height = 1;
  group.traverse(obj => {
    if (!obj.isMesh) return;
    meshes.push(obj);
    for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
      if (tiles.has(mat)) continue;
      const image = mat.map?.image;
      const w = image?.width ?? 1, h = image?.height ?? 1;
      tiles.set(mat, { x: width, w, h });
      width += w;
      height = Math.max(height, h);
    }
  });

  const lease=atlasCache?.acquire(tiles,width,height)??uncachedNpcAtlas(tiles,width,height);
  const map=lease.texture;
  const material = new THREE.MeshLambertMaterial({ map });

  try {
    function remap(uv, start, count, mat) {
      const { x, w, h } = tiles.get(mat);
      // Keep boundary samples inside their tile without shrinking pixel art.
      const inset = 0.001;
      for (let i = start; i < start + count; i++) {
        const u = inset + uv.getX(i) * (w - 2 * inset);
        const v = inset + (1 - uv.getY(i)) * (h - 2 * inset);
        uv.setXY(i, (x + u) / width, 1 - v / height);
      }
    }
    for (const mesh of meshes) {
      // Head and shirt boxes have six separate material groups. Expand their
      // indices so each face can have its own UV range.
      if (Array.isArray(mesh.material)) {
        const geo = mesh.geometry.toNonIndexed();
        for (const face of geo.groups) {
          remap(geo.attributes.uv, face.start, face.count, mesh.material[face.materialIndex]);
        }
        geo.clearGroups();
        mesh.geometry = geo;
      } else {
        const uv = mesh.geometry.attributes.uv;
        remap(uv, 0, uv.count, mesh.material);
      }
      mesh.material = material;
    }
    group.updateMatrixWorld(true);
    const joints = new Set(Object.values(parts).filter(part => part?.isObject3D));
    // Home routines can actually set this accessory down; keep its geometry
    // with the movable bag rather than baking it into the wrist.
    const handbag = group.getObjectByName("Handbag");
    if (handbag) joints.add(handbag);
    for (const joint of joints) batchGroup(joint, joints);
    // buildNpc owns the geometries, but its usual materials are shared.
    let released=false;
    return () => {
      if(released)return;
      released=true;
      material.dispose();
      lease.release();
    };
  } catch(error) {
    material.dispose();
    lease.release();
    throw error;
  }
}

// Only the rigid parts inside the sprung body can share its transform.
export function batchVehicleBody(model) {
  if (!model.bodyGroup) return;
  const boundaries = new Set();
  if (model.bodyGroup.userData?.retractableTailGear) boundaries.add(model.bodyGroup.userData.retractableTailGear);
  for (const wheel of model.wheels ?? []) {
    boundaries.add(wheel.pivot);
    boundaries.add(wheel.mesh);
  }
  for (const rotor of model.rotors ?? []) boundaries.add(rotor.group);
  const kickstand = model.kickstand || model.group?.userData?.kickstand;
  if (kickstand) boundaries.add(kickstand);
  const turret = model.turret || model.group?.userData?.turret;
  if (turret) boundaries.add(turret);
  const lb = model.policeLightbar || model.bodyGroup.userData?.policeLightbar;
  if (lb) {
    if (lb.blueMesh) boundaries.add(lb.blueMesh);
    if (lb.redMesh) boundaries.add(lb.redMesh);
  }
  model.group.updateMatrixWorld(true);
  batchGroup(model.bodyGroup, boundaries);
  // Turret meshes batch among themselves so they still rotate as one part.
  if (turret) batchGroup(turret, new Set());
}
