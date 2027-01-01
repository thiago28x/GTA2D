import * as THREE from "three";
import { FRUIT_READY_MS, FRUIT_PICKUP_RADIUS, FRUIT_PICKUP_LIMIT } from "../shared/fruit-drops.js";
import { COLLECTING_ITEMS } from "../shared/collecting-items.js";
import { TREE_CROP_SIZE } from "../shared/fruit-tree-config.js";
import { createPickupGlints, glintPulse } from "./pickup-glint.js";

const LIGHT_DROPS = new Set(["hibiscusFlower", "wildBerries", "pineNuts"]);
const MAX_DROPS = 90;
const MAX_LEAVES = 60;
const BURST_SIZE = 6;
// One lazy clip for every tree and hive. Playback only translates the
// cached local poses to each burst origin, with no random or physics work.
const LEAF_FPS = 40;
let clip;
function leafFrames() {
  if (clip) return clip;
  const pose = new THREE.Matrix4(), tumble = new THREE.Euler();
  const paths = [[-.4,.1,-.7,.3],[.2,.4,.45,.8],[.3,-.3,.8,-.4],
    [-.1,-.4,-.4,-.9],[.04,.2,-.2,.6],[-.27,-.1,.35,-.5]];
  clip = Array.from({length: LEAF_FPS*1.5}, (_, frame) => {
    const t = frame / LEAF_FPS;
    const data = new Float32Array(BURST_SIZE*16);
    paths.forEach(([x,z,vx,vz],i) => {
      pose.makeRotationFromEuler(tumble.set(t*8+i,0,t*5-i));
      pose.setPosition(x+t*vx, t*(.8-2*t), z+t*vz).toArray(data,i*16);
    });
    return data;
  });
  return clip;
}

const DROP_LIFETIME = 22;
const SHAKE_DURATION = 1.15;
const DROP_RADIUS = 0.15;
const IMPACT_DURATION = 0.2;
const DEFAULT_ANCHOR = { center: [0, 1.94, 0], radius: 0.95 };

// Local foliage coordinates keep fruit against the crown even on tilted,
// rotated, scaled, or actively shaking trees. Only changed rows are rewritten.
function cropPoints(root) {
  const points = root.userData.fruitPoints;
  if (points?.length === TREE_CROP_SIZE) return points.map(p => new THREE.Vector3(...p));
  const { center: [x, y, z], radius } = root.userData.fruitAnchor ?? DEFAULT_ANCHOR;
  return Array.from({ length: TREE_CROP_SIZE }, (_, i) => {
    const angle = i * Math.PI * 2 / TREE_CROP_SIZE + 0.16;
    return new THREE.Vector3(x + Math.cos(angle) * radius, y + (i % 2) * 0.14, z + Math.sin(angle) * radius);
  });
}

// One shared bloom for attached, falling and restored ground pickups.
function hibiscusShape() {
  const shape = new THREE.IcosahedronGeometry(1);
  const positions = [], colors = [], v = new THREE.Vector3();
  const vertices = shape.attributes.position, axis = new THREE.Vector3(0,1,0);
  for (let i=0; i<=5; i++) {
    const center = i===5, angle = i*Math.PI*.4;
    const color = new THREE.Color(center ? 0xffbc34 : 0xf24937);
    for (let j=0; j<vertices.count; j++) {
      v.fromBufferAttribute(vertices,j);
      if (center) { v.multiplyScalar(.043); v.y += .052; }
      else v.set(v.x*.083+.071,v.y*.047,v.z*.073).applyAxisAngle(axis,angle);
      positions.push(v.x,v.y,v.z);
      colors.push(color.r,color.g,color.b);
    }
  }
  shape.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  shape.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  shape.deleteAttribute("uv");
  shape.deleteAttribute("normal");
  shape.computeVertexNormals();
  return shape;
}

