import anchorsByRegion from "../data/mission-anchors.json" with { type: "json" };
import { presentObjective } from "./mission-presentation.js";
import contracts from "../data/missions/contracts.json" with { type: "json" };
import { PLAYER_MODE } from "./protocol.js";
import { resolveMissionNpc } from "./npc-registry.js";
import { VEHICLE_SPECS } from "./vehicle-catalog.js";
import { applyMissionChoice, choiceInRange, missionActionInRange, validateChoiceStep } from "./mission-choice.js";

function matchesObjectiveMode(step, player) {
  if (player.interior || (step.mode && player.mode !== step.mode)) return false;
  // Taxi fares (and any model-locked step) only count in the right car.
  if (step.vehicleModel && player.vehicleModel !== step.vehicleModel) return false;
  if (step.vehiclePaint && player.vehiclePaint !== step.vehiclePaint) return false;
  if (step.vehicleKind === "roadCar" && !isRoadMissionCar(player.vehicleModel)) return false;
  return true;
}
const objectives = {
  choice: () => false,
  interaction: () => false, // Only an explicit, verified action may advance.
  reach_zone: (step, anchor, player) => !!anchor && matchesObjectiveMode(step, player) &&
    Math.hypot(player.x - anchor.x, player.z - anchor.z) <= anchor.radius,
};

const INTERACTION_ACTIONS = new Set(["talk", "receive", "deliver", "inspect"]);
const STEP_ROLES = new Set(["pickup", "ride", "dropoff"]);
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
    const heat = step?.modifiers?.startWantedStars;
    const clear = step?.modifiers?.requireWantedClear;
    const clean = step?.modifiers?.failIfWanted;
    const escort = step?.modifiers?.escort;
    const repaired = step?.modifiers?.repairedEscortCar;
    const travisStage = step?.modifiers?.travisStage;
    const docksideStage = step?.modifiers?.docksideStage;
    const depotCab = step?.modifiers?.depotCab;
    const curbside = step?.modifiers?.curbsideHandoff;
    const driveThrough = step?.modifiers?.driveThrough;
    if (typeof step?.id !== "string" || !step.id || stepIds.has(step.id) || typeof step.anchor !== "string" || !step.anchor || !step.label || !Object.hasOwn(objectives, step.type)
        || (step.mode !== undefined && !Object.values(PLAYER_MODE).includes(step.mode))
        || (step.vehicleModel !== undefined && (typeof step.vehicleModel !== "string" || !Object.hasOwn(VEHICLE_SPECS, step.vehicleModel) || step.mode !== PLAYER_MODE.IN_VEHICLE))
        || (step.vehicleKind !== undefined && (step.vehicleKind !== "roadCar" || step.mode !== PLAYER_MODE.IN_VEHICLE))
        || (step.vehiclePaint !== undefined && (typeof step.vehiclePaint !== "string" || !/^#[a-f0-9]{6}$/.test(step.vehiclePaint) || !step.vehicleModel || step.mode !== "vehicle"))
        || (step.role !== undefined && !STEP_ROLES.has(step.role))
        || (step.passenger !== undefined && !resolveMissionNpc(step.passenger))
        || (limit !== undefined && (!Number.isFinite(limit) || limit <= 0))
        || (heat !== undefined && (!Number.isInteger(heat) || heat < 1 || heat > 5))
        || (clear !== undefined && clear !== true)
        || (clean !== undefined && (clean !== true || heat !== undefined))
        || (driveThrough !== undefined && (driveThrough !== true || step.type !== "reach_zone" ||
          step.mode !== "vehicle" || curbside || ["pickup","dropoff"].includes(step.role)))
        || (curbside !== undefined && (curbside !== true || step.type !== "reach_zone" || step.mode !== "vehicle"
          || !step.interaction || step.role || step.passenger || escort || repaired || travisStage || docksideStage || depotCab))
        || (escort !== undefined && (escort !== true || step.type !== "reach_zone" || step.mode !== "vehicle"))
        || (depotCab !== undefined && (depotCab !== true || index !== 0 || step.anchor !== "TAXI_DEPOT"
          || step.type !== "reach_zone" || step.mode !== "vehicle" || step.vehicleModel !== "yellowTaxiCab"))
        || (travisStage !== undefined && (mission.id !== "get_travis_a_car" || step.type !== "reach_zone"
          || travisStage !== step.id || !["take", "spray", "return", "handoff"].includes(travisStage)))
        || (docksideStage !== undefined && (mission.id !== "dockside_drop" || step.type !== "reach_zone"
          || docksideStage !== step.id || !["meet", "van", "load", "delivery"].includes(docksideStage)))
        || (repaired !== undefined && (repaired !== true || step.type !== "reach_zone" || step.mode !== "vehicle"
          || !mission.steps.slice(0, index).some((earlier) => earlier.modifiers?.escort === true)))
        || (late !== undefined && (!Number.isInteger(late) || late < 0 || late >= 100
          || limit === undefined || index !== mission.steps.length - 1))) {
      throw new Error("Invalid step " + mission.id + "/" + (step?.id ?? (index + 1)) + ". Late pay needs a timed final step.");
    }
    if (step.type === "interaction" && (step.mode !== PLAYER_MODE.ON_FOOT ||
        step.role || step.passenger || step.vehicleModel || step.vehiclePaint || step.vehicleKind)) {
      throw new Error("Interaction " + step.id + " must be on foot without driving or passenger settings.");
    }
    if (step.interaction !== undefined) {
      const action = step.interaction;
      if (!(["interaction","choice"].includes(step.type) || curbside) || !action || Object.getPrototypeOf(action) !== Object.prototype ||
          !Object.keys(action).every(key => ["action","npcId","line","cargoAfter"].includes(key)) ||
          !INTERACTION_ACTIONS.has(action.action) ||
          (action.cargoAfter !== undefined && (action.action !== "deliver" || action.cargoAfter !== true)) ||
          (action.npcId !== undefined && (typeof action.npcId !== "string" || !resolveMissionNpc({npcId:action.npcId}))) ||
          (action.line !== undefined && (typeof action.line !== "string" || !action.line.trim() || action.line.length > 140))) {
        throw new Error("Invalid interaction metadata for " + mission.id + "/" + step.id);
      }
    }
    if (step.type === "choice") {
      if (index === mission.steps.length-1 && mission.reward?.debtCash) {
        throw new Error("Debt settlement needs a final reach-location or handoff action.");
      }
      if (step.role || step.passenger || step.vehicleModel || step.vehiclePaint || step.vehicleKind) {
        throw new Error("Choice " + step.id + " must not carry driving or passenger settings.");
      }
      validateChoiceStep(step, index < mission.steps.length - 1);
      if (step.options.some(({ route }) => route) && !["reach_zone", "interaction"].includes(mission.steps[index + 1]?.type)) {
        throw new Error("Choice " + step.id + " must route to a reach-location or interaction step.");
      }
    } else if (step.options !== undefined) throw new Error("Only choices have options.");
    stepIds.add(step.id);
  }
}

