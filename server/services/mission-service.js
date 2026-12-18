import {
  abandonMission, chooseMissionOption, createMissionRunner, getMissionState, requiredVehicleModel,
  startMission, stepMission,
} from "../../shared/missions.js";
import { encodeMessage, S2C } from "../../shared/protocol.js";
import baseWorkshop from "../../data/missions/story-workshop.json" with { type: "json" };
import {
  TRAVIS_CAR_MISSION, WAKE_UP_BROKE, WAKE_STEPS, WAKE_VERSION,
  WAKE_DEBT, wakeText, wakeUpBrokeRun,
} from "../../shared/wake-up-broke.js";
import { resolveMissionNpc } from "../../shared/npc-registry.js";
import { DOCKSIDE_MISSION, DOCKSIDE_OFFER, DOCKSIDE_CAR_NAME, docksideText } from "../../shared/dockside-playtest.js";
import { materializeWorkshop, missionOfferId } from "../../shared/story-workshop.js";
import { REDBAN_HANDOFF_DELAY_MS, TRAVIS_REACTION } from "../../shared/travis-opening-layout.js";

// The loopback playtest uses an isolated memory store. Preserve an active
// attempt across a page reload without writing to production mission rows.
const docksideRunsByStore = new WeakMap();

function addCourierOvertime(catalog) {
  const dockside = catalog.find(({ id }) => id === DOCKSIDE_MISSION);
  const settlement = catalog.find(({ id }) => id === "pay_redban");
  if (!dockside || !settlement?.reward.debtCash) return catalog;
  const cash = Math.ceil(Math.max(0, settlement.reward.debtCash - settlement.reward.cash) / 2);
  if (!cash) return catalog;
  return [...catalog, ...[1, 2].map((number) => ({
    ...dockside, id: "redban_overtime_" + number, overtime: true, requires: ["parole_check"],
    title: "Redban's Courier Overtime " + number,
    preview: "An optional paid run if you're short of Redban's settlement.",
    briefing: "If you're short, take an extra parcel from the marina to Sundial Bait & Ice. Pays $" + cash + ".",
    reward: { cash },
    steps: [
      { id: "pickup", type: "reach_zone", anchor: "MARINA", mode: "vehicle", vehicleKind: "roadCar", label: "Pick up Redban's extra parcel at the marina." },
      { id: "delivery", type: "reach_zone", anchor: "BAIT_SHOP", mode: "vehicle", vehicleKind: "roadCar", label: "Deliver the extra parcel to Sundial Bait & Ice.", modifiers: { timeLimitSec: 50 } },
    ],
  }))];
}

export class MissionService {
  constructor(store, regionId, docksidePlaytest = null) {
    this.store = store;
    this.regionId = regionId;
    this.docksidePlaytest = docksidePlaytest;
    this.docksideRuns = null;
    if (docksidePlaytest) {
      if (!docksideRunsByStore.has(store)) docksideRunsByStore.set(store, new Map());
      this.docksideRuns = docksideRunsByStore.get(store);
    }
  }

