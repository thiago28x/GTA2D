import { isOnLandOrBridge, getMainRoadZ } from "./island-math.js";

export const DEFAULT_VEHICLE_SPEC = {
  maxSpeed: 24,
  reverseMax: -9,
  accel: 22,
  brakeDecel: 32,
  drag: 7.5,
  turnRate: 2.6,
  radius: 1.44,
};

export const DEFAULT_SPAWN_POINTS = [-6, -16, 4, -26, 14, -36, 24, -46].map((x) => ({
  x,
  z: getMainRoadZ(x) + 2.2,
  heading: Math.PI * 0.5,
}));

/**
 * Returns true if a vehicle circle/box at (x, z) is on drivable land/bridge
 * and free of static AABB colliders.
 */
export function canMoveTo(x, z, colliders = [], radius = 1.44, boundsMargin = 1.5) {
  if (!isOnLandOrBridge(x, z, boundsMargin)) return false;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (Math.abs(x - c.x) < c.halfW + radius && Math.abs(z - c.z) < c.halfD + radius) {
      return false;
    }
  }
  return true;
}

/**
 * Advances planar arcade vehicle state by dt seconds.
 * Mutates state.x, state.z, state.heading, and state.speed in place.
 */
export function stepVehicle(state, input, dt, colliders = [], spec = DEFAULT_VEHICLE_SPEC) {
  const clampedDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
  if (clampedDt === 0) return { collided: false };

  const throttle = (input?.up ? 1 : 0) - (input?.down ? 1 : 0);
  const steer = (input?.left ? 1 : 0) - (input?.right ? 1 : 0);

  if (throttle > 0) {
    state.speed += spec.accel * clampedDt;
  } else if (throttle < 0) {
    state.speed -= (state.speed > 0 ? spec.brakeDecel : spec.accel * 0.7) * clampedDt;
  } else {
    const sign = Math.sign(state.speed);
    state.speed -= sign * Math.min(Math.abs(state.speed), spec.drag * clampedDt);
  }

  if (input?.brake) {
    const sign = Math.sign(state.speed);
    state.speed -= sign * Math.min(Math.abs(state.speed), spec.brakeDecel * 1.2 * clampedDt);
  }

  state.speed = Math.max(spec.reverseMax, Math.min(spec.maxSpeed, state.speed));

  if (Math.abs(state.speed) > 0.35) {
    const speedFactor = Math.min(1, Math.abs(state.speed) / 6.5);
    const dir = state.speed >= 0 ? 1 : -1;
    state.heading += steer * spec.turnRate * speedFactor * dir * clampedDt;
  }

  const vx = Math.sin(state.heading) * state.speed;
  const vz = Math.cos(state.heading) * state.speed;
  const nextX = state.x + vx * clampedDt;
  const nextZ = state.z + vz * clampedDt;
  const radius = spec.radius ?? 1.44;

  let collided = false;
  if (canMoveTo(nextX, nextZ, colliders, radius)) {
    state.x = nextX;
    state.z = nextZ;
  } else if (canMoveTo(nextX, state.z, colliders, radius)) {
    state.x = nextX;
    state.speed *= 0.65;
    collided = true;
  } else if (canMoveTo(state.x, nextZ, colliders, radius)) {
    state.z = nextZ;
    state.speed *= 0.65;
    collided = true;
  } else {
    state.speed *= -0.25;
    collided = true;
  }

  return { collided };
}
