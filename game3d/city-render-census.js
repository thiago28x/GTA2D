import * as THREE from "three";
import { WORLD_SIGN_LAYER } from "../buildings3d/world-sign.js";

const frustumFor = camera => new THREE.Frustum().setFromProjectionMatrix(
  new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
);
const drawGroups = mesh => Array.isArray(mesh.material)
  ? mesh.geometry.groups.filter(group => group.count && mesh.material[group.materialIndex]?.visible).length
  : Number(Boolean(mesh.material?.visible));

// A static submission census, not a timing sample. The GPU timer profiler
// and driving benchmark are separate and must not run concurrently.
export function cityRenderCensus(view, entries) {
  const { camera, target } = view;
  const current = frustumFor(camera);
  const shadowCamera = view.sunLight?.shadow.camera;
  const shadow = shadowCamera ? frustumFor(shadowCamera) : null;
  let normal = null;
  if (view.postUniforms.uNormalEdges.value) {
    normal = frustumFor(camera.isPerspectiveCamera ? view.normalCamera : camera);
  }
  const counts = new Map();
  const occupancy = { buildingRoots: 0, visibleRoots: 0, fineDetailRoots: 0, visibleFineDetail: 0 };
  for (const entry of entries) {
    if (entry.tier !== "building" || !entry.obj.parent || entry.obj.userData.deletedByMap) continue;
    occupancy.buildingRoots++;
    if (entry.buildingDetail) occupancy.fineDetailRoots++;
    if (!entry.obj.visible) continue;
    occupancy.visibleRoots++;
    if (entry.buildingDetail?.visible) occupancy.visibleFineDetail++;
    const d = Math.hypot(entry.x - target.x, entry.z - target.z);
    const distance = d <= 38 ? "0–38 m" : d <= 80 ? "38–80 m" : "80+ m";
    const archetype = entry.obj.userData.buildingArchetype || "authored special";
    const key = archetype + "/" + distance;
    let row = counts.get(key);
    if (!row) counts.set(key, row = { archetype, distance, buildings: 0, color: 0, normals: 0, shadow: 0, signs: 0 });
    let onscreen = false;
    entry.obj.traverseVisible(mesh => {
      if (!mesh.isMesh) return;
      const draws = drawGroups(mesh);
      const isSign = mesh.layers.isEnabled(WORLD_SIGN_LAYER);
      if (!mesh.frustumCulled || current.intersectsObject(mesh)) {
        if (isSign) row.signs += draws;
        else if (camera.layers.test(mesh.layers)) row.color += draws;
        onscreen ||= draws > 0;
      }
      if (!isSign && mesh.layers.isEnabled(0) && normal &&
          (!mesh.frustumCulled || normal.intersectsObject(mesh))) row.normals += draws;
      if (!isSign && shadow && view.renderer.shadowMap.enabled && mesh.castShadow &&
          (!mesh.frustumCulled || shadow.intersectsObject(mesh))) row.shadow += draws;
    });
    row.buildings += Number(onscreen);
  }
  const total = row => row.color + row.normals + row.shadow + row.signs;
  return {
    ...occupancy,
    rows: [...counts.values()].filter(row => total(row)).sort((a, b) => total(b) - total(a)),
  };
}
