import anchorsByRegion from "../data/mission-anchors.json" with { type: "json" };
import contracts from "../data/missions/contracts.json" with { type: "json" };
import { PLAYER_MODE } from "./protocol.js";

const objectives = {
  reach_zone: (step, anchor, player) => {
    if (step.mode && player.mode !== step.mode) return false;
    // Taxi fares (and any model-locked step) only count in the right car.
    if (step.vehicleModel && player.vehicleModel !== step.vehicleModel) return false;
    return Math.hypot(player.x - anchor.x, player.z - anchor.z) <= anchor.radius;
  },
};

const STEP_ROLES = new Set(["pickup", "dropoff", "repo_pickup", "repo_deliver"]);

function isNamedNpc(value) {
  return Boolean(value?.name && value?.presetId);
}

function hasMissionAnchors(mission, anchors) {
  return mission.steps.every((step) => Object.hasOwn(anchors, step.anchor));
}

const catalog = new Map();
for (const [regionId, anchors] of Object.entries(anchorsByRegion)) {
  for (const [id, { x, z, radius }] of Object.entries(anchors)) {
    if (![x, z, radius].every(Number.isFinite) || radius <= 0) {
      throw new Error(`Invalid mission anchor ${regionId}/${id}`);
    }
  }
}
for (const mission of contracts) {
  if (!mission.id || catalog.has(mission.id) || !Number.isInteger(mission.version)
      || mission.version < 1 || !mission.title || !mission.briefing
      || mission.trigger?.type !== "menu" || !Number.isSafeInteger(mission.reward?.cash)
      || mission.reward.cash < 0 || !mission.steps?.length
      || (mission.startVehicleModel !== undefined
        && (typeof mission.startVehicleModel !== "string" || !mission.startVehicleModel))) {
    throw new Error(`Invalid mission definition ${mission.id}`);
  }
  const stepIds = new Set();
  for (const step of mission.steps) {
    const limit = step.modifiers?.timeLimitSec;
    const heat = step.modifiers?.heatPoints;
    if (!step.id || stepIds.has(step.id) || !step.label || !Object.hasOwn(objectives, step.type)
        || (step.mode !== undefined && !Object.values(PLAYER_MODE).includes(step.mode))
        || (step.vehicleModel !== undefined
          && (typeof step.vehicleModel !== "string" || !step.vehicleModel))
        || (step.role !== undefined && !STEP_ROLES.has(step.role))
        || (step.passenger !== undefined && !isNamedNpc(step.passenger))
        || (step.owner !== undefined && !isNamedNpc(step.owner))
        || (step.ownerSpot !== undefined
          && ![step.ownerSpot?.x, step.ownerSpot?.z].every(Number.isFinite))
        || (limit !== undefined && (!Number.isFinite(limit) || limit <= 0))
        || (heat !== undefined && (!Number.isSafeInteger(heat) || heat <= 0))) {
      throw new Error(`Invalid objective ${mission.id}/${step.id}`);
    }
    stepIds.add(step.id);
  }
  if (!Object.values(anchorsByRegion).some((anchors) => hasMissionAnchors(mission, anchors))) {
    throw new Error(`No region supplies all anchors for mission ${mission.id}`);
  }
  catalog.set(mission.id, mission);
}

export const MISSIONS = Object.freeze(Object.fromEntries(catalog));

export function createMissionRunner(regionId) {
  const anchors = Object.hasOwn(anchorsByRegion, regionId) ? anchorsByRegion[regionId] : {};
  return {
    anchors,
    catalog: Object.values(MISSIONS).filter((mission) => hasMissionAnchors(mission, anchors)),
    run: null,
  };
}

/**
 * Vehicle the player must be driving for this mission to show/start (taxi
 * fares). Explicit per contract: step vehicleModel only locks the objective
 * to a car (repo jobs start on foot, then require the target car).
 */
export function requiredVehicleModel(mission) {
  return mission.startVehicleModel ?? null;
}

export function startMission(runner, missionId, player = null) {
  if (runner.run?.status === "active") return false;
  const mission = runner.catalog.find((entry) => entry.id === missionId);
  if (!mission || mission.trigger.type !== "menu") return false;
  const required = requiredVehicleModel(mission);
  if (required && player?.vehicleModel !== required) return false;
  runner.run = { mission, status: "active", stepIndex: 0, elapsed: 0 };
  return true;
}

export function abandonMission(runner) {
  if (runner.run?.status !== "active") return false;
  runner.run.status = "abandoned";
  return true;
}

export function getMissionState(runner) {
  const run = runner.run;
  if (!run) return null;
  const { mission, status, stepIndex, elapsed } = run;
  const step = status === "active" ? mission.steps[stepIndex] : null;
  const limit = step?.modifiers?.timeLimitSec;
  return {
    missionId: mission.id,
    status,
    stepIndex,
    stepCount: mission.steps.length,
    objective: step ? {
      ...runner.anchors[step.anchor],
      label: step.label,
      ...(step.role ? { role: step.role } : {}),
      ...(step.passenger ? { passenger: { ...step.passenger } } : {}),
      ...(step.owner ? { owner: { ...step.owner } } : {}),
      ...(step.ownerSpot ? { ownerSpot: { ...step.ownerSpot } } : {}),
      ...(step.vehicleModel ? { vehicleModel: step.vehicleModel } : {}),
    } : null,
    remainingSec: limit === undefined ? null : Math.max(0, Math.ceil(limit - elapsed)),
  };
}

export function stepMission(runner, player, dt, hooks = null) {
  const run = runner.run;
  if (run?.status !== "active") return false;
  const step = run.mission.steps[run.stepIndex];
  const limit = step.modifiers?.timeLimitSec;
  const previousSecond = limit === undefined ? null : Math.ceil(limit - run.elapsed);
  run.elapsed += dt;

  if (limit !== undefined && run.elapsed >= limit) {
    run.status = "failed";
    return true;
  }
  if (objectives[step.type](step, runner.anchors[step.anchor], player)) {
    // Repo pickup: taking the car is reported once, when the step completes.
    // Abandon/fail never reach here, and the step cannot complete twice.
    if (step.modifiers?.heatPoints) hooks?.reportHeat?.(step.modifiers.heatPoints);
    run.stepIndex += 1;
    run.elapsed = 0;
    if (run.stepIndex === run.mission.steps.length) run.status = "succeeded";
    return true;
  }
  return limit !== undefined && previousSecond !== Math.ceil(limit - run.elapsed);
}
