import anchorsByRegion from "../data/mission-anchors.json" with { type: "json" };
import contracts from "../data/missions/contracts.json" with { type: "json" };
import { PLAYER_MODE } from "./protocol.js";
import { resolveMissionNpc } from "./npc-registry.js";
import { VEHICLE_SPECS } from "./vehicle-catalog.js";

const objectives = {
  reach_zone: (step, anchor, player) => {
    if (step.mode && player.mode !== step.mode) return false;
    // Taxi fares (and any model-locked step) only count in the right car.
    if (step.vehicleModel && player.vehicleModel !== step.vehicleModel) return false;
    if (step.vehiclePaint && player.vehiclePaint !== step.vehiclePaint) return false;
    if (step.vehicleKind === "roadCar" && !isRoadMissionCar(player.vehicleModel)) return false;
    return Math.hypot(player.x - anchor.x, player.z - anchor.z) <= anchor.radius;
  },
};

const STEP_ROLES = new Set(["pickup", "dropoff"]);
const EXCLUDED_ROAD_CATEGORIES = new Set(["watercraft", "aircraft", "motorcycle", "bicycle"]);
const EXCLUDED_ROAD_MODELS = new Set(["bicycle", "bmxBike", "tractor", "tank", "excavator", "forklift"]);
export function isRoadMissionCar(model) {
  const spec = Object.hasOwn(VEHICLE_SPECS, model) ? VEHICLE_SPECS[model] : null;
  return !!spec && !EXCLUDED_ROAD_CATEGORIES.has(spec.category) && !EXCLUDED_ROAD_MODELS.has(model);
}

export function validateMissionSteps(mission) {
  if (!Array.isArray(mission.steps) || !mission.steps.length) throw new Error("Mission " + mission.id + " needs at least one step.");
  const stepIds = new Set();
  for (const [index, step] of mission.steps.entries()) {
    const limit = step?.modifiers?.timeLimitSec;
    const late = step?.modifiers?.latePayoutPercent;
    if (!step?.id || stepIds.has(step.id) || !step.label || !Object.hasOwn(objectives, step.type)
        || (step.mode !== undefined && !Object.values(PLAYER_MODE).includes(step.mode))
        || (step.vehicleModel !== undefined && (typeof step.vehicleModel !== "string" || !step.vehicleModel))
        || (step.vehicleKind !== undefined && step.vehicleKind !== "roadCar")
        || (step.vehiclePaint !== undefined && (typeof step.vehiclePaint !== "string" || !/^#[a-f0-9]{6}$/.test(step.vehiclePaint) || !step.vehicleModel || step.mode !== "vehicle"))
        || (step.role !== undefined && !STEP_ROLES.has(step.role))
        || (step.passenger !== undefined && !resolveMissionNpc(step.passenger))
        || (limit !== undefined && (!Number.isFinite(limit) || limit <= 0))
        || (late !== undefined && (!Number.isInteger(late) || late < 0 || late >= 100
          || limit === undefined || index !== mission.steps.length - 1))) {
      throw new Error("Invalid step " + mission.id + "/" + (step?.id ?? (index + 1)) + ". Late pay needs a timed final step.");
    }
    stepIds.add(step.id);
  }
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
      || (mission.giver !== undefined && !resolveMissionNpc(mission.giver))
      || mission.reward.cash < 0 || !mission.steps?.length) {
    throw new Error(`Invalid mission definition ${mission.id}`);
  }
  validateMissionSteps(mission);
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

/** Vehicle the player must be driving for this mission to show/start (taxi fares). */
export function requiredVehicleModel(mission) {
  return mission.trigger.type === "menu"
    ? mission.steps.find((step) => step.vehicleModel)?.vehicleModel ?? null : null;
}

export function startMission(runner, missionId, player = null) {
  if (runner.run?.status === "active") return false;
  const mission = runner.catalog.find((entry) => entry.id === missionId);
  if (!mission || !["menu", "sms"].includes(mission.trigger.type)) return false;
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
      ...(step.passenger ? { passenger: resolveMissionNpc(step.passenger) } : {}),
      ...(step.vehicleModel ? { vehicleModel: step.vehicleModel } : {}),
    } : null,
    remainingSec: limit === undefined || run.late ? null : Math.max(0, Math.ceil(limit - elapsed)),
    ...(run.late ? { late: true } : {}),
    ...(Number.isSafeInteger(run.awardCash) ? { awardCash: run.awardCash } : {}),
  };
}

export function stepMission(runner, player, dt) {
  const run = runner.run;
  if (run?.status !== "active") return false;
  const step = run.mission.steps[run.stepIndex];
  const limit = step.modifiers?.timeLimitSec;
  const previousSecond = limit === undefined ? null : Math.ceil(limit - run.elapsed);
  run.elapsed += dt;

  const justLate = !run.late && limit !== undefined && run.elapsed >= limit;
  if (justLate) {
    if (step.modifiers.latePayoutPercent === undefined) {
      run.status = "failed";
      return true;
    }
    run.late = true;
  }
  if (objectives[step.type](step, runner.anchors[step.anchor], player)) {
    run.stepIndex += 1;
    run.elapsed = 0;
    if (run.stepIndex === run.mission.steps.length) {
      run.status = "succeeded";
      if (run.late) run.awardCash = Math.floor(run.mission.reward.cash * step.modifiers.latePayoutPercent / 100);
    }
    return true;
  }
  return justLate || (!run.late && limit !== undefined && previousSecond !== Math.ceil(limit - run.elapsed));
}
