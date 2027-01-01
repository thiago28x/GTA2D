import { PLAYER_MODE } from "./protocol.js";
import { isPlayerInWater, tryPlayerMoveTo, findSafeVehicleExitPoint } from "./player-physics.js";
import {
  FOLLOW_GAP, COMPANION_PICKUP, companionBoardingPath, companionBoardingPoint,
  companionExitPoints, companionTravelDistance, followCompanionPoint, walkCompanionToDoor,
} from "./companions.js";

// One state per follower. The caller owns invitations, seat reservations and
// story events. Only locally simulated NPCs should be advanced here.
export function createPartyFollower(actor, map, collidersAt, regroup) {
  const trail = [];
  const spacing = .35, recoveryDistance = 12;
  let stalled = 0, anchorX, anchorZ;
  const options = {map};
  function canStep(point) {
    const {x,z} = point;
    const move = tryPlayerMoveTo(x,z,collidersAt(x,z),undefined,undefined,undefined,options);
    if (move.ok) point.elevY = move.elevY;
    return move.ok;
  }
  let lastX, lastZ, lastElevation, swimming;
  function animate(moving,dt,running=false) {
    if (actor.x!==lastX || actor.z!==lastZ || actor.elevY!==lastElevation) {
      swimming = !(actor.elevY > .05) && isPlayerInWater(actor.x,actor.z,undefined,map);
      lastX=actor.x;
      lastZ=actor.z;
      lastElevation=actor.elevY;
    }
    actor.mode = swimming ? PLAYER_MODE.SWIMMING : PLAYER_MODE.ON_FOOT;
    actor.pose = swimming ? (moving ? "swim" : "swim_idle") : (moving ? (running ? "run" : "walk") : "idle");
    actor.animPhase += dt * (swimming ? (moving ? 7.2 : 2.4) : (moving ? (running ? 7.6 : 8.32) : 1.4));
  }
  function reset() {
    trail.length = stalled = 0;
    lastX = anchorX = undefined;
    actor.elevY = 0;
  }
  function waterRegroup(leader) {
    for (const point of companionExitPoints(leader)) {
      if (isPlayerInWater(point.x,point.z,undefined,map) &&
          tryPlayerMoveTo(point.x,point.z,collidersAt(point.x,point.z),undefined,undefined,undefined,
            {map,allowWater:true,fromX:leader.x,fromZ:leader.z}).ok) return point;
    }
    return {x:leader.x,z:leader.z};
  }
  function follow(leader, dt) {
    if (leader.animState === "falling") {
      // The player falls independently. Wait at the landing site, not at flight altitude.
      animate(false,dt);
      return;
    }
    const inWater = leader.mode===PLAYER_MODE.SWIMMING;
    options.allowWater = inWater || actor.mode===PLAYER_MODE.SWIMMING;
    const distance = Math.hypot(actor.x-leader.x,actor.z-leader.z);
    const last = trail.at(-1);
    if (!last || Math.hypot(last.x-leader.x,last.z-leader.z) >= spacing)
      trail.push({x:leader.x,z:leader.z});
    // Retain the last few steps into the stair entrance even at walking pace.
    const crossing = inWater !== (actor.mode===PLAYER_MODE.SWIMMING);
    const gap = crossing ? .35 : FOLLOW_GAP;
    if (distance <= gap + 1e-6) {
      while (trail.length > Math.ceil(FOLLOW_GAP/spacing)) trail.shift();
      stalled = 0;
      anchorX = undefined;
      animate(false,dt);
      return;
    }
    // Limit history to the same travel distance as long-range recovery.
    while (trail.length > Math.ceil(recoveryDistance/spacing)) trail.shift();
    while (trail.length && Math.hypot(actor.x-trail[0].x,actor.z-trail[0].z) < .22)
      trail.shift();
    if (anchorX == null || Math.hypot(actor.x-anchorX,actor.z-anchorZ) > Math.min(.9,leader.speed || .9)) {
      stalled = 0;
      anchorX = actor.x;
      anchorZ = actor.z;
    } else stalled += dt;
    if (distance > recoveryDistance || stalled > 2.5) {
      const spot = inWater ? waterRegroup(leader) : leader.elevY > 0 ? {x:leader.x,z:leader.z,elevY:leader.elevY} : regroup(leader);
      if (spot) {
        reset();
        Object.assign(actor,spot);
        animate(false,dt);
        return;
      }
    }
    // Spend the whole stride across trail turns, even when one frame spans
    // several samples. Probe each short step for stair height and collision.
    let remaining = Math.min(distance-gap,companionTravelDistance(leader,dt));
    let moving = false;
    while (remaining > 1e-6) {
      const target = trail[0] ?? leader;
      const span = Math.hypot(target.x-actor.x,target.z-actor.z);
      if (span < 1e-6) {
        if (!trail.length) break;
        trail.shift();
        continue;
      }
      options.elevY = actor.elevY;
      options.fromX = actor.x;
      options.fromZ = actor.z;
      const step = Math.min(remaining,span,spacing);
      if (!followCompanionPoint(actor,target,step,canStep,null,0)) break;
      moving = true;
      remaining -= step;
      if (step===span && Math.hypot(target.x-actor.x,target.z-actor.z)>1e-6) break;
    }
    animate(moving,dt,leader.animState==="run");
  }
  return {follow,reset};
}

