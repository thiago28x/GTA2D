import {
  COMPANION_PICKUP, companionBoardingPath, companionBoardingPoint, companionExitPoints,
  followCompanionPoint, hasCompanionSeat, walkCompanionToDoor,
} from "../shared/companions.js";
import { canMoveTo } from "../shared/vehicle-physics.js";
import { TRAVIS_CAR_MISSION } from "../shared/wake-up-broke.js";

// Named story actors are local to the player's story, including in multiplayer.
// Borrow Luana's existing body and leave her normal patrol paused until release.
export function createLuanaCompanion(bodies, entries, map, colliders) {
  const body = bodies.find(b => b.npcId === "luana-caminos");
  const safe = p => canMoveTo(p.x, p.z, colliders, .4, .52, map);
  let home, car, board, stalled = 0, lastX, lastZ;

  function regroup(player) {
    for (const p of companionExitPoints(player)) if (safe(p)) return p;
    return {x: player.x, z: player.z};
  }

  function exit(player) {
    let spot;
    if (body.inVehicle || body.companionBoarding) {
      for (const p of companionExitPoints(car)) if (safe(p)) { spot = p; break; }
      Object.assign(body, spot ?? regroup(player));
    }
    car = board = null;
    body.inVehicle = false;
    body.vehicleId = body.companionBoarding = null;
    stalled = 0;
  }

  function ride(vehicle, dt) {
    const id = vehicle.netId ?? vehicle.id;
    if (!car) {
      car = vehicle;
      board = {...companionBoardingPath(body, car), start: {x:body.x, z:body.z}, elapsed:0};
      // A restored checkpoint may already be driving on the other side of town.
      if (Math.hypot(body.x-car.x, body.z-car.z) > 12)
        board.elapsed = board.walkMs + COMPANION_PICKUP.seatMs;
    }
    if (!body.inVehicle) {
      // If the driver pulls away, finish boarding instead of chasing a moving door.
      board.elapsed += dt * 1000;
      if (Math.abs(car.speed) > 3) board.elapsed = Math.max(board.elapsed, board.walkMs);
      if (board.elapsed < board.walkMs) {
        walkCompanionToDoor(body, car, board, board.elapsed, dt);
        return;
      }
      body.pose = "idle";
      const t = (board.elapsed - board.walkMs) / COMPANION_PICKUP.seatMs;
      if (t < 1) {
        Object.assign(body, companionBoardingPoint(car, board.door));
        body.companionBoarding ??= [id, 0];
        body.companionBoarding[1] = t;
        return;
      }
      body.companionBoarding = null;
      body.inVehicle = true;
      body.vehicleId = id;
    }
    body.x = car.x;
    body.z = car.z;
    body.heading = car.heading;
  }

  return {
    get boarded() { return !!body?.inVehicle; },
    get speaker() {
      if (!home) return null;
      const riding = body.inVehicle || body.companionBoarding;
      const root = riding ? car.group : entries.get(body.id)?.built.group;
      return root ? {root, height: riding ? 2.1 : 2.4} : null;
    },
    update(run, player, dt, disabled) {
      if (!body) return;
      if (disabled || run?.missionId !== TRAVIS_CAR_MISSION || run.status !== "active") {
        if (home) {
          exit(player);
          Object.assign(body, home);
          delete body.storyPassenger;
          home = null;
        }
        return;
      }
      if (!home) {
        home = {x:body.x, z:body.z, heading:body.heading, pose:body.pose};
        body.storyPassenger = true;
      }
      const vehicle = player.isInVehicle && !player.vehicle.damage?.exploded &&
        hasCompanionSeat(player.vehicle.carId) ? player.vehicle : null;
      if (car && vehicle !== car) exit(player);
      if (vehicle) return ride(vehicle, dt);
      if (player.isInVehicle) { body.pose = "idle"; return; }
      const distance = Math.hypot(body.x-player.x, body.z-player.z);
      if (distance < 1.8 || lastX == null || Math.hypot(body.x-lastX, body.z-lastZ) > .9) {
        stalled = 0;
        lastX = body.x;
        lastZ = body.z;
      }
      else stalled += dt;
      if (distance > 12 || stalled > 2.5) {
        Object.assign(body, regroup(player));
        stalled = 0;
      }
      const walking = followCompanionPoint(body, player, dt, safe);
      body.pose = walking ? "walk" : "idle";
      body.animPhase += dt * (walking ? 6 : 2);
    },
  };
}
