import { CATCH_CARD, CATCH_BOAT, CATCH_ID } from "../../shared/catch-day-studio.js";
import { abandonCatchRun, catchRun, catchRunView, clearCatchRun, prepareCatchRun, startCatchRun } from "./catch-day-studio.js";
import { effectiveStep, isRoadMissionCar } from "../../shared/missions.js";
import { applyMissionChoice } from "../../shared/mission-choice.js";
import { createMissionEscort } from "../../shared/mission-escort.js";
import { canMoveTo } from "../../shared/vehicle-physics.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { PLAYER_MODE, VEHICLE_STATE } from "../../shared/protocol.js";
import { INTERIOR_ENTER_RADIUS } from "../../shared/interiors.js";
import { newCase } from "../../shared/police.js";
import { ESCORT_CAR_MODEL, ESCORT_CAR_PAINT } from "../../shared/room-mission-escort.js";
import { WAKE_UP_BROKE, WAKE_STEPS, WAKE_CAR_ID, WAKE_CAR_PAINT, wakeText } from "../../shared/wake-up-broke.js";

const defaultCash = 500;
const studioBlue = "#2f78d6";
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const isCar = (step) => step?.mode === PLAYER_MODE.IN_VEHICLE || step?.vehicleModel || step?.vehicleKind === "roadCar";
const fail = (code, detail) => ({ ok: false, code, ...(detail ? { detail } : {}) });

export function missionStudioCatalog(room) {
  const { runner, wakeLayout, story } = room.missions.makeRunner();
  const cards = runner.catalog.map(mission => ({
    id: mission.id, title: mission.title, briefing: mission.briefing,
    blocked: room.missions.missingAnchor({ missions: { runner } }, mission),
    steps: mission.steps.map(({ id, label, type, anchor, options, modifiers, interaction }) => ({
      id, label, type, anchor, options, timeLimitSec: modifiers?.timeLimitSec,
      ...(runner.anchors[anchor]?.venue ? { venue: runner.anchors[anchor].venue } : {}),
      ...(interaction ? { interaction } : {}),
    })),
  }));
  if (wakeLayout) cards.unshift({
    id: WAKE_UP_BROKE,
    title: wakeText("wake.title", {}, story?.wake.copy ?? null),
    briefing: wakeText("wake.briefing", {}, story?.wake.copy ?? null),
    steps: WAKE_STEPS.map(({ id, label }) => ({
      id, type: "intro", label: wakeText(label, {}, story?.wake.copy ?? null),
    })),
  });
  if(room.docksidePlaytest?.studio)cards.push(CATCH_CARD);
  return { regionId: room.regionId, missions: cards };
}

function clearPoint(room, tip, target, min, max, radius, ignored) {
  const heading = Math.atan2(target.x - tip.x, target.z - tip.z);
  for (let range = min; range <= max; range += 1.5) {
    for (let k = 0; k < 16; k++) {
      const angle = heading + Math.PI + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 8;
      const x = tip.x + Math.sin(angle) * range, z = tip.z + Math.cos(angle) * range;
      if (!canMoveTo(x, z, room.colliderGrid.query(x, z, radius + 2), radius, 1.5, room.map)) continue;
      if (room.vehicles.grid.queryRadius(x, z, radius + 4).some(id => {
        const v = room.vehicles.get(id);
        return v && !ignored.has(id) && dist(v, { x, z }) < radius + (v.spec?.radius ?? 1.44) + .15;
      })) continue;
      return { x, z, heading: Math.atan2(target.x - x, target.z - z) };
    }
  }
  return null;
}

