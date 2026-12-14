import { isOnLandOrBridge } from "./island-math.js";
import { PLAYER_MODE } from "./protocol.js";

const deckCache = new WeakMap();

export const SWIM_WORLD_BOUNDS = {
  maxX: 280,
  maxZ: 220,
};

const patrolBounds = new WeakMap();
function movementBounds(map) {
  const terrain=map?.terrain;
  if(terrain && patrolBounds.has(terrain))return patrolBounds.get(terrain);
  const bounds={
    maxX:Math.max(SWIM_WORLD_BOUNDS.maxX,(terrain?.bridgeExtent ?? 175)+105),
    maxZ:Math.max(SWIM_WORLD_BOUNDS.maxZ,(terrain?.halfWidth ?? 52)+168),
  };
  // Authored boroughs can extend past old analytic half-width / bridge
  // presets. Keep a small water buffer around the real shoreline as well.
  if(terrain?.polygon?.length)for(const ring of [terrain.polygon,...(terrain.islets??[]).map(([outer])=>outer)]){
    for(const [x,z] of ring){
      bounds.maxX=Math.max(bounds.maxX,Math.abs(x)+34);
      bounds.maxZ=Math.max(bounds.maxZ,Math.abs(z)+34);
    }
  }
  if(terrain)patrolBounds.set(terrain,bounds);
  return bounds;
}

export const DEFAULT_PLAYER_SPEC = {
  walkSpeed: 5.6,
  runSpeed: 9.4,
  accel: 28,
  decel: 30,
  turnRate: 14,
  radius: 0.42,
  boundsMargin: 0.7,
  enterVehicleRadius: 3.3,
  exitOffset: 1.65,
};

function shortestAngleDiff(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

// Use the physics footprint on both peers, independent of the rendered model.
export function vehicleObstacle(v) {
  const r = v.spec?.radius;
  return {
    id: v.netId, x: v.x, z: v.z, heading: v.heading || 0,
    halfW: r ? r * 0.72 : v.halfW ?? 0.82,
    halfD: r ? r * 1.48 : v.halfD ?? 1.62,
  };
}

function overlapsOrientedBox(x, z, radius, box) {
  const dx = x - box.x;
  const dz = z - box.z;
  const heading = box.heading || 0;
  const sinH = Math.sin(heading);
  const cosH = Math.cos(heading);

  const localX = dx * cosH - dz * sinH;
  const localZ = dx * sinH + dz * cosH;

  const halfW = box.halfW ?? 0.82;
  const halfD = box.halfD ?? 1.62;
  const clampedX = Math.max(-halfW, Math.min(halfW, localX));
  const clampedZ = Math.max(-halfD, Math.min(halfD, localZ));

  const distX = localX - clampedX;
  const distZ = localZ - clampedZ;
  return distX * distX + distZ * distZ < radius * radius;
}

/**
 * Returns true if (x, z) is in swimmable water (outside land, bridges, and piers).
 */
export function isPlayerInWater(x, z, boundsMargin = DEFAULT_PLAYER_SPEC.boundsMargin, map = null) {
  if (isOnLandOrBridge(x, z, boundsMargin, map)) return false;
  // A clipped yard may run right to the coastline. Keep the player's
  // center grounded until it actually crosses the water boundary.
  if (boundsMargin > 0 && isOnLandOrBridge(x, z, 0, map)) return false;
  if (!map) return true;
  let decks = deckCache.get(map);
  if (!decks) {
    decks = (map.objects ?? []).flatMap(o => !o.deleted && o.pad?.mode === "original" ? o.pad.decks ?? [] : []);
    deckCache.set(map, decks);
  }
  return !decks.some(([cx,cz,w,d,yaw]) => {
    const dx = x-cx, dz = z-cz, c = Math.cos(yaw), s = Math.sin(yaw);
    return Math.abs(dx*c-dz*s) <= w && Math.abs(dx*s+dz*c) <= d;
  });
}

/**
 * Returns true if an on-foot/swimming player circle at (x, z) is within bounds
 * and clear of static AABB colliders and oriented vehicle obstacles.
 */
export function canPlayerMoveTo(
  x,
  z,
  colliders = [],
  vehicleObstacles = [],
  radius = DEFAULT_PLAYER_SPEC.radius,
  boundsMargin = DEFAULT_PLAYER_SPEC.boundsMargin,
  { allowWater = false, map = null, interior = false } = {}
) {
  if (interior) {
    // Pocket rooms are bounded by their own wall colliders.
  } else if (allowWater) {
    const {maxX,maxZ}=movementBounds(map);
    if (Math.abs(x) > maxX || Math.abs(z) > maxZ) {
      return false;
    }
  } else if (isPlayerInWater(x, z, boundsMargin, map)) {
    return false;
  }

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.body) {
      const sin = Math.sin(c.rotY), cos = Math.cos(c.rotY);
      const dx = x - c.x, dz = z - c.z;
      const ox = Math.max(0, Math.abs(dx*cos - dz*sin) - c.body.halfW);
      const oz = Math.max(0, Math.abs(dx*sin + dz*cos - c.body.offsetZ) - c.body.halfD);
      if (ox*ox + oz*oz < radius*radius || (!ox && !oz)) return false;
      continue;
    }
    if (Math.abs(x - c.x) < c.halfW + radius && Math.abs(z - c.z) < c.halfD + radius) {
      return false;
    }
  }

  for (let i = 0; i < vehicleObstacles.length; i++) {
    if (overlapsOrientedBox(x, z, radius, vehicleObstacles[i])) {
      return false;
    }
  }

  return true;
}

