import { createPartyFollower, partyWaterExit, partyExitPoint, beginPartyBoarding, advancePartyBoarding, syncPartyRider, detachPartyRider } from "../shared/party-follower.js";
import { canCarryPartyMember } from "../shared/companions.js";
import { canMoveTo } from "../shared/vehicle-physics.js";
import { TRAVIS_CAR_MISSION } from "../shared/wake-up-broke.js";

// Named story actors are local to the player's story, including in multiplayer.
// Borrow Luana's existing body and leave her normal patrol paused until release.
export function createLuanaCompanion(bodies, entries, map, colliders) {
  const body = bodies.find(b => b.npcId === "luana-caminos");
  const safe = p => canMoveTo(p.x, p.z, colliders, .4, .52, map);
  let home, car, board, elapsed;
  const regroup = player => partyExitPoint(player,safe) ?? {x:player.x,z:player.z};
  const follower = createPartyFollower(body,map,()=>colliders,regroup);

  function exit(player) {
    if (car) Object.assign(body,player.isSwimming
      ? partyWaterExit(car,player,colliders,map)
      : partyExitPoint(car,safe,player) ?? regroup(player));
    car = board = null;
    detachPartyRider(body);
    follower.reset();
    if (player.isSwimming) {
      body.mode = "swim";
      body.pose = "swim_idle";
    } else body.pose = "idle";
  }

  function ride(vehicle,dt) {
    if (!car) {
      car = vehicle;
      follower.reset();
      board = beginPartyBoarding(body,car,0);
      // Restored story checkpoints may start across town.
      const far = Math.hypot(body.x-car.x,body.z-car.z)>12;
      elapsed = far ? (board.direct ? Infinity : board.walkMs) : 0;
    }
    if (body.inVehicle) return syncPartyRider(body,car,dt);
    elapsed += dt*1000;
    advancePartyBoarding(body,car,board,elapsed,dt);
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
        home = {x:body.x, z:body.z, heading:body.heading, pose:body.pose, mode:body.mode, floorY:body.floorY, elevY:body.elevY};
        body.floorY = null;
        body.storyPassenger = true;
      }
      const vehicle = player.isInVehicle && canCarryPartyMember(player.vehicle) ? player.vehicle : null;
      if (car && vehicle !== car) exit(player);
      if (vehicle) return ride(vehicle, dt);
      if (player.isInVehicle) { body.pose = body.mode==="swim" ? "swim_idle" : "idle"; return; }
      follower.follow(player,dt);
    },
  };
}
