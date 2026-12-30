import * as THREE from "three";
import { landHeight } from "../shared/island-math.js";

// Local +Z faces the street. Each venue borrows the street lighting system's
// existing landmark slots, so nearby car paint and glass catch the same light.
const venues = {
  "house:clubMarea": {
    bounce: [[0, 4.48, 4.35, "#ff549c", 14, 8.5], [-3.4, 2, 2.92, "#ffb572", 4.5, 5]],
    patches: [[0, .115, 5.65, 4.2, 5.7, "#ff62ae"], [-3.4, .115, 3.45, 2.6, 3.5, "#ffb776"],
      [3.4, .115, 3.5, 2.6, 3.7, "#60defa"]],
    panes: [-3.4, 0, 3.4],
  },
  "house:midnightBar": {
    bounce: [[0, 2.92, 2.03, "#d476ff", 23, 8]],
    patches: [[0, .12, 3.22, 4, 6.35, "#cc68ff"], ...[-3.49, 3.49].map(x => [x, .12, 2.25, 3, 4.4, "#ff9768"])],
  },
};

export function venueReflections(map, group, glow, spots) {
  if (map?.regionId !== "vice-key-1") return [];
  const batches = [];
  for (const obj of map.objects ?? []) {
    const spec = venues[obj.assetType];
    if (!spec || obj.deleted) continue;
    const [x, lift, z] = obj.pos;
    const root = new THREE.Group();
    root.position.set(x, landHeight(x, z, map) + lift, z);
    root.rotation.y = obj.rotY ?? 0;
    root.scale.setScalar(obj.scale ?? 1);
    root.visible = false;
    root.updateMatrix();
    group.add(root);
    for (const [lx, ly, lz, color, intensity, range] of spec.bounce) {
      const p = new THREE.Vector3(lx, ly, lz).applyMatrix4(root.matrix);
      spots.push({ x: p.x, y: p.y, z: p.z, color, intensity, range, reflection: true });
    }
    batches.push({ root, spec, glow });
  }
  return batches;
}

// Use the lamp falloff for both the broad wash and broken bands of light.
// Build only on first approach at night, one transparent draw per facade.
function makeBatch({ root, spec, glow }) {
  const pieces = [];
  for (const [x, y, z, w, d, color] of spec.patches) {
    pieces.push([x, y, z, w, d, color, .47]);
    for (const [dx, dz, width] of [[0,-.23,.62],[-.08,-.12,.4],[.06,-.07,.55],
      [-.04,.05,.34],[.04,.13,.48],[-.03,.19,.24],[.03,.28,.3]]) {
      pieces.push([x + dx*w, y, z + dz*d, w*width, .14, color, .85]);
    }
  }
  for (const x of spec.panes ?? []) {
    for (const [y,z] of [[4.04,1.81],[1.54,1.76]]) {
      pieces.push([x-.23,y,z,.22,1.06,"#84eaff",.64,.42],
        [x-.39,y,z,.09,.78,"#b6efff",.42,.42]);
    }
  }
  const material = new THREE.MeshBasicMaterial({
    map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(), material, pieces.length);
  const pose = new THREE.Object3D();
  pieces.forEach(([x,y,z,w,h,color,gain,tilt], i) => {
    pose.position.set(x,y,z);
    pose.rotation.set(tilt ? 0 : -Math.PI/2, 0, tilt ? -tilt : 0);
    pose.scale.set(w,h,1);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
    mesh.setColorAt(i, new THREE.Color(color).multiplyScalar(gain));
  });
  mesh.layers.set(1);
  mesh.renderOrder = 19;
  root.add(mesh);
  return material;
}

export function updateReflections(batches, player, level) {
  for (const batch of batches) {
    const { root } = batch;
    const distance = player && level > 0 ? Math.hypot(player.x-root.position.x, player.z-root.position.z) : Infinity;
    root.visible = distance < 40;
    if (!root.visible) continue;
    batch.material ??= makeBatch(batch);
    batch.material.opacity = level * .43 * Math.min(1, (40-distance)/10);
  }
}