// Include the driver as an obstacle so both swimmers get distinct landing points.
export function partyWaterExit(vehicle,leader,colliders,map) {
  const driver = {x:leader.x,z:leader.z,halfW:.42,halfD:.42};
  return findSafeVehicleExitPoint(vehicle,colliders,undefined,[driver],map,{preferWater:true});
}

export function partyExitPoint(vehicle, safe, driver=null) {
  for (const point of companionExitPoints(vehicle)) {
    if (driver && Math.hypot(point.x-driver.x,point.z-driver.z)<.85) continue;
    if (safe(point)) return point;
  }
  return null;
}

export function beginPartyBoarding(actor, vehicle, at) {
  actor.elevY = 0;
  const category = vehicle.spec?.category ?? vehicle.category;
  if (category==="watercraft" || category==="aircraft") {
    // Board directly from the swimmer's actual position, without a walk across water.
    return {at,walkMs:0,direct:true};
  }
  actor.pose = "walk";
  return {...companionBoardingPath(actor,vehicle), at, start:{x:actor.x,z:actor.z}};
}

export function passengerProgress(elapsed, walkMs, seatMs = COMPANION_PICKUP.seatMs) {
  return Math.min(1,Math.max(0,(elapsed-walkMs)/seatMs));
}

export function syncPartyRider(actor, vehicle, dt=0) {
  const speed = Math.abs(vehicle.speed || 0);
  actor.animPhase += dt * (speed <= .8 ? 1.8 : 3.2 + Math.min(4,speed*.14));
  actor.x = vehicle.x;
  actor.z = vehicle.z;
  actor.heading = vehicle.heading;
}

export function advancePartyBoarding(actor, vehicle, board, now, dt) {
  if (Math.abs(vehicle.speed)>3 && now-board.at < board.walkMs) board.at = now-board.walkMs;
  const elapsed = now-board.at;
  if (elapsed < board.walkMs) {
    walkCompanionToDoor(actor,vehicle,board,elapsed,dt);
    return false;
  }
  const t = passengerProgress(elapsed,board.walkMs);
  const vehicleId = vehicle.netId ?? vehicle.id;
  actor.pose = "idle";
  if (t < 1) {
    if (!board.direct) Object.assign(actor,companionBoardingPoint(vehicle,board.door));
    else if (actor.mode===PLAYER_MODE.SWIMMING) actor.pose="swim_idle";
    actor.heading = vehicle.heading+Math.PI/2;
    actor.companionBoarding = {vehicleId,t};
    return false;
  }
  actor.companionBoarding = null;
  actor.inVehicle = true;
  actor.mode = PLAYER_MODE.IN_VEHICLE;
  actor.vehicleId = vehicleId;
  syncPartyRider(actor,vehicle);
  return true;
}

export function detachPartyRider(actor) {
  actor.inVehicle = false;
  actor.mode = PLAYER_MODE.ON_FOOT;
  actor.vehicleId = actor.companionBoarding = null;
}
