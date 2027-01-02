import {
  abandonMission, chooseMissionOption, createMissionRunner, curbsideParkingBox, effectiveStep, getMissionState, interactMission, requiredVehicleModel,
  startMission, stepMission,
} from "../../shared/missions.js";
import { encodeMessage, S2C } from "../../shared/protocol.js";
import { playerAnalytics } from "../../shared/gameplay-profile.js";
import baseWorkshop from "../../data/missions/story-workshop.json" with { type: "json" };
import {
  TRAVIS_CAR_MISSION, WAKE_UP_BROKE, WAKE_STEPS, WAKE_VERSION,
  WAKE_DEBT, wakeText, wakeUpBrokeRun,
} from "../../shared/wake-up-broke.js";
import { resolveMissionNpc } from "../../shared/npc-registry.js";
import { DOCKSIDE_MISSION, DOCKSIDE_OFFER, DOCKSIDE_CAR_NAME, docksideText } from "../../shared/dockside-playtest.js";
import { addCourierOvertime, materializeWorkshop, missionOfferId } from "../../shared/story-workshop.js";
import { taxiDepotLocation } from "../../shared/vice-key-locations.js";
import { REDBAN_HANDOFF_DELAY_MS, TRAVIS_REACTION } from "../../shared/travis-opening-layout.js";

// The loopback playtest uses an isolated memory store. Preserve an active
// attempt across a page reload without writing to production mission rows.
const docksideRunsByStore = new WeakMap();
const LIVE_CHECKPOINT = "vice_key_story_checkpoint";
const LIVE_CHECKPOINT_MS = 5000;
const MARTA_TRIAL = "martas_check_in";
export const ALVAREZ_FARE = "taxi_diner_shift";
export const TAXI_NOTICE = "Marta made her shift. You're on the list. Open Phone → Taxi Jobs when you want another fare.";
const taxiUnlocked = (session) => session.completed.has(MARTA_TRIAL);
const repeatableFare = (session, mission) => !!session.story && mission?.id === ALVAREZ_FARE;
const MARTA_FARES = new Set(['martas_check_in', 'taxi_hotel_run']);
export const MARTA_RIDE_LINES = {
  0: "Hey, cutie. I’m Marta. Laurel Bay, please.",
  2: "Thanks! I’ve got to clock in. Text me later?",
};


export class MissionService {
  constructor(store, regionId, docksidePlaytest = null, map = undefined, grantStoryHome = null) {
    this.store = store;
    this.grantStoryHome = grantStoryHome;
    this.regionId = regionId;
    this.docksidePlaytest = docksidePlaytest;
    this.taxiDepot = map === undefined ? undefined : taxiDepotLocation(map);
    this.docksideRuns = null;
    this.live = docksidePlaytest?.live === true;
    if (docksidePlaytest && !this.live) {
      if (!docksideRunsByStore.has(store)) docksideRunsByStore.set(store, new Map());
      this.docksideRuns = docksideRunsByStore.get(store);
    }
  }

  makeRunner() {
    const runner = createMissionRunner(this.regionId);
    const story = this.docksidePlaytest?.workshop?.snapshot() ?? null;
    const studio = this.docksidePlaytest?.studio === true;
    const standalone = studio ? runner.catalog.filter((m) => m.trigger.type === "menu")
      : this.live ? runner.catalog.filter((m) => m.trigger.type === "menu" && m.id === ALVAREZ_FARE) : [];
    const wakeLayout = this.docksidePlaytest?.wakeUpBroke;
    if (story || wakeLayout) {
      runner.anchors = {
        ...((this.live || studio) ? runner.anchors : {}),
        MARINA: this.docksidePlaytest.MARINA, BAIT_SHOP: this.docksidePlaytest.BAIT_SHOP,
        REDBAN_MEET: this.docksidePlaytest.REDBAN_MEET,
        MARINA_VAN: this.docksidePlaytest.MARINA_VAN,
        MARINA_LOAD: this.docksidePlaytest.MARINA_LOAD,
        ...this.docksidePlaytest.workshopAnchors,
        ...(wakeLayout ? {
          JAKE_BLUE_STILT: { ...wakeLayout.signatureCar, radius: 8 },
          TRAVIS_TRAILER: wakeLayout.returnCar,
          PAY_N_SPRAY: this.docksidePlaytest.travisOpening?.PAY_N_SPRAY,
          TRAVIS_HANDOFF: this.docksidePlaytest.travisOpening?.TRAVIS_HANDOFF,
        } : {}),
      };
      if (this.live && runner.anchors.ROSA_DINER) {
        runner.anchors.TAXI_ALVAREZ_DINER = { ...runner.anchors.ROSA_DINER };
      }
      runner.catalog = materializeWorkshop(story ?? baseWorkshop, { enabledOnly: true });
      if (story) runner.catalog = addCourierOvertime(runner.catalog);
      for (const mission of standalone) if (!runner.catalog.some(({ id }) => id === mission.id)) runner.catalog.push(mission);
      if (!story) runner.catalog = runner.catalog.filter(({ id }) => [TRAVIS_CAR_MISSION, DOCKSIDE_MISSION].includes(id));
    } else if (this.docksidePlaytest) {
      runner.anchors = {
        ...runner.anchors,
        MARINA: this.docksidePlaytest.MARINA,
        BAIT_SHOP: this.docksidePlaytest.BAIT_SHOP,
        REDBAN_MEET: this.docksidePlaytest.REDBAN_MEET,
        MARINA_VAN: this.docksidePlaytest.MARINA_VAN,
        MARINA_LOAD: this.docksidePlaytest.MARINA_LOAD,
      };
      runner.catalog = runner.catalog.filter(({ id }) => id === DOCKSIDE_MISSION).map((card) => ({
        ...card,
        title: docksideText("dockside.title"),
        briefing: docksideText("dockside.offer", { cash: "$" + card.reward.cash, car: DOCKSIDE_CAR_NAME }),
        steps: card.steps.map((step) => ({
          ...step,
          label: docksideText("dockside." + (step.modifiers?.docksideStage ?? "deliver"), { car: DOCKSIDE_CAR_NAME }),
        })),
      }));
    }
    if (this.taxiDepot !== undefined) {
      runner.anchors = { ...runner.anchors };
      if (this.taxiDepot) {
        const { x, z, radius, buildingId } = this.taxiDepot;
        runner.anchors.TAXI_DEPOT = { x, z, radius, buildingId };
      } else delete runner.anchors.TAXI_DEPOT;
    }
    return { runner, story, wakeLayout };
  }

