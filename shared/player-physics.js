import { staticColliderCandidates } from "./static-collider-index.js";
import { isOnLandOrBridge } from "./island-math.js";
import { poolWaterY } from "./pool-depth.js";
import { getYacht } from "./yachts.js";
import { PLAYER_MODE } from "./protocol.js";
import { isOffshoreDisplacementAllowed } from "./offshore-limit.js";
import {interiorFloorHeight} from "./interior-floor-profile.js";

const deckCache = new WeakMap();
const unitAxis = value => Math.max(-1, Math.min(1, value));

export const DEFAULT_PLAYER_SPEC = {
  walkSpeed: 5.6,
  runSpeed: 9.4,
  accel: 28,
  decel: 30,
  turnRate: 14,
  radius: 0.42,
  boundsMargin: 0.7,
  enterVehicleRadius: 6.6,
  exitOffset: 1.65,
};

function shortestAngleDiff(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

// Use the physics footprint on both peers, independent of the rendered model.
export function vehicleObstacle(v) {
  const r = v.spec?.radius;
  const model = v.spec?.id ?? v.modelId ?? v.carId;
  const yacht = getYacht(model);
  const obstacle = {
    id: v.netId, x: v.x, z: v.z, heading: v.heading || 0,
    halfW: yacht ? yacht.width * .49 : r ? r * 0.72 : v.halfW ?? 0.82,
    halfD: yacht ? yacht.length * .49 : r ? r * 1.48 : v.halfD ?? 1.62,
  };
  // Retain the broad dimensions for vehicle spacing and exit searches.
  // Nearby obstacles can pass through here again during an exit.
  if (model === "helicopter") obstacle.helicopterAltitude = v.altitude ?? 0;
  else if (v.helicopterAltitude != null) obstacle.helicopterAltitude = v.helicopterAltitude;
  return obstacle;
}

function overlapsLocalBox(localX, localZ, radius, halfW, halfD) {
  const dx = Math.max(0, Math.abs(localX) - halfW);
  const dz = Math.max(0, Math.abs(localZ) - halfD);
  return dx * dx + dz * dz < radius * radius;
}

function overlapsVehicle(x, z, radius, box) {
  if (box.helicopterAltitude > 2.5) return false;
  const dx = x - box.x;
  const dz = z - box.z;
  const heading = box.heading || 0;
  const sinH = Math.sin(heading);
  const cosH = Math.cos(heading);

  const localX = dx * cosH - dz * sinH;
  const localZ = dx * sinH + dz * cosH;

  if (box.helicopterAltitude != null) {
    // +Z points forward. Feet can pass under the main rotor and beside
    // the narrow boom, but the skids, cabin and guarded tail stay solid.
    return overlapsLocalBox(localX, localZ - .2, radius, .58, 1) ||
      overlapsLocalBox(localX, localZ + 1.75, radius, .2, 1.03) ||
      overlapsLocalBox(localX, localZ + 1.67, radius, .52, .18);
  }
  return overlapsLocalBox(localX, localZ, radius, box.halfW ?? .82, box.halfD ?? 1.62);
}

/**
 * Returns true if (x, z) is in swimmable water (outside land, bridges, and piers).
 */
export function isPlayerInWater(x, z, boundsMargin = DEFAULT_PLAYER_SPEC.boundsMargin, map = null) {
  if (poolWaterY(x,z,map) != null) return true;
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

const PLATFORM_STEP_UP = 0.78;

function circleOverlapsRect(lx, lz, radius, r) {
  const cx = Math.max(r.minX, Math.min(r.maxX, lx));
  const cz = Math.max(r.minZ, Math.min(r.maxZ, lz));
  const dx = lx - cx;
  const dz = lz - cz;
  return dx * dx + dz * dz < radius * radius;
}

function sampleStairHeight(lx, lz, s, elevated, sideMargin) {
  const minX = elevated ? s.minX : s.rampMinX;
  const maxX = elevated ? s.maxX : s.rampMaxX;
  const minZ = elevated ? s.minZ : s.rampMinZ;
  const maxZ = elevated ? s.maxZ : s.rampMaxZ;
  // Only the flat landing overlaps the deck at the railing opening.
  const landing = s.landing;
  if (elevated && landing && lx >= landing.minX && lx <= landing.maxX &&
      lz >= landing.minZ && lz <= landing.maxZ) return s.topY;
  if (s.dirX !== 0) {
    if (lx < minX || lx > maxX || lz < minZ + sideMargin || lz > maxZ - sideMargin) return null;
    const span = s.rampEnd - s.rampStart;
    const t = span ? Math.max(0, Math.min(1, (lx - s.rampStart) / span)) : 0;
    return s.topY * (1 - t);
  }
  if (lz < minZ || lz > maxZ || lx < minX + sideMargin || lx > maxX - sideMargin) return null;
  const span = s.rampEnd - s.rampStart;
  const t = span ? Math.max(0, Math.min(1, (lz - s.rampStart) / span)) : 0;
  return s.topY * (1 - t);
}

/**
 * Evaluates a walkable elevated platform collider (such as a stilt house deck + stairs).
 * Returns:
 *   { handled: true, allowed: true, elevY }  when player is on this deck or stair
 *   { handled: true, allowed: false }        when blocked by railing, deck wall, or stair side
 *   null                                     when outside this platform (fall back to normal ground check)
 */
function evaluatePlatformCollider(x, z, radius, curElev, c, isJumpingOverRail = false) {
  const p = c.platform;
  const dx = x - c.x;
  const dz = z - c.z;
  const maxR = (p.boundRadius || 8) + radius + 0.5;
  if (dx * dx + dz * dz > maxR * maxR) return null;

  const sin = Math.sin(c.rotY || 0);
  const cos = Math.cos(c.rotY || 0);
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;

  const isElevated = curElev > PLATFORM_STEP_UP;
  const railInset = isJumpingOverRail ? 0 : Math.min(0.28, radius * 0.72);
  const stairMargin = Math.min(0.12, radius * 0.3);

  if (isElevated) {
    // Check stairs first (includes doorway landing overlap into deck)
    for (let i = 0; i < p.stairs.length; i++) {
      const sy = sampleStairHeight(lx, lz, p.stairs[i], true, stairMargin);
      if (sy !== null) {
        if (p.strictStairHeight && Math.abs(sy-curElev)>.38) return { handled: true, allowed: false };
        return { handled: true, allowed: true, elevY: sy };
      }
    }
    // Check walkable deck area inside railings and clear of house walls
    if (
      lx >= p.deck.minX + railInset &&
      lx <= p.deck.maxX - railInset &&
      lz >= p.deck.minZ + railInset &&
      lz <= p.deck.maxZ - railInset &&
      Math.abs(p.floorY - curElev) <= PLATFORM_STEP_UP + 0.35
    ) {
      for (let i = 0; i < p.deckObstacles.length; i++) {
        if (circleOverlapsRect(lx, lz, radius, p.deckObstacles[i])) {
          return { handled: true, allowed: false };
        }
      }
      return { handled: true, allowed: true, elevY: p.floorY };
    }
    return null;
  }

  // Ground level (or lower steps of stairs): allow stepping onto the stair ramp
  // from any direction (including from behind/side or after spawning inside stairs)
  // and snap onto the step height so the player can freely go up or down.
  for (let i = 0; i < p.stairs.length; i++) {
    const s = p.stairs[i];
    const sy = sampleStairHeight(lx, lz, s, false, stairMargin);
    if (sy !== null) {
      if (p.strictStairHeight && Math.abs(sy-curElev)>.38) return { handled: true, allowed: false };
      return { handled: true, allowed: true, elevY: sy };
    }
  }

  return null;
}

export function tryPlayerMoveTo(
  x,
  z,
  colliders = [],
  vehicleObstacles = [],
  radius = DEFAULT_PLAYER_SPEC.radius,
  boundsMargin = DEFAULT_PLAYER_SPEC.boundsMargin,
  { allowWater = false, map = null, interior = false, elevY = 0, jumpY = 0, fromX, fromZ } = {}
) {
  const curElev = Number.isFinite(elevY) ? elevY : 0;
  let isElevated = curElev > PLATFORM_STEP_UP;
  // Private-room movement sends walk inputs, not jump height. Do not let
  // a local jump bypass a mezzanine rail that the server still considers solid.
  const isJumpingOverRail = !interior && jumpY > 0.25;
  let platformElev = null;

  const candidates = staticColliderCandidates(colliders, x, z, radius);
  // A scaled stoop can exceed the deck threshold. Its walls still apply.
  if (isElevated && !interior) {
    for (let i = 0; i < (candidates?.length ?? colliders.length); i++) {
      const c = colliders[candidates ? candidates[i] : i];
      if (c.walkY != null && Math.abs(c.walkY-curElev) < .001 &&
          Math.abs((fromX ?? x)-c.x) <= c.halfW+radius && Math.abs((fromZ ?? z)-c.z) <= c.halfD+radius) {
        isElevated = false;
        break;
      }
    }
  }
  for (let i = 0; i < (candidates?.length ?? colliders.length); i++) {
    const c = colliders[candidates ? candidates[i] : i];
    if (c.footPassable) continue;
    if (c.platform) {
      const res = evaluatePlatformCollider(x, z, radius, curElev, c, isJumpingOverRail);
      if (res) {
        if (!res.allowed) return { ok: false, elevY: curElev };
        if (platformElev === null || res.elevY > platformElev) {
          platformElev = res.elevY;
        }
        continue;
      }
      if (isElevated) continue;
    }
    if (isElevated) continue;
    if (c.body) {
      const sin = Math.sin(c.rotY), cos = Math.cos(c.rotY);
      const dx = x - c.x, dz = z - c.z;
      const ox = Math.max(0, Math.abs(dx*cos - dz*sin) - c.body.halfW);
      const oz = Math.max(0, Math.abs(dx*sin + dz*cos - c.body.offsetZ) - c.body.halfD);
      if (c.walkY != null) {
        // Use the highest tread underfoot, keeping solid wall and column checks.
        if (!ox && !oz) platformElev = Math.max(platformElev ?? 0, c.walkY);
        continue;
      }
      if (ox*ox + oz*oz < radius*radius || (!ox && !oz)) return { ok: false, elevY: curElev };
      continue;
    }
    if (Math.abs(x - c.x) < c.halfW + radius && Math.abs(z - c.z) < c.halfD + radius) {
      return { ok: false, elevY: curElev };
    }
  }

  // While elevated above step-up height, the player must stay on a deck or stair
  // (railings and stair sides keep them from walking off into mid-air), unless jumping over.
  if (isElevated && platformElev === null && !isJumpingOverRail) {
    return { ok: false, elevY: curElev };
  }

  const nextElev = platformElev !== null ? platformElev : 0;

  if (interior) {
    // Pocket rooms are bounded by their own wall colliders.
  } else if (nextElev > 0.05) {
    // Elevated deck/stairs keep the player above shoreline water.
  } else if (allowWater) {
    // Match boats' playable water so their swimmers can still return or reboard.
    if (!isOffshoreDisplacementAllowed(map, x, z, fromX, fromZ)) {
      return { ok: false, elevY: curElev };
    }
  } else if (isPlayerInWater(x, z, boundsMargin, map)) {
    return { ok: false, elevY: curElev };
  }

  if (nextElev <= PLATFORM_STEP_UP) {
    for (let i = 0; i < vehicleObstacles.length; i++) {
      if (overlapsVehicle(x, z, radius, vehicleObstacles[i])) {
        return { ok: false, elevY: curElev };
      }
    }
  }

  return { ok: true, elevY: nextElev };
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
  opts = {}
) {
  return tryPlayerMoveTo(x, z, colliders, vehicleObstacles, radius, boundsMargin, opts).ok;
}

/**
 * Converts directional input (WASD / Arrow keys) into a normalized world-space
 * XZ move vector relative to the camera's horizontal azimuth angle.
 */
export function getCameraRelativeMoveDir(input, azimuth = Math.PI * 0.25) {
  const analog = Number.isFinite(input?.moveX) && Number.isFinite(input?.moveY);
  const moveForward = analog ? unitAxis(input.moveY) : (input?.up ? 1 : 0) - (input?.down ? 1 : 0);
  const moveRight = analog ? unitAxis(input.moveX) : (input?.right ? 1 : 0) - (input?.left ? 1 : 0);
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
  return { x: rawX / len, z: rawZ / len, moving: true, ...(analog ? { strength: Math.min(1, len) } : {}) };
}

// Only help a straight push where ordinary axis sliding would stand still.
// Look for the nearest clear lane, but spend only this frame's movement.
function tryInteriorSidestep(state, dir, dx, dz, colliders, vehicles, spec, opts) {
  if (!dir.moving || opts.elevY>0 || Math.min(Math.abs(dir.x), Math.abs(dir.z)) > .001) return false;
  const forward = dx * dir.x + dz * dir.z;
  if (forward <= 0 || Math.abs(dx * dir.z - dz * dir.x) > .001) return false;
  const clear = (side, ahead) => {
    const x = state.x + side * dir.z + ahead * dir.x;
    const z = state.z - side * dir.x + ahead * dir.z;
    const move = tryPlayerMoveTo(x, z, colliders, vehicles, spec.radius, spec.boundsMargin, opts);
    return move.ok && !move.elevY;
  };
  for (let i = 1; i <= 6; i++) {
    for (const sign of [-1, 1]) {
      const offset = sign * i * .09;
      if (!clear(offset, Math.max(.45, forward)) || !clear(offset, 0)) continue;
      const step = sign * Math.min(forward * .7, Math.abs(offset));
      if (!clear(step, 0)) continue;
      state.x += step * dir.z;
      state.z -= step * dir.x;
      return true;
    }
  }
  return false;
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
    floorProfile = null,
  } = {}
) {
  const clampedDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
  if (clampedDt === 0) return { collided: false, moving: false };

  const curElev = Number.isFinite(state.elevY) ? state.elevY : 0;
  const wasInWater = !interior && curElev <= 0.05 && isPlayerInWater(state.x, state.z, spec.boundsMargin, map);
  const dir = getCameraRelativeMoveDir(input, azimuth);
  const sprinting = Boolean(input?.sprint) && dir.moving;
  const maxSpeed = wasInWater
    ? (spec.swimSpeed ?? spec.runSpeed)
    : (sprinting ? spec.runSpeed : spec.walkSpeed);

  const targetSpeed = maxSpeed * (dir.strength ?? 1);
  const targetVx = dir.moving ? dir.x * targetSpeed : 0;
  const targetVz = dir.moving ? dir.z * targetSpeed : 0;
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
  const jumpY = state.jumpY || (input?.jump ? 0.5 : 0);
  const moveOpts = { allowWater, map, interior, elevY: curElev, jumpY, fromX: state.x, fromZ: state.z };
  let collided = false;

  const fullMove = tryPlayerMoveTo(nextX, nextZ, colliders, vehicleObstacles, spec.radius, spec.boundsMargin, moveOpts);
  if (fullMove.ok) {
    state.x = nextX;
    state.z = nextZ;
    state.elevY = fullMove.elevY;
  } else if (interior && tryInteriorSidestep(state, dir, nextX - state.x, nextZ - state.z,
      colliders, vehicleObstacles, spec, moveOpts)) {
    collided = true;
  } else {
    const xMove = tryPlayerMoveTo(nextX, state.z, colliders, vehicleObstacles, spec.radius, spec.boundsMargin, moveOpts);
    if (xMove.ok) {
      state.x = nextX;
      state.vz = 0;
      state.elevY = xMove.elevY;
      collided = true;
    } else {
      const zMove = tryPlayerMoveTo(state.x, nextZ, colliders, vehicleObstacles, spec.radius, spec.boundsMargin, moveOpts);
      if (zMove.ok) {
        state.z = nextZ;
        state.vx = 0;
        state.elevY = zMove.elevY;
        collided = true;
      } else {
        state.vx = 0;
        state.vz = 0;
        collided = true;
      }
    }
  }

  // Raked rooms still use the ordinary wall/furniture collision above.
  // Sample the same floor on the authoritative server and local prediction.
  if(interior&&floorProfile)state.elevY=interiorFloorHeight(floorProfile,state.x,state.z);
  state.speed = Math.hypot(state.vx, state.vz);

  if (dir.moving) {
    const targetHeading = Math.atan2(dir.x, dir.z);
    const turnAlpha = 1 - Math.exp(-spec.turnRate * clampedDt);
    state.heading += shortestAngleDiff(state.heading, targetHeading) * turnAlpha;
  }

  const nowOnPlatform = (state.elevY || 0) > 0.05;
  const nowInWater = !interior && !nowOnPlatform && allowWater && isPlayerInWater(state.x, state.z, spec.boundsMargin, map);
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
    const cadence = sprinting ? 7.6 : 8.32;
    const speedRatio = Math.max(0.45, Math.min(1.2, state.speed / maxSpeed));
    state.animPhase += clampedDt * cadence * speedRatio;
  } else {
    state.animState = "idle";
    state.animPhase += clampedDt * 1.4;
  }

  return { collided, moving: state.speed > 0.25 };
}