  makeRunner() {
    const runner = createMissionRunner(this.regionId);
    const story = this.docksidePlaytest?.workshop?.snapshot() ?? null;
    const wakeLayout = this.docksidePlaytest?.wakeUpBroke;
    if (story || wakeLayout) {
      runner.anchors = {
        MARINA: this.docksidePlaytest.MARINA, BAIT_SHOP: this.docksidePlaytest.BAIT_SHOP,
        ...this.docksidePlaytest.workshopAnchors,
        ...(wakeLayout ? {
          JAKE_BLUE_STILT: { ...wakeLayout.signatureCar, radius: 8 },
          TRAVIS_TRAILER: wakeLayout.returnCar,
          PAY_N_SPRAY: this.docksidePlaytest.travisOpening?.PAY_N_SPRAY,
          TRAVIS_HANDOFF: this.docksidePlaytest.travisOpening?.TRAVIS_HANDOFF,
        } : {}),
      };
      runner.catalog = materializeWorkshop(story ?? baseWorkshop);
      if (story) runner.catalog = addCourierOvertime(runner.catalog);
      if (!story) runner.catalog = runner.catalog.filter(({ id }) => [TRAVIS_CAR_MISSION, DOCKSIDE_MISSION].includes(id));
    } else if (this.docksidePlaytest) {
      runner.anchors = {
        ...runner.anchors,
        MARINA: this.docksidePlaytest.MARINA,
        BAIT_SHOP: this.docksidePlaytest.BAIT_SHOP,
      };
      runner.catalog = runner.catalog.filter(({ id }) => id === DOCKSIDE_MISSION).map((card) => ({
        ...card,
        title: docksideText("dockside.title"),
        briefing: docksideText("dockside.offer", { cash: "$" + card.reward.cash, car: DOCKSIDE_CAR_NAME }),
        steps: card.steps.map((step, i) => ({
          ...step, label: docksideText(i ? "dockside.deliver" : "dockside.pickup", { car: DOCKSIDE_CAR_NAME }),
        })),
      }));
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
    };
    if (!player.missions.ready) await this.flush(player, false);
    if (this.docksideRuns && !player.missions.pending.size) {
      const saved = this.docksideRuns.get(player.id);
      const mission = saved?.mission;
      const step = mission?.steps[saved?.stepIndex];
      if (step && !player.missions.completed.has(mission.id)) {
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
        };
        if (status === "active") {
          player.docksideCarPose = saved.carPose;
          player.travisCarPose = saved.travisCarPose;
        }
        else this.docksideRuns.delete(player.id);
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
    for (const step of mission.steps) {
      if (!player.missions.runner.anchors[step.anchor]) return step.anchor;
      const missing = step.options?.find(({ route }) => route?.anchor && !player.missions.runner.anchors[route.anchor]);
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
    const available = (mission) => mission && mission.id !== TRAVIS_CAR_MISSION && this.unlocked(player, mission)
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
    const run = getMissionState(runner)
      ?? (wake ? wakeUpBrokeRun(wake.index, this.docksidePlaytest.wakeUpBroke, story?.wake.copy ?? null) : null);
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
      ...(player.missions.playtestJump ? { playtestJump: player.missions.playtestJump } : {}),
      ...(wake ? { wakeUpBroke: {
        index: wake.index, completed: !waking,
      } } : {}),
      ...(this.docksidePlaytest ? { offer: this.offerFor(player) } : {}),
      ...(runner.run?.travis?.scene ? { travisScene: runner.run.travis.scene } : {}),
      ...(runner.run?.travis?.vehicleId ? { storyVehicleId: runner.run.travis.vehicleId } : {}),
      ...(runner.run?.travis?.selectedPaint ? { storyPaint: runner.run.travis.selectedPaint } : {}),
      ...(runner.run?.travis?.respraySms || player.missions.respraySms ? {
        respraySms: runner.run?.travis?.respraySms ?? player.missions.respraySms,
      } : {}),
      ...(player.missions.docksideAfter && Date.now() < player.missions.docksideAfter - 250 ? {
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
      // after stepping out mid-fare.
      catalog: (waking ? [] : [
        ...runner.catalog.filter((m) => m.id !== runner.uiCard?.id),
        ...(runner.uiCard ? [runner.uiCard] : []),
      ])
        .filter((mission) => {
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
            ...(missingAnchor ? { blocked: "Set the " + missingAnchor + " pin in Map Editor → Story Mode." } : {}),
            ...(story || wake ? { preview, firstClearOnly: true } : {}),
            ...(reward.debtCash ? { debtCash: reward.debtCash, debtPaid: completed.has(id) && !!player.missions.storyHome } : {}),
            ...(id === TRAVIS_CAR_MISSION ? { noPayout: true } : {}),
            rewardCash: paidCash.get(id) ?? pending.get(id)?.progress.cash ?? reward.cash,
            giver: resolveMissionNpc(giver),
            completed: completed.has(id),
            rewardPending: pending.has(id),
          };
        })
        .concat(wakeEntry ?? []),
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
    if (!mission || pending.size || completed.has(mission.id) || runner.run || this.missingAnchor(player, mission)) return;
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
  action(player, message) {
    const { runner, ready, pending } = player.missions;
    if (!ready) return;
    if (message.action === "finish_intro" && message.missionId === WAKE_UP_BROKE) {
      this.finishWakeIntro(player);
      return;
    }
    if (this.wakeUpBrokeInProgress(player)) return;
    if (message.action === "choose") {
      if (player.missions.story && chooseMissionOption(runner, player, message)) this.handleTransition(player);
      return;
    }
    if ((player.missions.story || player.missions.wake) && message.action !== "abandon") {
      const { completed } = player.missions;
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
      if (startMission(runner, message.missionId, player)) this.publish(player);
    } else if (message.action === "abandon" && abandonMission(runner)) {
      this.stepsAuthority?.cleanupEscort?.(player, runner.run);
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
    this.stepsAuthority?.cleanupEscort?.(player, oldRun);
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

  handleTransition(player) {
    const session = player.missions;
    const { mission, status, choices } = session.runner.run;
    if (session.runner.run.settlementShortfall > 0) session.overtimeSuggested = true;
    if (status === "failed") {
      this.stepsAuthority?.cleanupEscort?.(player, session.runner.run);
      if (mission.id === TRAVIS_CAR_MISSION) this.stepsAuthority?.cleanupTravis?.(player, session.runner.run);
    }
    if (session.playtestRun === session.runner.run) {
      this.publish(player);
      return;
    }
    if (status === "succeeded" || status === "failed") {
      player.analyticsPending = Promise.resolve(player.analyticsPending)
        .then(async () => {
          await this.store.recordAnalyticsEvent?.({
            playerId: player.id,
            eventName: status === "succeeded" ? "mission_completed" : "mission_failed",
            properties: { missionId: mission.id },
            regionId: this.regionId,
            isTest: player.isTest,
            isImpersonation: player.isImpersonation,
          });
          if (status === "succeeded") {
            await this.store.markActivated?.(player.id, {
              isImpersonation: player.isImpersonation,
            });
          }
        })
        .catch((e) => console.warn("[analytics] mission event failed:", e.message));
    }
    // Crime points pay on every completion (fares are repeatable);
    // cash below stays first-clear only.
    if (status === "succeeded") this.onComplete?.(player, mission);
    if (status === "succeeded" && !session.completed.has(mission.id)) {
      session.pending.set(mission.id, {
        progress: {
          version: mission.version, cash: session.runner.run.awardCash ?? mission.reward.cash,
          ...(choices ? { choices: { ...choices } } : {}),
          ...(mission.id === TRAVIS_CAR_MISSION && session.runner.run.travis?.departed
            ? { docksideAfter: Date.now() + REDBAN_HANDOFF_DELAY_MS, respraySms: session.runner.run.travis.respraySms } : {}),
          ...(mission.reward.debtCash && session.story ? {
            debtCash: mission.reward.debtCash,
            homeId: this.docksidePlaytest.workshopAnchors.OWNED_TRAILER.buildingId,
          } : {}),
        },
        saved: false,
      });
    }
    this.publish(player);
  }

  step(player, dt) {
    const session = player.missions;
    if (stepMission(session.runner, player, dt, this.stepsAuthority)) this.handleTransition(player);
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
      for (const { missionId, status, progress } of records) {
        if (session.wake && missionId === WAKE_UP_BROKE && progress?.version === WAKE_VERSION) {
          const index = status === "succeeded" ? WAKE_STEPS.length : progress.stepIndex;
          if (Number.isInteger(index) && index >= 0 && index <= WAKE_STEPS.length) session.wake.index = index;
          continue;
        }
        if (!session.runner.catalog.some((mission) => mission.id === missionId)) continue;
        if (status === "succeeded") {
          session.completed.add(missionId);
          if (Number.isSafeInteger(progress?.cash)) session.paidCash.set(missionId, progress.cash);
          if (missionId === TRAVIS_CAR_MISSION) {
            if (Number.isFinite(progress?.docksideAfter)) session.docksideAfter = progress.docksideAfter;
            if (progress?.respraySms) session.respraySms = progress.respraySms;
          }
          if (session.story && progress?.debtCash === WAKE_DEBT) this.rememberTrailer(player, progress);
        }
        if (status === "reward_pending") session.pending.set(missionId, { progress, saved: true });
      }
      if (this.docksidePlaytest) {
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
          idempotencyKey: `mission:${missionId}:${player.id}`,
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
      session.completed.add(missionId);
      session.paidCash.set(missionId, pending.progress.cash);
      if (missionId === TRAVIS_CAR_MISSION && Number.isFinite(pending.progress.docksideAfter)) session.docksideAfter = pending.progress.docksideAfter;
      if (debt) this.rememberTrailer(player, pending.progress);
      session.pending.delete(missionId);
    }
  }

  rememberTrailer(player, progress) {
    const home = this.docksidePlaytest?.workshopAnchors?.OWNED_TRAILER;
    if (home?.buildingId && home.buildingId === progress.homeId) {
      player.missions.storyHome = { id: home.buildingId, name: "Your trailer · Oyster Mill", x: home.x, z: home.z };
    }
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
          choices: run.choices ? { ...run.choices } : null,
          choiceRoute: run.choiceRoute ? { ...run.choiceRoute } : null,
          rewardBonus: run.rewardBonus ?? 0,
          escort: run.escort ? structuredClone(run.escort) : null,
          travis: run.travis ? structuredClone(run.travis) : null,
        });
      } else this.docksideRuns.delete(player.id);
    }
    await player.analyticsPending;
    await session.wake?.saving;
    await session.inFlight;
    if (session.pending.size) await this.flush(player, false);
  }
}