  playtestChoices() {
    const { runner } = this.makeRunner();
    return runner.catalog.filter((mission) => ["menu", "sms"].includes(mission.trigger.type) &&
      !this.missingAnchor({ missions: { runner } }, mission)).map((mission) => ({
      id: mission.id, title: mission.title, vehicleModel: requiredVehicleModel(mission),
    }));
  }

  async attach(player) {
    const { runner, story, wakeLayout } = this.makeRunner();
    player.missions = {
      runner,
      story,
      paidCash: new Map(),
      storyHome: null,
      docksideAfter: 0,
      notifiedDocksideAfter: false,
      wake: this.docksidePlaytest?.wakeUpBroke ? { index: 0, saving: null } : null,
      completed: new Set(),
      pending: new Map(),
      ready: runner.catalog.length === 0,
      inFlight: null,
      retryAt: 0,
      detached: false,
      checkpoint: null,
      taxiShift: null,
      paidTaxiAttempt: null,
      nextCheckpointAt: Date.now() + LIVE_CHECKPOINT_MS,
    };
    if (!player.missions.ready) await this.flush(player, false);
    if ((this.docksideRuns || this.live) && !player.missions.pending.size) {
      const saved = this.live ? player.missions.savedCheckpoint : this.docksideRuns.get(player.id);
      const mission = this.live
        ? runner.catalog.find(({ id, version }) => id === saved?.missionId && version === saved?.version)
        : runner.catalog.some(({ id }) => id === saved?.mission?.id) ? saved.mission : undefined;
      const step = mission?.steps[saved?.stepIndex];
      const session = player.missions;
      const resumedFare = this.live && repeatableFare(session, mission);
      if (this.live && saved?.taxiShift && taxiUnlocked(session)) {
        session.taxiShift = { depotCabPose: saved.taxiShiftPose ?? null };
      }
      if (step && (resumedFare
        ? taxiUnlocked(session) && (!saved.attemptId || saved.attemptId !== session.paidTaxiAttempt)
        : !session.completed.has(mission.id))) {
        const limit = step.modifiers?.timeLimitSec;
        const elapsed = saved.elapsed + (limit ? Math.max(0, Date.now() - saved.leftAt) / 1000 : 0);
        const expired = limit !== undefined && elapsed >= limit;
        const late = expired && step.modifiers?.latePayoutPercent !== undefined;
        const status = expired && !late ? "failed" : "active";
        runner.uiCard = mission; // The in-flight briefing/reward also stays pinned after edits.
        runner.run = {
          mission, status, stepIndex: saved.stepIndex, elapsed, late,
          ...(saved.pursuit ? { pursuit: { ...saved.pursuit, captures: player.law?.respawns ?? 0, restore: !saved.pursuit.escaped } } : {}),
          ...(saved.ride ? { ride: { ...saved.ride, rebind: true } } : {}),
          ...(saved.choices ? { choices: { ...saved.choices }, choiceRoute: saved.choiceRoute, rewardBonus: saved.rewardBonus } : {}),
          ...(saved.escort ? { escort: saved.escort } : {}),
          ...(saved.travis ? { travis: saved.travis } : {}),
          ...(saved.docksideChase ? { docksideChase: saved.docksideChase, savedVanDamage:saved.vanDamage } : {}),
          ...(saved.dockside ? { dockside: { ...saved.dockside, phaseStartedAt: Date.now(),
            caption: null, stoppedMs: 0 } } : {}),
          ...(saved.depotCabPose ? { depotCabPose: saved.depotCabPose } : {}),
          ...(resumedFare ? { attemptId: saved.attemptId ?? crypto.randomUUID() } : {}),
        };
        if (status === "active") {
          player.docksideCarPose = saved.carPose;
          player.travisCarPose = saved.travisCarPose;
        }
        else this.docksideRuns?.delete(player.id);
      } else if (this.live && saved?.missionId && !mission && !session.completed.has(saved.missionId)) {
        // New version means the authored step sequence or route may differ.
        // Offer this mission again from the beginning; never resume at an
        // obsolete numeric index or carry old bonus/receipt state forward.
        const current = runner.catalog.find(({id}) => id === saved.missionId);
        if (current && current.trigger.type === "sms") {
          runner.run = {mission:current,status:"abandoned",stepIndex:0,elapsed:0,failureReason:"mission_updated"};
          session.nextCheckpointAt = 0;
        }
      }
    }
    if (wakeLayout && !this.wakeUpBrokeInProgress(player)) this.startTravisCar(player);
  }

  unlocked(player, mission) {
    if (mission.id === DOCKSIDE_MISSION && Date.now() < player.missions.docksideAfter) return false;
    if (mission.overtime) {
      const { runner, storyHome, completed } = player.missions;
      const pay = runner.catalog.find(({ id }) => id === "pay_redban");
      if (storyHome || completed.has("pay_redban") || !pay || player.money >= pay.reward.debtCash - pay.reward.cash) return false;
    }
    return (mission.requires ?? []).every((id) => id === WAKE_UP_BROKE
      ? !!player.missions.wake && !this.wakeUpBrokeInProgress(player) : player.missions.completed.has(id));
  }

  missingAnchor(player, mission) {
    if (mission.reward.debtCash && !this.docksidePlaytest?.workshopAnchors?.OWNED_TRAILER) return "OWNED_TRAILER";
    for (const [index,step] of mission.steps.entries()) {
      const anchor = player.missions.runner.anchors[step.anchor];
      if (!anchor || (step.modifiers?.curbsideHandoff && !curbsideParkingBox(anchor))) return step.anchor;
      const missing = step.options?.find(({ route }) => route?.anchor &&
        (!player.missions.runner.anchors[route.anchor] ||
          (mission.steps[index+1]?.modifiers?.curbsideHandoff && !curbsideParkingBox(player.missions.runner.anchors[route.anchor]))));
      if (missing) return missing.route.anchor;
    }
    return null;
  }