export function beginAircraftFall(player, vehicle) {
  if (vehicle?.spec?.category !== "aircraft" || !(vehicle.altitude > 0)) return false;
  player.animState = "falling";
  player.animPhase = 0;
  player.mode = PLAYER_MODE.ON_FOOT;
  player.elevY = vehicle.altitude;
  player.fallSpeed = 0;
  return true;
}

// The safe exit point is the landing site. Advance gravity on elapsed time,
// independently of input packets, so an idle pilot still reaches the surface.
export function stepAircraftFall(player, dt, map) {
  player.elevY = Math.max(0, player.elevY - (player.fallSpeed + 8 * dt) * dt);
  player.fallSpeed += 16 * dt;
  player.animPhase += 9 * dt;
  if (player.elevY > 0) return;
  const swimming = isPlayerInWater(player.x, player.z, undefined, map);
  player.mode = swimming ? PLAYER_MODE.SWIMMING : PLAYER_MODE.ON_FOOT;
  player.animState = swimming ? "swim_idle" : "idle";
  player.animPhase = player.fallSpeed = 0;
}

/** Find a walkable spot next to the doors or bumpers. */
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
  const ownObstacle = vehicleObstacle(vehicle);
  const { halfW, halfD } = ownObstacle;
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

  const vehicleObstacles = [ownObstacle];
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