/**
 * Converts directional input (WASD / Arrow keys) into a normalized world-space
 * XZ move vector relative to the camera's horizontal azimuth angle.
 */
export function getCameraRelativeMoveDir(input, azimuth = Math.PI * 0.25) {
  const moveForward = (input?.up ? 1 : 0) - (input?.down ? 1 : 0);
  const moveRight = (input?.right ? 1 : 0) - (input?.left ? 1 : 0);
  if (moveForward === 0 && moveRight === 0) {
    return { x: 0, z: 0, moving: false };
  }

  const forwardX = -Math.sin(azimuth);
  const forwardZ = -Math.cos(azimuth);
  const rightX = Math.cos(azimuth);
  const rightZ = -Math.sin(azimuth);

  const rawX = forwardX * moveForward + rightX * moveRight;
  const rawZ = forwardZ * moveForward + rightZ * moveRight;
  const len = Math.hypot(rawX, rawZ);
  if (len < 1e-6) {
    return { x: 0, z: 0, moving: false };
  }
  return { x: rawX / len, z: rawZ / len, moving: true };
}

/**
 * Advances on-foot player physics and animation state by dt seconds.
 * Mutates state.x, state.z, state.vx, state.vz, state.heading, state.speed,
 * state.animState, and state.animPhase in place.
 */
export function stepPlayerOnFoot(
  state,
  input,
  dt,
  {
    azimuth = Math.PI * 0.25,
    colliders = [],
    vehicleObstacles = [],
    spec = DEFAULT_PLAYER_SPEC,
    allowWater = true,
    map = null,
    interior = false,
  } = {}
) {
  const clampedDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
  if (clampedDt === 0) return { collided: false, moving: false };

  const wasInWater = !interior && isPlayerInWater(state.x, state.z, spec.boundsMargin, map);
  const dir = getCameraRelativeMoveDir(input, azimuth);
  const sprinting = Boolean(input?.sprint) && dir.moving;
  const maxSpeed = wasInWater
    ? (spec.swimSpeed ?? spec.runSpeed)
    : (sprinting ? spec.runSpeed : spec.walkSpeed);

  const targetVx = dir.moving ? dir.x * maxSpeed : 0;
  const targetVz = dir.moving ? dir.z * maxSpeed : 0;
  const accelRate = dir.moving ? spec.accel : spec.decel;

  const startVx = state.vx;
  const startVz = state.vz;
  const dvx = targetVx - state.vx;
  const dvz = targetVz - state.vz;
  const dvLen = Math.hypot(dvx, dvz);
  const maxStep = accelRate * clampedDt;

  if (dvLen <= maxStep) {
    state.vx = targetVx;
    state.vz = targetVz;
  } else if (dvLen > 1e-6) {
    state.vx += (dvx / dvLen) * maxStep;
    state.vz += (dvz / dvLen) * maxStep;
  }

  // Integrate the acceleration ramp, including a possible mid-step stop.
  // Using final velocity for the whole frame made 20 Hz starts and stops
  // land at different positions than 60/144 Hz prediction.
  const rampTime = accelRate > 0 ? Math.min(clampedDt, dvLen / accelRate) : 0;
  const nextX = state.x + state.vx * clampedDt + (startVx - state.vx) * rampTime * 0.5;
  const nextZ = state.z + state.vz * clampedDt + (startVz - state.vz) * rampTime * 0.5;
  const moveOpts = { allowWater, map, interior };
  let collided = false;

  if (canPlayerMoveTo(nextX, nextZ, colliders, vehicleObstacles, spec.radius, spec.boundsMargin, moveOpts)) {
    state.x = nextX;
    state.z = nextZ;
  } else if (canPlayerMoveTo(nextX, state.z, colliders, vehicleObstacles, spec.radius, spec.boundsMargin, moveOpts)) {
    state.x = nextX;
    state.vz = 0;
    collided = true;
  } else if (canPlayerMoveTo(state.x, nextZ, colliders, vehicleObstacles, spec.radius, spec.boundsMargin, moveOpts)) {
    state.z = nextZ;
    state.vx = 0;
    collided = true;
  } else {
    state.vx = 0;
    state.vz = 0;
    collided = true;
  }

  state.speed = Math.hypot(state.vx, state.vz);

  if (dir.moving) {
    const targetHeading = Math.atan2(dir.x, dir.z);
    const turnAlpha = 1 - Math.exp(-spec.turnRate * clampedDt);
    state.heading += shortestAngleDiff(state.heading, targetHeading) * turnAlpha;
  }

  const nowInWater = !interior && allowWater && isPlayerInWater(state.x, state.z, spec.boundsMargin, map);
  state.mode = nowInWater ? PLAYER_MODE.SWIMMING : PLAYER_MODE.ON_FOOT;

  if (nowInWater) {
    if (state.speed > 0.25) {
      state.animState = "swim";
      const speedRatio = Math.max(0.45, Math.min(1.2, state.speed / maxSpeed));
      state.animPhase += clampedDt * 7.2 * speedRatio;
    } else {
      state.animState = "swim_idle";
      state.animPhase += clampedDt * 2.4;
    }
  } else if (state.speed > 0.25) {
    state.animState = sprinting ? "run" : "walk";
    const cadence = sprinting ? 7.6 : 6.4;
    const speedRatio = Math.max(0.45, Math.min(1.2, state.speed / maxSpeed));
    state.animPhase += clampedDt * cadence * speedRatio;
  } else {
    state.animState = "idle";
    state.animPhase += clampedDt * 1.4;
  }

  return { collided, moving: state.speed > 0.25 };
}

