import { createMissionEscort, missionEscortArrived, stepMissionEscort } from "./mission-escort.js";
import { VEHICLE_STATE } from "./protocol.js";
import { getVehicleSpec } from "./vehicle-catalog.js";
import { createDamageState, getDamageSpeedMultiplier } from "./vehicle-damage.js";
import { canMoveTo } from "./vehicle-physics.js";

export const ESCORT_CAR_MODEL = "corsaWind";
export const ESCORT_CAR_PAINT = "#299890";

const CAR_RADIUS = getVehicleSpec(ESCORT_CAR_MODEL).radius ?? 1.44;
const isUsable = (car) => !!car && !car.damage?.exploded &&
  car.state !== VEHICLE_STATE.WRECKED && car.state !== VEHICLE_STATE.SINKING;
const validPose = (at) => [at?.x, at?.z, at?.heading].every(Number.isFinite);
const WAITING = Object.freeze({ arrived: false });
const BLOCKED = Object.freeze({ arrived: false, failure: "escort_blocked" });
const LOST = Object.freeze({ arrived: false, failure: "escort_lost" });

/** Isolated Workshop adapter: one visible registry vehicle per escort attempt. */
export function createRoomMissionEscort(room) {
  const spawnedHere = new WeakSet();
  const enabled = () => Boolean(room.docksidePlaytest?.workshop);
  const knownVehicle = (player, entry) => {
    const car = room.vehicles.get(entry?.netId);
    return car?.modelId === ESCORT_CAR_MODEL && car.colorHex === ESCORT_CAR_PAINT &&
      car.missionEscortOwner === player.id ? car : null;
  };
  const groundClear = (x, z) =>
    canMoveTo(x, z, room.colliderGrid.query(x, z, 6), CAR_RADIUS, 1.5, room.map);
  function clear(x, z, ignoreId = null) {
    if (!groundClear(x, z)) return false;
    return !room.vehicles.grid.queryRadius(x, z, 4.5).some((id) => {
      const car = room.vehicles.get(id);
      if (!car || id === ignoreId || car.altitude > 2.5) return false;
      const radius = (car.spec?.radius ?? 1.44) + CAR_RADIUS + .15;
      return Math.hypot(car.x - x, car.z - z) < radius;
    });
  }

  function startingPose(player, leader, run) {
    const previous = run.mission?.steps?.[run.stepIndex - 1]?.anchor;
    const anchor = player.missions?.runner.anchors[previous];
    if (anchor && Math.hypot(leader.x - anchor.x, leader.z - anchor.z) > anchor.radius + 2) return null;
    // Try behind the actual lead car first, then nearby alternatives. Test the
    // short segment back toward the leader, not just the empty starting spot.
    for (const offset of [0, .6, -.6, 1.2, -1.2, 1.8, -1.8, Math.PI]) {
      const direction = leader.heading + Math.PI + offset;
      for (const length of [3.8, 5, 6.3]) {
        const dx = Math.sin(direction) * length, dz = Math.cos(direction) * length;
        const x = leader.x + dx, z = leader.z + dz;
        if (!clear(x, z)) continue;
        if (![.25, .5, .75].every((t) => groundClear(x - dx * t, z - dz * t))) continue;
        return { x, z, heading: leader.heading };
      }
    }
    return null;
  }

  function spawn(player, entry) {
    const at = entry.state;
    if (!validPose(at) || !clear(at.x, at.z)) return null;
    const car = room.vehicles.spawnVehicle({
      modelId: ESCORT_CAR_MODEL, colorHex: ESCORT_CAR_PAINT,
      x: at.x, z: at.z, heading: at.heading, tick: room.tickCount,
      state: VEHICLE_STATE.PARKED,
    });
    car.missionEscortOwner = player.id;
    if (room.docksidePlaytest?.live) car.storyVehicleOwner = player.id;
    car.missionEscortLocked = !entry.repaired;
    if (!entry.repaired) {
      car.damage.hp = Math.ceil(car.damage.maxHp * .44);
      car.damage.stage = "smoke";
      car.speedMultiplier = getDamageSpeedMultiplier(car.damage.stage);
    }
    entry.netId = car.netId;
    spawnedHere.add(entry);
    return car;
  }

  function restore(player, run) {
    if (!enabled() || !run.escort) return null;
    const entry = run.escort;
    const car = knownVehicle(player, entry);
    if (car) {
      spawnedHere.add(entry);
      return isUsable(car) ? car : null;
    }
    // A missing car in the same room was destroyed or removed, not rejoined.
    return spawnedHere.has(entry) ? null : spawn(player, entry);
  }

  function step(player, run, target, dt) {
    if (!enabled() || !target || !run) return WAITING;
    const leader = room.vehicles.get(player.vehicleId);
    const playerDriving = !!leader && leader.driverId === player.id && !leader.missionEscortLocked;
    if (!run.escort) {
      if (!playerDriving || !isUsable(leader)) return WAITING;
      const start = startingPose(player, leader, run);
      if (!start) return BLOCKED;
      run.escort = { state: createMissionEscort(start), netId: null, repaired: false };
    }

    const entry = run.escort;
    const car = restore(player, run);
    if (!car) return LOST;
    if (entry.repaired) return { arrived: missionEscortArrived(carPose(entry, car), target) };
    if (car.driverId != null) return LOST;

    // Honor physical displacement from other vehicles; never snap the registry
    // car back to a separate simulation pose after it has been bumped.
    const state = entry.state;
    const previousSpeed = car.speed;
    const previousX = car.x, previousZ = car.z, previousHeading = car.heading;
    Object.assign(state, { x: car.x, z: car.z, heading: car.heading });
    stepMissionEscort(state, playerDriving ? leader : null, dt, {
      canMoveTo: (x, z) => clear(x, z, car.netId),
    });
    if (state.failure) return state.failure === "blocked" ? BLOCKED : LOST;

    const arrived = missionEscortArrived(state, target);
    Object.assign(car, { x: state.x, z: state.z, heading: state.heading, speed: arrived ? 0 : state.speed });
    if (arrived) {
      state.speed = 0;
      entry.repaired = true;
      car.missionEscortLocked = false;
      car.damage = createDamageState(car.spec.maxHp, { graceHits: 4 });
      car.speedMultiplier = 1;
      car.parkingSpot = { x: car.x, z: car.z, heading: car.heading };
    }
    if (arrived || car.x !== previousX || car.z !== previousZ ||
        car.heading !== previousHeading || car.speed !== previousSpeed) {
      car.dirtyTick = room.tickCount;
      room.vehicles.grid.upsert(car.netId, car.x, car.z);
    }
    return { arrived };
  }

  function cleanup(player, run, {restart=false}={}) {
    if (!enabled() || !run?.escort || (run.escort.repaired&&!restart)) return;
    const car = knownVehicle(player, run.escort);
    if (car && car.driverId == null) room.vehicles.removeVehicle(car.netId);
    else if(car&&restart&&car.driverId===player.id)car.retireMissionEscort=true;
  }

  return { step, cleanup, restore };
}

function carPose(entry, car) {
  return { ...entry.state, x: car.x, z: car.z };
}
