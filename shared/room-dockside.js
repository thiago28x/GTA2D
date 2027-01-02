import { DOCKSIDE_CAR_ID, DOCKSIDE_CAR_COLOR } from "./dockside-playtest.js";
import { stepDocksideStage } from "./dockside-mission.js";
import { createDocksideChase, stepDocksideChase, docksideChaseView } from "./dockside-chase.js";
import { getDamageSpeedMultiplier } from "./vehicle-damage.js";
import { encodeMessage, S2C, VEHICLE_STATE } from "./protocol.js";

/**
 * Room authority for Dockside Drop stages: resolves the player's loaner
 * van (live story) or the reserved playtest van, then runs the pure stage
 * state machine in shared/dockside-mission.js.
 */
export function createRoomDockside(room) {
  const usable = v => v && v.modelId === DOCKSIDE_CAR_ID && !v.damage?.exploded &&
    v.damage?.stage !== "burning" && ![VEHICLE_STATE.WRECKED, VEHICLE_STATE.SINKING].includes(v.state);
  function loanerVan(player) {
    const vehicles = room.vehicles.vehicles.values();
    if (!room.docksidePlaytest && player.vehicleId != null) {
      const driven = room.vehicles.get(player.vehicleId);
      if (usable(driven)) return driven;
    }
    if (room.docksidePlaytest?.live) {
      for (const v of vehicles) if (v.storyLoaner && v.storyVehicleOwner === player.id && usable(v)) return v;
      return null;
    }
    for (const v of vehicles) if (!v.storyVehicleOwner && v.colorHex === DOCKSIDE_CAR_COLOR && usable(v)) return v;
    return null;
  }

  return {
    step(player, run, stage, target, dt) {
      const delivery = stage === "delivery";
      const bound = run.docksideVanId != null ? room.vehicles.vehicles.get(run.docksideVanId) : null;
      if (bound?.storyVehicleOwner && bound.storyVehicleOwner !== player.id) return {failure:"van_lost"};
      if (delivery && (player.pendingRespawn || player.law?.hp <= 0)) return {failure:"driver_lost"};
      // Only a restored checkpoint may bind a newly allocated network ID.
      if ((delivery || stage === "load") && run.docksideVanId != null && !usable(bound)) return {failure:"van_lost"};
      let van = usable(bound) ? bound : loanerVan(player);
      if (delivery && !van) return {failure:"van_lost"};
      // A wrecked or lost van must never soft-lock the job: respawn the
      // loaner at the marina while the player still needs it.
      if (!van && stage !== "meet" && room.docksidePlaytest?.live) {
        van = room.spawnStoryLoaner(player);
      } else if(!van&&stage!=="meet"&&room.docksidePlaytest?.car){
        // Isolated Workshop retries must recover a destroyed reserved van
        // too; resetParkedVehicle refuses to remove a driven vehicle.
        van=room.vehicles.resetParkedVehicle(room.docksidePlaytest.car,room.tickCount)||null;
      }
      // Generic rooms have no reserved loaner; any cargo van the player
      // is driving counts so the job can never soft-lock on identity.
      if (!room.docksidePlaytest && !van && player.vehicleId != null) {
        const driven = room.vehicles.get(player.vehicleId);
        if (driven?.modelId === DOCKSIDE_CAR_ID) van = driven;
      }
      const drivingVan = !!van && player.vehicleId === van.netId;
      const rebind = run.docksideVanId !== van?.netId;
      run.docksideVanId = van?.netId;
      const recover = (stage === "load" || delivery) && !!van && !drivingVan;
      const redirected = run.recoverVan !== recover;
      run.recoverVan = recover;
      if (delivery && rebind && run.savedVanDamage && van.damage) {
        Object.assign(van.damage, run.savedVanDamage);
        van.speedMultiplier = getDamageSpeedMultiplier(van.damage.stage);
        delete run.savedVanDamage;
      }
      if (delivery || stage === "load") {
        if (!van || van.damage?.stage === "burning") return {failure:"van_lost"};
        const pose = player.docksideCarPose ??= {};
        pose.x = van.x; pose.z = van.z; pose.heading = van.heading;
      }
      let chaseResolved = true;
      const previousPhase = run.chaseView?.phase;
      if (delivery) {
        run.vanDamage = van.damage;
        const chase = run.docksideChase ??= createDocksideChase();
        const event = stepDocksideChase(chase, {dtMs:dt*1000,van,drivingVan,target,rebind,
          map:room.map,colliderGrid:room.colliderGrid,vehicles:room.vehicles});
        if (event.failure) return event;
        if (!usable(van)) return {failure:"van_lost"};
        chaseResolved = chase.phase === "cleared" || chase.phase === "escaped";
        if (event.changed || !run.chaseView || run.chaseView.vanHp !== van.damage?.hp) {
          run.chaseView = docksideChaseView(chase);
          run.chaseView.vanHp = van.damage?.hp;
          run.chaseView.vanMaxHp = van.damage?.maxHp;
          run.chaseView.vanStage = van.damage?.stage;
          // Only the owner receives high-rate combat poses. Avoid publishing
          // the entire phone catalog or writing a checkpoint on each shot.
          player.sendFn?.(encodeMessage({type:S2C.PLAYER_EVENT,event:"dockside_chase",
            vanId:van.netId,chase:run.chaseView}));
        }
      }
      // On a retry the reserved van may still be at the previous delivery.
      // Route to its current location rather than the old marina spawn.
      const prior=run.docksideVanObjective;
      const changed=!!van&&(!prior||Math.hypot(prior.x-van.x,prior.z-van.z)>.5);
      if(changed && (stage === "van" || recover || !prior))run.docksideVanObjective={x:van.x,z:van.z,radius:4};
      const result=stepDocksideStage(player, run, stage, {
        now: Date.now(),
        dtMs: dt * 1000,
        target,
        drivingVan, chaseResolved,
        vanPos: van ? { x: van.x, z: van.z } : null,
        vanSpeed: van?.speed ?? 0,
        timeLimitSec: run.mission.steps[run.stepIndex]?.modifiers?.timeLimitSec,
        elapsedSec: run.elapsed,
      });
      if (stage === "load" && result.complete) {
        run.docksideChase = createDocksideChase();
        run.chaseView = docksideChaseView(run.docksideChase);
        run.vanDamage = van.damage;
      }
      const phaseChanged = delivery && previousPhase !== run.chaseView?.phase;
      return phaseChanged || redirected || rebind || (changed && (stage === "van" || recover))
        ? { ...result, changed: true } : result;
    },
    cleanup(player, run) {
      if (run?.dockside) run.dockside.caption = null;
      if (run?.docksideChase) {
        delete run.docksideChase;
        delete run.chaseView;
      }
    },
  };
}
