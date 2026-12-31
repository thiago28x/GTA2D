import { isOnLandOrBridge } from "./island-math.js";
import { limitOffshoreMove } from "./offshore-limit.js";

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function circleOverlapsAabb(cx, cz, radius, box) {
  const minX = box.x - box.halfW;
  const maxX = box.x + box.halfW;
  const minZ = box.z - box.halfD;
  const maxZ = box.z + box.halfD;
  const closestX = clamp(cx, minX, maxX);
  const closestZ = clamp(cz, minZ, maxZ);
  const dx = cx - closestX;
  const dz = cz - closestZ;
  const distSq = dx * dx + dz * dz;
  if (distSq >= radius * radius) return null;
  const dist = Math.sqrt(distSq);
  if (dist > 1e-6) {
    return { nx: dx / dist, nz: dz / dist };
  }
  return { nx: 0, nz: -1 };
}

export const SEAPLANE_CRUISE_ALTITUDE = 10.5;
export const SEAPLANE_TAKEOFF_SPEED = 20;
export const SEAPLANE_LANDING_SPEED = 15;
export const SEAPLANE_CRUISE_HOLD_SPEED = 28;
export const SEAPLANE_CLIMB_RATE = 5.5;
export const SEAPLANE_DESCENT_RATE = 4.5;
/** Sink rate while actively braking (S/Down or Space) in the landing phase. */
export const SEAPLANE_BRAKING_DESCENT_RATE = 8;
export const SEAPLANE_WATER_DRAG = 3.2;
export const SEAPLANE_LAND_CRASH_SPEED = 8.0;
export const SEAPLANE_RESPAWN_DELAY = 20.0;

/**
 * Returns true if the vehicle spec can float/operate on water without sinking.
 */
export function isWaterCapableVehicle(spec) {
  return spec?.category === "watercraft" || spec?.id === "seaplane"
    || spec?.flight === "water" || spec?.flight === "amphibian";
}

/** True for fixed-wing planes (not the helicopter). */
export function isPlaneVehicle(spec) {
  return spec?.category === "aircraft" && spec?.id !== "helicopter";
}

function checkBuildingCollision(x, z, radius, colliders) {
  if (!Array.isArray(colliders) || colliders.length === 0) return null;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (!c) continue;
    if ((c.halfW ?? 0) < 0.3 && (c.halfD ?? 0) < 0.3) continue;
    const hit = circleOverlapsAabb(x, z, radius * 0.8, c);
    if (hit) return hit;
  }
  return null;
}

/**
 * Arcade fixed-wing flight for small planes. spec.flight picks the surface:
 * "water" (seaplane), "land" (runway planes) or "amphibian" (both).
 * - On the surface: W/Up accelerates; reaching takeoff speed lifts off.
 * - In air: steady cruising altitude (no ascend/descend controls);
 *   A/D (left/right) steers with banking.
 * - Landing: S/Down (or Space brake) slows at full brakeDecel below the
 *   landing threshold, then descends — faster while braking is held.
 *   Touching down on the wrong surface (or a building while low) crashes.
 * The surface phase keeps its legacy name "water" for every plane.
 */
