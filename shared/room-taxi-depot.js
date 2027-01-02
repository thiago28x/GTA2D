import { VEHICLE_STATE } from "./protocol.js";
import { taxiDepotLocation } from "./vice-key-locations.js";
import { canMoveTo } from "./vehicle-physics.js";
import { getVehicleSpec } from "./vehicle-catalog.js";

const modelId = "yellowTaxiCab";
const spec = getVehicleSpec(modelId);
export const DEPOT_CAB_PAINT = "#f5bc2f";
const usable = (car) => car && !car.damage?.exploded
  && ![VEHICLE_STATE.WRECKED, VEHICLE_STATE.SINKING].includes(car.state);

export function createRoomTaxiDepot(room) {
  const site = taxiDepotLocation(room.map);
  if (!site) return null;
  const reserved = (player, run) => {
    const car = room.vehicles.get(run?.depotCabId);
    return car?.depotCabOwner === player.id ? car : null;
  };

  function pose(player, run) {
    const car = reserved(player, run);
    return usable(car) ? { x: car.x, z: car.z, heading: car.heading } : null;
  }

  function clearStall({ x, z }) {
    if (!canMoveTo(x, z, room.colliderGrid.query(x, z, spec.radius + 1), spec.radius, 0.15, room.map)) return false;
    for (const car of room.vehicles.vehicles.values()) {
      if (Math.hypot(car.x - x, car.z - z) < (car.depotCabOwner ? 2.45 : 3.2)) return false;
    }
    return true;
  }

  function step(player, run) {
    let car = reserved(player, run);
    if (run.depotCabId != null && !usable(car)) return { failure: "depot_cab_lost" };
    if (car) {
      if (run.stepIndex === 0) run.depotCabObjective = { x: car.x, z: car.z, radius: 4 };
      return { driving: player.vehicleId === car.netId && car.driverId === player.id };
    }
    if ((run.depotCabRetryAt ?? 0) > room.tickCount) return null;
    run.depotCabRetryAt = room.tickCount + 30;

    // Restore an interrupted trip first. Otherwise use an available fleet cab
    // before creating a mission vehicle in a vacant bay.
    const resume = run.depotCabPose && clearStall(run.depotCabPose);
    if (!resume) {
      car = [...room.vehicles.vehicles.values()].find(v =>
        v.modelId === modelId && usable(v) && v.state === VEHICLE_STATE.PARKED &&
        v.driverId == null && !v.depotCabOwner && !v.ownerId && !v.ownedVehicleId &&
        !v.storyScripted && v.parkingSpot && site.stalls.some(s =>
          Math.hypot(v.x - s.x, v.z - s.z) < .1 &&
          Math.hypot(v.parkingSpot.x - s.x, v.parkingSpot.z - s.z) < .1));
    }
    if (car) {
      room.vehicles.detachParkingSpot(car);
    } else {
      const spawn = resume ? run.depotCabPose : site.stalls.find(clearStall);
      if (!spawn) return null;
      car = room.vehicles.spawnVehicle({ modelId, colorHex: DEPOT_CAB_PAINT, ...spawn, tick: room.tickCount });
    }
    car.depotCabOwner = player.id;
    run.depotCabId = car.netId;
    run.depotCabPose = null;
    run.depotCabObjective = { x: car.x, z: car.z, radius: 4 };
    if (run.ride?.rebind) run.ride.vehicleId = car.netId;
    return { changed: true, driving: false };
  }

  function cleanup(player, run) {
    const car = reserved(player, run);
    if (!car) return;
    if (car.driverId === player.id) car.retireDepotCab = true;
    else room.vehicles.removeVehicle(car.netId);
  }

  function pause(player, run) {
    if (run?.status === "active") run.depotCabPose = pose(player, run) ?? run.depotCabPose ?? null;
    const shift = player.missions?.taxiShift;
    if (shift) {
      const activeFarePose = run?.attemptId && run.status === "active" ? run.depotCabPose : null;
      shift.depotCabPose = activeFarePose ?? pose(player, shift) ?? shift.depotCabPose ?? null;
    }
    for (const car of room.vehicles.vehicles.values()) {
      if (car.depotCabOwner === player.id && car.driverId == null) room.vehicles.removeVehicle(car.netId);
    }
  }

  return { step, cleanup, pause, pose };
}
