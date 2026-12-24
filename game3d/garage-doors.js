import * as THREE from "three";

const OPEN_DIST = 9.5;
const CLOSE_DIST = 11.5;
const MAX_LATERAL = 5.5;
const MIN_FORWARD = -4.8; // stays open while pulled inside the garage bay
const FOOT_OPEN_DIST = 6.5;
const FOOT_CLOSE_DIST = 8.2;
const FOOT_MAX_LATERAL = 4.5;
const ANIM_SPEED = 1.45;
const MIN_SCALE_Y = 0.08;

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function findPlacementId(node) {
  let cur = node;
  while (cur) {
    if (cur.userData?.stableId) return cur.userData.stableId;
    if (cur.userData?.lotId) return cur.userData.lotId;
    cur = cur.parent;
  }
  return null;
}

/**
 * Animates openable sectional garage doors on suburban & luxury homes:
 * - Opens when a driven car pulls up in front of (or inside) the garage bay.
 * - Opens when the homeowner approaches on foot.
 */
export function createGarageDoorController(worldGroup) {
  const doors = [];
  let ownedPlacements = new Set();
  if (!worldGroup) return { doors, setOwnedPlacements() {}, update() {} };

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
      placementId: findPlacementId(node),
      x: origin.x,
      z: origin.z,
      fx: ahead.x / len,
      fz: ahead.z / len,
      open: Number(node.userData.openableGarageDoor.open) || 0,
      targetOpen: false,
    });
  });

  function setOwnedPlacements(ids) {
    ownedPlacements = new Set(ids || []);
  }

  function isActorInZone(door, actor, maxDist, maxLateral) {
    const cx = actor?.x ?? actor?.group?.position?.x;
    const cz = actor?.z ?? actor?.group?.position?.z;
    if (!Number.isFinite(cx) || !Number.isFinite(cz)) return false;
    const dx = cx - door.x;
    const dz = cz - door.z;
    const distSq = dx * dx + dz * dz;
    if (distSq > maxDist * maxDist) return false;
    const forward = dx * door.fx + dz * door.fz;
    if (forward < MIN_FORWARD || forward > maxDist) return false;
    const lateral = Math.abs(dx * -door.fz + dz * door.fx);
    return lateral <= maxLateral;
  }

  function update(dt, vehicles = [], activeVehicle = null, footPlayer = null) {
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
    const walker = footPlayer && !footPlayer.isInVehicle ? footPlayer : null;

    for (const door of doors) {
      const carLimit = door.targetOpen ? CLOSE_DIST : OPEN_DIST;
      let shouldOpen = false;
      for (let i = 0; i < cars.length; i++) {
        if (isActorInZone(door, cars[i], carLimit, MAX_LATERAL)) {
          shouldOpen = true;
          break;
        }
      }
      if (!shouldOpen && walker && door.placementId && ownedPlacements.has(door.placementId)) {
        const footLimit = door.targetOpen ? FOOT_CLOSE_DIST : FOOT_OPEN_DIST;
        if (isActorInZone(door, walker, footLimit, FOOT_MAX_LATERAL)) {
          shouldOpen = true;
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

  return { doors, setOwnedPlacements, update };
}