export function stepPlane(state, input, dt, colliders = [], spec = {}, map = null) {
  const surface = spec.flight ?? (spec.id === "seaplane" ? "water" : "land");
  const canUseSurface = (onLand) =>
    surface === "amphibian" || (surface === "land") === onLand;
  const clampedDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
  if (!Number.isFinite(state.altitude)) state.altitude = 0;
  // A stale cruise phase must never lift a plane off the surface.
  // Takeoff legitimately starts with one step at zero altitude.
  if (state.altitude <= 0 && state.flightPhase !== "takeoff") state.flightPhase = "water";
  if (!state.flightPhase) {
    state.flightPhase = state.altitude > 0.05 ? "cruise" : "water";
  }

  if (clampedDt === 0) {
    return { collided: false, crashed: false, landed: false, impactSpeed: 0, normalX: 0, normalZ: 0, glancing: false };
  }

  const speedMult = state.damage?.exploded
    ? 0
    : Number.isFinite(state.speedMultiplier)
      ? Math.max(0, state.speedMultiplier)
      : 1;

  if (speedMult <= 0) {
    state.speed = 0;
    state.altitude = 0;
    state.flightPhase = "water";
    state.bumpVx = (state.bumpVx || 0) * Math.exp(-8 * clampedDt);
    state.bumpVz = (state.bumpVz || 0) * Math.exp(-8 * clampedDt);
    return { collided: false, crashed: false, landed: false, impactSpeed: 0, normalX: 0, normalZ: 0, glancing: false };
  }

  const throttle = (input?.up ? 1 : 0) - (input?.down ? 1 : 0);
  const steer = (input?.left ? 1 : 0) - (input?.right ? 1 : 0);
  // Airborne, Space brake decelerates just like S/Down (handled separately on the surface).
  const braking = throttle < 0 || Boolean(input?.brake);

  const maxSpeed = (spec.maxSpeed ?? 48) * speedMult;
  const reverseMax = -6.5 * Math.max(0.4, speedMult);
  const accel = (spec.accel ?? 16) * (0.65 + 0.35 * speedMult);
  const brakeDecel = spec.brakeDecel ?? 24.8;
  const turnRate = spec.turnRate ?? 1.2;
  const radius = spec.radius ?? 2.0;

  let phase = state.flightPhase;
  let inWater = false;
  const wasAirborne = phase !== "water" || state.altitude > 0.05;
  const abandoned = state.state === "coasting" && state.altitude > 0;

  // 1. Speed & phase transitions
  if (abandoned) {
    state.speed *= Math.exp(-3.5 * clampedDt);
    state.dropSpeed = Math.min(22, (state.dropSpeed || 0) + 16 * clampedDt);
    state.altitude = Math.max(0, state.altitude - state.dropSpeed * clampedDt);
    state.heading += 1.8 * clampedDt;
    state.fallAngle = Math.min(0.65, (state.fallAngle || 0) + clampedDt);
    phase = "landing";
  } else if (phase === "water") {
    if (throttle > 0) {
      state.speed += accel * clampedDt;
    } else if (throttle < 0) {
      state.speed -= (state.speed > 0 ? brakeDecel * 0.75 : accel * 0.5) * clampedDt;
    } else {
      const sign = Math.sign(state.speed);
      state.speed -= sign * Math.min(Math.abs(state.speed), SEAPLANE_WATER_DRAG * clampedDt);
    }

    if (input?.brake) {
      const sign = Math.sign(state.speed);
      state.speed -= sign * Math.min(Math.abs(state.speed), brakeDecel * clampedDt);
    }

    state.speed = clamp(state.speed, reverseMax, maxSpeed);

    if (state.speed >= SEAPLANE_TAKEOFF_SPEED && throttle > 0) {
      phase = "takeoff";
    }
  } else if (phase === "takeoff") {
    if (throttle > 0) {
      state.speed = clamp(state.speed + accel * 0.85 * clampedDt, SEAPLANE_TAKEOFF_SPEED, maxSpeed);
    } else if (braking) {
      state.speed = clamp(state.speed - brakeDecel * clampedDt, 0, maxSpeed);
      if (state.speed <= SEAPLANE_LANDING_SPEED) {
        phase = "landing";
      }
    } else {
      // Keep minimum climb speed while ascending to cruise altitude
      state.speed = clamp(Math.max(state.speed, SEAPLANE_TAKEOFF_SPEED), SEAPLANE_TAKEOFF_SPEED, maxSpeed);
    }

    if (phase === "takeoff") {
      state.altitude = Math.min(SEAPLANE_CRUISE_ALTITUDE, state.altitude + SEAPLANE_CLIMB_RATE * clampedDt);
      if (state.altitude >= SEAPLANE_CRUISE_ALTITUDE - 1e-4) {
        state.altitude = SEAPLANE_CRUISE_ALTITUDE;
        phase = "cruise";
      }
    }
  } else if (phase === "cruise") {
    // Always keep the same steady height during air travel
    state.altitude = SEAPLANE_CRUISE_ALTITUDE;

    if (throttle > 0) {
      state.speed = clamp(state.speed + accel * 0.75 * clampedDt, SEAPLANE_LANDING_SPEED, maxSpeed);
    } else if (braking) {
      state.speed = clamp(state.speed - brakeDecel * clampedDt, 0, maxSpeed);
      if (state.speed <= SEAPLANE_LANDING_SPEED) {
        phase = "landing";
      }
    } else {
      // Steady airspeed when neither accelerating nor slowing down
      if (state.speed < SEAPLANE_CRUISE_HOLD_SPEED) {
        state.speed = Math.min(SEAPLANE_CRUISE_HOLD_SPEED, state.speed + accel * 0.35 * clampedDt);
      } else if (state.speed > SEAPLANE_CRUISE_HOLD_SPEED) {
        state.speed = Math.max(SEAPLANE_CRUISE_HOLD_SPEED, state.speed - 4.0 * clampedDt);
      }
    }
  } else if (phase === "landing") {
    if (throttle > 0) {
      state.speed = clamp(state.speed + accel * 0.85 * clampedDt, 0, maxSpeed);
      if (state.speed >= SEAPLANE_TAKEOFF_SPEED) {
        phase = "takeoff";
      }
    } else if (braking) {
      state.speed = clamp(state.speed - brakeDecel * clampedDt, SEAPLANE_LAND_CRASH_SPEED, maxSpeed);
    } else {
      // Coast-down in the descent: gentler than held braking, far quicker than a creep.
      state.speed = clamp(Math.max(SEAPLANE_LAND_CRASH_SPEED, state.speed - brakeDecel * 0.35 * clampedDt), SEAPLANE_LAND_CRASH_SPEED, maxSpeed);
    }

    if (phase === "landing") {
      const descentRate = braking ? SEAPLANE_BRAKING_DESCENT_RATE : SEAPLANE_DESCENT_RATE;
      state.altitude = Math.max(0, state.altitude - descentRate * clampedDt);
    }
  }

  // 2. Sideways steering (A/D or Left/Right)
  if (phase !== "water") {
    // Smooth, responsive banking turn in the air
    state.heading += steer * turnRate * clampedDt;
  } else if (Math.abs(state.speed) > 0.25) {
    const speedFactor = Math.min(1, Math.abs(state.speed) / 4.5);
    const dir = state.speed >= 0 ? 1 : -1;
    state.heading += steer * turnRate * 0.9 * speedFactor * dir * clampedDt;
  }

  // 3. Horizontal movement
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

  let collided = false;
  let crashed = false;
  let landed = false;
  let impactSpeed = 0;
  let hitNx = 0;
  let hitNz = 0;

  // 4. Land / building collision & touchdown logic
  const isLow = state.altitude <= 2.5;
  if (isLow) {
    const bHit = checkBuildingCollision(nextX, nextZ, radius, colliders);
    if (bHit) {
      collided = true;
      crashed = true;
      impactSpeed = Math.abs(state.speed);
      hitNx = bHit.nx;
      hitNz = bHit.nz;
    }
  }

  if (!crashed && phase === "landing" && state.altitude <= 0) {
    state.altitude = 0;
    const onLand = isOnLandOrBridge(nextX, nextZ, 0, map);
    if (abandoned && onLand) {
      crashed = true;
      collided = true;
      impactSpeed = state.dropSpeed || 0;
    } else if (!canUseSurface(isOnLandOrBridge(nextX, nextZ, radius * 0.65, map))) {
      collided = true;
      // A land plane touching water enters the normal sinking lifecycle.
      inWater = !isWaterCapableVehicle(spec) && !isOnLandOrBridge(nextX, nextZ, 0, map);
      crashed = !inWater;
      if (inWater) phase = "water";
      impactSpeed = Math.abs(state.speed);
      hitNx = -fwdX;
      hitNz = -fwdZ;
    } else {
      phase = "water";
      landed = true;
    }
    if (abandoned) {
      state.dropSpeed = 0;
      state.fallAngle = 0;
      state.speed = 0;
    }
  } else if (!crashed && phase === "water") {
    const hitsWrongSurface = canUseSurface(isOnLandOrBridge(prevX, prevZ, radius * 0.75, map))
      && !canUseSurface(isOnLandOrBridge(nextX, nextZ, radius * 0.75, map));
    const alreadyWrongSurface = !canUseSurface(isOnLandOrBridge(nextX, nextZ, radius * 0.5, map));

    if (hitsWrongSurface || (wasAirborne && alreadyWrongSurface)) {
      collided = true;
      const dx = prevX - nextX;
      const dz = prevZ - nextZ;
      const len = Math.hypot(dx, dz) || 1;
      hitNx = dx / len;
      hitNz = dz / len;
      impactSpeed = Math.abs(state.speed);

      if (wasAirborne || impactSpeed >= SEAPLANE_LAND_CRASH_SPEED) {
        crashed = true;
      } else {
        // Gentle taxi bump against pier/shore: deflect back to the surface
        nextX = prevX;
        nextZ = prevZ;
        bumpVx = hitNx * clamp(1.5 + impactSpeed * 0.25, 1.2, 4.0);
        bumpVz = hitNz * clamp(1.5 + impactSpeed * 0.25, 1.2, 4.0);
        state.speed *= 0.3;
      }
    }
  } else if (!crashed && phase === "takeoff" && state.altitude < 2.0) {
    if (!canUseSurface(isOnLandOrBridge(nextX, nextZ, radius * 0.65, map))) {
      collided = true;
      crashed = true;
      impactSpeed = Math.abs(state.speed);
      hitNx = -fwdX;
      hitNz = -fwdZ;
    }
  }

  if (crashed) {
    state.speed = 0;
    state.altitude = 0;
    state.flightPhase = "water";
    bumpVx = 0;
    bumpVz = 0;
  } else {
    state.flightPhase = phase;
  }

  state.x = nextX;
  state.z = nextZ;
  state.bumpVx = clamp(bumpVx, -16, 16);
  state.bumpVz = clamp(bumpVz, -16, 16);

  return {
    collided,
    crashed,
    landed,
    inWater,
    impactSpeed,
    normalX: hitNx,
    normalZ: hitNz,
    glancing: false,
  };
}

/** Back-compat alias: the seaplane is just the water-surface plane. */
export const stepSeaplane = stepPlane;