function prepare(room, player, request) {
  const { runner, wakeLayout } = room.missions.makeRunner();
  const session = player.missions;
  if (request.missionId === WAKE_UP_BROKE) {
    if (!wakeLayout || request.stepId !== WAKE_STEPS[0].id) return fail("unknown_step");
    return { ok: true, runner, intro: wakeLayout.spawn };
  }
  const mission = runner.catalog.find(({ id }) => id === request.missionId);
  const stepIndex = mission?.steps.findIndex(({ id }) => id === request.stepId) ?? -1;
  if (stepIndex < 0) return fail("unknown_step");
  const blocked = room.missions.missingAnchor({ missions: { runner } }, mission);
  if (blocked) return fail("missing_anchor", blocked);

  // Reconstruct only completed prerequisites. A selectable choice uses the
  // same reducer as normal gameplay; the selected beat itself is never granted.
  const choiceInput = request.choices;
  const choices = choiceInput && typeof choiceInput === "object" && !Array.isArray(choiceInput) ? choiceInput : {};
  const replay = { mission, stepIndex, status: "active", elapsed: 0 };
  let previous, passenger = null;
  for (let i = 0; i < stepIndex; i++) {
    replay.stepIndex = i;
    previous = effectiveStep(replay);
    if (previous.type === "choice" && !applyMissionChoice(replay, previous,
      Object.hasOwn(choices, previous.id) ? choices[previous.id] : previous.options[0].id)) {
      return fail("invalid_choice", previous.id);
    }
    if (previous.role === "pickup" && ["ride", "dropoff"].includes(mission.steps[i + 1]?.role)) passenger = previous.passenger;
    if (previous.role === "dropoff") passenger = null;
  }
  replay.stepIndex = stepIndex;
  const step = effectiveStep(replay);
  const target = runner.anchors[step.anchor];
  const mods = step.modifiers ?? {};
  const needsDepot = mission.steps[0].modifiers?.depotCab === true;
  if (needsDepot && !room.taxiDepot) return fail("missing_anchor", "TAXI_DEPOT");
  if (mods.travisStage && !room.travisCar) return fail("missing_anchor", "JAKE_BLUE_STILT");
  const old = session.runner.run;
  const ignored = new Set([player.vehicleId, old?.depotCabId, old?.escort?.netId, old?.travis?.vehicleId,
    ...[...room.vehicles.vehicles.values()].filter(v => v.studioOwner === player.id).map(v => v.netId)]);
  const carModel = mods.travisStage ? WAKE_CAR_ID
    : mods.repairedEscortCar ? ESCORT_CAR_MODEL
    : needsDepot ? "yellowTaxiCab"
    : step.vehicleModel ?? (isRoadMissionCar(previous?.vehicleModel) ? previous.vehicleModel : "corsaWind");
  const carRadius = getVehicleSpec(carModel).radius ?? 1.44;
  const approach = (point, min, max, radius) => clearPoint(room, point, target, min, max, radius, ignored);
  let pose, vehiclePose;
  if (target?.venue) {
    // A venue checkpoint starts at a real exterior entrance rather than
    // teleporting inside (or silently granting the interaction). The player
    // must enter the correct room and walk to the actual local target.
    const door = room.doorsById.get(target.venue.doorId);
    if (!door || door.type !== target.venue.type) return fail("missing_anchor", step.anchor);
    const entryRange = door.enterRadius ?? INTERIOR_ENTER_RADIUS;
    const outside = { x: door.x + Math.sin(door.exitHeading) * 8, z: door.z + Math.cos(door.exitHeading) * 8 };
    pose = clearPoint(room, door, { x: 2 * door.x - outside.x, z: 2 * door.z - outside.z },
      0, entryRange, .5, ignored);
    if (pose) pose.heading = door.heading;
  } else if (mods.travisStage === "handoff") {
    vehiclePose = approach(target, 0, target.radius, carRadius);
    if (vehiclePose) pose = approach(vehiclePose, carRadius + 1, carRadius + 7, .5);
  } else if (mods.escort) {
    const pickup = runner.anchors[previous?.anchor];
    if (pickup) pose = approach(pickup, 0, pickup.radius + 1.9, carRadius);
  } else if (mods.docksideStage === "delivery") {
    // Start with the loaded van at the warehouse so both ambushes are playable.
    const load = runner.anchors.MARINA_LOAD;
    if (load) pose = approach(load, 0, load.radius, carRadius);
  } else if (isCar(step) && !["take"].includes(mods.travisStage) &&
    !["van"].includes(mods.docksideStage) && !mods.depotCab) {
    const min = target.radius + (mods.docksideStage ? 4 : 6);
    // On approach to the garage the player can choose paint normally. Use
    // the same authored garage orientation when testing the respray beat.
    pose = approach(target, min, min + 26, carRadius);
  } else {
    const radius = mods.docksideStage === "meet" ? 3.4 : target.radius;
    const min = mods.travisStage === "take" || mods.docksideStage === "van" ? 2.3 : radius + 1;
    pose = approach(target, min, min + 15, .5);
  }
  if (!pose) return fail("no_safe_spawn", step.anchor);
  return { ok: true, runner, replay, step, pose, vehiclePose, carModel, needsDepot, passenger };
}

