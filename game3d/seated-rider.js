import * as THREE from "three";

const _seatVec = new THREE.Vector3();

import { getSeatedVehicleConfig } from "../shared/rider-config.js";
export * from "../shared/rider-config.js";

/**
 * Returns the procedural pose name & options for a rider on an open vehicle.
 */
export function getSeatedRiderPose(vehicle, speed = 0, steer = 0, opts = {}) {
  const cfg = getSeatedVehicleConfig(vehicle, opts);
  if (!cfg) return null;
  const absSpeed = Math.abs(speed || 0);
  return {
    state: absSpeed > 0.8 ? cfg.poseActive : cfg.poseIdle,
    steer,
    speed: absSpeed,
    isIdle: absSpeed <= 0.8,
  };
}

/**
 * Computes the world-space seat position and orientation (matching vehicle
 * heading, pitch, roll, and suspension bounce) for a seated rider.
 */
export function computeSeatedRiderWorldTransform(vehicle, outPos = new THREE.Vector3(), opts = {}) {
  const cfg = getSeatedVehicleConfig(vehicle, opts);
  if (!cfg || !vehicle) return null;

  if (vehicle.bodyGroup && vehicle.group) {
    // localToWorld updates just this body's ancestor transforms. Wheels,
    // doors and other descendants need no repeated matrix walk for a seat.
    outPos.set(cfg.seatLocal.x, cfg.seatLocal.y, cfg.seatLocal.z);
    vehicle.bodyGroup.localToWorld(outPos);
  } else {
    _seatVec.set(cfg.seatLocal.x, cfg.seatLocal.y, cfg.seatLocal.z);
    const h = vehicle.heading || 0;
    const worldOffsetX = _seatVec.x * Math.sin(h) - _seatVec.z * Math.cos(h);
    const worldOffsetZ = _seatVec.x * Math.cos(h) + _seatVec.z * Math.sin(h);
    outPos.set(
      (vehicle.x || 0) + worldOffsetX,
      (vehicle.groundY || 0) + cfg.seatLocal.y,
      (vehicle.z || 0) + worldOffsetZ
    );
  }

  return {
    position: outPos,
    heading: vehicle.heading || 0,
    pitch: -(vehicle.suspension?.pitch || 0) + (vehicle.wavePitch || 0),
    roll: -(vehicle.suspension?.roll || 0) + (vehicle.waveRoll || 0),
    tagOffsetY: cfg.tagOffsetY,
  };
}

/**
 * Applies the vehicle's seat position and tilt (pitch/roll/heading) to a
 * Three.js group whose local +Z is forward.
 */
export function applySeatedRiderTransform(targetGroup, vehicle, opts = {}) {
  const tr = computeSeatedRiderWorldTransform(vehicle, _seatVec, opts);
  if (!tr || !targetGroup) return false;

  targetGroup.position.copy(tr.position);
  targetGroup.rotation.order = "YXZ";
  targetGroup.rotation.y = tr.heading;
  targetGroup.rotation.x = tr.pitch;
  targetGroup.rotation.z = tr.roll;
  return true;
}