  offerFor(player) {
    const { runner, story, ready, pending, completed } = player.missions;
    if (!ready || this.wakeUpBrokeInProgress(player) || pending.size || runner.run?.status === "active") return null;
    if (!story && !player.missions.wake) return completed.has(DOCKSIDE_MISSION) ? null : { id: DOCKSIDE_OFFER, missionId: DOCKSIDE_MISSION };
    const retry = runner.run && ["failed", "abandoned"].includes(runner.run.status)
      ? runner.catalog.find(({ id }) => id === runner.run.mission.id) : null;
    const available = (mission) => mission && mission.id !== TRAVIS_CAR_MISSION
      && (!this.live || mission.trigger.type === "sms") && this.unlocked(player, mission)
      && !completed.has(mission.id) && !this.missingAnchor(player, mission);
    const mission = player.missions.overtimeSuggested
      ? runner.catalog.find((card) => card.overtime && available(card))
        ?? (available(retry) ? retry : runner.catalog.find(available))
      : available(retry) ? retry : runner.catalog.find((card) => !card.overtime && available(card));
    return mission ? { id: missionOfferId(mission), missionId: mission.id } : null;
  }

  view(player) {
    const { runner, story, ready, completed, pending, paidCash, wake } = player.missions;
    const waking = this.wakeUpBrokeInProgress(player);
    const run = waking
      ? wakeUpBrokeRun(wake.index, this.docksidePlaytest.wakeUpBroke, story?.wake.copy ?? null)
      : (getMissionState(runner)
        ?? (wake ? wakeUpBrokeRun(wake.index, this.docksidePlaytest.wakeUpBroke, story?.wake.copy ?? null) : null));
    if (run && pending.has(run.missionId)) run.status = "reward_pending";
    const wakeEntry = wake ? {
      id: WAKE_UP_BROKE,
      title: wakeText("wake.title", {}, story?.wake.copy ?? null),
      briefing: wakeText("wake.briefing", {}, story?.wake.copy ?? null),
      ...(story ? { category: story.wake.category } : {}),
      rewardCash: 0,
      giver: resolveMissionNpc({ npcId: "travis-philips" }),
      completed: !waking,
      story: true,
    } : null;
    return {
      ready,
      ...(player.missions.phoneResult ? {phoneResult:player.missions.phoneResult} : {}),
      ...(player.missions.playtestJump ? { playtestJump: player.missions.playtestJump } : {}),
      ...(wake ? { wakeUpBroke: {
        index: wake.index, completed: !waking,
      } } : {}),
      ...(this.docksidePlaytest ? { offer: this.offerFor(player) } : {}),
      ...(this.live && story && taxiUnlocked(player.missions) ? {
        taxiJobs: { onShift: !!player.missions.taxiShift },
        taxiSms: { id: "nico-taxi-jobs-unlocked", sender: "Nico Jetlag",
          portrait: resolveMissionNpc({ npcId: "nico-belic" }).portrait, text: TAXI_NOTICE, app: "taxi",
          ...(!player.missions.taxiUnlockedLive ? { historical: true } : {}) },
      } : {}),
      ...(runner.run?.travis?.scene ? { travisScene: runner.run.travis.scene } : {}),
      ...(runner.run?.travis?.vehicleId ? { storyVehicleId: runner.run.travis.vehicleId } : {}),
      ...(runner.run?.travis?.pose ? { storyVehiclePose: runner.run.travis.pose } : {}),
      ...(runner.run?.travis?.selectedPaint ? { storyPaint: runner.run.travis.selectedPaint } : {}),
      ...(runner.run?.travis?.respraySms ? {
        respraySms: runner.run.travis.respraySms,
      } : player.missions.respraySms ? {
        respraySms: { ...player.missions.respraySms, historical: true },
      } : {}),
      ...(runner.run?.dockside?.caption && runner.run.status === "active" ? {
        storyReaction: {
          id: runner.run.dockside.caption.id,
          line: runner.run.dockside.caption.line,
          speaker: runner.run.dockside.caption.speaker === "worker"
            ? resolveMissionNpc({ npcId: "travis-philips" })
            : resolveMissionNpc({ npcId: "redban" }),
          startedAt: runner.run.dockside.caption.startedAt,
          durationMs: runner.run.dockside.caption.durationMs,
        },
      } : player.missions.venueReaction?.run === runner.run && player.missions.venueReaction?.caption
        ? { storyReaction: player.missions.venueReaction.caption } :
      player.missions.martaReaction?.run === runner.run && player.missions.martaReaction?.caption
        ? { storyReaction: player.missions.martaReaction.caption } :
      player.missions.docksideAfter && Date.now() < player.missions.docksideAfter - 250 ? {
        storyReaction: {
          id: TRAVIS_REACTION.id, line: TRAVIS_REACTION.text,
          speaker: resolveMissionNpc({ npcId: TRAVIS_REACTION.npcId }),
          startedAt: player.missions.docksideAfter - REDBAN_HANDOFF_DELAY_MS, durationMs: 3650,
        },
      } : {}),
      ...(story && (completed.has("parole_check") || player.missions.storyHome) ? {
        chapter: { debtDue: player.missions.storyHome ? 0 : WAKE_DEBT, trailer: player.missions.storyHome },
      } : {}),
      // Vehicle-locked missions (taxi fares) are only visible while driving
      // that vehicle. The active run stays listed so it can be abandoned
      // after stepping out mid-fare. The opening cutscene (wake_up_broke) is
      // only surfaced while it is playing; once finished, Mission 1
      // (get_travis_a_car, titled "Wake Up Broke") leads the catalog in story
      // order so clients can sort newest-first by catalog position.
      catalog: waking ? (wakeEntry ? [wakeEntry] : []) : [
        ...runner.catalog.filter((m) => m.id !== runner.uiCard?.id),
        ...(runner.uiCard ? [runner.uiCard] : []),
      ]
        .filter((mission) => {
          if (this.live && repeatableFare(player.missions, mission) && !taxiUnlocked(player.missions)) return false;
          if (run?.missionId === mission.id) return true;
          if ((story || wake) && !this.unlocked(player, mission) && !completed.has(mission.id)) return false;
          const required = requiredVehicleModel(mission);
          return !required || player.vehicleModel === required;
        })
        .map((mission) => {
          const { id, title, briefing, preview, category, reward, giver } = mission;
          const missingAnchor = this.missingAnchor(player, mission);
          return {
            id, title, briefing,
            ...(category ? { category } : {}),
            ...(this.live && repeatableFare(player.missions, mission) ? { taxiJob: true } : {}),
            ...(missingAnchor ? { blocked: "Set the " + missingAnchor + " pin in Map Editor → Story Mode." } : {}),
            ...((story || wake) && (!this.live || mission.trigger.type === "sms") ? { preview, firstClearOnly: true } : {}),
            ...(reward.debtCash ? { debtCash: reward.debtCash, debtPaid: completed.has(id) && !!player.missions.storyHome } : {}),
            ...(id === TRAVIS_CAR_MISSION ? { noPayout: true } : {}),
            rewardCash: pending.get(id)?.progress.cash ?? paidCash.get(id) ?? reward.cash,
            giver: resolveMissionNpc(giver),
            completed: completed.has(id),
            rewardPending: pending.has(id),
          };
        }),
      run,
      money: player.money,
    };
  }