function resetWanted(room, player, wanted) {
  room.police.remove(player);
  const { hp, respawns } = player.law;
  player.law = { ...newCase(), hp, respawns };
  if (wanted) room.police.raiseTo(player, wanted);
}

function money(room, player, cash) {
  player.money = cash;
  room.store.players.get(player.id).money = cash;
}

function leaveInterior(room, player) {
  if (!player.interior) return;
  player.interior = null;
  room._sendInteriorState(player);
}

function movePlayer(room, player, pose) {
  Object.assign(player, pose, {
    speed: 0, mode: PLAYER_MODE.ON_FOOT, vehicleId: null, vehicleModel: null, vehiclePaint: null,
    vx: 0, vz: 0, vy: 0, elevY: 0, animState: "idle", jumpHeld: false,
    inputCredit: 0, lastSeq: player.lastReceivedSeq, pendingRespawn: null, storyFreeze: false,
    dirtyCheckpoint: true,
  });
  player.inputQueue.length = 0;
  room.grid.upsert(player.id, player.x, player.z);
}

function moveCar(room, car, pose) {
  Object.assign(car, pose, { speed: 0, bumpVx: 0, bumpVz: 0, dirtyTick: room.tickCount });
  room.vehicles.grid.upsert(car.netId, car.x, car.z);
  for (const player of room.players.values()) {
    player.knownVehicleNetIds.delete(car.netId);
    player.parkedTicks.delete(car.netId);
  }
}

function studioCar(room, player, modelId, colorHex, pose) {
  const car = room.vehicles.spawnVehicle({ ...pose, modelId, colorHex, tick: room.tickCount,
    respawnDelay: 0, state: VEHICLE_STATE.PARKED });
  car.studioOwner = player.id;
  return car;
}

function resetPlayer(room, player) {
  clearCatchRun(player);
  const { missions: session } = player;
  const run = session.runner.run;
  room.companions.detach(player);
  leaveInterior(room, player);
  if (player.vehicleId != null) room.vehicles.exitVehicle(player, room.tickCount);
  resetWanted(room, player, 0);
  room.taxiDepot?.cleanup(player, run);
  room.taxiDepot?.cleanup(player, session.taxiShift);
  room.missions.stepsAuthority?.cleanupEscort(player, run);
  for (const v of [...room.vehicles.vehicles.values()]) {
    if (v.studioOwner === player.id || v.netId === run?.escort?.netId ||
        v.netId === run?.travis?.vehicleId) room.vehicles.removeVehicle(v.netId);
  }
  room.missions.docksideRuns?.delete(player.id);
  room.studioTime = null;
  Object.assign(session, { taxiShift: null, martaReaction: null, respraySms: null, storyHome: null,
    docksideAfter: 0, notifiedDocksideAfter: false, overtimeSuggested: false });
  Object.assign(player, { docksideCarPose: null, travisCarPose: null, armor: 0, companionQuietUntil: 0 });
  player.law.hp = 100;
  money(room, player, defaultCash);
  if (session.wake) session.wake.index = WAKE_STEPS.length;
}

