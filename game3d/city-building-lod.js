import * as THREE from "three";

// Only explicitly decorative, static geometry is allowed in this group.
const SMALL_PROPS = new Set(["acUnit", "antenna", "roofAntenna", "vent", "dish", "hvac"]);

function isTrim(node) {
  const prop = node.userData.buildingProp;
  return node.userData.cityFineDetail || (typeof prop === "string" && SMALL_PROPS.has(prop.split(":")[0]));
}

function safeDetail(node) {
  let safe = true;
  let meshes = 0;
  node.traverse(part => {
    const data = part.userData;
    if (part.layers.mask !== 1 || part.renderOrder !== 0 || data.groundPad || data.footing ||
        data.groundY !== undefined || data.animated || part.name === "WindowGlass") safe = false;
    if (part.isMesh) {
      meshes++;
      const mats = Array.isArray(part.material) ? part.material : [part.material];
      if (part.isInstancedMesh || part.isSkinnedMesh || part.morphTargetInfluences ||
          mats.some(mat => !mat?.visible || mat.transparent || mat.emissiveMap ||
            mat.emissive?.getHex() || mat.userData?.nightWindowGlow)) safe = false;
    }
  });
  return safe && meshes > 0;
}

function prepareBuilding(entry) {
  const { obj } = entry;
  if (entry.tier !== "building" || !obj.parent || obj.userData.deletedByMap) return;
  const trim = [];
  function find(node) {
    if (!node.visible || node.userData.trailerCloseDetail || node.userData.groundPad) return;
    if (isTrim(node) && safeDetail(node)) { trim.push(node); return; }
    for (const child of node.children) find(child);
  }
  for (const child of obj.children) find(child);

  if (trim.length === 0) return;
  const trimSet = new Set(trim);
  const bounds = new THREE.Box3();
  const partBounds = new THREE.Box3();
  const inverse = obj.matrixWorld.clone().invert();
  // Measure the actual transformed façade, not the lot or its lawn.
  function collectBounds(node) {
    if (!node.visible || trimSet.has(node) || node.userData.groundPad || node.userData.trailerCloseDetail) return;
    if (node.isMesh) {
      const geometry = node.geometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      bounds.union(partBounds.copy(geometry.boundingBox).applyMatrix4(node.matrixWorld));
    }
    for (const child of node.children) collectBounds(child);
  }
  collectBounds(obj);
  if (bounds.isEmpty()) return;

  const group = new THREE.Group();
  group.name = "CityFineDetail";
  obj.add(group);
  for (const node of trim) {
    // Bake only the relative transform. Keeping the full matrix preserves
    // nested rotations/scales without touching original geometry or materials.
    node.matrix.multiplyMatrices(inverse, node.matrixWorld);
    node.matrixAutoUpdate = false;
    node.matrixWorldNeedsUpdate = true;
    group.add(node);
  }
  entry.buildingDetail = group;
  entry.buildingBounds = { minX: bounds.min.x, maxX: bounds.max.x, minZ: bounds.min.z, maxZ: bounds.max.z };
}

// Run in gameplay after authored map transforms/foundations, not inside the
// asset builder or the editor. Colliders, roots, and IDs are left alone.
export function prepareCityBuildingLod(world, { trim = true, tinyShadows = true } = {}) {
  if (!trim && !tinyShadows) return;
  world.group.updateMatrixWorld(true);
  for (const entry of world.cullables) {
    prepareBuilding(entry);
    if (entry.buildingDetail) {
      entry.hideBuildingDetail = trim;
      entry.limitBuildingShadows = tinyShadows;
    }
  }
}