export function hasMissionAnchors(mission, anchors) {
  return mission.steps.every(step => Object.hasOwn(anchors, step.anchor) &&
    (!step.options || step.options.every(({route}) => !route?.anchor || Object.hasOwn(anchors, route.anchor))));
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
  // Dockside starts on foot (talk to Redban); its van steps must not hide it.
  if (mission.steps.some((step) => step.modifiers?.docksideStage)) return null;
  return mission.trigger.type === "menu" && !mission.steps[0].modifiers?.depotCab
    ? mission.steps.find((step) => step.vehicleModel)?.vehicleModel ?? null : null;
}

export function startMission(runner, missionId, player = null, { allowVehicleSetup = false } = {}) {
  if (runner.run?.status === "active") return false;
  const mission = runner.catalog.find((entry) => entry.id === missionId);
  if (!mission || !["menu", "sms"].includes(mission.trigger.type)) return false;
  const required = requiredVehicleModel(mission);
  if (required && player?.vehicleModel !== required && !allowVehicleSetup) return false;
  runner.run = { mission, status: "active", stepIndex: 0, elapsed: 0 };
  return true;
}

export function abandonMission(runner) {
  if (runner.run?.status !== "active") return false;
  runner.run.status = "abandoned";
  return true;
}

export function effectiveStep(run) {
  const step = run.mission.steps[run.stepIndex];
  const route = run.choiceRoute;
  if (!step || route?.stepIndex !== run.stepIndex) return step;
  const { anchor, startWantedStars, requireWantedClear } = route;
  return {
    ...step,
    ...(anchor ? { anchor } : {}),
    modifiers: {
      ...step.modifiers,
      ...(startWantedStars ? { startWantedStars } : {}),
      ...(requireWantedClear ? { requireWantedClear } : {}),
    },
  };
}

