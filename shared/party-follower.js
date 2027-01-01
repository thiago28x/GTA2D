import { tryPlayerMoveTo } from "./player-physics.js";
import {
  FOLLOW_GAP, COMPANION_PICKUP, companionBoardingPath, companionBoardingPoint,
  companionExitPoints, followCompanionPoint, walkCompanionToDoor,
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
  function reset() {
    trail.length = stalled = 0;
    anchorX = undefined;
    actor.elevY = 0;
  }
  function follow(leader, dt) {
    const distance = Math.hypot(actor.x-leader.x,actor.z-leader.z);
    const last = trail.at(-1);
    if (!last || Math.hypot(last.x-leader.x,last.z-leader.z) >= spacing)
      trail.push({x:leader.x,z:leader.z});
    // Retain the last few steps into the stair entrance even at walking pace.
    if (distance <= FOLLOW_GAP) {
      while (trail.length > Math.ceil(FOLLOW_GAP/spacing)) trail.shift();
      stalled = 0;
      anchorX = undefined;
      actor.pose = "idle";
      actor.animPhase += dt*2;
      return;
    }
    // Limit history to the same travel distance as long-range recovery.
    while (trail.length > Math.ceil(recoveryDistance/spacing)) trail.shift();
    while (trail.length && Math.hypot(actor.x-trail[0].x,actor.z-trail[0].z) < .22)
      trail.shift();
    if (anchorX == null || Math.hypot(actor.x-anchorX,actor.z-anchorZ) > .9) {
      stalled = 0;
      anchorX = actor.x;
      anchorZ = actor.z;
    } else stalled += dt;
    if (distance > recoveryDistance || stalled > 2.5) {
      const spot = leader.elevY > 0 ? {x:leader.x,z:leader.z,elevY:leader.elevY} : regroup(leader);
      if (spot) {
        reset();
        Object.assign(actor,spot);
        actor.pose = "idle";
        return;
      }
    }
    options.elevY = actor.elevY;
    options.fromX = actor.x;
    options.fromZ = actor.z;
    const target = trail[0] ?? leader;
    const moving = followCompanionPoint(actor,target,dt,canStep,null,0,distance);
    actor.pose = moving ? "walk" : "idle";
    actor.animPhase += dt * (moving ? 6 : 2);
  }
  return {follow,reset};
}

export function partyExitPoint(vehicle, safe) {
  for (const point of companionExitPoints(vehicle)) if (safe(point)) return point;
  return null;
}

export function beginPartyBoarding(actor, vehicle, at) {
  actor.pose = "walk";
  actor.elevY = 0;
  return {...companionBoardingPath(actor,vehicle), at, start:{x:actor.x,z:actor.z}};
}

export function passengerProgress(elapsed, walkMs, seatMs = COMPANION_PICKUP.seatMs) {
  return Math.min(1,Math.max(0,(elapsed-walkMs)/seatMs));
}

export function syncPartyRider(actor, vehicle) {
  actor.x = vehicle.x;
  actor.z = vehicle.z;
  actor.heading = vehicle.heading;
}

export function advancePartyBoarding(actor, vehicle, board, now, dt) {
  const elapsed = now-board.at;
  if (elapsed < board.walkMs) {
    walkCompanionToDoor(actor,vehicle,board,elapsed,dt);
    return false;
  }
  const t = passengerProgress(elapsed,board.walkMs);
  const vehicleId = vehicle.netId ?? vehicle.id;
  actor.pose = "idle";
  if (t < 1) {
    Object.assign(actor,companionBoardingPoint(vehicle,board.door));
    actor.heading = vehicle.heading+Math.PI/2;
    actor.companionBoarding = {vehicleId,t};
    return false;
  }
  actor.companionBoarding = null;
  actor.inVehicle = true;
  actor.vehicleId = vehicleId;
  syncPartyRider(actor,vehicle);
  return true;
}

export function detachPartyRider(actor) {
  actor.inVehicle = false;
  actor.vehicleId = actor.companionBoarding = null;
}
