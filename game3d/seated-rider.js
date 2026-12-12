import * as THREE from "three";

const _seatVec = new THREE.Vector3();

/**
 * Seat offsets (in vehicle.bodyGroup local space: +X forward, +Y up, +Z right)
 * and procedural pose names for open-top watercraft where the rider is visible.
 */
export const SEATED_VEHICLE_CONFIGS = {
  jetSki: {
    seatLocal: { x: -0.20, y: 0.72, z: 0 },
    poseActive: "sit_jetski",
    poseIdle: "sit_jetski_idle",
    tagOffsetY: 1.55,
  },
  quadBike: {
    seatLocal: { x: -0.20, y: 0.91, z: 0 },
    poseActive: "sit_jetski",
    poseIdle: "sit_jetski_idle",
    tagOffsetY: 1.65,
  },
  speedboat: {
    seatLocal: { x: -0.08, y: 0.98, z: -0.32 },
    poseActive: "sit_speedboat",
    poseIdle: "sit_speedboat_idle",
    tagOffsetY: 1.65,
  },
};

const FALLBACK_SEATED_CONFIG = {
  seatLocal: { x: -0.10, y: 0.62, z: -0.28 },
  poseActive: "sit_speedboat",
  poseIdle: "sit_speedboat_idle",
  tagOffsetY: 1.65,
};

export function getSeatedVehicleConfig(vehicle, { allowFallback = false } = {}) {
  const carId = vehicle?.carId || vehicle?.spec?.id || null;
  if (carId && SEATED_VEHICLE_CONFIGS[carId]) {
    return SEATED_VEHICLE_CONFIGS[carId];
  }
  return allowFallback && vehicle ? FALLBACK_SEATED_CONFIG : null;
}

export function isSeatedOpenVehicle(vehicle) {
  return Boolean(getSeatedVehicleConfig(vehicle));
}

/**
 * Returns the procedural pose name & options for a rider on an open watercraft.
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
    vehicle.group.updateMatrixWorld(true);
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
    pitch: -(vehicle.suspension?.pitch || 0),
    roll: -(vehicle.suspension?.roll || 0),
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
