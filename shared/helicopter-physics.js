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
  if (dist > 1e-6) return { nx: dx / dist, nz: dz / dist };
  return { nx: 0, nz: -1 };
}

export const HELI_MAX_ALTITUDE = 26;
export const HELI_CLIMB_RATE = 7.0;
export const HELI_DESCENT_RATE = 5.5;
export const HELI_SPOOL_UP_TIME = 0.9;
export const HELI_SPOOL_DOWN_TIME = 1.6;
export const HELI_LIFTOFF_SPOOL = 0.55;
export const HELI_HARD_LANDING_SPEED = 10;
export const HELI_CRASH_LANDING_SPEED = 16;
export const HELI_BUILDING_CLEAR_ALTITUDE = 2.8;

/** Returns true if the vehicle spec is the helicopter. */
export function isHelicopter(spec) {
  return spec?.id === "helicopter";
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
 * Specialized driving/flight module for the helicopter.
 * - Shift (input.sprint): collective up. Spools the rotor, then lifts off
 *   and climbs to HELI_MAX_ALTITUDE.
 * - Space (input.brake): collective down. Descends with a ground-effect
 *   flare and lands; touching down too fast crashes.
 * - Neither: auto-hover, altitude holds.
 * - W/S (up/down): pitch forward/back. Airborne only; skids do not taxi.
 * - A/D (left/right): yaw. Works in a hover, slower at speed, and the
 *   velocity vector lags the nose so turns drift like a real helicopter.
 * Landing on water ditches (inWater), buildings only collide low.
 * state.speed stays the forward component so net sync, SFX and damage
 * keep working unchanged; altitude syncs through the existing `y` field.
 */
export function stepHelicopter(state, input, dt, colliders = [], spec = {}, map = null) {
  const clampedDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
  if (!Number.isFinite(state.altitude)) state.altitude = 0;
  if (!Number.isFinite(state.rotorSpool)) {
    state.rotorSpool = state.altitude > 0.05 ? 1 : 0;
  }
  if (!Number.isFinite(state.velX) || !Number.isFinite(state.velZ)) {
    const s = Number.isFinite(state.speed) ? state.speed : 0;
    state.velX = Math.sin(state.heading || 0) * s;
    state.velZ = Math.cos(state.heading || 0) * s;
  }

  const idle = {
    collided: false, crashed: false, landed: false, inWater: false,
    impactSpeed: 0, normalX: 0, normalZ: 0, glancing: false,
    airborne: state.altitude > 0,
  };
  if (clampedDt === 0) return idle;

  const exploded = Boolean(state.damage?.exploded);
  const speedMult = exploded
    ? 0
    : Number.isFinite(state.speedMultiplier)
      ? Math.max(0, state.speedMultiplier)
      : 1;

  const ascend = !exploded && Boolean(input?.sprint) && !input?.brake;
  const descend = !exploded && Boolean(input?.brake) && !input?.sprint;
  const pitch = exploded ? 0 : (input?.up ? 1 : 0) - (input?.down ? 1 : 0);
  const yaw = exploded ? 0 : (input?.left ? 1 : 0) - (input?.right ? 1 : 0);

  const maxSpeed = (spec.maxSpeed ?? 42) * Math.max(0.4, speedMult);
  const reverseMax = Math.abs(spec.reverseMax ?? -15.1) * Math.max(0.4, speedMult);
  const accel = (spec.accel ?? 20) * (0.65 + 0.35 * speedMult);
  const turnRate = spec.turnRate ?? 1.6;
  const radius = spec.radius ?? 1.7;

  const wasAirborne = state.altitude > 0;

  // 1. Rotor spool: engine spools up to lift, winds down parked, and
  //    stays governed at full speed while airborne.
  const spoolTarget = exploded ? 0 : wasAirborne || ascend ? 1 : 0;
  const spoolRate = spoolTarget > state.rotorSpool
    ? 1 / HELI_SPOOL_UP_TIME
    : 1 / HELI_SPOOL_DOWN_TIME;
  state.rotorSpool = clamp(
    state.rotorSpool + Math.sign(spoolTarget - state.rotorSpool) * spoolRate * clampedDt,
    0, 1
  );
  const lift = clamp(
    (state.rotorSpool - HELI_LIFTOFF_SPOOL) / (1 - HELI_LIFTOFF_SPOOL), 0, 1
  );

  // 2. Collective: climb, descend, or auto-hover.
  let landed = false;
  let crashed = false;
  let impactSpeed = 0;
  const abandoned = wasAirborne && state.state === "coasting";
  if (abandoned) {
    const rate = state.dropSpeed || 0;
    state.altitude = Math.max(0, state.altitude - (rate + 5 * clampedDt) * clampedDt);
    state.dropSpeed = rate + 10 * clampedDt;
    state.heading += Math.min(3, state.dropSpeed * 0.22) * clampedDt;
    state.fallAngle = Math.min(0.72, state.dropSpeed * 0.055);
  } else if (exploded) {
    // Dead engine: drop out of the sky.
    state.altitude = Math.max(0, state.altitude - 9 * clampedDt);
  } else if (ascend && lift > 0) {
    const ceilingEase = clamp((HELI_MAX_ALTITUDE - state.altitude) / 4, 0.12, 1);
    state.altitude = Math.min(
      HELI_MAX_ALTITUDE,
      state.altitude + HELI_CLIMB_RATE * lift * ceilingEase * Math.max(0.4, speedMult) * clampedDt
    );
  } else if (descend && (wasAirborne || state.altitude > 0)) {
    // Ground-effect flare: the last metres come down gently.
    const flare = state.altitude < 2 ? 0.45 + 0.55 * (state.altitude / 2) : 1;
    state.altitude -= HELI_DESCENT_RATE * flare * clampedDt;
  }

  const horizontalSpeed = Math.hypot(state.velX, state.velZ);
  if (state.altitude <= 0) {
    state.altitude = 0;
    if (wasAirborne) {
      landed = true;
      if (abandoned) {
        impactSpeed = Math.hypot(horizontalSpeed, state.dropSpeed);
        crashed = true;
        state.dropSpeed = 0;
      } else if (!exploded && horizontalSpeed >= HELI_CRASH_LANDING_SPEED) {
        crashed = true;
        impactSpeed = horizontalSpeed;
      } else if (horizontalSpeed >= HELI_HARD_LANDING_SPEED) {
        impactSpeed = horizontalSpeed;
      }
    }
  }
  const airborne = state.altitude > 0;

  // 3. Yaw: full authority in a hover, calmer at speed. On the skids the
  //    tail rotor can still swing the nose once spooled up.
  const speedNorm = clamp(horizontalSpeed / Math.max(1, maxSpeed), 0, 1);
  if (yaw !== 0 && !crashed) {
    if (airborne) {
      state.heading += yaw * turnRate * (1 - 0.45 * speedNorm) * clampedDt;
    } else if (state.rotorSpool > 0.6) {
      state.heading += yaw * turnRate * 0.45 * clampedDt;
    }
  }

  // 4. Horizontal velocity: pitch accelerates along the nose, drag bleeds
  //    it off. No pitch input means stronger hover-brake drag.
  const fwdX = Math.sin(state.heading);
  const fwdZ = Math.cos(state.heading);
  if (airborne && !crashed) {
    if (pitch !== 0) {
      const fwdSpeed = state.velX * fwdX + state.velZ * fwdZ;
      // S first brakes forward flight, then pulls the heli backward.
      const pitchAccel = pitch < 0 && fwdSpeed > 1 ? accel * 1.35 : accel;
      state.velX += fwdX * pitch * pitchAccel * clampedDt;
      state.velZ += fwdZ * pitch * pitchAccel * clampedDt;
    }
    const dragK = pitch !== 0 ? 0.38 : 0.85;
    const dragFactor = Math.exp(-dragK * clampedDt);
    state.velX *= dragFactor;
    state.velZ *= dragFactor;

    // Coordinated turn: at speed the velocity vector slowly swings around
    // to follow the nose instead of sliding sideways forever.
    const velSpeed = Math.hypot(state.velX, state.velZ);
    if (velSpeed > 8) {
      const velHeading = Math.atan2(state.velX, state.velZ);
      const diff = Math.atan2(
        Math.sin(state.heading - velHeading),
        Math.cos(state.heading - velHeading)
      );
      const swing = diff * Math.min(1, 1.1 * clampedDt);
      const cosS = Math.cos(swing);
      const sinS = Math.sin(swing);
      const vx = state.velX * cosS + state.velZ * sinS;
      const vz = -state.velX * sinS + state.velZ * cosS;
      state.velX = vx;
      state.velZ = vz;
    }

    // Cap total airspeed, and backward flight at the catalog reverse max.
    const capped = Math.hypot(state.velX, state.velZ);
    if (capped > maxSpeed) {
      state.velX *= maxSpeed / capped;
      state.velZ *= maxSpeed / capped;
    }
    const fwdSpeed = state.velX * fwdX + state.velZ * fwdZ;
    if (fwdSpeed < -reverseMax) {
      const excess = -reverseMax - fwdSpeed;
      state.velX += fwdX * excess;
      state.velZ += fwdZ * excess;
    }
  } else {
    // Skid friction: a landed heli stops instead of sliding like a car.
    const friction = Math.exp(-6 * clampedDt);
    state.velX *= friction;
    state.velZ *= friction;
    if (Math.hypot(state.velX, state.velZ) < 0.05) {
      state.velX = 0;
      state.velZ = 0;
    }
  }

  // 5. Integrate position, plus decaying external bump impulses.
  let bumpVx = (state.bumpVx || 0) * Math.exp(-(airborne ? 2.5 : 7) * clampedDt);
  let bumpVz = (state.bumpVz || 0) * Math.exp(-(airborne ? 2.5 : 7) * clampedDt);
  if (Math.abs(bumpVx) < 0.05) bumpVx = 0;
  if (Math.abs(bumpVz) < 0.05) bumpVz = 0;

  let nextX = state.x + (state.velX + bumpVx) * clampedDt;
  let nextZ = state.z + (state.velZ + bumpVz) * clampedDt;
  const offshore = limitOffshoreMove(map, state.x, state.z, nextX, nextZ);
  if (offshore) {
    const turnSpeed = Math.hypot(state.velX, state.velZ);
    state.heading = offshore.heading;
    state.velX = Math.sin(offshore.heading) * turnSpeed;
    state.velZ = Math.cos(offshore.heading) * turnSpeed;
    bumpVx = 0;
    bumpVz = 0;
    nextX = offshore.x;
    nextZ = offshore.z;
  }

  // 6. Buildings only matter low: fast rotor strike crashes, slow contact
  //    pushes out and kills velocity.
  let collided = false;
  let hitNx = 0;
  let hitNz = 0;
  if (!crashed && state.altitude < HELI_BUILDING_CLEAR_ALTITUDE) {
    const hit = checkBuildingCollision(nextX, nextZ, radius, colliders);
    if (hit) {
      collided = true;
      hitNx = hit.nx;
      hitNz = hit.nz;
      const intoWall = -(state.velX * hit.nx + state.velZ * hit.nz);
      impactSpeed = Math.max(impactSpeed, Math.max(0, intoWall));
      if (airborne && intoWall >= HELI_CRASH_LANDING_SPEED) {
        crashed = true;
      } else {
        nextX = state.x;
        nextZ = state.z;
        if (intoWall > 0) {
          state.velX += hit.nx * intoWall;
          state.velZ += hit.nz * intoWall;
        }
        bumpVx = hit.nx * clamp(1.5 + impactSpeed * 0.2, 1.2, 4);
        bumpVz = hit.nz * clamp(1.5 + impactSpeed * 0.2, 1.2, 4);
      }
    }
  }

  if (crashed && state.altitude <= 0 && !isOnLandOrBridge(nextX, nextZ, 0, map)) {
    crashed = false;
  }
  if (crashed) {
    state.altitude = 0;
    state.velX = 0;
    state.velZ = 0;
    state.rotorSpool = 0;
    bumpVx = 0;
    bumpVz = 0;
  }

  state.x = nextX;
  state.z = nextZ;
  state.bumpVx = clamp(bumpVx, -16, 16);
  state.bumpVz = clamp(bumpVz, -16, 16);
  state.flightPhase = state.altitude > 0 ? "airborne" : "grounded";
  // Forward component keeps speed-based systems (sync, SFX, damage) sane.
  state.speed = state.velX * Math.sin(state.heading) + state.velZ * Math.cos(state.heading);

  return {
    collided: collided || crashed,
    crashed,
    landed,
    inWater: state.altitude <= 0 && !isOnLandOrBridge(nextX, nextZ, 0, map),
    impactSpeed,
    normalX: hitNx,
    normalZ: hitNz,
    glancing: false,
    airborne: state.altitude > 0,
  };
}