export function createFruitTreeEffects(scene, trees, {
  ground = () => 0,
  now = () => performance.now(),
  random = Math.random,
  dropLifetime = DROP_LIFETIME,
  onImpact,
} = {}) {
  const group = new THREE.Group();
  group.name = "Fruit tree effects";
  scene.add(group);

  const drops = [];
  const pickupGlints = createPickupGlints();
  const bursts = [];
  const rows = new Map();
  const shakes = new Map();
  const buckets = new Map();
  const refills = new Map();
  const dropShape = new THREE.DodecahedronGeometry(DROP_RADIUS, 0);
  const leafShape = new THREE.BoxGeometry(0.14, 0.025, 0.08);
  const leafMaterial = new THREE.MeshLambertMaterial({ color: 0x86bd42 });
  const leaves = new THREE.InstancedMesh(leafShape, leafMaterial, MAX_LEAVES);
  leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  leaves.visible = false;
  group.add(leaves);
  leaves.boundingSphere = new THREE.Sphere();
  const instanceMatrix = new THREE.Matrix4();
  const worldPoint = new THREE.Vector3();
  const stemMatrix = new THREE.Matrix4();
  let disposed = false;

  function writeCrop(row) {
    for (let i = 0; i < TREE_CROP_SIZE; i++) {
      const scale = i < row.remaining ? 1 : 0;
      worldPoint.copy(row.points[i]).applyMatrix4(row.root.matrixWorld);
      if (scale && row.blooms) instanceMatrix.multiplyMatrices(row.root.matrixWorld, row.blooms[i]);
      else instanceMatrix.makeScale(scale, scale, scale).setPosition(worldPoint);
      row.bucket.mesh.setMatrixAt(row.offset + i, instanceMatrix);
      if (!row.stems) continue;
      stemMatrix.multiplyMatrices(row.root.matrixWorld, row.stems[i]);
      if (!scale) stemMatrix.makeScale(0,0,0).setPosition(worldPoint);
      stems.setMatrixAt(row.stemOffset + i, stemMatrix);
    }
    row.bucket.mesh.instanceMatrix.needsUpdate = true;
    if (!row.stems) return;
    stems.instanceMatrix.addUpdateRange(row.stemOffset*16, TREE_CROP_SIZE*16);
    stems.instanceMatrix.needsUpdate = true;
  }

  const up = new THREE.Vector3(0,1,0);
  let stemCount = 0;
  for (const { id, fruit, root } of trees) {
    const item = COLLECTING_ITEMS[fruit];
    if (!item?.treeKind || !root) continue;
    root.updateWorldMatrix(true, false);
    if (!buckets.has(fruit)) {
      const bloom = fruit === "hibiscusFlower";
      buckets.set(fruit, { shape: bloom ? hibiscusShape() : dropShape,
        material: bloom ? new THREE.MeshLambertMaterial({vertexColors:true}) : new THREE.MeshLambertMaterial(fruit === "keyLime"
        ? { color: "#dcff37", emissive: "#5c6606", emissiveIntensity: .48 }
        : { color: item.color }), rows: [] });
    }
    const bucket = buckets.get(fruit);
    const row = { root, fruit, bucket, points: cropPoints(root), offset: bucket.rows.length * TREE_CROP_SIZE, remaining: TREE_CROP_SIZE };
    // Bake local stem transforms once. Explicit anchors mark the crown
    // underside, while palm and conifer anchors already sit below it.
    row.stemOffset = stemCount;
    if (fruit === "hibiscusFlower") {
      row.blooms = row.points.map(p => new THREE.Matrix4().makeRotationFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(p.x,.45,p.z).normalize())
      ).setPosition(p));
    }
    else row.stems = row.points.map(point => {
      const tip = point.clone();
      if (root.userData.fruitPoints) {
        tip.y += .25;
        point.y -= .25 / root.scale.y;
      } else {
        tip.y += .38;
        if (item.treeKind === "palm" && root.userData.fruitAnchor)
          tip.fromArray(root.userData.fruitAnchor.center).y += .27;
      }
      const axis = tip.clone().sub(point);
      const size = new THREE.Vector3(.038/root.scale.x, axis.length(), .038/root.scale.z);
      return new THREE.Matrix4().compose(tip.lerp(point,.5),
        new THREE.Quaternion().setFromUnitVectors(up,axis.normalize()),size);
    });
    if (row.stems) stemCount += TREE_CROP_SIZE;
    bucket.rows.push(row);
    rows.set(id, row);
  }

  const stems = stemCount ? new THREE.InstancedMesh(new THREE.BoxGeometry(),
    new THREE.MeshLambertMaterial({color:0x93632c}), stemCount) : null;
  if (stems) {
    stems.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(stems);
  }
  for (const bucket of buckets.values()) {
    const mesh = new THREE.InstancedMesh(bucket.shape, bucket.material, bucket.rows.length * TREE_CROP_SIZE);
    bucket.mesh = mesh;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (const row of bucket.rows) writeCrop(row);
    mesh.computeBoundingSphere();
    mesh.boundingSphere.radius += 1; // Small sway beyond static bounds.
    group.add(mesh);
  }

  if (stems) {
    stems.instanceMatrix.clearUpdateRanges();
    stems.computeBoundingSphere();
    stems.boundingSphere.radius += 1;
  }

  const shine = rows.size ? pickupGlints.createBatch(rows.size) : null;
  if (shine) group.add(shine);
  const nearby = [];
  let centerX = Infinity, centerZ = Infinity;
  const towardsCamera = new THREE.Vector3();
  const size = new THREE.Vector3();
  const billboard = new THREE.Matrix4();

  function updateShine(player, camera) {
    if (!shine) return;
    shine.visible = false;
    if (!player || !camera) return;
    // Keep a four-metre margin so movement rarely needs a new candidate list.
    if ((centerX-player.x)**2 + (centerZ-player.z)**2 >= 16) {
      centerX = player.x;
      centerZ = player.z;
      nearby.length = 0;
      for (const row of rows.values()) {
        const { x, z } = row.root.position;
        if ((x-centerX)**2 + (z-centerZ)**2 <= 24**2) nearby.push(row);
      }
    }
    const time = now();
    shine.count = 0;
    billboard.makeRotationFromQuaternion(camera.quaternion);
    towardsCamera.set(0, 0, 1).applyQuaternion(camera.quaternion);
    for (const row of nearby) {
      if (!row.remaining || !row.root.visible) continue;
      const { x, z } = row.root.position;
      const d2 = (x-player.x)**2 + (z-player.z)**2;
      if (d2 > 20**2) continue;
      const phase = (time + Math.abs(x*311 + z*197)) % 1900;
      if (phase >= 760) continue;
      // Pick the camera-facing fruit from the live crop matrices, including sway.
      let best = -Infinity;
      const matrices = row.bucket.mesh.instanceMatrix.array;
      for (let i = 0; i < row.remaining; i++) {
        const offset = (row.offset + i)*16 + 12;
        const depth = matrices[offset]*towardsCamera.x + matrices[offset+1]*towardsCamera.y +
          matrices[offset+2]*towardsCamera.z;
        if (depth > best) {
          best = depth;
          worldPoint.fromArray(matrices, offset);
        }
      }
      worldPoint.addScaledVector(towardsCamera, DROP_RADIUS + .02);
      worldPoint.y += .06;
      size.setScalar((3.8 + .08*Math.sqrt(d2)) * glintPulse(phase/760));
      instanceMatrix.copy(billboard).scale(size).setPosition(worldPoint);
      shine.setMatrixAt(shine.count++, instanceMatrix);
    }
    if (shine.count) {
      shine.visible = true;
      shine.instanceMatrix.clearUpdateRanges();
      shine.instanceMatrix.addUpdateRange(0, shine.count * 16);
      shine.instanceMatrix.needsUpdate = true;
    }
  }

  function setRemaining(row, remaining) {
    if (row.remaining === remaining) return;
    row.remaining = remaining;
    writeCrop(row);
  }

  function refillCrops(at) {
    for (const [id, readyAt] of refills) {
      if (at < readyAt) continue;
      setRemaining(rows.get(id), TREE_CROP_SIZE);
      refills.delete(id);
    }
  }

  function applyCrop(event, at = now()) {
    const row = rows.get(event.treeId);
    if (!row || !Number.isInteger(event.remaining)) return;
    const remaining = Math.max(0, Math.min(TREE_CROP_SIZE, event.remaining));
    setRemaining(row, remaining);
    // A finite server-provided interval is authoritative. Null is the
    // manually refilled preview; it has no timer.
    if (remaining < TREE_CROP_SIZE && Number.isFinite(event.refillMs)) {
      refills.set(event.treeId, at + Math.max(0, event.refillMs));
    } else {
      refills.delete(event.treeId);
    }
  }

  function beginShake(row) {
    const { root } = row;
    const current = shakes.get(root);
    if (current) {
      current.elapsed = 0;
      return;
    }
    row.enterMotion?.();
    const matrixFlags = [];
    root.traverse(node => {
      matrixFlags.push([node, node.matrixAutoUpdate, node.matrixWorldAutoUpdate]);
      node.matrixWorldAutoUpdate = true;
    });
    root.matrixAutoUpdate = true;
    shakes.set(root, { row, rotationX: root.rotation.x, rotationZ: root.rotation.z, matrixFlags, elapsed: 0 });
  }

  function restoreShake(shake) {
    const { root } = shake.row;
    root.rotation.x = shake.rotationX;
    root.rotation.z = shake.rotationZ;
    root.updateMatrix();
    root.updateMatrixWorld(true);
    for (const [node, local, world] of shake.matrixFlags) {
      node.matrixAutoUpdate = local;
      node.matrixWorldAutoUpdate = world;
    }
    if (shake.row.bucket) writeCrop(shake.row);
    shake.row.exitMotion?.();
  }

  function addPickup(drop, mesh = null, velocity = null) {
    if (drops.some(entry => entry.id === drop.id)) return;
    const item = COLLECTING_ITEMS[drop.itemId];
    if (!item?.treeKind || !drop.id || !Number.isFinite(drop.x) || !Number.isFinite(drop.z)) return;
    const bucket = buckets.get(drop.itemId);
    if (!bucket) return;
    const floor = ground(drop.x, drop.z) + (item.treeKind === "hibiscus" ? .047 : DROP_RADIUS);
    if (!mesh) {
      mesh = new THREE.Mesh(bucket.shape, bucket.material);
      mesh.castShadow = true;
      mesh.position.set(drop.x, floor, drop.z);
    }
    group.add(mesh);
    const at = now();
    const glint = pickupGlints.attach(mesh, DROP_RADIUS+.055);
    drops.push({ ...drop, mesh, glint, velocity: velocity ?? new THREE.Vector3(), age: 0, bounces: 0,
      landed: !velocity, squash: 0, readyAt: at + drop.readyInMs, expiresAt: at + drop.ttlMs,
      startX: mesh.position.x, startY: mesh.position.y, startZ: mesh.position.z,
      floor });
  }

  function removePickup(id) {
    const index = drops.findIndex(drop => drop.id === id);
    if (index < 0) return;
    drops[index].mesh.removeFromParent();
    drops.splice(index, 1);
  }

  function nearestPickup(player) {
    if (!group.visible) return null;
    const at = now();
    let nearest = null, distance = FRUIT_PICKUP_RADIUS;
    for (const drop of drops) {
      if (!drop.id || !drop.landed || at < drop.readyAt || at >= drop.expiresAt) continue;
      const d = Math.hypot(player.x - drop.x, player.z - drop.z);
      if (d <= distance) { distance = d; nearest = drop; }
    }
    if (nearest) {
      let count = 0;
      for (const drop of drops) {
        if (drop.itemId !== nearest.itemId || !drop.landed || at < drop.readyAt || at >= drop.expiresAt) continue;
        if ((player.x-drop.x)**2 + (player.z-drop.z)**2 <= FRUIT_PICKUP_RADIUS**2) count++;
        if (count === FRUIT_PICKUP_LIMIT) break;
      }
      nearest.pickupCount = count;
    }
    return nearest;
  }

  function spawnDrops(row, count, releasedDrops = null) {
    for (let i = 0; i < count; i++) {
      if (!releasedDrops && drops.length >= MAX_DROPS) drops.shift().mesh.removeFromParent();
      const mesh = new THREE.Mesh(row.bucket.shape, row.bucket.material);
      mesh.position.copy(row.points[row.remaining + i]).applyMatrix4(row.root.matrixWorld);
      mesh.castShadow = true;
      const angle = random() * Math.PI * 2;
      const velocity = new THREE.Vector3(Math.cos(angle) * (1.2 + random()), 0.65 + random(), Math.sin(angle) * (1.2 + random()));
      if (releasedDrops?.[i]) addPickup(releasedDrops[i], mesh, velocity);
      else drops.push({ itemId: row.fruit, mesh, velocity, age: 0, bounces: 0, landed: false, squash: 0 });
      if (!releasedDrops?.[i]) group.add(mesh);
    }
  }

  function shakeHost(root, item) {
    beginShake({ root });
    worldPoint.set(item.x, item.y + .8 * item.scale, item.z);
    scatterLeaves();
  }

  function scatterLeaves() {
    if (bursts.length >= MAX_LEAVES / BURST_SIZE) bursts.shift();
    bursts.push({ origin: worldPoint.clone(), age: 0 });
  }

  function trigger(event) {
    const row = rows.get(event.treeId);
    if (!row || row.fruit !== event.fruit || !Number.isInteger(event.remaining)) return;
    const at = now();
    refillCrops(at);
    const before = row.remaining;
    applyCrop(event, at);
    beginShake(row);
    // Never recreate fruit if a crop update was already applied.
    const released = Math.max(0, Math.min(before - row.remaining, event.count || 0));
    const count = Array.isArray(event.drops) ? Math.min(released,event.drops.length) : released;
    spawnDrops(row, count, event.drops);
    for (const drop of event.drops ?? []) addPickup(drop);
    if (!count) return;
    worldPoint.copy(row.points[0]).applyMatrix4(row.root.matrixWorld);
    scatterLeaves();
  }

  function clearMotion(keepPickups = false) {
    for (const shake of shakes.values()) restoreShake(shake);
    shakes.clear();
    leaves.visible = false;
    for (let i = drops.length - 1; i >= 0; i--) {
      const drop = drops[i];
      if (keepPickups && drop.id) {
        drop.mesh.position.set(drop.x, drop.floor, drop.z);
        drop.mesh.scale.setScalar(1);
        drop.squash = 0;
        drop.landed = true;
      } else { drop.mesh.removeFromParent(); drops.splice(i, 1); }
    }

    bursts.length = 0;
  }

  function sync(events = [], pickups = []) {
    clearMotion();
    refills.clear();
    for (const row of rows.values()) setRemaining(row, TREE_CROP_SIZE);
    const at = now();
    for (const event of events) applyCrop(event, at);
    for (const drop of pickups) addPickup(drop);
  }

  function animateShakes(dt) {
    for (const [root, shake] of shakes) {
      shake.elapsed += dt;
      if (shake.elapsed > SHAKE_DURATION) {
        restoreShake(shake);
        shakes.delete(root);
        continue;
      }
      const wave = Math.sin(shake.elapsed * 29) * Math.exp(-shake.elapsed * 5);
      root.rotation.x = shake.rotationX + wave * 0.055;
      root.rotation.z = shake.rotationZ + wave * 0.09;
      root.updateMatrixWorld(true);
      if (shake.row.bucket) writeCrop(shake.row);
    }
  }

  // End exactly on the room pickup point by the end of its ready delay.
  function animateRelease(drop, at, player) {
    const { mesh, velocity } = drop;
    const t = THREE.MathUtils.clamp(1 - (drop.readyAt - at) / FRUIT_READY_MS, 0, 1);
    const down = Math.min(1, t / .62);
    const hop = Math.max(0, (t - .62) / .38);
    const arc = 4 * hop * (1 - hop);
    const travel = down * .83 + hop * .17;
    const drift = .12 * (down * (1-hop) + arc * .45);
    mesh.position.set(
      THREE.MathUtils.lerp(drop.startX, drop.x, travel) + velocity.x * drift,
      THREE.MathUtils.lerp(drop.startY, drop.floor, down * down) +
        velocity.y * (.48 * down * (1-down) + .23 * arc),
      THREE.MathUtils.lerp(drop.startZ, drop.z, travel) + velocity.z * drift);
    const spin = drop.itemId === "hibiscusFlower" ? Math.sin(t*Math.PI) : t;
    mesh.rotation.set(spin * velocity.x * 3, 0, spin * velocity.z * 3);
    if (down === 1 && !drop.bounces) {
      onImpact?.(mesh.position, player, LIGHT_DROPS.has(drop.itemId));
      drop.bounces++;
      drop.squash = IMPACT_DURATION;
    }
    if (t === 1) {
      mesh.position.set(drop.x, drop.floor, drop.z);
      drop.landed = true;
    }
  }

  function animateDrops(dt, player) {
    const at = now();
    for (let i = drops.length - 1; i >= 0; i--) {
      const drop = drops[i];
      const { mesh, velocity } = drop;
      drop.age += dt;
      if (drop.id ? at >= drop.expiresAt : drop.age > dropLifetime) {
        mesh.removeFromParent();
        drops.splice(i, 1);
        continue;
      }
      if (!drop.landed && drop.id) {
        animateRelease(drop, at, player);
      } else if (!drop.landed) {
        velocity.y -= 9 * dt;
        mesh.position.addScaledVector(velocity, dt);
        mesh.rotation.x += dt * 4;
        mesh.rotation.z += dt * 3;
        const floor = ground(mesh.position.x, mesh.position.z) + DROP_RADIUS;
        if (mesh.position.y <= floor) {
          mesh.position.y = floor;
          drop.squash = IMPACT_DURATION;
          if (!drop.bounces) onImpact?.(mesh.position, player, LIGHT_DROPS.has(drop.itemId));
          drop.bounces++;
          velocity.y = Math.abs(velocity.y) * 0.38;
          velocity.x *= 0.57;
          velocity.z *= 0.57;
          if (drop.bounces >= 4 || velocity.y < 0.3) {
            drop.landed = true;
          }
        }
      }
      if (drop.squash > 0) {
        drop.squash = Math.max(0, drop.squash - dt);
        const squash = Math.sin(drop.squash / IMPACT_DURATION * Math.PI) * 0.3;
        mesh.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
      }
      if (drop.glint) {
        const show = player && drop.landed && at >= drop.readyAt;
        pickupGlints.update(drop.glint,drop.x,drop.z,at,show ? Math.hypot(player.x-drop.x,player.z-drop.z) : Infinity);
      }
    }
  }

  function animateLeaves(dt) {
    if (!bursts.length) return;
    const frames = leafFrames();
    const attribute = leaves.instanceMatrix;
    leaves.count = 0;
    leaves.boundingSphere.makeEmpty();
    for (let i = bursts.length - 1; i >= 0; i--) {
      const burst = bursts[i];
      burst.age += dt;
      const frame = frames[Math.floor(burst.age * LEAF_FPS)];
      if (!frame) {
        bursts.splice(i, 1);
        continue;
      }
      const { origin } = burst;
      leaves.boundingSphere.expandByPoint(origin);
      const start = leaves.count*16;
      attribute.array.set(frame, start);
      for (let j=start+12; j<start+frame.length; j+=16) {
        attribute.array[j] += origin.x;
        attribute.array[j+1] += origin.y;
        attribute.array[j+2] += origin.z;
      }
      leaves.count += BURST_SIZE;
    }
    leaves.visible = leaves.count > 0;
    if (leaves.visible) {
      leaves.boundingSphere.radius += 5;
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, leaves.count*16);
      attribute.needsUpdate = true;
    }
  }

  function update(delta, visible = true, player = null, camera = null) {
    if (disposed) return;
    group.visible = visible;
    if (!visible) {
      // No exterior motion should linger or consume time while indoors.
      if (shakes.size || bursts.length || drops.some(drop => !drop.landed)) clearMotion(true);
      for (const drop of [...drops]) if (drop.id && now() >= drop.expiresAt) removePickup(drop.id);
      return;
    }
    if (refills.size) refillCrops(now());
    updateShine(player, camera);
    if (!shakes.size && !drops.length && !bursts.length) return;
    const dt = Math.max(0, Math.min(0.05, delta));
    animateShakes(dt);
    animateDrops(dt, player);
    animateLeaves(dt);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearMotion();
    group.removeFromParent();
    for (const { material, mesh, shape } of buckets.values()) {
      if (shape !== dropShape) shape.dispose();
      mesh.dispose();
      material.dispose();
    }
    dropShape.dispose();
    if (stems) {
      stems.dispose();
      stems.geometry.dispose();
      stems.material.dispose();
    }
    shine?.dispose();
    pickupGlints.dispose();
    leaves.dispose();
    leafShape.dispose();
    leafMaterial.dispose();
    rows.clear();
    buckets.clear();
    refills.clear();
  }

  function shakeCrop(id) {
    const row = rows.get(id);
    if (row) beginShake(row);
  }

  return { hasFruit: id => rows.get(id)?.remaining > 0, shakeCrop, shakeTree: tree => beginShake(rows.get(tree.cropId) ?? tree), shakeHost, trigger, update, sync, applyCrop, addPickup, removePickup, nearestPickup, dispose };
}