function nextStep(run, step) {
  run.stepIndex += 1;
  run.elapsed = 0;
  if (run.stepIndex === run.mission.steps.length) {
    run.status = "succeeded";
    const gross = run.mission.reward.cash + (run.rewardBonus ?? 0);
    if (run.late) run.awardCash = Math.floor(gross * step.modifiers.latePayoutPercent / 100);
    else if (run.rewardBonus) run.awardCash = gross;
  }
}

export function chooseMissionOption(runner, player, request) {
  const run = runner.run;
  if (run?.status !== "active" || request?.missionId !== run.mission.id) return false;
  const step = effectiveStep(run);
  if (step?.type !== "choice" || request.stepId !== step.id || !choiceInRange(step, runner.anchors[step.anchor], player, request.visitId)) return false;
  const mods = step.modifiers ?? {};
  const stars = player.law?.stars ?? 0;
  const captures = player.law?.respawns ?? 0;
  if ((mods.requireWantedClear || mods.failIfWanted) && stars > 0 ||
      (mods.startWantedStars && run.pursuit?.startedAt !== run.stepIndex) ||
      run.pursuit?.restore || (run.pursuit && captures !== run.pursuit.captures) ||
      (mods.failIfWanted && run.cleanStep === run.stepIndex && captures !== run.cleanCaptures) ||
      (mods.timeLimitSec !== undefined && run.elapsed >= mods.timeLimitSec && !run.late)) return false;
  const option = step.options.find(({ id }) => id === request.optionId);
  if (!option || (option.route?.anchor && !runner.anchors[option.route.anchor])) return false;
  if (!applyMissionChoice(run, step, request.optionId)) return false;
  nextStep(run, step);
  return true;
}

/** A single packet may acknowledge only the current interaction, never a
 * later step. Reuse the ordinary objective acceptance path (timers, wanted
 * gates, settlement shortfall, payout), passing no client position at all. */
export function interactMission(runner, player, request, authority = {}) {
  const run = runner.run;
  if (run?.status !== "active" || request?.missionId !== run.mission.id) return false;
  const step = effectiveStep(run);
  if (step?.type !== "interaction" || request.stepId !== step.id ||
      !missionActionInRange(step, runner.anchors[step.anchor], player, request.visitId)) return false;
  return stepMission(runner, player, 0, { ...authority, interactionRequest: request });
}

export const JAKE_APPROACH_LABEL = "Walk with Luana to Jake's blue stilt house.";