/**
 * Finds a clear, walkable spot next to a vehicle's doors (or bumpers as fallback)
 * for spawning on foot or exiting a car.
 */
export function findSafeVehicleExitPoint(
  vehicle,
  colliders = [],
  spec = DEFAULT_PLAYER_SPEC,
  extraVehicleObstacles = [],
  map = null,
  { preferWater = false } = {}
) {
  const heading = vehicle.heading || 0;
  const sinH = Math.sin(heading);
  const cosH = Math.cos(heading);
  const { halfW, halfD } = vehicleObstacle(vehicle);
  const sideOffset = Math.max(spec.exitOffset, halfW + spec.radius + 0.35);
  const endOffset = halfD + spec.radius + 0.5;

  const localCandidates = [
    { lx: sideOffset, lz: 0.0, faceOffset: Math.PI * 0.5 },
    { lx: -sideOffset, lz: 0.0, faceOffset: -Math.PI * 0.5 },
    { lx: sideOffset, lz: 0.75, faceOffset: Math.PI * 0.5 },
    { lx: sideOffset, lz: -0.75, faceOffset: Math.PI * 0.5 },
    { lx: -sideOffset, lz: 0.75, faceOffset: -Math.PI * 0.5 },
    { lx: -sideOffset, lz: -0.75, faceOffset: -Math.PI * 0.5 },
    { lx: 0, lz: -endOffset, faceOffset: Math.PI },
    { lx: 0, lz: endOffset, faceOffset: 0 },
    { lx: sideOffset + 0.75, lz: 0, faceOffset: Math.PI * 0.5 },
    { lx: -(sideOffset + 0.75), lz: 0, faceOffset: -Math.PI * 0.5 },
    { lx: sideOffset + 1.5, lz: 0, faceOffset: Math.PI * 0.5 },
    { lx: -(sideOffset + 1.5), lz: 0, faceOffset: -Math.PI * 0.5 },
  ];

  const vehicleObstacles = [
    {
      x: vehicle.x,
      z: vehicle.z,
      heading,
      halfW,
      halfD,
    },
  ];
  for (let i = 0; i < extraVehicleObstacles.length; i++) {
    const ov = extraVehicleObstacles[i];
    if (!ov || ov === vehicle) continue;
    vehicleObstacles.push(vehicleObstacle(ov));
  }

  const waterPasses = preferWater ? [true] : [false, true];
  for (const allowWater of waterPasses) {
    for (let i = 0; i < localCandidates.length; i++) {
      const c = localCandidates[i];
      // Local +X -> (cosH, -sinH), Local +Z -> (sinH, cosH)
      const wx = vehicle.x + c.lx * cosH + c.lz * sinH;
      const wz = vehicle.z - c.lx * sinH + c.lz * cosH;

      if (preferWater && !isPlayerInWater(wx, wz, spec.boundsMargin, map)) {
        continue;
      }

      if (
        canPlayerMoveTo(wx, wz, colliders, vehicleObstacles, spec.radius, spec.boundsMargin, {
          allowWater,
          map,
        })
      ) {
        return {
          x: wx,
          z: wz,
          heading: heading + c.faceOffset,
        };
      }
    }
  }

  // Fallback to driver-side offset even if crowded so the player is never stuck inside
  return {
    x: vehicle.x + sideOffset * cosH,
    z: vehicle.z - sideOffset * sinH,
    heading: heading + Math.PI * 0.5,
  };
}