  publish(player) {
    if (!player.missions.detached) {
      player.sendFn(encodeMessage({ type: S2C.MISSION_STATE, ...this.view(player) }));
    }
  }

  wakeUpBrokeInProgress(player) {
    const wake = player.missions?.wake;
    return Boolean(wake && wake.index < WAKE_STEPS.length);
  }


  startTravisCar(player) {
    const { runner, completed, pending } = player.missions;
    const mission = runner.catalog.find(({ id }) => id === TRAVIS_CAR_MISSION);
    if (!mission || pending.size || completed.has(mission.id) || runner.run?.status === "active" || this.missingAnchor(player, mission)) return;
    startMission(runner, mission.id, player);
  }

  finishWakeIntro(player) {
    const wake = player.missions.wake;
    if (!wake || !this.wakeUpBrokeInProgress(player) || wake.saving) return;
    const index = WAKE_STEPS.length;
    wake.saving = Promise.resolve(this.store.saveMissionProgress(player.id, WAKE_UP_BROKE, "succeeded", {
      version: WAKE_VERSION, stepIndex: index,
    })).then(() => {
      wake.index = index;
      if (!player.missions.detached) {
        this.startTravisCar(player);
        this.publish(player);
      }
    }).catch((error) => {
      console.warn("[missions] Could not save Wake Up Broke:", error.message);
    }).finally(() => { wake.saving = null; });
  }
  // Phone navigation is explicit and acknowledged. A resume never replaces
  // the current attempt; restart discards only that attempt, not its receipt,
  // prior chapter completions, actual wanted level or the player's location.
  phoneAction(player, message, resetForPlaytest = null) {
    const session=player.missions, {runner,pending,completed}=session;
    const {action,missionId,requestId}=message;
    if(typeof requestId!=="string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(requestId) ||
       typeof missionId!=="string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(missionId)) return;
    const reply=(ok,code)=>{
      const result={requestId,action,missionId,ok,...(code?{code}:{})};
      session.phoneResults??=new Map();
      session.phoneResults.set(requestId,result);
      if(session.phoneResults.size>24)session.phoneResults.delete(session.phoneResults.keys().next().value);
      session.phoneResult=result;
      this.publish(player);
      session.phoneResult=null;
      return ok;
    };
    const previous=session.phoneResults?.get(requestId);
    if(previous){
      if(previous.action!==action||previous.missionId!==missionId)return;
      session.phoneResult=previous;this.publish(player);session.phoneResult=null;
      return previous.ok;
    }
    const old=runner.run;
    if(!session.ready||pending.size||this.wakeUpBrokeInProgress(player))return reply(false,"NOT_READY");
    if(action==="phone_resume"){
      // No reset of a timer, passenger, cargo or chosen buyer on resume.
      return old?.status==="active"&&old.mission.id===missionId
        ? reply(true) : reply(false,"NOT_ACTIVE");
    }
    if(player.pendingRespawn||player.storyFreeze)return reply(false,"SCENE_ACTIVE");
    const mission=runner.catalog.find(m=>m.id===missionId);
    if(!mission||this.missingAnchor(player,mission))return reply(false,"UNAVAILABLE");
    if (action === "phone_reset") {
      if (!resetForPlaytest || !this.view(player).catalog.some(entry => entry.id === missionId)) return reply(false,"UNAVAILABLE");
      const result = resetForPlaytest();
      if (!result.ok) return reply(false, player.interior ? "EXIT_BUILDING" : "UNAVAILABLE");
      session.venueReaction = session.martaReaction = null;
      return reply(true);
    }
    if(old?.status==="active"&&(action!=="phone_restart"||old.mission.id!==missionId))return reply(false,"ANOTHER_MISSION");
    if(action==="phone_restart"&&(!old||old.mission.id!==missionId||!["active","failed","abandoned"].includes(old.status)))return reply(false,"NOT_ACTIVE");
    const fare=this.live&&repeatableFare(session,mission);
    const firstClear=!!(session.story||session.wake||this.docksidePlaytest)&&!fare;
    if(firstClear&&completed.has(mission.id))return reply(false,"COMPLETED");
    if(fare&&!taxiUnlocked(session))return reply(false,"LOCKED");
    // A current server-owned attempt was already authorized. In particular
    // Studio checkpoints may deliberately omit prerequisite receipts.
    const retryCurrent=action==="phone_restart"&&old?.mission.id===missionId;
    if((session.story||session.wake)&&!retryCurrent&&!this.unlocked(player,mission))return reply(false,"LOCKED");
    if(!["menu","sms"].includes(mission.trigger.type))return reply(false,"UNAVAILABLE");
    const studioRun=old&&session.playtestRun===old;
    // Retain a legitimate taxi shift cab; all mission-only transient state
    // belongs to the old attempt and must never leak into the fresh one.
    if(old&&old.mission.id===missionId&&["active","failed","abandoned"].includes(old.status)){
      if(fare)this.retainTaxiCab(player,old);
      else this.stepsAuthority?.cleanupDepotCab?.(player,old);
      this.stepsAuthority?.cleanupEscort?.(player,old,{restart:true});
      this.stepsAuthority?.cleanupDockside?.(player,old);
      if(mission.id===TRAVIS_CAR_MISSION)this.stepsAuthority?.cleanupTravis?.(player,old);
    }
    if(old?.status==="active")abandonMission(runner);
    // A newly started foot step naturally routes to the door; driving steps
    // display their actual vehicle requirement instead of silently failing.
    if(!startMission(runner,mission.id,player,{allowVehicleSetup:true}))return reply(false,"UNAVAILABLE");
    runner.uiCard=null;
    session.venueReaction=null;session.martaReaction=null;session.overtimeSuggested=false;
    if(studioRun)session.playtestRun=runner.run;
    if(fare){
      const shift=session.taxiShift??{};
      Object.assign(runner.run,shift,{attemptId:crypto.randomUUID()});
      session.taxiShift=shift;
    }
    if(mission.id===TRAVIS_CAR_MISSION&&old?.mission.id!==missionId)this.stepsAuthority?.cleanupTravis?.(player,runner.run);
    session.nextCheckpointAt=0;
    return reply(true);
  }

  action(player, message) {
    const { runner, ready, pending } = player.missions;
    if (["phone_resume","phone_restart","phone_start"].includes(message.action)) return this.phoneAction(player,message);
    if (!ready) return;
    if (message.action === "finish_intro" && message.missionId === WAKE_UP_BROKE) {
      this.finishWakeIntro(player);
      return;
    }
    if (this.wakeUpBrokeInProgress(player)) return;
    const session = player.missions;
    if (this.live && session.story && message.action === "end_shift") {
      if (!session.taxiShift || runner.run?.status === "active" || pending.size) return;
      this.stepsAuthority?.cleanupDepotCab?.(player, session.taxiShift);
      session.taxiShift = null;
      session.nextCheckpointAt = 0;
      this.publish(player);
      return;
    }
    if (message.action === "interact") {
      const run = runner.run;
      const before = run?.stepIndex;
      const step = run?.status === "active" ? effectiveStep(run) : null;
      if (interactMission(runner, player, message, this.stepsAuthority)) {
        this.interactionReaction(player, run, step, before);
        this.handleTransition(player,before);
      }
      return;
    }
    if (message.action === "choose") {
      const before=runner.run?.stepIndex;
      if (player.missions.story && chooseMissionOption(runner, player, message)) this.handleTransition(player,before);
      return;
    }
    if ((player.missions.story || player.missions.wake) && message.action !== "abandon") {
      const { completed } = player.missions;
      const standalone = this.live && message.action === "start" &&
        runner.catalog.find(({ id, trigger }) => id === message.missionId && trigger.type === "menu");
      if (standalone) {
        if (!taxiUnlocked(session) || this.missingAnchor(player, standalone) || pending.size ||
            !startMission(runner, standalone.id, player)) return;
        const shift = session.taxiShift ?? {};
        runner.uiCard = null;
        Object.assign(runner.run, shift, { attemptId: crypto.randomUUID() });
        // The shift owns the cab between fares; a fresh attempt owns the payout.
        session.taxiShift = shift;
        session.nextCheckpointAt = 0;
        this.publish(player);
        return;
      }
      const offer = this.offerFor(player);
      const target = message.action === "accept_offer" && offer?.id === message.missionId
        ? offer.missionId : message.action === "start" ? message.missionId : null;
      const mission = runner.catalog.find(({ id }) => id === target);
      if (!pending.size && !player.vehicleId && mission && !completed.has(mission.id)
          && this.unlocked(player, mission) && !this.missingAnchor(player, mission)
          && startMission(runner, mission.id, player)) {
        runner.uiCard = null;
        if (mission.id === TRAVIS_CAR_MISSION) this.stepsAuthority?.cleanupTravis?.(player, runner.run);
        this.publish(player);
      }
      return;
    }
    if (this.docksidePlaytest && message.action !== "abandon") {
      const { completed } = player.missions;
      const acceptsOffer = message.action === "accept_offer" && message.missionId === DOCKSIDE_OFFER;
      const startsFromMenu = message.action === "start" && message.missionId === DOCKSIDE_MISSION;
      if ((acceptsOffer || startsFromMenu) && !pending.size && !completed.has(DOCKSIDE_MISSION) && !player.vehicleId) {
        if (startMission(runner, DOCKSIDE_MISSION, player)) {
          runner.uiCard = null;
          this.publish(player);
        }
      }
      return;
    }
    if (message.action === "start" && typeof message.missionId === "string" && !pending.size) {
      const mission = runner.catalog.find(({ id }) => id === message.missionId);
      if (mission && !this.missingAnchor(player, mission) && startMission(runner, mission.id, player)) this.publish(player);
    } else if (message.action === "abandon" && abandonMission(runner)) {
      if (this.live && repeatableFare(session, runner.run.mission)) {
        this.retainTaxiCab(player, runner.run);
      } else this.stepsAuthority?.cleanupDepotCab?.(player, runner.run);
      this.stepsAuthority?.cleanupEscort?.(player, runner.run);
      this.stepsAuthority?.cleanupDockside?.(player, runner.run);
      if (runner.run.mission.id === TRAVIS_CAR_MISSION) this.stepsAuthority?.cleanupTravis?.(player, runner.run);
      this.publish(player);
    }
  }

  jumpForPlaytest(player, missionId) {
    const session = player?.missions;
    if (!session?.ready || session.pending.size || session.wake?.saving) {
      return { ok: false, message: "Mission state is still loading or saving. Try again in a moment." };
    }
    if (player.interior) return { ok: false, message: "Have the player exit the building before switching missions." };
    const { runner } = session;
    const mission = runner.catalog.find(({ id }) => id === missionId);
    if (!mission || !["menu", "sms"].includes(mission.trigger.type) || this.missingAnchor(player, mission)) {
      return { ok: false, message: "That mission is not playable in this room." };
    }
    const oldRun = runner.run;
    this.stepsAuthority?.cleanupDepotCab?.(player, oldRun);
    this.stepsAuthority?.cleanupEscort?.(player, oldRun);
    this.stepsAuthority?.cleanupDockside?.(player, oldRun);
    if (oldRun?.status === "active" && oldRun.mission.id === TRAVIS_CAR_MISSION) {
      this.stepsAuthority?.cleanupTravis?.(player, oldRun);
    }
    this.stepsAuthority?.cleanupPlaytestHeat?.(player, oldRun);
    this.docksideRuns?.delete(player.id);
    player.docksideCarPose = null;
    player.travisCarPose = null;
    runner.run = null;
    runner.uiCard = null;
    session.docksideAfter = 0;
    session.notifiedDocksideAfter = false;
    session.respraySms = null;
    session.overtimeSuggested = false;
    if (session.wake) session.wake.index = WAKE_STEPS.length;
    startMission(runner, missionId, player, { allowVehicleSetup: true });
    session.playtestRun = runner.run;
    session.playtestJump = crypto.randomUUID();
    return { ok: true };
  }

  martaRideLine(player, phase) {
    const session = player.missions;
    const run = session.runner.run;
    const startedAt = Date.now();
    session.martaReaction = { run, phase, caption: {
      id: 'marta:' + phase + ':' + startedAt,
      line: MARTA_RIDE_LINES[phase],
      speaker: resolveMissionNpc({ npcId: 'marta' }),
      startedAt, durationMs: 3500,
    } };
  }

  retainTaxiCab(player, run) {
    const session = player.missions;
    const pose = this.stepsAuthority?.depotCabPose?.(player, run);
    if (pose) {
      session.taxiShift = { depotCabId: run.depotCabId, depotCabPose: pose };
    } else {
      this.stepsAuthority?.cleanupDepotCab?.(player, run);
      session.taxiShift = null;
    }
  }

  handleTransition(player, previousIndex) {
    const session = player.missions;
    const { mission, status, choices } = session.runner.run;
    if (MARTA_FARES.has(mission.id)) {
      const step = mission.steps[session.runner.run.stepIndex];
      if (status === "active" && step?.role === "dropoff" && previousIndex !== session.runner.run.stepIndex &&
          session.martaReaction?.run !== session.runner.run) {
        this.martaRideLine(player, 0);
      }
      if (status === "succeeded") this.martaRideLine(player, 2);
    }
    if (session.runner.run.settlementShortfall > 0) session.overtimeSuggested = true;
    const repeatable = this.live && repeatableFare(session, mission) && session.runner.run !== session.playtestRun;
    if (status === "failed" || status === "succeeded") {
      if (repeatable) this.retainTaxiCab(player, session.runner.run);
      else this.stepsAuthority?.cleanupDepotCab?.(player, session.runner.run);
    }
    if (status === "failed" && session.playtestRun !== session.runner.run) {
      void this.store.bumpStats?.(player.id, { missionsFailed: 1 });
    }
    if (status === "succeeded") this.stepsAuthority?.cleanupDockside?.(player,session.runner.run);
    if (status === "failed") {
      this.stepsAuthority?.cleanupEscort?.(player, session.runner.run);
      this.stepsAuthority?.cleanupDockside?.(player, session.runner.run);
      if (mission.id === TRAVIS_CAR_MISSION) this.stepsAuthority?.cleanupTravis?.(player, session.runner.run);
    }
    if (session.playtestRun === session.runner.run) {
      this.publish(player);
      return;
    }
    if (status === "failed") this.recordOutcome(player, mission, status);
    // A visually completed objective is not yet a settled mission. Award
    // job points and record successful analytics only after its receipt.
    if (this.live) session.nextCheckpointAt = 0;
    if (status === "succeeded" && (repeatable || !session.completed.has(mission.id))) {
      session.pending.set(mission.id, {
        progress: {
          version: mission.version, cash: session.runner.run.awardCash ?? mission.reward.cash,
          ...(repeatable ? { attemptId: session.runner.run.attemptId ??= crypto.randomUUID() } : {}),
          ...(choices ? { choices: { ...choices } } : {}),
          ...(mission.id === TRAVIS_CAR_MISSION && session.runner.run.travis?.departed
            ? { docksideAfter: Date.now() + REDBAN_HANDOFF_DELAY_MS, respraySms: session.runner.run.travis.respraySms } : {}),
          ...(mission.reward.debtCash && session.story ? {
            debtCash: mission.reward.debtCash,
            ...(!this.live ? {housingIneligible:true} : {}),
            homeId: this.docksidePlaytest.workshopAnchors.OWNED_TRAILER.buildingId,
          } : {}),
        },
        saved: false,
        notifyCompletion: true,
      });
    }
    this.publish(player);
  }

  recordOutcome(player, mission, status) {
    player.analyticsPending = Promise.resolve(player.analyticsPending)
      .then(async () => {
        await this.store.recordAnalyticsEvent?.({
          playerId: player.id,
          eventName: status === "succeeded" ? "mission_completed" : "mission_failed",
          properties: { missionId: mission.id },
          regionId: this.regionId,
          ...playerAnalytics(player),
        });
        if (status === "succeeded") {
          await this.store.markActivated?.(player.id, playerAnalytics(player));
        }
      })
      .catch(error => console.warn("[analytics] mission event failed:", error.message));
  }

  interactionReaction(player, run, step, previousIndex) {
    if (run?.stepIndex === previousIndex || !step?.interaction?.line) return;
    const {line,npcId} = step.interaction;
    player.missions.venueReaction = {run,caption:{
      id:"venue:"+crypto.randomUUID(),line,
      speaker:resolveMissionNpc(npcId ? {npcId} : run.mission.giver),
      startedAt:Date.now(),durationMs:3200,
    }};
  }

  step(player, dt) {
    const session = player.missions;
    const current = session.runner.run;
    const before = current?.stepIndex;
    const step = current?.status === "active" ? effectiveStep(current) : null;
    if (stepMission(session.runner, player, dt, this.stepsAuthority)) {
      if (step?.modifiers?.curbsideHandoff) this.interactionReaction(player,current,step,before);
      this.handleTransition(player,before);
    }
    const run = session.runner.run;
    const activeFare = run?.status === "active" && repeatableFare(session, run.mission);
    if (!player.interior && this.live && session.taxiShift && !activeFare && run !== session.playtestRun) {
      const { stepDepotCab, depotCabPose, cleanupDepotCab } = this.stepsAuthority ?? {};
      const shift = session.taxiShift;
      if (shift.depotCabId != null && !depotCabPose?.(player, shift)) {
        cleanupDepotCab?.(player, shift);
        session.taxiShift = null;
        session.nextCheckpointAt = 0;
        this.publish(player);
      } else if (!shift.depotCabId) {
        stepDepotCab?.(player, shift);
      }
    }
    if (this.live && !session.detached && session.ready && !session.checkpoint && !session.pending.size &&
        Date.now() >= session.nextCheckpointAt && session.runner.run &&
        (session.runner.run.status === "active" || session.taxiShift || session.lastCheckpointWasActive)) {
      void this.saveLiveCheckpoint(player);
    }
    if (session.docksideAfter && !session.notifiedDocksideAfter && Date.now() >= session.docksideAfter) {
      session.notifiedDocksideAfter = true;
      this.publish(player);
    }
    if ((!session.ready || session.pending.size) && Date.now() >= session.retryAt) {
      this.flush(player);
    }
  }

  flush(player, publish = true) {
    const session = player.missions;
    if (session.inFlight) return session.inFlight;
    session.inFlight = this.persist(player)
      .then(() => { if (publish) this.publish(player); })
      .catch((error) => {
        session.retryAt = Date.now() + 3000;
        console.warn("[missions] Could not save mission state:", error.message);
      })
      .finally(() => { session.inFlight = null; });
    return session.inFlight;
  }

  async persist(player) {
    const session = player.missions;
    if (!session.ready) {
      const records = await this.store.getMissionProgress(player.id);
      let wakeCompletedAnyVersion = false;
      const disabled = new Set(session.story?.missions.filter(mission => mission.enabled === false).map(mission => mission.id));
      for (const { missionId, status, progress } of records) {
        if (this.live && missionId === LIVE_CHECKPOINT) {
          if (status === "active") {
            session.savedCheckpoint = progress;
            session.lastCheckpointWasActive = true;
          }
          continue;
        }
        if (session.wake && missionId === WAKE_UP_BROKE) {
          if (status === "succeeded") {
            wakeCompletedAnyVersion = true;
            session.wake.index = WAKE_STEPS.length;
          } else if (progress?.version === WAKE_VERSION) {
            const index = progress.stepIndex;
            if (Number.isInteger(index) && index >= 0 && index <= WAKE_STEPS.length) session.wake.index = index;
          }
          continue;
        }
        // A retired job cannot resume, but already-earned receipts still settle.
        if (!disabled.has(missionId) && !session.runner.catalog.some(mission => mission.id === missionId)) continue;
        if (status === "succeeded") {
          if (this.live && missionId === ALVAREZ_FARE && session.story) {
            session.paidTaxiAttempt = progress?.attemptId ?? null;
            continue;
          }
          session.completed.add(missionId);
          if (Number.isSafeInteger(progress?.cash)) session.paidCash.set(missionId, progress.cash);
          if (missionId === TRAVIS_CAR_MISSION) {
            if (Number.isFinite(progress?.docksideAfter)) session.docksideAfter = progress.docksideAfter;
            if (progress?.respraySms) session.respraySms = progress.respraySms;
          }
          if (session.story && (progress?.debtCash === WAKE_DEBT || missionId === "pay_redban")) {
            await this.rememberTrailer(player, progress, missionId);
          }
        }
        if (status === "reward_pending") session.pending.set(missionId, { progress, saved: true });
      }
      // Never re-lock existing players behind the opening cutscene if they
      // already finished any prior version of Wake Up Broke, completed any
      // mission, have a pending payout, or have an active story checkpoint.
      if (session.wake && (wakeCompletedAnyVersion || session.completed.size > 0
          || session.pending.size > 0 || session.savedCheckpoint)) {
        session.wake.index = WAKE_STEPS.length;
      }
      if (this.docksidePlaytest && !this.wakeUpBrokeInProgress(player)) {
        const mission = session.runner.catalog.findLast(({ id, overtime }) => !overtime && (session.completed.has(id) || session.pending.has(id)))
          ?? session.runner.catalog.findLast(({ id }) => session.completed.has(id) || session.pending.has(id));
        if (mission) {
          session.runner.run = { mission, status: "succeeded", stepIndex: mission.steps.length, elapsed: 0 };
        }
      }
      session.ready = true;
    }
    for (const [missionId, pending] of session.pending) {
      if (!pending.saved) {
        await this.store.saveMissionProgress(player.id, missionId, "reward_pending", pending.progress);
        pending.saved = true;
      }
      const gross = pending.progress.cash;
      const debt = session.story ? pending.progress.debtCash ?? 0 : 0;
      const deltaMoney = gross - debt;
      if (deltaMoney !== 0) {
        const result = await this.store.applyEconomyTx({
          playerId: player.id,
          idempotencyKey: pending.progress.attemptId
            ? "taxi-fare:" + player.id + ":" + pending.progress.attemptId
            : "mission:" + missionId + ":" + player.id,
          deltaMoney,
          reason: debt ? "mission_debt_settlement" : "mission_reward",
          meta: debt ? { missionId, debt, gross } : { missionId },
        });
        if (!result.ok) {
          if (debt && result.error === "INSUFFICIENT_FUNDS" && session.runner.run?.mission.id === missionId) {
            const run = session.runner.run;
            await this.store.saveMissionProgress(player.id, missionId, "active", { version: run.mission.version });
            run.status = "active";
            run.stepIndex = run.mission.steps.length - 1;
            run.settlementShortfall = Math.max(1, debt - gross - player.money);
            session.pending.delete(missionId);
            continue;
          }
          throw new Error(result.error);
        }
        player.money = result.money;
      }
      await this.store.saveMissionProgress(player.id, missionId, "succeeded", pending.progress);
      if (this.live && missionId === ALVAREZ_FARE && pending.progress.attemptId) {
        session.paidTaxiAttempt = pending.progress.attemptId;
      } else {
        session.completed.add(missionId);
        session.paidCash.set(missionId, pending.progress.cash);
      }
      if (missionId === TRAVIS_CAR_MISSION && Number.isFinite(pending.progress.docksideAfter)) session.docksideAfter = pending.progress.docksideAfter;
      if (missionId === MARTA_TRIAL) session.taxiUnlockedLive = true;
      if (debt) await this.rememberTrailer(player, pending.progress, missionId);
      session.pending.delete(missionId);
      // Recovered legacy reward_pending receipts may already have awarded
      // points/reporting in the older runtime; do not blindly duplicate those.
      if (pending.notifyCompletion) {
        const mission=session.runner.catalog.find(m=>m.id===missionId);
        if (mission) {
          this.recordOutcome(player,mission,"succeeded");
          try { this.onComplete?.(player,mission); }
          catch(error) { console.warn("[missions] Completion callback failed:",error.message); }
        }
      }
    }
  }

  async rememberTrailer(player, progress, missionId) {
    const home = this.docksidePlaytest?.workshopAnchors?.OWNED_TRAILER;
    if (home?.buildingId && home.buildingId === progress?.homeId) {
      // Only a persisted, settled live Pay Redban receipt may mint a deed.
      // A DB failure leaves the load/pending receipt retriable; cash settlement is idempotent.
      if (missionId === "pay_redban" && this.live && !progress.housingIneligible) {
        await this.grantStoryHome?.(player.id, home.buildingId);
      }
      player.missions.storyHome = { id: home.buildingId, name: "Your trailer · Oyster Mill", x: home.x, z: home.z };
    }
  }

  saveLiveCheckpoint(player) {
    const session = player.missions;
    if (session.checkpoint) return session.checkpoint;
    // The prior active checkpoint is the recovery path if a crash happens
    // before reward_pending is durable. Never clear it ahead of settlement.
    if (session.pending.size) return Promise.resolve(false);
    session.nextCheckpointAt = Date.now() + LIVE_CHECKPOINT_MS;
    const run = session.runner.run;
    const active = run?.status === "active" && run !== session.playtestRun;
    const shift = session.taxiShift;
    const shiftState = shift ? {
      taxiShift: true,
      taxiShiftPose: this.stepsAuthority?.depotCabPose?.(player, shift) ?? shift.depotCabPose ?? null,
    } : {};
    // Save only references to the current canonical script, never a workshop
    // definition or a dev-only run. Keep receipts on their own keys.
    const progress = active ? structuredClone({
      missionId: run.mission.id, version: run.mission.version,
      stepIndex: run.stepIndex, elapsed: run.elapsed, leftAt: Date.now(),
      attemptId: run.attemptId, ...shiftState,
      carPose: player.docksideCarPose ?? null, travisCarPose: player.travisCarPose ?? null,
      depotCabPose: this.stepsAuthority?.depotCabPose?.(player, run) ?? run.depotCabPose ?? null,
      pursuit: run.pursuit ? { ...run.pursuit, escaped: !player.law?.stars && run.pursuit.escaped,
        minimum: Math.max(run.pursuit.minimum, player.law?.stars ?? 0) } : null,
      ride: run.ride, escort: run.escort, dockside: run.dockside,
      docksideChase:run.docksideChase, vanDamage:run.vanDamage,
      travis: run.travis?.scene
        ? { ...run.travis, pausedMs: Date.now() - run.travis.scene.startedAt }
        : run.travis,
      choices: run.choices, choiceRoute: run.choiceRoute, rewardBonus: run.rewardBonus,
    }) : shiftState;
    session.checkpoint = Promise.resolve(this.store.saveMissionProgress(
      player.id, LIVE_CHECKPOINT, active || shift ? "active" : "abandoned", progress
    )).then(()=>{
      session.lastCheckpointWasActive=active||!!shift;
      return true;
    }).catch((error)=>{
      console.warn("[missions] Could not save story checkpoint:", error.message);
      return false;
    }).finally(() => { session.checkpoint = null; });
    return session.checkpoint;
  }

  async detach(player) {
    const session = player.missions;
    session.detached = true;
    if (this.docksideRuns) {
      const run = session.runner.run;
      if (run?.status === "active" && run !== session.playtestRun) {
        this.docksideRuns.set(player.id, {
          mission: run.mission,
          stepIndex: run.stepIndex,
          elapsed: run.elapsed,
          leftAt: Date.now(),
          carPose: player.docksideCarPose ?? null,
          travisCarPose: player.travisCarPose ?? null,
          pursuit: run.pursuit ? {
            ...run.pursuit,
            minimum: Math.max(run.pursuit.minimum, player.law?.stars ?? 0),
            escaped: (player.law?.stars ?? 0) === 0 && run.pursuit.escaped,
          } : null,
          ride: run.ride ? { ...run.ride } : null,
          dockside: run.dockside ? structuredClone(run.dockside) : null,
          docksideChase:structuredClone(run.docksideChase), vanDamage:structuredClone(run.vanDamage),
          choices: run.choices ? { ...run.choices } : null,
          choiceRoute: run.choiceRoute ? { ...run.choiceRoute } : null,
          rewardBonus: run.rewardBonus ?? 0,
          escort: run.escort ? structuredClone(run.escort) : null,
          travis: run.travis ? structuredClone(run.travis) : null,
          depotCabPose: run.depotCabPose ?? null,
        });
      } else this.docksideRuns.delete(player.id);
    }
    await session.wake?.saving;
    await session.inFlight;
    if (session.pending.size) await this.flush(player, false);
    if (this.live && session.ready) {
      await session.checkpoint;
      await this.saveLiveCheckpoint(player);
    }
    await player.analyticsPending;
  }
}
