import { DOCKSIDE_CAR_ID, DOCKSIDE_CAR_COLOR } from "./dockside-playtest.js";
import { stepDocksideStage } from "./dockside-mission.js";
import { VEHICLE_STATE } from "./protocol.js";

/**
 * Room authority for Dockside Drop stages: resolves the player's loaner
 * van (live story) or the reserved playtest van, then runs the pure stage
 * state machine in shared/dockside-mission.js.
 */
export function createRoomDockside(room) {
  function loanerVan(player) {
    const vehicles = [...room.vehicles.vehicles.values()];
    const usable = (v) => v && ![VEHICLE_STATE.WRECKED, VEHICLE_STATE.SINKING].includes(v.state);
    if (room.docksidePlaytest?.live) {
      return vehicles.find((v) => v.storyLoaner && v.storyVehicleOwner === player.id && usable(v)) ?? null;
    }
    return vehicles.find((v) => v.modelId === DOCKSIDE_CAR_ID && v.colorHex === DOCKSIDE_CAR_COLOR && usable(v)) ?? null;
  }

  return {
    step(player, run, stage, target, dt) {
      let van = loanerVan(player);
      // A wrecked or lost van must never soft-lock the job: respawn the
      // loaner at the marina while the player still needs it.
      if (!van && stage !== "meet" && room.docksidePlaytest?.live) {
        van = room.spawnStoryLoaner(player);
      }
      // Generic rooms have no reserved loaner; any cargo van the player
      // is driving counts so the job can never soft-lock on identity.
      if (!van && player.vehicleId != null) {
        const driven = room.vehicles.get(player.vehicleId);
        if (driven?.modelId === DOCKSIDE_CAR_ID) van = driven;
      }
      const drivingVan = !!van && player.vehicleId === van.netId;
      return stepDocksideStage(player, run, stage, {
        now: Date.now(),
        dtMs: dt * 1000,
        target,
        drivingVan,
        vanPos: van ? { x: van.x, z: van.z } : null,
        vanSpeed: van?.speed ?? 0,
        timeLimitSec: run.mission.steps[run.stepIndex]?.modifiers?.timeLimitSec,
        elapsedSec: run.elapsed,
      });
    },
    cleanup(player, run) {
      if (run?.dockside) run.dockside.caption = null;
    },
  };
}
