import { resetHandbrakeDrift, stepHandbrakeDrift } from "./handbrake-drift.js";
import { staticColliderCandidates, staticColliderCursor } from "./static-collider-index.js";
import { isOnLandOrBridge, getMainRoadZ } from "./island-math.js";
import { stepWaterVehicle } from "./water-vehicle-physics.js";
import { isPlaneVehicle, isWaterCapableVehicle, stepPlane } from "./seaplane-physics.js";
import { stepHelicopter } from "./helicopter-physics.js";
import { canDisplaceOffshore } from "./offshore-limit.js";
import { assistedTurnRate, mobileForwardAccelScale } from "./mobile-drive-tuning.js";

export const DEFAULT_VEHICLE_SPEC = {
  maxSpeed: 26,
  reverseMax: -9,
  accel: 19,
  brakeDecel: 32,
  drag: 7.5,
  turnRate: 2.6,
  radius: 1.44,
  mass: 1.2,
};

export const DEFAULT_SPAWN_POINTS = [-6, -16, 4, -26, 14, -36, 24, -46].map((x) => ({
  x,
  z: getMainRoadZ(x) + 2.2,
  heading: Math.PI * 0.5,
}));

const MIN_HARD_COLLIDER_EXTENT = 0.36;
const LAUNCH_BIKE_ACCEL_TAPER = 0.55;
const VEHICLE_ACCEL_TAPER = 0.92;
/** Global acceleration scale shared by world physics and the cars3d studio (0.8 = 20% slower). */
export let VEHICLE_ACCEL_SCALE = 0.8;
export const VEHICLE_ACCEL_SCALE_LIMITS = Object.freeze({ min: 0.4, max: 1.2 });

/** Runtime adjustment for tuning (e.g. the cars.html slider); clamps to sane bounds. */
export function setVehicleAccelScale(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return VEHICLE_ACCEL_SCALE;
  VEHICLE_ACCEL_SCALE = Math.max(
    VEHICLE_ACCEL_SCALE_LIMITS.min,
    Math.min(VEHICLE_ACCEL_SCALE_LIMITS.max, n)
  );
  return VEHICLE_ACCEL_SCALE;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function vehicleThrottle(input) {
  return input?.throttle ?? ((input?.up ? 1 : 0) - (input?.down ? 1 : 0));
}

export function vehicleSteer(input) {
  return input?.steer ?? ((input?.left ? 1 : 0) - (input?.right ? 1 : 0));
}

function shortestAngle(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

export const VEHICLE_SINK_DURATION = 2.6;

/**
 * Returns true if the vehicle or its spec is a two-wheeled bike (bicycle or motorcycle).
 */
export function isTwoWheeler(vehicleOrSpec) {
  const cat = vehicleOrSpec?.spec?.category ?? vehicleOrSpec?.category;
  return cat === "bicycle" || cat === "motorcycle";
}

/**
 * Returns true if the vehicle is a two-wheeled bike that can perform a wheelie
 * (all motorcycles and bicycles except the heavy Hardly-Davidson Cruiser).
 */
export function canVehicleWheelie(vehicleOrSpec) {
  if (!vehicleOrSpec) return false;
  const id = vehicleOrSpec.carId ?? vehicleOrSpec.spec?.id ?? vehicleOrSpec.id;
  if (id === "harleyCruiser") return false;
  return isTwoWheeler(vehicleOrSpec);
}

/**
 * Returns true if the vehicle pops an automatic quick wheelie on sudden launch
 * acceleration (Kawasucky Ninja only).
 */
export function hasLaunchWheelie(vehicleOrSpec) {
  if (!vehicleOrSpec) return false;
  const id = vehicleOrSpec.carId ?? vehicleOrSpec.spec?.id ?? vehicleOrSpec.id;
  return id === "sportBike";
}

/**
 * Returns true if the vehicle is a motorized two-wheeled motorbike (excludes bicycles).
 */
export function isMotorbike(vehicleOrSpec) {
  const cat = vehicleOrSpec?.spec?.category ?? vehicleOrSpec?.category;
  return cat === "motorcycle";
}

/**
 * Detects a sudden launch from a stop on a motorbike (ignores slow acceleration or cruising).
 * Returns `"burst"` on the initial launch frame, `"trail"` for a brief pull-away plume, or `null`.
 */
export function detectMotorbikeLaunch(state, { speed = 0, prevSpeed = 0, throttle = 0, brake = false, dt = 1 / 60 } = {}) {
  if (!state) return null;
  if (state._exhaustLaunchArmed === undefined) state._exhaustLaunchArmed = true;
  if (state._exhaustTrailTimer === undefined) state._exhaustTrailTimer = 0;
  if (state._exhaustTrailTick === undefined) state._exhaustTrailTick = 0;

  const step = Math.max(0.001, Math.min(0.06, Number(dt) || 1 / 60));
  const absSpeed = Math.abs(speed);

  if (absSpeed < 0.25 || (absSpeed < 0.45 && throttle <= 0)) {
    state._exhaustLaunchArmed = true;
  }

  const accelEst = (speed - prevSpeed) / Math.max(0.008, step);
  if (state._exhaustLaunchArmed && throttle > 0 && !brake && speed > 0.05 && speed < 4.5 && accelEst >= 8.0) {
    state._exhaustLaunchArmed = false;
    state._exhaustTrailTimer = 0.22;
    state._exhaustTrailTick = 0.06;
    return "burst";
  }

  if (speed >= 4.5) {
    state._exhaustLaunchArmed = false;
  }

  if (state._exhaustTrailTimer > 0) {
    if (throttle <= 0 || brake) {
      state._exhaustTrailTimer = 0;
      return null;
    }
    state._exhaustTrailTimer = Math.max(0, state._exhaustTrailTimer - step);
    state._exhaustTrailTick -= step;
    if (state._exhaustTrailTick <= 0) {
      state._exhaustTrailTick = 0.065;
      return "trail";
    }
  }

  return null;
}

/**
 * Returns true if the vehicle is currently driven by a player.
 */
export function isPlayerDrivenVehicle(vehicle) {
  if (!vehicle) return false;
  const st = vehicle.state ?? vehicle.netState;
  return Boolean(vehicle.driverId) || (vehicle.driverNetId || 0) > 0 || st === "driven" || Boolean(vehicle.isPlayerDriven);
}

/**
 * Returns true if the vehicle is currently driven/ridden by an NPC.
 */
export function isNpcDrivenVehicle(vehicle) {
  if (!vehicle || isPlayerDrivenVehicle(vehicle) || vehicle.riderDead || vehicle.ownerEjected) return false;
  const st = vehicle.state ?? vehicle.netState;
  return st === "traffic" || Boolean(vehicle.trafficData) || Boolean(vehicle.npcDriven);
}

/**
 * Returns true if a land vehicle at (x, z) has left land/bridges/piers and entered water.
 */
export function isVehicleInWater(x, z, map = null) {
  return !isOnLandOrBridge(x, z, 0, map);
}

/**
 * Returns true if a vehicle circle at (x, z) is on drivable land/bridge
 * (unless allowWater is true) and free of static solids.
 */
export function canMoveTo(x, z, colliders = [], radius = 1.44, boundsMargin = 1.5, map = null, { allowWater = false, crushSmallProps = false } = {}) {
  if (!allowWater && !isOnLandOrBridge(x, z, boundsMargin, map)) return false;
  const candidates = staticColliderCandidates(colliders, x, z, radius);
  for (let i = 0; i < (candidates?.length ?? colliders.length); i++) {
    const c = colliders[candidates ? candidates[i] : i];
    if (!c) continue;
    const extent = crushSmallProps ? 0.55 : MIN_HARD_COLLIDER_EXTENT;
    if ((c.halfW ?? 0) < extent && (c.halfD ?? 0) < extent) {
      continue;
    }
    if (computeVehicleStaticOverlap(x, z, radius, c)) return false;
  }
  return true;
}

/**
 * Computes circle-vs-AABB overlap and outward push-out normal.
 * Returns null if not overlapping.
 */
function computeCircleAabbOverlap(x, z, radius, c) {
  const minX = c.x - c.halfW;
  const maxX = c.x + c.halfW;
  const minZ = c.z - c.halfD;
  const maxZ = c.z + c.halfD;

  const closestX = clamp(x, minX, maxX);
  const closestZ = clamp(z, minZ, maxZ);
  let dx = x - closestX;
  let dz = z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) return null;

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    return {
      nx: dx / dist,
      nz: dz / dist,
      depth: radius - dist,
    };
  }

  // Circle center is inside the AABB: push out along shallowest axis
  const penLeft = x - minX;
  const penRight = maxX - x;
  const penTop = z - minZ;
  const penBottom = maxZ - z;
  const minPen = Math.min(penLeft, penRight, penTop, penBottom);
  if (minPen === penLeft) return { nx: -1, nz: 0, depth: penLeft + radius };
  if (minPen === penRight) return { nx: 1, nz: 0, depth: penRight + radius };
  if (minPen === penTop) return { nx: 0, nz: -1, depth: penTop + radius };
  return { nx: 0, nz: 1, depth: penBottom + radius };
}