export function getMissionState(runner) {
  const run = runner.run;
  if (!run) return null;
  const { mission, status, stepIndex, elapsed } = run;
  const step = status === "active" ? effectiveStep(run) : null;
  const limit = step?.modifiers?.timeLimitSec;
  // Mission-local cargo is a projection of completed actions, not another
  // inventory or economic item. The saved step index is sufficient to
  // reconstruct its presence after reconnect and Studio checkpoint jumps.
  const approachingJake = step?.modifiers?.travisStage === "take" && !run.travis?.atHouse;
  let cargo = false;
  if (status === "active") for (let i=0;i<stepIndex;i++) {
    const action = mission.steps[i]?.interaction?.action;
    if (mission.steps[i]?.type !== "interaction" && !mission.steps[i]?.modifiers?.curbsideHandoff) continue;
    if (action === "receive") cargo=true;
    if (action === "deliver") cargo=mission.steps[i].interaction.cargoAfter===true;
  }
  return {
    missionId: mission.id,
    status,
    stepIndex,
    stepCount: mission.steps.length,
    ...(cargo ? {cargo:true} : {}),
    objective: step ? {
      ...((step.modifiers?.docksideStage==="van" || run.recoverVan)&&run.docksideVanObjective ? run.docksideVanObjective
        : run.depotCabObjective && step.modifiers?.depotCab ? run.depotCabObjective : runner.anchors[step.anchor]),
      ...presentObjective(step, run),
      ...(step.mode ? { mode: step.mode } : {}),
      ...(step.type === "interaction" ? {kind:"interaction", stepId:step.id} : {}),
      ...(step.modifiers?.curbsideHandoff ? {curbside: run.curbside?.stepIndex === stepIndex
        ? {phase:run.curbside.phase,phaseStartedAt:run.curbside.phaseStartedAt,durationMs:run.curbside.durationMs}
        : {phase:"waiting",phaseStartedAt:0,durationMs:0}} : {}),
      ...(step.interaction ? {interaction: {
        ...step.interaction,
        speaker: resolveMissionNpc(step.interaction.npcId ? {npcId:step.interaction.npcId} : mission.giver),
      }} : {}),
      ...(step.type === "choice" ? {
        kind: "choice", stepId: step.id, mode: step.mode,
        options: step.options.map(({ id, label }) => ({ id, label })),
      } : {}),
      ...(step.role ? { role: step.role } : {}),
      ...(step.role === "ride" || step.modifiers?.driveThrough ? {driveThrough:true} : {}),
      ...(step.modifiers?.docksideStage ? {
        dockside: {
          stage: step.modifiers.docksideStage,
          vanId: run.docksideVanId,
          ...(run.recoverVan ? { recoverVan:true, site:runner.anchors[step.anchor] } : {}),
          ...(run.chaseView ? { chase:run.chaseView } : {}),
          phase: run.dockside?.stage === step.modifiers.docksideStage ? run.dockside.phase : "waiting",
          phaseStartedAt: run.dockside?.stage === step.modifiers.docksideStage ? run.dockside.phaseStartedAt : 0,
        },
        ...(step.modifiers.docksideStage === "meet" ? { kind: "talk", npcId: "redban" } : {}),
        ...(step.modifiers.docksideStage === "van" || run.recoverVan ? { kind: "take_car" } : {}),
      } : {}),
      ...(approachingJake ? {
        kind: "reach_zone", stepId: "take", mode: "foot",
        label: JAKE_APPROACH_LABEL,
      } : step.modifiers?.travisStage === "take" ? { kind: "take_car", stepId: "take" } : {}),
      ...(step.passenger ? { passenger: resolveMissionNpc(step.passenger) } : {}),
      ...(!approachingJake && step.vehicleModel ? { vehicleModel: step.vehicleModel } : {}),
      ...(!approachingJake && step.vehicleKind ? { vehicleKind: step.vehicleKind } : {}),
    } : null,
    remainingSec: limit === undefined || run.late ? null : Math.max(0, Math.ceil(limit - elapsed)),
    ...(run.late ? { late: true } : {}),
    ...(run.failureReason ? { failureReason: run.failureReason } : {}),
    ...(run.settlementShortfall > 0 ? { settlementShortfall: run.settlementShortfall } : {}),
    ...(Number.isSafeInteger(run.awardCash) ? { awardCash: run.awardCash } : {}),
  };
}

function failRun(run, reason) {
  run.status = "failed";
  run.failureReason = reason;
  return true;
}

function passengerCanContinue(run, step, player, carStillUsable) {
  if (!run.ride || (step.role !== "ride" && step.role !== "dropoff")) return true;
  const ride = run.ride;
  if (player.vehicleId != null && player.vehicleId === ride.vehicleId
      && player.vehicleModel === ride.modelId && player.vehiclePaint === ride.paint) {
    ride.rebind = false;
    return true;
  }
  if (ride.rebind && player.vehicleId != null && player.vehicleModel === ride.modelId && player.vehiclePaint === ride.paint) {
    // An isolated room can re-create the reserved car with a new net ID.
    ride.vehicleId = player.vehicleId;
    ride.rebind = false;
    return true;
  }
  if (!ride.rebind && carStillUsable && !carStillUsable(ride.vehicleId)) {
    failRun(run, "passenger_car_lost");
  }
  return false;
}

// Vehicle stop and handoff are authoritative; player stays in the same
// stopped vehicle within the actual dashed parking rectangle throughout.
export function curbsideParkingBox(anchor) {
  const box = anchor?.parkingBox;
  if (!box) return null;
  const x = box.x ?? anchor.x, z = box.z ?? anchor.z;
  if (![x,z,box.width,box.length,box.heading].every(Number.isFinite) || box.width <= 0 || box.length <= 0) return null;
  return {x,z,width:box.width,length:box.length,heading:box.heading};
}
export function missionCurbsideLocked(player) {
  const run = player?.missions?.runner?.run;
  const state = run?.curbside;
  return !!(!player?.interior && !player?.pendingRespawn && run?.status === "active" &&
    state?.stepIndex === run.stepIndex && ["walking","transferring"].includes(state.phase) &&
    player.mode === PLAYER_MODE.IN_VEHICLE && player.vehicleId != null && player.vehicleId === state.vehicleId);
}

