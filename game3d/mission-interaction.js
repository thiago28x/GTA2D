import { PLAYER_MODE } from "../shared/protocol.js";
import { getNpc, NPC_TIER } from "../shared/npc-registry.js";
import {LOAD_TOTAL_MS,UNLOAD_MS} from "../shared/dockside-mission.js";

export function missionPlayerMode(player) {
  return player?.mode ?? (player?.isInVehicle ? PLAYER_MODE.IN_VEHICLE
    : player?.isSwimming ? PLAYER_MODE.SWIMMING : PLAYER_MODE.ON_FOOT);
}

/** An outdoor coordinate is never a room coordinate; only the matching visit
 * may reveal its interior target. No visual cue on a different floor/visit. */
export function missionInteractionTarget(objective, visit = null) {
  if (!objective) return null;
  const target = objective.venue;
  if (target) {
    if (!visit?.visitId || target.type !== visit.type || target.doorId !== visit.doorId) return null;
    return target;
  }
  return visit ? null : objective;
}

/**
 * A named resident owns their body even when their mission work point is far
 * from their usual station. A crowd preset/card is not a unique character.
 */
export function missionRoomCast(interiorActors, speaker, target) {
  const id = speaker?.npcId;
  const card = id && getNpc(id);
  if (!card || card.tier === NPC_TIER.CROWD) return {};
  const resident = interiorActors.find(entry => entry.actor?.npcId === id);
  if (resident) {
    const {x,z,elevY=0} = resident.actor;
    const atTarget = Math.abs(elevY - (target.elevY ?? 0)) <= (target.heightTolerance ?? .45)
      && Math.hypot(x - target.x, z - target.z) <= target.radius + .8;
    return {resident,atTarget};
  }
  const counter = interiorActors.find(entry => entry.actor?.missionStandInFor === id
    && Math.abs((entry.actor.elevY ?? 0) - (target.elevY ?? 0)) <= (target.heightTolerance ?? .45));
  return {counter};
}

export function missionTargetInRange(objective, player, visit = null) {
  const target = missionInteractionTarget(objective, visit);
  if (!target || !player || player.isEnteringVehicle || player.eject) return false;
  const mode = missionPlayerMode(player);
  if (objective.mode && objective.mode !== mode) return false;
  const { x, z } = (mode === PLAYER_MODE.IN_VEHICLE && player.vehicle) || player;
  if (visit && Math.abs((player.elevY || 0) - (target.elevY || 0)) > (target.heightTolerance ?? .45)) return false;
  return [x, z, target.x, target.z, target.radius].every(Number.isFinite) && target.radius > 0
    && Math.hypot(x - target.x, z - target.z) <= target.radius;
}

export function visibleMissionInteraction(run, player, visit = null) {
  const objective = run?.objective;
  if (run?.status !== "active" || !run.missionId || objective?.kind !== "interaction"
      || !objective.stepId || missionPlayerMode(player) !== PLAYER_MODE.ON_FOOT
      || !missionTargetInRange(objective, player, visit)) return null;
  return objective;
}

export function missionInteractionLabel(objective) {
  return ({ receive: "TAKE", deliver: "DELIVER", inspect: "INSPECT", talk: "TALK" })[objective?.interaction?.action] ?? "INTERACT";
}

/** Only an in-progress physical handoff gets a brief cinematic. Waiting,
 * completed/failed, and ordinary driving never suspend movement. */
export function missionHandoffPhase(run) {
  if (run?.status !== "active") return null;
  const curb = run.objective?.curbside, dock = run.objective?.dockside;
  const phase = curb && ["walking","approaching","transferring","returning"].includes(curb.phase)
    ? curb : dock?.phase==="loading" ? {...dock,durationMs:LOAD_TOTAL_MS}
      : dock?.phase==="unloading" ? {...dock,durationMs:UNLOAD_MS} : null;
  if (!phase || !Number.isFinite(phase.phaseStartedAt) || phase.phaseStartedAt<=0) return null;
  return {
    key:[run.missionId,run.stepIndex,phase.phase,phase.phaseStartedAt].join("/"),
    startedAt:phase.phaseStartedAt,
    durationMs:Math.max(500,Math.min(10000,phase.durationMs||2000)),
  };
}