// Some building envelopes carry a precise oriented driving rectangle.
// The hash grid and outer AABB still act as the cheap broad phase.
function computeVehicleStaticOverlap(x, z, radius, c) {
  const shape = c.drivingFootprint;
  if (!shape) return computeCircleAabbOverlap(x, z, radius, c);

  const dx = x - c.x, dz = z - c.z;
  if (Math.abs(dx) > c.halfW + radius || Math.abs(dz) > c.halfD + radius) return null;
  const cos = Math.cos(c.rotY), sin = Math.sin(c.rotY);
  const localX = dx*cos - dz*sin, localZ = dx*sin + dz*cos;
  const overlap = (part) => computeCircleAabbOverlap(localX, localZ, radius, {
    x: part.offsetX ?? 0, z: part.offsetZ, halfW: part.halfW, halfD: part.halfD,
  });
  let hit = overlap(shape);
  if (shape.wings) {
    for (const wing of shape.wings) {
      const wingHit = overlap(wing);
      if (wingHit && (!hit || wingHit.depth > hit.depth)) hit = wingHit;
    }
  }
  return hit && {
    nx: hit.nx*cos + hit.nz*sin, nz: -hit.nx*sin + hit.nz*cos, depth: hit.depth,
  };
}

const rearBumpContacts = new WeakMap();