function curbsideProgress(run, step, player, anchor, dt, allowed) {
  const box = curbsideParkingBox(anchor);
  const prior = run.curbside?.stepIndex === run.stepIndex ? run.curbside : null;
  const reset = () => {
    if (prior) delete run.curbside;
    return {ready:false,changed:!!prior && prior.phase !== "waiting"};
  };
  if (!allowed || !box || player.pendingRespawn || player.storyFreeze || !matchesObjectiveMode(step,player) ||
      player.vehicleId == null || !Number.isFinite(player.speed) || Math.abs(player.speed) > .7) return reset();
  const dx=player.x-box.x,dz=player.z-box.z,c=Math.cos(box.heading),s=Math.sin(box.heading);
  if (![dx,dz].every(Number.isFinite) || Math.abs(c*dx-s*dz)>box.width/2 || Math.abs(s*dx+c*dz)>box.length/2) return reset();
  if (prior && prior.vehicleId !== player.vehicleId) return reset();
  const state = prior ?? (run.curbside={stepIndex:run.stepIndex,vehicleId:player.vehicleId,phase:"waiting",phaseStartedAt:0,durationMs:350,elapsedMs:0});
  state.elapsedMs += Math.max(0,dt)*1000;
  if (state.elapsedMs < state.durationMs) return {ready:false,changed:false};
  if (state.phase === "waiting") {
    const from=anchor.handoffFrom ?? anchor.door ?? anchor.passengerCurb;
    const meters=Number.isFinite(from?.x)&&Number.isFinite(from?.z)?Math.hypot(from.x-player.x,from.z-player.z):3.8;
    Object.assign(state,{phase:"walking",phaseStartedAt:Date.now(),durationMs:Math.min(5000,Math.max(1700,meters/2*1000)),elapsedMs:0});
    return {ready:false,changed:true};
  }
  if (state.phase === "walking") {
    Object.assign(state,{phase:"transferring",phaseStartedAt:Date.now(),durationMs:700,elapsedMs:0});
    return {ready:false,changed:true};
  }
  return {ready:true,changed:false};
}

