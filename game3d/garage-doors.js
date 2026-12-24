import * as THREE from "three";

const OPEN_DIST = 9.5;
const CLOSE_DIST = 11.5;
const MAX_LATERAL = 5.5;
const MIN_FORWARD = -1.2;
const ANIM_SPEED = 1.45;
const MIN_SCALE_Y = 0.08;

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

/**
 * Animates openable sectional garage doors on suburban & luxury homes
 * when a driven car pulls up in front of the garage bay.
 */
export function createGarageDoorController(worldGroup) {
  const doors = [];
  if (!worldGroup) return { doors, update() {} };

  worldGroup.updateMatrixWorld(true);
  const origin = new THREE.Vector3();
  const ahead = new THREE.Vector3();

  worldGroup.traverse((node) => {
    if (!node.userData?.openableGarageDoor) return;
    origin.set(0, 0, 0).applyMatrix4(node.matrixWorld);
    ahead.set(0, 0, 1).applyMatrix4(node.matrixWorld).sub(origin);
    const len = Math.hypot(ahead.x, ahead.z) || 1;
    doors.push({
      leaf: node,
      state: node.userData.openableGarageDoor,
      x: origin.x,
      z: origin.z,
      fx: ahead.x / len,
      fz: ahead.z / len,
      open: Number(node.userData.openableGarageDoor.open) || 0,
      targetOpen: false,
    });
  });

  function isCarInFront(door, car, limit) {
    const cx = car?.x ?? car?.group?.position?.x;
    const cz = car?.z ?? car?.group?.position?.z;
    if (!Number.isFinite(cx) || !Number.isFinite(cz)) return false;
    const dx = cx - door.x;
    const dz = cz - door.z;
    const distSq = dx * dx + dz * dz;
    if (distSq > limit * limit) return false;
    const forward = dx * door.fx + dz * door.fz;
    if (forward < MIN_FORWARD || forward > limit) return false;
    const lateral = Math.abs(dx * -door.fz + dz * door.fx);
    return lateral <= MAX_LATERAL;
  }

  function update(dt, vehicles = [], activeVehicle = null) {
    if (!doors.length) return;
    const step = Math.min(0.25, Math.max(0, dt || 0)) * ANIM_SPEED;

    // Collect currently driven cars (player's active vehicle + any occupied vehicle).
    const cars = [];
    if (activeVehicle) cars.push(activeVehicle);
    if (Array.isArray(vehicles)) {
      for (const v of vehicles) {
        if (!v || v === activeVehicle) continue;
        if (v.driverId != null) cars.push(v);
      }
    }

    for (const door of doors) {
      const limit = door.targetOpen ? CLOSE_DIST : OPEN_DIST;
      let shouldOpen = false;
      for (let i = 0; i < cars.length; i++) {
        if (isCarInFront(door, cars[i], limit)) {
          shouldOpen = true;
          break;
        }
      }
      door.targetOpen = shouldOpen;

      const target = shouldOpen ? 1 : 0;
      if (door.open === target) continue;
      if (door.open < target) door.open = Math.min(1, door.open + step);
      else door.open = Math.max(0, door.open - step);

      door.state.open = door.open;
      const eased = smoothstep(door.open);
      door.leaf.scale.y = 1 - eased * (1 - MIN_SCALE_Y);
      door.leaf.updateMatrix();
      door.leaf.updateMatrixWorld(true);
    }
  }

  return { doors, update };
}