// A rear tap should slide a moving traffic car out of the way, not bounce the
// player backward. Keep this in the shared contact path so prediction agrees.
function tryTrafficRearBump(a, b, radB, separation, dx, dz, map, colliders, nearbyVehicles, approaching = false) {
  if (!nearbyVehicles || !isPlayerDrivenVehicle(a) || isPlayerDrivenVehicle(b) ||
      (b.state ?? b.netState) !== "traffic" || a.storyScripted || b.storyScripted ||
      a.damage?.exploded || b.damage?.exploded || a.sinking || b.sinking ||
      (a.altitude || 0) > 0.2 || (b.altitude || 0) > 0.2 ||
      isTwoWheeler(a) || isTwoWheeler(b) ||
      isWaterCapableVehicle(a.spec) || isWaterCapableVehicle(b.spec) ||
      a.spec?.category === "aircraft" || b.spec?.category === "aircraft" ||
      (a.modelId ?? a.carId ?? a.spec?.id) === "tank" ||
      (b.modelId ?? b.carId ?? b.spec?.id) === "tank" ||
      !(a.speed > 2 && b.speed > 0.25)) return false;

  const travel = a.driftFactor ? a.velHeading : a.heading || 0;
  const afx = Math.sin(travel), afz = Math.cos(travel);
  const bfx = Math.sin(b.heading || 0), bfz = Math.cos(b.heading || 0);
  const alignment = afx * bfx + afz * bfz;
  const forward = dx * afx + dz * afz;
  const lateral = dx * afz - dz * afx;
  const last = rearBumpContacts.get(b);
  // Continue the same nudge if the player is already alongside the NPC.
  // A fresh side hit doesn't qualify, nor does a later encounter.
  const continuing = last?.driver === a && Math.hypot(b.x - last.x, b.z - last.z) < 24;
  const closing = a.speed - b.speed * alignment;
  if (alignment < 0.90 || closing < 0.5 ||
      (!continuing && (forward < separation * 0.43 ||
        dx * bfx + dz * bfz < separation * 0.43 || Math.abs(lateral) > forward * 0.94))) return false;

  // Start making room in the last quarter second. Use distance to the
  // bumper rather than a per-frame shove so repeated prediction is stable.
  const lead = Math.min(3.2, closing * 0.26);
  const progress = clamp(1 - (forward - separation) / lead, 0, 1);
  if (approaching && (forward <= 0 || closing < 1.5 || !progress ||
      Math.abs(lateral) >= separation || continuing && last.hit)) return false;
  const clearance = approaching
    ? Math.min(1.25, 0.65 + closing * 0.04) * progress * progress * (3 - 2 * progress)
    : Math.min(separation + 0.08, Math.sqrt(Math.max(0, separation ** 2 - forward ** 2)) + 0.32);
  const signs = continuing ? [last.side] : lateral < -0.06 ? [-1, 1] : [1, -1];
  for (const sign of signs) {
    const amount = clearance - lateral * sign;
    if (approaching && amount < 0.035) continue;
    const side = sign * Math.min(1.45, Math.max(approaching ? 0 : 0.22, amount));
    const lateralAfter = lateral + side;
    if (Math.abs(lateralAfter) < Math.abs(lateral) + (approaching ? 0.03 : 0.12)) continue;
    const along = approaching ? 0 : (forward < 0 ? -1 : 1) * Math.max(0,
      Math.sqrt(Math.max(0, separation ** 2 - lateralAfter ** 2)) - Math.abs(forward));
    if (Math.abs(along) > 0.90) continue;
    const moveX = afz * side + afx * along;
    const moveZ = -afx * side + afz * along;
    // Do not keep accumulating offsets if the same traffic car is hit repeatedly.
    if (b.trafficData && Math.hypot(
      (b.trafficData.knockbackX || 0) + moveX,
      (b.trafficData.knockbackZ || 0) + moveZ,
    ) > 3.15) continue;

    const travelSq = moveX ** 2 + moveZ ** 2;
    let clear = true;
    for (const other of nearbyVehicles) {
      if (!other || other === a || other === b || (other.altitude || 0) > 3.5) continue;
      const ox = other.x - b.x, oz = other.z - b.z;
      const t = clamp((ox * moveX + oz * moveZ) / travelSq, 0, 1);
      const clearance = (radB + (other.spec?.radius ?? other.radius ?? 1.4)) * 0.88;
      if ((ox - t * moveX) ** 2 + (oz - t * moveZ) ** 2 < clearance ** 2) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    // Probe the short swept path, not just the end, so a fence/wall cannot
    // be skipped and a car near the shoreline is not pushed into the water.
    const samples = Math.ceil(Math.sqrt(travelSq) / 0.2);
    for (let i = 1; i <= samples; i++) {
      const x = b.x + moveX * (i / samples), z = b.z + moveZ * (i / samples);
      if (!canMoveTo(x, z, colliders, radB, 0, map)) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    const contact = continuing ? last : { driver: a, x: b.x, z: b.z, side: sign, hit: false };
    const first = !approaching && !contact.hit;
    if (first) contact.hit = true;
    rearBumpContacts.set(b, contact);
    b.x += moveX;
    b.z += moveZ;
    return { first, side: sign, closing };
  }
  return false;
}

/**
 * Resolves a dynamic collision between two vehicles using mass-weighted push-out
 * and momentum transfer so heavy trucks bully compact cars and neither gets stuck.
 */
export function resolveVehiclePairCollision(a, b, map = null, colliders = [], escapeInput = null, nearbyVehicles = null) {
  const radA = a.spec?.radius ?? a.radius ?? 1.4;
  const radB = b.spec?.radius ?? b.radius ?? 1.4;
  const minDist = (radA + radB) * 0.88;

  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) {
    if (distSq > (minDist + 3.2) ** 2 || dz * Math.cos(a.heading || 0) + dx * Math.sin(a.heading || 0) < -minDist) {
      if (rearBumpContacts.get(b)?.driver === a) rearBumpContacts.delete(b);
    } else if ((b.state ?? b.netState) === "traffic" && tryTrafficRearBump(
      a, b, radB, minDist + 0.04, dx, dz, map, colliders, nearbyVehicles, true
    )) {
      return { collided: false, yielding: true, impactSpeed: 0, nx: 0, nz: 0 };
    }
    return { collided: false, impactSpeed: 0, nx: 0, nz: 0 };
  }

  const dist = Math.sqrt(distSq);
  // Pick a stable normal for coincident centres without losing a metre
  // of push-out by pretending the cars are already separated.
  const nx = dist < 1e-4 ? 1 : dx / dist;
  const nz = dist < 1e-4 ? 0 : dz / dist;
  const overlap = minDist - dist + 0.04;
  const rearBump = tryTrafficRearBump(a, b, radB, minDist + 0.04, dx, dz, map, colliders, nearbyVehicles);
  if (rearBump) return { collided: true, impactSpeed: 0, nx, nz, trafficRearBump: true, firstRearBump: rearBump.first,
    bumpSide: rearBump.side, closingSpeed: rearBump.closing };
  rearBumpContacts.delete(b);

  const rawMassA = Math.max(0.18, a.spec?.mass ?? a.mass ?? 1.2);
  const rawMassB = Math.max(0.18, b.spec?.mass ?? b.mass ?? 1.2);
  const bikeA = isTwoWheeler(a);
  const bikeB = isTwoWheeler(b);
  const playerBikeA = bikeA && isPlayerDrivenVehicle(a);
  const playerBikeB = bikeB && isPlayerDrivenVehicle(b);
  // Keep player-driven bikes stable like regular cars during vehicle contact so
  // heavy traffic pushes them smoothly aside instead of flinging or staggering them.
  const massA = playerBikeA ? Math.max(1.0, rawMassA) : rawMassA;
  const massB = playerBikeB ? Math.max(1.0, rawMassB) : rawMassB;
  const lockedA = Boolean(a.damage?.exploded);
  const lockedB = Boolean(b.damage?.exploded);
  const invA = lockedA ? 0.05 : 1 / massA;
  const invB = lockedB ? 0.05 : 1 / massB;
  const invSum = invA + invB || 1;

  // Keep pair push-out clear of static walls. If one side is pinned, transfer
  // its share of the separation to the other vehicle before trying a tangent
  // escape around the contact.
  const safe = (x, z, radius) => canMoveTo(x, z, colliders, radius, 0, map, { allowWater: true });
  const trySeparation = (ax, az, bx, bz) => {
    if (!canDisplaceOffshore(map, a, ax, az) || !canDisplaceOffshore(map, b, bx, bz) ||
        !safe(ax, az, radA) || !safe(bx, bz, radB)) return false;
    a.x = ax;
    a.z = az;
    b.x = bx;
    b.z = bz;
    return true;
  };

  const preferredA = overlap * (invA / invSum);
  const sharesA = [preferredA, overlap, 0, overlap * 0.25, overlap * 0.75];
  let separated = false;
  for (const moveA of sharesA) {
    const moveB = overlap - moveA;
    if (trySeparation(
      a.x - nx * moveA, a.z - nz * moveA,
      b.x + nx * moveB, b.z + nz * moveB
    )) {
      separated = true;
      break;
    }
  }

  if (!separated) {
    // Both normal exits may be blocked (for example, a car pinned between a
    // parked truck and a wall). Use a bounded, deterministic tangent move.
    const tx = -nz;
    const tz = nx;
    const steer = Math.sign(vehicleSteer(escapeInput));
    const forwardAlongTangent = Math.sin(a.heading || 0) * tx + Math.cos(a.heading || 0) * tz;
    const tangentSign = steer || (forwardAlongTangent < 0 ? 1 : -1);
    const tangentDistance = Math.min(2.5, Math.sqrt(Math.max(0, minDist * minDist - dist * dist)) + 0.04);
    const moveA = tangentDistance * (invA / invSum);
    const moveB = tangentDistance * (invB / invSum);
    for (const sign of [tangentSign, -tangentSign]) {
      if (trySeparation(
        a.x - tx * sign * moveA, a.z - tz * sign * moveA,
        b.x + tx * sign * moveB, b.z + tz * sign * moveB
      )) break;
    }
  }

  // Relative velocity along collision normal
  const travelA = a.driftFactor ? a.velHeading : a.heading || 0;
  const travelB = b.driftFactor ? b.velHeading : b.heading || 0;
  const vax = Math.sin(travelA) * (a.speed || 0) + (a.bumpVx || 0);
  const vaz = Math.cos(travelA) * (a.speed || 0) + (a.bumpVz || 0);
  const vbx = Math.sin(travelB) * (b.speed || 0) + (b.bumpVx || 0);
  const vbz = Math.cos(travelB) * (b.speed || 0) + (b.bumpVz || 0);

  const relVn = (vbx - vax) * nx + (vbz - vaz) * nz;
  const impactSpeed = Math.max(0, -relVn);

  if (relVn < 0) {
    const nonPlayerBikeA = bikeA && !playerBikeA;
    const nonPlayerBikeB = bikeB && !playerBikeB;
    const restitution = 0.38;
    const impulse = (-(1 + restitution) * relVn) / invSum;
    const jA = impulse * invA;
    const jB = impulse * invB;

    const NON_PLAYER_BIKE_SCALE = 0.1;

    const applyBikeTumble = (bike, pushX, pushZ, jImpulse, effectScale = NON_PLAYER_BIKE_SCALE) => {
      if (jImpulse < 1.0) return;
      const h = bike.heading || 0;
      // Right vector of bike in XZ plane (forward is (sin h, cos h), right is (cos h, -sin h))
      const rightX = Math.cos(h);
      const rightZ = -Math.sin(h);
      const sideDot = pushX * rightX + pushZ * rightZ;
      const fallSide = Math.abs(sideDot) > 0.12
        ? Math.sign(sideDot)
        : (Math.sin(h + (bike.x || 0) * 0.7) >= 0 ? 1 : -1);

      // Tip onto the side it was pushed toward (~85 degrees)
      bike.fallTarget = fallSide * 1.48;
      bike.fallAngle = fallSide * Math.max(Math.abs(bike.fallAngle || 0), Math.min(0.85, jImpulse * 0.08));

      // Scaled yaw spin so knocked bikes don't helicopter across the road
      const spinKick = clamp((jImpulse * 0.72) * (sideDot >= 0 ? 1 : -1), -15, 15) * effectScale;
      bike.spinVel = clamp((bike.spinVel || 0) + spinKick, -18 * effectScale, 18 * effectScale);

      // Reduced vertical hop (10% of original launch), grounded-only so repeated ticks never chain-launch
      if (jImpulse > 2.2 && effectScale > 0 && (bike.bounceY || 0) <= 0.01) {
        const launchVy = clamp(2.8 + jImpulse * 0.40, 3.2, 10.6) * effectScale;
        bike.bounceVy = Math.max(bike.bounceVy || 0, launchVy);
      }
    };

    if (!lockedA) {
      const capA = nonPlayerBikeA ? 26 * NON_PLAYER_BIKE_SCALE : 16;
      const multA = nonPlayerBikeA ? 1.15 * NON_PLAYER_BIKE_SCALE : 0.72;
      a.bumpVx = clamp((a.bumpVx || 0) - nx * jA * multA, -capA, capA);
      a.bumpVz = clamp((a.bumpVz || 0) - nz * jA * multA, -capA, capA);
      // Heavy vehicle keeps plowing forward; light vehicle loses more forward speed
      const heavyRetention = clamp(massA / (massA + massB), 0.35, 0.88);
      a.speed = (a.speed || 0) * (0.45 + heavyRetention * 0.48);
      if (playerBikeA) {
        a.bounceY = 0;
        a.bounceVy = 0;
        a.fallTarget = 0;
        a.fallAngle = 0;
        a.spinVel = 0;
      } else if (nonPlayerBikeA) {
        applyBikeTumble(a, -nx, -nz, jA, NON_PLAYER_BIKE_SCALE);
      }
    }
    if (!lockedB) {
      const capB = nonPlayerBikeB ? 26 * NON_PLAYER_BIKE_SCALE : 18;
      const multB = nonPlayerBikeB ? 1.2 * NON_PLAYER_BIKE_SCALE : 0.85;
      b.bumpVx = clamp((b.bumpVx || 0) + nx * jB * multB, -capB, capB);
      b.bumpVz = clamp((b.bumpVz || 0) + nz * jB * multB, -capB, capB);
      if (typeof b.knockbackVx === "number" || b.pathId) {
        const kbCap = nonPlayerBikeB ? 26 * NON_PLAYER_BIKE_SCALE : 18;
        const kbMult = nonPlayerBikeB ? 1.2 * NON_PLAYER_BIKE_SCALE : 0.9;
        b.knockbackVx = clamp((b.knockbackVx || 0) + nx * jB * kbMult, -kbCap, kbCap);
        b.knockbackVz = clamp((b.knockbackVz || 0) + nz * jB * kbMult, -kbCap, kbCap);
      }
      const bRetention = clamp(massB / (massA + massB), 0.3, 0.85);
      b.speed = (b.speed || 0) * (0.45 + bRetention * 0.45);
      if (playerBikeB) {
        b.bounceY = 0;
        b.bounceVy = 0;
        b.fallTarget = 0;
        b.fallAngle = 0;
        b.spinVel = 0;
      } else if (nonPlayerBikeB) {
        applyBikeTumble(b, nx, nz, jB, NON_PLAYER_BIKE_SCALE);
      }
    }
  }

  return { collided: true, impactSpeed, nx, nz };
}

/**
 * Advances planar arcade vehicle state by dt seconds with forgiving wall
 * push-out / slide deflection so driving feels lively and cars never get stuck.
 * Mutates state.x, state.z, state.heading, and state.speed in place.
 */
export function stepVehicle(state, input, dt, colliders = [], spec = DEFAULT_VEHICLE_SPEC, map = null) {
  if (isPlaneVehicle(spec)) {
    return stepPlane(state, input, dt, colliders, spec, map);
  }
  if (spec?.id === "helicopter") {
    return stepHelicopter(state, input, dt, colliders, spec, map);
  }
  if (spec?.category === "watercraft") {
    return stepWaterVehicle(state, input, dt, spec, map);
  }
  const clampedDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
  if (clampedDt === 0) {
    return { collided: false, impactSpeed: 0, normalX: 0, normalZ: 0, glancing: false };
  }

  // Immobilized / exploded wrecks cannot drive, only decay any residual bump velocity
  const speedMult =
    (state.engineLocked || state.damage?.exploded)
      ? 0
      : Number.isFinite(state.speedMultiplier)
        ? Math.max(0, state.speedMultiplier)
        : 1;

  if (speedMult <= 0) {
    if (state.driftFactor) resetHandbrakeDrift(state);
    state.speed = 0;
    state.bumpVx = (state.bumpVx || 0) * Math.exp(-8 * clampedDt);
    state.bumpVz = (state.bumpVz || 0) * Math.exp(-8 * clampedDt);
    return { collided: false, impactSpeed: 0, normalX: 0, normalZ: 0, glancing: false };
  }

  const sinking = Boolean(state.sinking || state.state === "sinking");
  // Stop before integrating the average speed, preserving external collision impulses.
  const mapStop = !sinking && input?.mapStop === true;
  if (mapStop) state.speed = 0;
  const startSpeed = state.speed;
  const startHeading = state.heading;
  const serviceBrake = mapStop || (!sinking && input?.serviceBrake === true);
  const throttle = sinking || serviceBrake ? 0 : vehicleThrottle(input);
  const steer = sinking ? 0 : vehicleSteer(input);

  const effectiveMaxSpeed = (spec.maxSpeed ?? DEFAULT_VEHICLE_SPEC.maxSpeed) * speedMult;
  const effectiveReverse = (spec.reverseMax ?? DEFAULT_VEHICLE_SPEC.reverseMax) * Math.max(0.4, speedMult);
  const accel = (spec.accel ?? DEFAULT_VEHICLE_SPEC.accel) * VEHICLE_ACCEL_SCALE * (0.65 + 0.35 * speedMult);
  const brakeDecel = spec.brakeDecel ?? DEFAULT_VEHICLE_SPEC.brakeDecel;
  const drag = spec.drag ?? DEFAULT_VEHICLE_SPEC.drag;
  const turnRate = spec.turnRate ?? DEFAULT_VEHICLE_SPEC.turnRate;
  const guided = input?.roadAssist === true && Number.isFinite(input.steer) && throttle >= 0 &&
    !input.brake && !sinking && !serviceBrake && startSpeed > 0.2;
  // Only the driver's handbrake locks the rear axle. Parked and coasting
  // vehicles also receive brake inputs, as do scripted stops and washes.
  const handbrake = !guided && !sinking && !serviceBrake && !state.washLeft && !state.storyScripted &&
    !isTwoWheeler(spec) && spec.id !== "tank" && isPlayerDrivenVehicle(state);
  let drift;
  if (handbrake && (input?.brake || state.driftFactor)) {
    if (!state.driftFactor) resetHandbrakeDrift(state);
    drift = stepHandbrakeDrift(state, {
      brake: input?.brake, steer, dt: clampedDt,
      baseTurnRate: turnRate * Math.min(1, Math.abs(startSpeed) / 5.2),
    });
  } else if (!guided && state.driftFactor) {
    resetHandbrakeDrift(state);
  }
  // Partial stick travel lets the driver hold a slow speed indefinitely.
  // Easing back coasts toward that speed without snapping or braking.
  const targetSpeed = throttle >= 0 ? throttle * effectiveMaxSpeed : -throttle * effectiveReverse;
  const reachedTarget = throttle > 0 ? state.speed >= targetSpeed : state.speed <= targetSpeed;

  if (sinking) {
    // High water drag slows the sinking car down quickly
    const waterDecay = Math.exp(-3.6 * clampedDt);
    state.speed *= waterDecay;
    if (Math.abs(state.speed) < 0.05) state.speed = 0;
  } else if (handbrake && input?.brake) {
    const decel = brakeDecel * drift.decelScale + drift.scrubDecel;
    state.speed -= Math.sign(state.speed) * Math.min(Math.abs(state.speed), decel * clampedDt);
  } else if (serviceBrake) {
    // The touch brake pedal stops without turning into a drift handbrake.
    state.speed -= Math.sign(state.speed) * Math.min(Math.abs(state.speed), brakeDecel * clampedDt);
  } else if (throttle === 0 || (Math.abs(throttle) < 1 && reachedTarget)) {
    state.speed += clamp(targetSpeed - state.speed, -drag * clampedDt, drag * clampedDt);
  } else if (throttle > 0) {
    // Mobile tuning affects forward acceleration, not target speed or braking.
    const forwardAccel = accel * mobileForwardAccelScale(input?.mobileAccelScale);
    // Accel tapers as speed approaches top speed (launch stays punchy,
    // the last stretch takes a while — no more 0-to-top in one second).
    // Exact integral of dv/dt = accel * (1 - taper * (v/top)^2) so client
    // prediction and server agree at any frame rate.
    // Bikes with launch code keep the original lighter taper.
    if (effectiveMaxSpeed > 0 && state.speed >= 0) {
      const taper = isMotorbike(spec) || hasLaunchWheelie(spec)
        ? LAUNCH_BIKE_ACCEL_TAPER
        : VEHICLE_ACCEL_TAPER;
      const k = Math.sqrt(taper);
      const u = Math.min(0.999, (state.speed * k) / effectiveMaxSpeed);
      const next = Math.atanh(u) + (throttle * forwardAccel * k * clampedDt) / effectiveMaxSpeed;
      state.speed = (effectiveMaxSpeed / k) * Math.tanh(next);
    } else {
      state.speed += throttle * forwardAccel * clampedDt;
    }
    if (throttle < 1) state.speed = Math.min(state.speed, targetSpeed);
  } else {
    const pressure = -throttle;
    const decel = state.speed > 0 ? drag + (brakeDecel - drag) * pressure : accel * 0.72 * pressure;
    state.speed -= decel * clampedDt;
    if (pressure < 1) state.speed = Math.max(targetSpeed, state.speed);
  }

  if (!sinking && !handbrake && !serviceBrake && input?.brake) {
    const sign = Math.sign(state.speed);
    state.speed -= sign * Math.min(Math.abs(state.speed), brakeDecel * 1.25 * clampedDt);
  }

  state.speed = clamp(state.speed, effectiveReverse, effectiveMaxSpeed);

  // Steering changes the body heading and, while sliding, the travel heading.
  const midSpeed = (startSpeed + state.speed) * 0.5;
  const isTank = spec?.id === "tank";
  let travelHeading;
  if (guided) {
    // Bend the path under power, letting the nose lead the direction of
    // travel. Never change speed or snap the car onto a lane.
    const travel = state.driftFactor ? state.velHeading : startHeading;
    const fast = clamp((startSpeed - 7) / 18, 0, 1);
    const sensitivity = 1 - fast * (0.50 - 0.30 * Math.abs(steer));
    const yaw = steer * sensitivity * assistedTurnRate(startSpeed, turnRate) * Math.min(1, startSpeed / 5.2);
    const change = yaw * clampedDt;
    travelHeading = travel + change * 0.5;
    state.velHeading = travel + change;
    // Commit quickly to the next bend, but let the rear settle more
    // gradually across a short straight. Cap the swing on tight hairpins.
    const slip = state.slipAngle || 0;
    const targetSlip = isTank || isTwoWheeler(spec) ? 0 :
      0.58 * Math.tanh(yaw * 0.38) * clamp((midSpeed - 6) / 11, 0, 1);
    const settling = Math.abs(targetSlip) < Math.abs(slip) && targetSlip * slip >= 0;
    const response = settling ? 5 : 11;
    state.slipAngle = slip + (targetSlip - slip) * (1 - Math.exp(-clampedDt * response));
    if (Math.abs(state.slipAngle) < 0.002) state.slipAngle = 0;
    state.heading = state.velHeading + state.slipAngle;
    state.driftFactor = Math.min(1, Math.abs(state.slipAngle) / 0.42);
    state.drifting = state.driftFactor > 0.35;
  } else if (Math.abs(midSpeed) > 0.2 || (isTank && steer !== 0)) {
    // Tracks: a tank pivots in place (~0.7 rad/s) instead of needing speed.
    const speedFactor = isTank
      ? Math.max(0.54, Math.min(1, Math.abs(midSpeed) / 5.2))
      : Math.min(1, Math.abs(midSpeed) / 5.2);
    const driftBoost = drift?.turnBoost ?? (input?.brake && Math.abs(state.speed) > 8 ? 1.28 : 1);
    // Holding Shift wheelies a bike (visual in suspension); steering
    // authority drops while the front wheel is up, as in cars.html.
    const wheelieTurnScale = input?.sprint && canVehicleWheelie(spec)
      && throttle > 0 && state.speed > 2 ? 0.72 : 1;
    const dir = isTank && Math.abs(midSpeed) <= 0.2 ? 1 : midSpeed >= 0 ? 1 : -1;
    // Soften small analog corrections at speed while keeping hard turns
    // available. Keyboard and handbrake turns retain their full range.
    const fast = clamp((Math.abs(midSpeed) - 7) / 18, 0, 1);
    const sensitivity = input?.steer != null && !input.brake
      ? 1 - fast * (0.50 - 0.30 * Math.abs(steer)) : 1;
    state.heading += steer * sensitivity * turnRate * speedFactor * driftBoost * wheelieTurnScale * dir * clampedDt;
  }

  // Bike tumble/bounce/spin integration
  const bike = isTwoWheeler(spec);
  if (bike) {
    if (isPlayerDrivenVehicle(state)) {
      state.bounceY = 0;
      state.bounceVy = 0;
      state.fallAngle = 0;
      state.fallTarget = 0;
      state.spinVel = 0;
    } else {
      if (state.spinVel) {
        state.heading += state.spinVel * clampedDt;
        state.spinVel *= Math.exp(-3.2 * clampedDt);
        if (Math.abs(state.spinVel) < 0.04) state.spinVel = 0;
      }
      if ((state.bounceY || 0) > 0 || (state.bounceVy || 0) !== 0) {
        state.bounceVy = (state.bounceVy || 0) - 22 * clampedDt;
        state.bounceY = (state.bounceY || 0) + state.bounceVy * clampedDt;
        if (state.bounceY <= 0) {
          state.bounceY = 0;
          state.bounceVy = 0;
        }
      }
      // If actively driven with throttle, smoothly right the bike back up
      if (throttle !== 0 && state.fallTarget) {
        state.fallTarget = 0;
      }
      const targetFall = state.fallTarget || 0;
      const curFall = state.fallAngle || 0;
      if (Math.abs(targetFall - curFall) > 0.005) {
        state.fallAngle = curFall + (targetFall - curFall) * Math.min(1, 9.5 * clampedDt);
      } else if (targetFall === 0 && curFall !== 0) {
        state.fallAngle = 0;
      }
    }
  }

  // Decay bump-out impulse smoothly (airborne/tumbling bikes sail across the road)
  const bikeAirborne = bike && (state.bounceY || 0) > 0.05;
  const bikeSliding = bike && Math.abs(state.fallTarget || 0) > 0.1;
  const bumpDecayRate = bikeAirborne ? 1.8 : bikeSliding ? 3.1 : 7.5;
  let bumpVx = (state.bumpVx || 0) * Math.exp(-bumpDecayRate * clampedDt);
  let bumpVz = (state.bumpVz || 0) * Math.exp(-bumpDecayRate * clampedDt);
  if (Math.abs(bumpVx) < 0.05) bumpVx = 0;
  if (Math.abs(bumpVz) < 0.05) bumpVz = 0;

  // Sample the middle of the turn so displacement depends less on frame rate.
  const midHeading = travelHeading ?? (state.driftFactor ? drift.velHeading : (startHeading + state.heading) * 0.5);
  const vx = Math.sin(midHeading) * midSpeed + bumpVx;
  const vz = Math.cos(midHeading) * midSpeed + bumpVz;

  const prevX = state.x;
  const prevZ = state.z;
  let nextX = prevX + vx * clampedDt;
  let nextZ = prevZ + vz * clampedDt;
  const radius = spec.radius ?? DEFAULT_VEHICLE_SPEC.radius;

  let collided = false;
  let maxImpactSpeed = 0;
  let hitNx = 0;
  let hitNz = 0;
  let glancing = false;

  // 1. Multi-pass smooth push-out against static solids (buildings, walls)
  for (let pass = 0; pass < 3; pass++) {
    let anyHit = false;
    const cursor = staticColliderCursor(colliders, radius);
    for (let i = cursor ? cursor(nextX, nextZ, 0) : 0; i < colliders.length;
      i = cursor ? cursor(nextX, nextZ, i + 1) : i + 1) {
      const c = colliders[i];
      if (!c) continue;
      // Tank tracks roll straight over small props (poles, fence posts).
      if (spec?.id === "tank" && (c.halfW ?? 0) < 0.55 && (c.halfD ?? 0) < 0.55) continue;
      // Brush past thin streetlamp poles without stopping the car
      if ((c.halfW ?? 0) < MIN_HARD_COLLIDER_EXTENT && (c.halfD ?? 0) < MIN_HARD_COLLIDER_EXTENT) {
        const poleHit = computeCircleAabbOverlap(nextX, nextZ, radius * 0.55, c);
        if (poleHit) {
          nextX += poleHit.nx * (poleHit.depth * 0.45);
          nextZ += poleHit.nz * (poleHit.depth * 0.45);
          state.speed *= 0.96;
        }
        continue;
      }

      const hit = computeVehicleStaticOverlap(nextX, nextZ, radius, c);
      if (!hit) continue;

      anyHit = true;
      collided = true;
      hitNx = hit.nx;
      hitNz = hit.nz;

      // Push car cleanly outside obstacle with extra margin so it never snags
      nextX += hit.nx * (hit.depth + 0.04);
      nextZ += hit.nz * (hit.depth + 0.04);

      if (pass === 0) {
        // Velocity into wall (positive when moving into obstacle)
        const vIntoWall = -(vx * hit.nx + vz * hit.nz);
        if (vIntoWall > maxImpactSpeed) maxImpactSpeed = vIntoWall;

        // Tangential slide direction along wall
        const tx = -hit.nz;
        const tz = hit.nx;
        const vTan = vx * tx + vz * tz;

        if (Math.abs(vTan) > Math.max(2.0, vIntoWall * 0.48)) {
          // Glancing scrape: slide cleanly along the wall + small bump-out + gentle heading assist!
          glancing = true;
          const slideSign = Math.sign(vTan) || 1;
          const slideHeading = Math.atan2(tx * slideSign, tz * slideSign);
          // A shallow scrape sheds only the component into the wall.
          // Align travel too, so the next drift step won't steer back into it.
          const shallow = !bike && midSpeed > 0 && vIntoWall <= Math.abs(vTan) * 0.5;
          const angleDiff = shortestAngle(state.heading, slideHeading);
          if (shallow) {
            const travel = state.driftFactor ? state.velHeading : state.heading;
            const correction = clamp(shortestAngle(travel, slideHeading), -0.45, 0.45);
            state.heading += correction;
            if (guided || state.driftFactor) state.velHeading = travel + correction;
          } else if (Math.abs(angleDiff) < Math.PI * 0.48) {
            state.heading += clamp(angleDiff * 0.22, -0.18, 0.18);
          }
          state.speed = clamp(
            shallow ? Math.min(state.speed, Math.max(Math.abs(vTan) * 0.99, state.speed * 0.93)) :
              Math.sign(state.speed || 1) * Math.max(Math.abs(vTan) * 0.86, Math.abs(state.speed) * 0.72),
            effectiveReverse,
            effectiveMaxSpeed
          );
          // Outward bump-off helps car peel away from wall and keep driving
          const peel = shallow ? 0.6 : clamp(1.8 + vIntoWall * 0.25, 1.5, 5.2);
          bumpVx += hit.nx * peel;
          bumpVz += hit.nz * peel;
        } else {
          // Head-on or steep hit: bump away from the wall. If the driver is
          // steering, add a small impulse along the wall and turn toward that
          // opening. This gives a pinned car a way to peel out even after its
          // forward speed has been cancelled by repeated contact.
          const bouncePush = clamp(2.4 + vIntoWall * 0.34, 2.2, 7.5);
          const escapePush = steer * Math.min(2.8, 1.1 + bouncePush * 0.22);
          const tx = -hit.nz;
          const tz = hit.nx;
          bumpVx = hit.nx * bouncePush + tx * escapePush;
          bumpVz = hit.nz * bouncePush + tz * escapePush;
          if (steer !== 0) {
            const pinned = throttle > 0 && Math.abs(midSpeed) < 3 && !bike;
            state.heading += steer * (pinned ? Math.min(0.35, turnRate * clampedDt * 2.5) :
              Math.min(0.12, turnRate * clampedDt * 0.65));
          }
          nextX += hit.nx * 0.08;
          nextZ += hit.nz * 0.08;
          state.speed = clamp(-state.speed * 0.22, effectiveReverse * 0.6, effectiveMaxSpeed * 0.4);
        }
      }
    }
    if (!anyHit) break;
  }

  state.x = nextX;
  state.z = nextZ;
  const bumpCap = bike ? 26 : 16;
  state.bumpVx = clamp(bumpVx, -bumpCap, bumpCap);
  state.bumpVz = clamp(bumpVz, -bumpCap, bumpCap);

  if (drift && (!state.driftFactor || state.speed <= 0.5)) resetHandbrakeDrift(state);
  const inWater = isVehicleInWater(nextX, nextZ, map);

  return {
    collided,
    impactSpeed: maxImpactSpeed,
    normalX: hitNx,
    normalZ: hitNz,
    glancing,
    inWater,
  };
}
