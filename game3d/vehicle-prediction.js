import { restoreHandbrakeDrift } from "../shared/handbrake-drift.js";
import { stepVehicle, resolveVehiclePairCollision } from "../shared/vehicle-physics.js";
import { VEHICLE_STATE } from "../shared/protocol.js";

// Keep replay independent of render meshes and vehicle damage effects.
export function replayDriving(v, serverState, pendingInputs, vehicles, colliders, map) {
  const sim = {
    spec: v.spec,
    state: VEHICLE_STATE.DRIVEN,
    driverNetId: v.driverNetId || 1,
    washLeft: serverState.wash ?? 0,
    x: serverState.x,
    z: serverState.z,
    heading: serverState.h,
    speed: serverState.s || 0,
    altitude: serverState.y ?? 0,
    flightPhase: v.spec?.id === "helicopter"
      ? ((serverState.y ?? 0) > 0 ? "airborne" : "grounded")
      : serverState.fp || ((serverState.y ?? 0) > 0 ? (v.flightPhase || "cruise") : "water"),
    rotorSpool: (serverState.y ?? 0) > 0.05 ? 1 : (v.rotorSpool ?? 0),
    bumpVx: serverState.bx ?? 0,
    bumpVz: serverState.bz ?? 0,
    damage: v.damage,
    speedMultiplier: v.speedMultiplier,
  };

  restoreHandbrakeDrift(sim, serverState.df, serverState.dl);

  // Replay contacts against copies. Replaying throttle alone can put the
  // predicted car several metres through a parked vehicle after a crash.
  const nearby = [];
  const seconds = pendingInputs.reduce((total, input) => total + input.dt, 0);
  const horizon = 8 + seconds * (v.spec.maxSpeed + 16);
  for (const other of vehicles) {
    if (other === v || Math.abs(other.targetX - sim.x) > horizon ||
        Math.abs(other.targetZ - sim.z) > horizon) continue;
    nearby.push({
      other, spec: other.spec, x: other.targetX, z: other.targetZ,
      speed: other.targetSpeed, heading: other.targetHeading,
      bumpVx: other.targetBumpX ?? 0, bumpVz: other.targetBumpZ ?? 0,
      driftFactor: other.driftFactor, velHeading: other.velHeading,
      netState: other.netState,
      driverNetId: other.driverNetId || 0,
      riderDead: Boolean(other.riderDead),
      ownerEjected: Boolean(other.ownerEjected),
      coasting: other.netState === VEHICLE_STATE.COASTING,
    });
  }
  for (const input of pendingInputs) {
    stepVehicle(sim, input, input.dt, colliders, v.spec, map);
    for (const body of nearby) {
      if ((sim.altitude || 0) > 3.5 || (body.altitude || 0) > 3.5) continue;
      const hit = resolveVehiclePairCollision(sim, body, map, colliders, input, nearby);
      if (hit.collided && body.other.netState === VEHICLE_STATE.PARKED) body.coasting = true;
      if (body.coasting) stepVehicle(body, { brake: true }, input.dt, colliders, body.spec, map);
    }
  }
  for (const body of nearby) {
    if (body.coasting) {
      const { x, z, bumpVx, bumpVz, speed } = body;
      body.other.contactTarget = { x, z, bumpVx, bumpVz, speed };
    }
  }
  return sim;
}
