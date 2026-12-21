import * as THREE from "three";
import { StaticColliderGrid } from "../shared/island-layout.js";

const CLEARANCE = 0.45;
const PREFERRED_DISTANCE = 2.5;
const EXTRA_TILT = THREE.MathUtils.degToRad(25);

// Capture structural parts before static batching. Separate boxes keep drive-through
// bays and spaces below awnings open, even on rotated or elevated lots.
function buildingGrid(world) {
  const parts = [];
  const size = new THREE.Vector3(), scale = new THREE.Vector3();
  const bounds = new THREE.Box3();
  function collect(node) {
    const data = node.userData;
    if (!node.visible || data.groundPad || data.footing || data.animated || data.ferrisRotor ||
        data.trailerCloseDetail || data.cityFineDetail || node.name === "CityFineDetail") return;
    if (node.isMesh && !node.isInstancedMesh && (node.layers.mask & 1)) {
      const geometry = node.geometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      const box = geometry.boundingBox;
      scale.setFromMatrixScale(node.matrixWorld);
      box.getSize(size).multiply(scale);
      // Two substantial dimensions catch thin walls, doors, roofs and signs,
      // without adding every slat, window frame or decorative stripe.
      const wide = Math.max(size.x, size.z);
      if (Math.min(scale.x, scale.y, scale.z) > 0 &&
          ((wide >= 0.8 && size.y >= 1.2) || (wide >= 1.2 && Math.min(size.x, size.z) >= 0.8))) {
        bounds.copy(box).applyMatrix4(node.matrixWorld);
        parts.push({
          x: (bounds.min.x + bounds.max.x) / 2, z: (bounds.min.z + bounds.max.z) / 2,
          halfW: (bounds.max.x - bounds.min.x) / 2, halfD: (bounds.max.z - bounds.min.z) / 2,
          inverse: node.matrixWorld.clone().invert(), box: box.clone(),
          padding: new THREE.Vector3().setScalar(CLEARANCE).divide(scale),
        });
      }
    }
    for (const child of node.children) collect(child);
  }
  for (const { tier, obj } of world.cullables) {
    if (tier !== "building" || obj.userData.deletedByMap) continue;
    obj.updateWorldMatrix(true, true);
    collect(obj);
  }
  return new StaticColliderGrid(parts, 10);
}

export class CameraCollision {
  constructor(world) {
    this.grid = buildingGrid(world);
    this.ray = new THREE.Ray();
    this.hit = new THREE.Vector3();
    this.box = new THREE.Box3();
    this.offset = new THREE.Vector3();
    this.level = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.fraction = 1;
    this.lift = 0;
  }

  // Cast a segment against inflated oriented boxes, a conservative sphere
  // sweep at corners. Keep the direction unnormalized so t=1 is the endpoint.
  cast(start, end, candidates, clearance = CLEARANCE) {
    const { ray, hit, box } = this;
    let fraction = 1;
    for (const part of candidates) {
      const { inverse, padding } = part;
      ray.origin.copy(start).applyMatrix4(inverse);
      ray.direction.copy(end).applyMatrix4(inverse).sub(ray.origin);
      box.copy(part.box);
      // Taper the padding near the anchor, so crossing the clearance boundary
      // never jumps from hitting the near face to hitting the far face.
      box.clampPoint(ray.origin, hit).sub(ray.origin).divide(padding);
      const gap = Math.max(Math.abs(hit.x), Math.abs(hit.y), Math.abs(hit.z));
      if (gap === 0) continue; // allow escape from a proxy containing the player
      const margin = Math.min(clearance / CLEARANCE, gap * 0.8);
      box.min.addScaledVector(padding, -margin);
      box.max.addScaledVector(padding, margin);
      if (ray.intersectBox(box, hit)) {
        const t = hit.sub(ray.origin).dot(ray.direction) / ray.direction.lengthSq();
        if (t < fraction) fraction = Math.max(0, t - 0.001);
      }
    }
    return fraction;
  }

  // Use the actual player anchor. The smoothed follow target can cut through
  // a corner during a fast turn. Never change the user's orbit or zoom.
  resolve(anchor, eye, look, dt) {
    const offset = this.offset.subVectors(eye, anchor);
    const span = Math.max(Math.abs(offset.x), Math.abs(offset.z));
    if (offset.lengthSq() < 1e-8) return;
    const nearby = this.grid.query(anchor.x + offset.x / 2, anchor.z + offset.z / 2, span / 2 + CLEARANCE * 2);
    const limit = this.cast(anchor, eye, nearby);
    // Obstructions take effect immediately. Only ease back out into clear space.
    const release = 1 - Math.exp(-dt / 0.45);
    this.fraction = Math.min(limit, THREE.MathUtils.lerp(this.fraction, limit, release));
    const lift = THREE.MathUtils.smoothstep(1 - limit, 0.15, 0.85);
    this.lift = THREE.MathUtils.lerp(this.lift, lift, lift > this.lift ? 1 - Math.exp(-dt / 0.08) : release);
    if (this.fraction > 0.9999 && this.lift < 0.0001) {
      this.reset();
      return;
    }

    const distance = offset.length() * this.fraction;
    const horizontal = Math.hypot(offset.x, offset.z);
    this.level.copy(eye);
    const tilt = Math.min(Math.PI / 2, Math.atan2(offset.y, horizontal) + EXTRA_TILT * this.lift);
    const reach = distance * Math.cos(tilt);
    offset.multiplyScalar(reach / Math.max(horizontal, 1e-6));
    // Fold upward when backed against a wall. A ceiling still wins over the
    // preferred distance, so check this new path before placing the camera.
    offset.y = Math.max(distance * Math.sin(tilt),
      Math.sqrt(Math.max(0, PREFERRED_DISTANCE ** 2 - reach ** 2)));
    eye.copy(anchor).add(offset);
    const safe = this.cast(anchor, eye, nearby);
    eye.copy(anchor).addScaledVector(offset, safe);
    // A low overhang can trap the lifted camera inside the character. Keep
    // the same heading and try a flatter arm underneath it with less padding.
    if (safe < 1 && eye.distanceToSquared(anchor) < 1.5 ** 2 && horizontal > 0.01) {
      const level = this.level;
      level.y = anchor.y + 0.2;
      const room = this.cast(anchor, level, nearby, 0.12);
      if (room * horizontal > eye.distanceTo(anchor)) {
        level.lerpVectors(anchor, level, Math.min(room, PREFERRED_DISTANCE / horizontal));
        eye.copy(level);
      }
      // If even the flat arm won't fit, look out from the doorway instead
      // of aiming the near plane straight through the player's head.
      if (eye.distanceToSquared(anchor) < 1) eye.copy(anchor);
      look.y = anchor.y;
      return;
    }
    const framing = this.fraction * safe;
    look.lerpVectors(anchor, look, framing * framing);
  }
}
