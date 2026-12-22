import { isOnLandOrBridge } from "./island-math.js";
import { limitOffshoreMove } from "./offshore-limit.js";
import { getYacht } from "./yachts.js";

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Specialized handling profiles for watercraft.
 * Jet skis and speedboats feel noticeably quicker and more responsive than sailboats.
 */
export const WATERCRAFT_HANDLING = {
  jetSki: {
    accelMult: 1.25,
    turnMult: 1.3,
    waterDrag: 6.2,
    minTurnSpeed: 0.15,
    carveBoost: 1.22,
  },
  speedboat: {
    accelMult: 1.05,
    turnMult: 1.0,
    waterDrag: 4.5,
    minTurnSpeed: 0.25,
    carveBoost: 1.15,
  },
  slipHappens: { accelMult: .87, turnMult: .83, waterDrag: 3.2, minTurnSpeed: .20, carveBoost: 1.08 },
  pierPressure: { accelMult: .72, turnMult: .68, waterDrag: 2.5, minTurnSpeed: .18, carveBoost: 1.02 },
  sailboat: {
    accelMult: 0.65,
    turnMult: 0.72,
    waterDrag: 1.6,
    minTurnSpeed: 0.35,
    carveBoost: 1.0,
  },
};

export function getWatercraftHandling(spec) {
  const id = spec?.id === "wakeComplaint" ? "jetSki" : spec?.id;
  return WATERCRAFT_HANDLING[id] || WATERCRAFT_HANDLING.speedboat;
}

// Hull bands from the broad stern toward the fine bow.
const YACHT_HULL_BANDS = [[-.43,.37],[-.27,.45],[0,.47],[.25,.43],[.43,.22],[.49,.04]];
function hullTouchesLand(x, z, heading, yacht, radius, map) {
  if (!yacht) return isOnLandOrBridge(x, z, radius * .85, map);
  const fx = Math.sin(heading), fz = Math.cos(heading);
  for (const [offset, halfWidth] of YACHT_HULL_BANDS) {
    const along = yacht.length * offset;
    if (isOnLandOrBridge(x + fx * along, z + fz * along, yacht.width * halfWidth, map)) return true;
  }
  return false;
}

/**
 * Steps a watercraft (jetSki, speedboat, sailboat) in water.
 * Keeps the vessel off land/bridges and applies water-specific drag & carving.
 */
export function stepWaterVehicle(state, input, dt, spec = {}, map = null) {
  const clampedDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
  if (clampedDt === 0) {
    return { collided: false, impactSpeed: 0, normalX: 0, normalZ: 0, glancing: false };
  }

  const speedMult = state.damage?.exploded
    ? 0
    : Number.isFinite(state.speedMultiplier)
      ? Math.max(0, state.speedMultiplier)
      : 1;

  if (speedMult <= 0) {
    state.speed = 0;
    state.bumpVx = (state.bumpVx || 0) * Math.exp(-6 * clampedDt);
    state.bumpVz = (state.bumpVz || 0) * Math.exp(-6 * clampedDt);
    return { collided: false, impactSpeed: 0, normalX: 0, normalZ: 0, glancing: false };
  }

  const handling = getWatercraftHandling(spec);
  const throttle = (input?.up ? 1 : 0) - (input?.down ? 1 : 0);
  const steer = (input?.left ? 1 : 0) - (input?.right ? 1 : 0);

  const effectiveMaxSpeed = (spec.maxSpeed ?? 24) * speedMult;
  const effectiveReverse = (spec.reverseMax ?? -8) * Math.max(0.4, speedMult);
  const accel = (spec.accel ?? 18) * handling.accelMult * (0.65 + 0.35 * speedMult);
  const brakeDecel = spec.brakeDecel ?? 26;
  const turnRate = (spec.turnRate ?? 2.0) * handling.turnMult;

  if (throttle > 0) {
    state.speed += accel * clampedDt;
  } else if (throttle < 0) {
    state.speed -= (state.speed > 0 ? brakeDecel * 0.75 : accel * 0.6) * clampedDt;
  } else {
    const sign = Math.sign(state.speed);
    state.speed -= sign * Math.min(Math.abs(state.speed), handling.waterDrag * clampedDt);
  }

  if (input?.brake) {
    const sign = Math.sign(state.speed);
    state.speed -= sign * Math.min(Math.abs(state.speed), brakeDecel * clampedDt);
  }

  state.speed = clamp(state.speed, effectiveReverse, effectiveMaxSpeed);

  const prevHeading = state.heading;
  if (Math.abs(state.speed) > handling.minTurnSpeed) {
    const speedFactor = Math.min(1, Math.abs(state.speed) / 4.2);
    const carve = input?.brake && Math.abs(state.speed) > 6 ? handling.carveBoost : 1.0;
    const dir = state.speed >= 0 ? 1 : -1;
    state.heading += steer * turnRate * speedFactor * carve * dir * clampedDt;
  }

  let bumpVx = (state.bumpVx || 0) * Math.exp(-6.0 * clampedDt);
  let bumpVz = (state.bumpVz || 0) * Math.exp(-6.0 * clampedDt);
  if (Math.abs(bumpVx) < 0.05) bumpVx = 0;
  if (Math.abs(bumpVz) < 0.05) bumpVz = 0;

  const fwdX = Math.sin(state.heading);
  const fwdZ = Math.cos(state.heading);
  const vx = fwdX * state.speed + bumpVx;
  const vz = fwdZ * state.speed + bumpVz;

  const prevX = state.x;
  const prevZ = state.z;
  let nextX = prevX + vx * clampedDt;
  let nextZ = prevZ + vz * clampedDt;
  const offshore = limitOffshoreMove(map, prevX, prevZ, nextX, nextZ);
  if (offshore) {
    nextX = offshore.x;
    nextZ = offshore.z;
    state.heading = offshore.heading;
    state.speed = Math.abs(state.speed);
    bumpVx = 0;
    bumpVz = 0;
  }
  const radius = spec.radius ?? 1.4;

  let collided = false;
  let impactSpeed = 0;
  let hitNx = 0;
  let hitNz = 0;

  // On these long hulls, test several bands from stern to bow instead of one center disc.
  const yacht = getYacht(spec.id);
  if (!hullTouchesLand(prevX, prevZ, prevHeading, yacht, radius, map) &&
      hullTouchesLand(nextX, nextZ, state.heading, yacht, radius, map)) {
    if (yacht) state.heading = prevHeading;
    collided = true;
    const dx = prevX - nextX;
    const dz = prevZ - nextZ;
    const len = Math.hypot(dx, dz) || 1;
    hitNx = dx / len;
    hitNz = dz / len;
    impactSpeed = Math.abs(state.speed);
    nextX = prevX;
    nextZ = prevZ;
    bumpVx = hitNx * clamp(1.8 + impactSpeed * 0.25, 1.5, 5.0);
    bumpVz = hitNz * clamp(1.8 + impactSpeed * 0.25, 1.5, 5.0);
    state.speed *= 0.35;
  }

  state.x = nextX;
  state.z = nextZ;
  state.bumpVx = clamp(bumpVx, -16, 16);
  state.bumpVz = clamp(bumpVz, -16, 16);

  return {
    collided,
    impactSpeed,
    normalX: hitNx,
    normalZ: hitNz,
    glancing: false,
  };
}