function install(room, player, prep) {
  const session = player.missions;
  resetPlayer(room, player);
  session.runner = prep.runner;
  session.playtestJump = crypto.randomUUID();

  if (prep.intro) {
    session.playtestRun = null;
    session.wake.index = 0;
    movePlayer(room, player, prep.intro);
    money(room, player, 0);
    room.missions.publish(player);
    return { ok: true };
  }

  const { pose, vehiclePose, step, replay, carModel, needsDepot, passenger } = prep;
  const mods = step.modifiers ?? {};
  const run = session.runner.run = session.playtestRun = replay;
  // Prior jobs funded the normal chapter. Give this isolated attempt only
  // the minimum needed for the real debt gate (editable in Scenario).
  if (run.mission.reward.debtCash) money(room, player, Math.max(defaultCash,
    run.mission.reward.debtCash - run.mission.reward.cash - (run.rewardBonus ?? 0)));
  movePlayer(room, player, pose);
  let car;
  let drive = Boolean(isCar(step));
  if (mods.travisStage) {
    car = room.travisCar.fresh(player);
    if (mods.travisStage === "take") drive = false;
    else if (car) {
      moveCar(room, car, vehiclePose ?? pose);
      car.travisOpeningOwner = player.id;
      car.colorHex = mods.travisStage === "spray" ? WAKE_CAR_PAINT : studioBlue;
      run.travis = { vehicleId: car.netId, paint: car.colorHex, selectedPaint: null,
        resprayDone: mods.travisStage !== "spray", pose: vehiclePose ?? pose };
    }
  } else if (mods.docksideStage) {
    const spec = room.docksidePlaytest.car;
    car = room.vehicles.resetParkedVehicle(spec, room.tickCount);
    if (car && ["load", "delivery"].includes(mods.docksideStage)) moveCar(room, car, pose);
    else drive = false;
  } else if (needsDepot) {
    if (!mods.depotCab) run.depotCabPose = pose;
    room.taxiDepot.step(player, run);
    car = room.vehicles.get(run.depotCabId);
    if (mods.depotCab) {
      drive = false;
      const near = car && clearPoint(room, car, car, 2.6, 10, .5, new Set());
      if (near) movePlayer(room, player, near);
    }
  } else if (mods.repairedEscortCar) {
    run.escort = { state: createMissionEscort(pose), netId: null, repaired: true };
    car = room.missions.stepsAuthority.restoreEscort(player, run);
  } else if (drive) car = studioCar(room, player, carModel, step.vehiclePaint ?? "#3b8a81", pose);
  if (drive && (!car || !room.handleVehicleEnter(player.id, car.netId).ok)) {
    // Don't leave an active checkpoint in an incorrect vehicle mode.
    run.status = "abandoned";
    room.missions.publish(player);
    return fail("vehicle_setup", carModel);
  }
  if (drive && car) {
    player.vehicleModel = car.modelId;
    player.vehiclePaint = car.colorHex;
    if (passenger) run.ride = { vehicleId: car.netId, modelId: car.modelId, paint: car.colorHex, rebind: false };
  }
  room.missions.publish(player);
  return { ok: true };
}

function missionCar(room, player, run) {
  const reserved = run?.travis?.vehicleId ?? run?.depotCabId ?? run?.escort?.netId ?? run?.ride?.vehicleId;
  const found = room.vehicles.get(reserved ?? player.vehicleId);
  return found && ![VEHICLE_STATE.WRECKED, VEHICLE_STATE.SINKING].includes(found.state) ? found : null;
}

export function missionStudioState(room, player) {
  const catchView=catchRunView(room,player);
  if(catchView)return {...catchView,player:{mode:player.mode,hp:player.law.hp,money:player.money,
    wanted:player.law.stars,x:player.x,z:player.z}};
  const view = room.missions.view(player);
  const run = player.missions.runner.run;
  const step = view.run?.status === "active" && run?.status === "active" ? effectiveStep(run) : null;
  const vehicle = missionCar(room, player, run);
  return {
    run: view.run,
    step: step ? { id: step.id, anchor: step.anchor, type: step.type, mode: step.mode,
      modifiers: step.modifiers, choices: run.choices, rewardBonus: run.rewardBonus,
      ...(step.interaction ? { interaction: step.interaction } : {}),
      ...(view.run?.objective?.venue ? { venue: view.run.objective.venue } : {}),
    } : null,
    phase: view.travisScene?.phase ?? view.run?.objective?.dockside?.phase ?? view.run?.objective?.curbside?.phase ?? null,
    speaker: view.storyReaction?.speaker?.name ?? null,
    player: { mode: player.mode, hp: player.law.hp, money: player.money, wanted: player.law.stars,
      x: player.x, z: player.z,
      ...(player.interior ? { interior: { type: player.interior.type, doorId: player.interior.doorId } } : {}),
    },
    vehicle: vehicle ? { id: vehicle.netId, modelId: vehicle.modelId, hp: vehicle.damage?.hp } : null,
    actions: { wreck: !!vehicle, lose: !!run?.escort?.netId || !!run?.ride, expire: !!step?.modifiers?.timeLimitSec },
  };
}

