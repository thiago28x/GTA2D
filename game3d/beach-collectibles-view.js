import * as THREE from "three";
import { COLLECTING_ITEMS } from "../shared/collecting-items.js";
import { COLLECTING_PICKUP_RADIUS } from "../shared/collecting-bag.js";

const DRAW_RADIUS = 12;

// One shared primitive set and palette, no per-crab textures or geometry.
export function createBeachCollectiblesView(scene, ground) {
  const group = new THREE.Group();
  group.name = "Beach collectibles";
  scene.add(group);
  const entries = new Map();
  const shell = new THREE.SphereGeometry(1, 8, 5);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const dark = new THREE.MeshLambertMaterial({ color: "#211719" });
  const materials = new Map();

  function palette(id) {
    if (!materials.has(id)) {
      const color = new THREE.Color(COLLECTING_ITEMS[id].color);
      materials.set(id, {
        main: new THREE.MeshLambertMaterial({ color }),
        legs: new THREE.MeshLambertMaterial({ color: color.clone().multiplyScalar(0.68) }),
      });
    }
    return materials.get(id);
  }

  function part(parent, geo, material, position, scale) {
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    parent.add(mesh);
    return mesh;
  }

  function makeCrab(id) {
    const crab = new THREE.Group();
    const { main, legs } = palette(id);
    const body = part(crab, shell, main, [0, 0.145, 0], [0.22, 0.10, 0.17]);
    body.castShadow = true;
    for (const side of [-1, 1]) {
      for (let n = 0; n < 3; n++) {
        const z = -0.09 + n * 0.095;
        const leg = part(crab, box, legs, [side * 0.23, 0.075, z], [0.18, 0.035, 0.04]);
        leg.rotation.z = -side * 0.32;
        leg.rotation.y = side * (n - 1) * 0.3;
        const foot = part(crab, box, legs, [side * 0.33, 0.032, z - 0.015], [0.09, 0.035, 0.04]);
        foot.rotation.z = -side * 0.48;
      }
      const arm = part(crab, box, legs, [side * 0.17, 0.13, 0.15], [0.06, 0.06, 0.18]);
      arm.rotation.y = side * 0.6;
      // Open two-prong claws keep the silhouette readable at game scale.
      part(crab, shell, main, [side * 0.24, 0.15, 0.24], [0.105, 0.067, 0.09]);
      const claw = part(crab, box, main, [side * 0.27, 0.15, 0.30], [0.052, 0.045, 0.09]);
      claw.rotation.y = side * 0.35;
      part(crab, box, main, [side * 0.20, 0.16, 0.30], [0.045, 0.044, 0.075]);
      part(crab, box, legs, [side * 0.07, 0.235, 0.095], [0.025, 0.09, 0.025]);
      part(crab, shell, dark, [side * 0.07, 0.28, 0.11], [0.033, 0.035, 0.033]);
    }
    return crab;
  }

  function remove(id) {
    const entry = entries.get(id);
    entry?.mesh.removeFromParent();
    entries.delete(id);
  }

  function sync(items = []) {
    const ids = new Set(items.map(item => item.id));
    for (const id of entries.keys()) if (!ids.has(id)) remove(id);
    for (const item of items) {
      if (entries.has(item.id) || COLLECTING_ITEMS[item.itemId]?.model !== "crab") continue;
      const mesh = makeCrab(item.itemId);
      mesh.position.set(item.x, ground(item.x, item.z), item.z);
      mesh.rotation.y = item.heading;
      mesh.visible = false;
      group.add(mesh);
      entries.set(item.id, { item, mesh });
    }
  }

  function nearestPickup(player) {
    let closest = null, distance = COLLECTING_PICKUP_RADIUS;
    if (!group.visible) return null;
    for (const { item } of entries.values()) {
      const d = Math.hypot(player.x - item.x, player.z - item.z);
      if (d <= distance) { closest = item; distance = d; }
    }
    return closest;
  }

  function update(player, visible) {
    group.visible = visible;
    if (!visible) return;
    for (const { item, mesh } of entries.values()) {
      mesh.visible = (player.x - item.x) ** 2 + (player.z - item.z) ** 2 <= DRAW_RADIUS ** 2;
    }
  }

  function dispose() {
    group.removeFromParent();
    entries.clear();
    shell.dispose();
    box.dispose();
    dark.dispose();
    for (const pair of materials.values()) { pair.main.dispose(); pair.legs.dispose(); }
    materials.clear();
  }

  return { sync, remove, nearestPickup, update, dispose };
}