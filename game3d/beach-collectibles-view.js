import * as THREE from "three";
import { COLLECTING_ITEMS } from "../shared/collecting-items.js";
import { COLLECTING_PICKUP_RADIUS } from "../shared/collecting-bag.js";

import { HIVE_FALL_MS } from "../shared/honey-finds.js";
import { FRUIT_PICKUP_RADIUS } from "../shared/fruit-drops.js";
import { BEACH_DRAW_RADIUS } from "../shared/beach-collectibles.js";
import { worldFindMotion } from "../shared/world-find-motion.js";
import { makeFrog, makeLizard } from "./wildlife-find-models.js";
import { createGroundFindModels } from "./ground-find-models.js";

const DRAW_RADIUS = BEACH_DRAW_RADIUS;

// One shared primitive set and palette, no per-crab textures or geometry.
export function createBeachCollectiblesView(scene, ground, bindHive, now = () => performance.now()) {
  const group = new THREE.Group();
  group.name = "Small world collectibles";
  scene.add(group);
  const entries = new Map();
  let clock = 0, clockAt = performance.now();
  function syncClock(time, receivedAt = performance.now()) {
    if (!Number.isFinite(time)) return;
    clock = time;
    clockAt = receivedAt;
  }
  const roomTime = () => clock + Math.min(350, Math.max(0, performance.now() - clockAt));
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
        accent: new THREE.MeshLambertMaterial({ color: COLLECTING_ITEMS[id].accent ?? color.clone().multiplyScalar(1.16) }),
        belly: new THREE.MeshLambertMaterial({ color: "#d6d39a" }),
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

  const groundModels=createGroundFindModels({part,shell,box,dark,palette});

  function makeCrab(id) {
    const crab = new THREE.Group();
    const { main, legs } = palette(id);
    const joints = [], claws = [];
    const body = part(crab, shell, main, [0, 0.145, 0], [0.22, 0.10, 0.17]);
    body.castShadow = true;
    for (const side of [-1, 1]) {
      for (let n = 0; n < 3; n++) {
        const z = -0.09 + n * 0.095;
        const joint = new THREE.Group();
        joint.position.set(side * .15, .105, z);
        crab.add(joint);
        const leg = part(joint, box, legs, [side * .08, -.03, 0], [.18, .035, .04]);
        leg.rotation.z = -side * .32;
        const foot = part(joint, box, legs, [side * .18, -.073, -.015], [.09, .035, .04]);
        foot.rotation.z = -side * .48;
        joints.push({ joint, side, n });
      }
      const armJoint = new THREE.Group();
      armJoint.position.set(side * .13, .13, .08);
      crab.add(armJoint);
      const arm = part(armJoint, box, legs, [side * .04, 0, .07], [.06, .06, .18]);
      arm.rotation.y = side * .6;
      // Open two-prong claws keep the silhouette readable at game scale.
      part(armJoint, shell, main, [side * .11, .02, .16], [.105, .067, .09]);
      const claw = part(armJoint, box, main, [side * .14, .02, .22], [.052, .045, .09]);
      const pincer = part(armJoint, box, main, [side * .07, .03, .22], [.045, .044, .075]);
      claws.push({ armJoint, claw, pincer, side });
      part(crab, box, legs, [side * 0.07, 0.235, 0.095], [0.025, 0.09, 0.025]);
      part(crab, shell, dark, [side * 0.07, 0.28, 0.11], [0.033, 0.035, 0.033]);
    }
    return { mesh: crab, joints, claws };
  }

  function animateCrab(entry, pose, time) {
    const { mesh, joints, claws } = entry;
    for (const { joint, side, n } of joints) {
      const swing = Math.sin(pose.phase + n * Math.PI + (side === 1 ? 0 : Math.PI));
      joint.rotation.y = side * ((n - 1) * .28 + swing * .31 * pose.gait);
      joint.rotation.z = side * Math.max(0, swing) * .27 * pose.gait;
    }
    // Even during the pause, little claws twitch/snappily pinch.
    for (const { armJoint, claw, pincer, side } of claws) {
      const idle = Math.sin(time * .004 + entry.item.phase * 3 + side);
      const pinch = Math.max(0, idle)**5;
      armJoint.rotation.x = -.12 * idle - .14 * pose.gait;
      armJoint.rotation.y = side * (.10 * idle + .13 * Math.sin(pose.phase) * pose.gait);
      claw.rotation.y = side * (.35 - .28 * pinch);
      pincer.rotation.y = -side * (.25 - .18 * pinch);
    }
    mesh.position.set(pose.x, ground(pose.x, pose.z) + .009 * pose.gait * (1 + Math.sin(pose.phase * 2)), pose.z);
    mesh.rotation.y = pose.heading;
  }

  function startFall(entry) {
    const {item,mesh} = entry;
    entry.detach();
    if (!group.visible || !mesh.visible) return;
    entry.fall = {start:now(), floor:ground(item.x,item.z)};
    entry.shake?.();
  }

  function dropHive(id) {
    const entry = entries.get(id);
    if (entry?.item.sourceKind !== "treeHive" || entry.item.fallen || !entry.item.available) return;
    entry.item.fallen = true;
    startFall(entry);
  }

  function setAvailable(entry, available) {
    const {item} = entry;
    const harvested = item.available !== false && available === false;
    item.available = available;
    if (item.sourceKind === "treeHive" && harvested) {
      if (!item.fallen) startFall(entry);
      else entry.fall = null;
    }
  }

  function remove(id, discardSource = false) {
    const entry = entries.get(id);
    if (!discardSource && entry?.item.sourceKind) {
      setAvailable(entry, false);
      return;
    }
    if (entry?.item.sourceKind === "treeHive") entry.item.available = false;
    entry?.mesh.removeFromParent();
    entries.delete(id);
  }

  function sync(items = [], time) {
    syncClock(time);
    // A running room and a browser may briefly have different catalog versions.
    // Ignore unsupported IDs without aborting the welcome packet or later finds.
    items = (Array.isArray(items) ? items : []).filter(item => {
      const def = item && Object.hasOwn(COLLECTING_ITEMS, item.itemId) && COLLECTING_ITEMS[item.itemId];
      return def?.model && !def.retired && !def.previewOnly;
    });
    const ids = new Set(items.map(item => item.id));
    for (const id of entries.keys()) if (!ids.has(id)) remove(id, true);
    for (const item of items) {
      const existing = entries.get(item.id);
      if (existing?.item.itemId === item.itemId) {
        if (item.sourceKind === "treeHive" && item.fallen && !existing.item.fallen) {
          existing.item.fallen = true;
          existing.detach();
        }
        setAvailable(existing, item.available);
        continue;
      }
      if (existing) remove(item.id, true);
      const model=COLLECTING_ITEMS[item.itemId]?.model;
      const primitives={part,shell,box,dark,palette};
      const rig=model==="crab"?makeCrab(item.itemId):
        model==="frog"?makeFrog(primitives,item.itemId):
        model==="lizard"?makeLizard(primitives,item.itemId):groundModels.create(item.itemId, item);
      if(!rig)continue;
      const entry = { item: item.sourceKind ? { ...item } : item, ...rig };
      if (item.sourceKind === "treeHive") {
        entry.shake = bindHive?.(entry.item);
        if (item.fallen) entry.detach();
      }
      entry.mesh.visible = false;
      group.add(entry.mesh);
      entries.set(item.id, entry);
    }
  }

  function nearestPickup(player) {
    let closest = null, distance = Infinity;
    if (!group.visible) return null;
    const time = roomTime();
    for (const { item, fall } of entries.values()) {
      const reach = item.fallen ? FRUIT_PICKUP_RADIUS : COLLECTING_PICKUP_RADIUS;
      if (fall || COLLECTING_ITEMS[item.itemId]?.observationOnly || item.available === false ||
          (player.x - item.x)**2 + (player.z - item.z)**2 > (reach + 2.4)**2) continue;
      const pose = worldFindMotion(item, time);
      const d = Math.hypot(player.x - pose.x, player.z - pose.z);
      if (d <= reach && d <= distance) { closest = { ...item, x: pose.x, z: pose.z }; distance = d; }
    }
    return closest;
  }

  function update(player, visible) {
    group.visible = visible;
    if (!visible) return;
    const time = roomTime();
    for (const entry of entries.values()) {
      const { item, mesh } = entry;
      if (item.fallen && entry.land && (!entry.fall || now()-entry.fall.start >= HIVE_FALL_MS*.62)) {
        entry.land();
        entry.land = null;
      }
      if (entry.fall) {
        const {start,floor} = entry.fall;
        const t = (now()-start)/HIVE_FALL_MS;
        if (t < 1 && (player.x-item.x)**2+(player.z-item.z)**2 <= DRAW_RADIUS**2) {
          entry.animate(item,time,ground,0,false);
          const down = Math.min(1,t/.62), bounce = Math.max(0,(t-.62)/.38);
          mesh.position.y = item.y + (floor-item.y)*down*down + .75*bounce*(1-bounce);
          mesh.rotation.z = .32*Math.sin(t*9)*(1-t);
          mesh.scale.setScalar(item.scale * (item.fallen ? 1 : 1-THREE.MathUtils.smoothstep(t,.78,1)));
          continue;
        }
        entry.fall = null;
        mesh.rotation.z = 0;
      }
      if (item.sourceKind === "treeHive" && item.available === false) {
        mesh.visible = false;
        continue;
      }
      if ((player.x - item.x)**2 + (player.z - item.z)**2 > (DRAW_RADIUS + 2.4)**2) {
        mesh.visible = false;
        continue;
      }
      const pose = worldFindMotion(item, time);
      const distance = Math.hypot(player.x - pose.x, player.z - pose.z);
      mesh.visible = distance <= DRAW_RADIUS;
      if (!mesh.visible) continue;
      if (entry.animate) entry.animate(pose,time,ground,distance,item.available !== false); else animateCrab(entry, pose, time);
      if (item.fallen) mesh.position.y = entry.floor ??= ground(item.x,item.z);
      // At the last metre of the draw radius taper the silhouette instead
      // of snapping a full-sized crab onto the sand.
      const modelScale = item.sourceKind === "treeHive" ? item.scale : 1;
      mesh.scale.setScalar(modelScale * THREE.MathUtils.smoothstep(DRAW_RADIUS - distance, 0, 1));
    }
  }

  function dispose() {
    group.removeFromParent();
    entries.clear();
    shell.dispose();
    box.dispose();
    dark.dispose();
    groundModels.dispose();
    for (const pair of materials.values()) for (const material of Object.values(pair)) material.dispose();
    materials.clear();
  }

  return { sync, syncClock, dropHive, remove, nearestPickup, update, dispose };
}