export function missionStudioControl(room, player, request) {
  if (!request || typeof request !== "object") return fail("bad_request");
  if (!player.missions?.ready || player.missions.pending.size || player.missions.wake?.saving ||
    player.interior?.busy) return fail("busy");
  if (request.action === "jump") {
    if(request.missionId===CATCH_ID){
      const prep=prepareCatchRun(room,player,request);
      if(!prep.ok)return prep;
      resetPlayer(room,player);
      const session=player.missions;
      session.runner=room.missions.makeRunner().runner;
      // The sandbox is running a separate draft, not awaiting a campaign offer.
      session.runner.catalog=[];
      session.playtestRun=null;
      session.playtestJump=crypto.randomUUID();
      movePlayer(room,player,prep.pose);
      const boat=studioCar(room,player,CATCH_BOAT,"#1e8d9e",prep.pose);
      if(!room.handleVehicleEnter(player.id,boat.netId).ok){
        room.vehicles.removeVehicle(boat.netId);
        return fail("vehicle_setup",CATCH_BOAT);
      }
      startCatchRun(player,prep,boat);
      room.missions.publish(player);
      return {ok:true};
    }
    const prep = prepare(room, player, request);
    return prep.ok ? install(room, player, prep) : prep;
  }
  if (request.action === "scenario") {
    const { cash, hp, wanted, time } = request;
    const valid = (v, low, high) => Number.isInteger(v) && v >= low && v <= high;
    if (!valid(cash, 0, 999999) || !valid(hp, 1, 100) || !valid(wanted, 0, 5) ||
      (time !== null && !valid(time, 0, 23))) return fail("bad_request");
    if (player.pendingRespawn || player.interior) return fail("finish_transition");
    money(room, player, cash);
    player.law.hp = hp;
    if (wanted !== player.law.stars) resetWanted(room, player, wanted);
    room.studioTime = time === null ? null : time / 24;
    room.missions.publish(player);
    return { ok: true };
  }
  const draft=catchRun(player);
  if(draft){
    if(draft.status!=="active")return fail("no_run");
    if(request.action==="abandon"){abandonCatchRun(player);return {ok:true};}
    if(request.action==="wreck"){
      const v=room.vehicles.get(draft.boatId);
      if(v&&room.vehicles.destroyVehicle(v,room.tickCount,room.players))return {ok:true};
    }
    return fail("bad_request");
  }
  const run = player.missions.runner.run;
  if (run?.status !== "active") return fail("no_run");
  if (request.action === "expire") {
    const limit = effectiveStep(run).modifiers?.timeLimitSec;
    if (!limit) return fail("no_timer");
    run.elapsed = limit;
    return { ok: true };
  }
  if (request.action === "wreck" || request.action === "lose") {
    const id = run.escort?.netId ?? run.ride?.vehicleId;
    const car = request.action === "lose" ? room.vehicles.get(id) : missionCar(room, player, run);
    if (!car || !room.vehicles.destroyVehicle(car, room.tickCount, room.players)) return fail("no_vehicle");
    return { ok: true };
  }
  if (request.action === "abandon") {
    if (player.interior) return fail("finish_transition");
    room.handleMissionAction(player.id, { action: "abandon", missionId: run.mission.id });
    return { ok: true };
  }
  return fail("bad_request");
}