export function stepMission(runner, player, dt, { raiseWanted, carStillUsable, stepEscort, restoreEscort, stepTravis, stepDepotCab, stepDockside, interactionRequest } = {}) {
  const run = runner.run;
  if (run?.status !== "active") return false;
  const step = effectiveStep(run);
  if (!step) return false;
  const anchor = runner.anchors[step.anchor];
  if (player.interior && step.modifiers?.docksideStage === "delivery") return failRun(run, "driver_lost");
  // Outdoor driving and dedicated scene adapters retain their original
  // pause while inside. Active indoor actions can tick in the matching
  // visit, but street or another pocket's position cannot complete them.
  if (player.interior && (!["interaction","choice"].includes(step.type) ||
      !anchor?.venue || player.interior.doorId !== anchor.venue.doorId ||
      player.interior.type !== anchor.venue.type)) return false;
  const limit = step.modifiers?.timeLimitSec;
  const previousSecond = limit === undefined ? null : Math.ceil(limit - run.elapsed);
  const mods = step.modifiers ?? {};
  run.elapsed += dt;
  if (mods.docksideStage) {
    const outcome = stepDockside?.(player, run, mods.docksideStage, runner.anchors[step.anchor], dt);
    if (outcome?.failure) return failRun(run, outcome.failure);
    if (outcome?.complete) {
      nextStep(run, step);
      return true;
    }
    return Boolean(outcome?.changed)
      || (limit !== undefined && previousSecond !== Math.ceil(limit - run.elapsed));
  }
  if (mods.travisStage) {
    const target = runner.anchors[step.anchor];
    // Keep the original checkpoint indices. Boarding directly between ticks
    // still goes through the authoritative yellow truck identity check below.
    if (mods.travisStage === "take" && !run.travis?.atHouse && !player.vehicleId && target &&
        Math.hypot(player.x - target.x, player.z - target.z) <= target.radius) {
      run.travis = { atHouse: true };
      return true;
    }
    const outcome = stepTravis?.(player, run, mods.travisStage, !!target && objectives[step.type](step, target, player));
    if (outcome?.failure) return failRun(run, outcome.failure);
    if (outcome?.complete) {
      nextStep(run, step);
      return true;
    }
    return Boolean(outcome?.changed);
  }

  // The depot adapter owns the cab's identity. Another cab of the same
  // model cannot finish either the theft or a passenger checkpoint.
  const needsDepotCab = run.mission.steps[0].modifiers?.depotCab === true;
  const depot = needsDepotCab ? stepDepotCab?.(player, run) : null;
  if (depot?.failure) return failRun(run, depot.failure);

  // Police is authoritative. A pursuit already active on reconnect has a
  // new room player/law case; restore its heat before a clean gate can pass.
  const stars = () => player.law?.stars ?? 0;
  const captures = () => player.law?.respawns ?? 0;
  if (run.pursuit && !run.pursuit.restore && captures() !== run.pursuit.captures) {
    return failRun(run, "caught");
  }
  if (run.pursuit?.restore) {
    if (player.interior) return false;
    if (stars() < run.pursuit.minimum) raiseWanted?.(player, run.pursuit.minimum);
    if (stars() < run.pursuit.minimum) return false;
    run.pursuit.captures = captures();
    run.pursuit.restore = false;
  }
  if (mods.startWantedStars && run.pursuit?.startedAt !== run.stepIndex) {
    // A route chosen in an office starts its pursuit once back outdoors.
    // Never permit entry to the buyer to bypass an unstarted pursuit.
    if (player.interior) return false;
    if (stars() < mods.startWantedStars) raiseWanted?.(player, mods.startWantedStars);
    if (stars() < mods.startWantedStars) return false;
    run.pursuit = { startedAt: run.stepIndex, minimum: mods.startWantedStars, captures: captures(), escaped: false };
  }
  if (run.pursuit) run.pursuit.escaped = stars() === 0;
  if (mods.failIfWanted) {
    if (run.cleanStep !== run.stepIndex) {
      run.cleanStep = run.stepIndex;
      run.cleanCaptures = captures();
    }
    if (stars() > 0 || captures() !== run.cleanCaptures) return failRun(run, "wanted");
  }

  const justLate = !run.late && limit !== undefined && run.elapsed >= limit;
  if (justLate) {
    if (step.modifiers.latePayoutPercent === undefined) {
      return failRun(run, "timeout");
    }
    run.late = true;
  }
  const rideOK = passengerCanContinue(run, step, player, carStillUsable);
  if (run.status === "failed") return true;
  const target = (mods.depotCab && run.depotCabObjective) || runner.anchors[step.anchor];
  const escort = mods.escort ? stepEscort?.(player, run, target, dt) : { arrived: true };
  if (escort?.failure) return failRun(run, escort.failure);
  const repaired = mods.repairedEscortCar ? restoreEscort?.(player, run) : null;
  if (mods.repairedEscortCar && run.escort?.repaired && !repaired) return failRun(run, "escort_lost");
  const rightEscort = !mods.repairedEscortCar || (repaired && repaired.netId === player.vehicleId);
  const allowed = (!needsDepotCab || depot?.driving) && rideOK && rightEscort && escort?.arrived &&
    (!mods.requireWantedClear || stars() === 0);
  const curbside = mods.curbsideHandoff ? curbsideProgress(run, step, player, target, dt,
    allowed && (!carStillUsable || carStillUsable(player.vehicleId))) : null;
  const satisfied = curbside ? curbside.ready : step.type === "interaction"
    ? interactionRequest?.missionId === run.mission.id && interactionRequest.stepId === step.id &&
       missionActionInRange(step, target, player, interactionRequest.visitId)
    : objectives[step.type](step, target, player);
  if (allowed && satisfied) {
    const debt = run.mission.reward.debtCash;
    if (debt && run.stepIndex === run.mission.steps.length - 1) {
      const gross = run.mission.reward.cash + (run.rewardBonus ?? 0);
      const shortfall = Math.max(0, debt - gross - (player.money ?? 0));
      const changed = (run.settlementShortfall ?? 0) !== shortfall;
      run.settlementShortfall = shortfall;
      if (shortfall) return changed;
    }
    if (step.role === "pickup" && (run.mission.steps[run.stepIndex + 1]?.role === "ride" ||
        (!needsDepotCab && run.mission.steps[run.stepIndex + 1]?.role === "dropoff"))) {
      if (player.vehicleId == null || !player.vehicleModel || !player.vehiclePaint) return false;
      run.ride = { vehicleId: player.vehicleId, modelId: player.vehicleModel, paint: player.vehiclePaint, rebind: false };
    } else if (step.role === "dropoff") run.ride = null;
    delete run.curbside;
    nextStep(run, step);
    return true;
  }
  return Boolean(curbside?.changed) || Boolean(depot?.changed) || justLate || (!run.late && limit !== undefined && previousSecond !== Math.ceil(limit - run.elapsed));
}
