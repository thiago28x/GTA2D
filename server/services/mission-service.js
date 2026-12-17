import {
  abandonMission, createMissionRunner, getMissionState, requiredVehicleModel,
  startMission, stepMission,
} from "../../shared/missions.js";
import { encodeMessage, S2C } from "../../shared/protocol.js";
import baseWorkshop from "../../data/missions/story-workshop.json" with { type: "json" };
import {
  TRAVIS_CAR_MISSION, WAKE_UP_BROKE, WAKE_STEPS, WAKE_VERSION,
  wakeText, wakeUpBrokeRun,
} from "../../shared/wake-up-broke.js";
import { resolveMissionNpc } from "../../shared/npc-registry.js";
import { DOCKSIDE_MISSION, DOCKSIDE_OFFER, DOCKSIDE_CAR_NAME, docksideText } from "../../shared/dockside-playtest.js";
import { materializeWorkshop, missionOfferId } from "../../shared/story-workshop.js";

// The loopback playtest uses an isolated memory store. Preserve an active
// attempt across a page reload without writing to production mission rows.
const docksideRunsByStore = new WeakMap();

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

  async attach(player) {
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
        } : {}),
      };
      runner.catalog = materializeWorkshop(story ?? baseWorkshop);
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
    player.missions = {
      runner,
      story,
      paidCash: new Map(),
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
        runner.run = { mission, status, stepIndex: saved.stepIndex, elapsed, late };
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
    return (mission.requires ?? []).every((id) => id === WAKE_UP_BROKE
      ? !!player.missions.wake && !this.wakeUpBrokeInProgress(player) : player.missions.completed.has(id));
  }

  missingAnchor(player, mission) {
    return mission.steps.find(({ anchor }) => !player.missions.runner.anchors[anchor])?.anchor ?? null;
  }

  offerFor(player) {
    const { runner, story, ready, pending, completed } = player.missions;
    if (!ready || this.wakeUpBrokeInProgress(player) || pending.size || runner.run?.status === "active") return null;
    if (!story && !player.missions.wake) return completed.has(DOCKSIDE_MISSION) ? null : { id: DOCKSIDE_OFFER, missionId: DOCKSIDE_MISSION };
    const retry = runner.run && ["failed", "abandoned"].includes(runner.run.status)
      ? runner.catalog.find(({ id }) => id === runner.run.mission.id) : null;
    const available = (mission) => mission && mission.id !== TRAVIS_CAR_MISSION && this.unlocked(player, mission)
      && !completed.has(mission.id) && !this.missingAnchor(player, mission);
    const mission = available(retry) ? retry : runner.catalog.find(available);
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
      ...(wake ? { wakeUpBroke: {
        index: wake.index, completed: !waking,
      } } : {}),
      ...(this.docksidePlaytest ? { offer: this.offerFor(player) } : {}),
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
      this.publish(player);
    }
  }

  step(player, dt) {
    const session = player.missions;
    if (stepMission(session.runner, player, dt)) {
      const { mission, status } = session.runner.run;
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
          progress: { version: mission.version, cash: session.runner.run.awardCash ?? mission.reward.cash },
          saved: false,
        });
      }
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
        }
        if (status === "reward_pending") session.pending.set(missionId, { progress, saved: true });
      }
      if (this.docksidePlaytest) {
        const mission = session.runner.catalog.findLast(({ id }) => session.completed.has(id) || session.pending.has(id));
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
      if (pending.progress.cash > 0) {
        const result = await this.store.applyEconomyTx({
          playerId: player.id,
          idempotencyKey: `mission:${missionId}:${player.id}`,
          deltaMoney: pending.progress.cash,
          reason: "mission_reward",
          meta: { missionId },
        });
        if (!result.ok) throw new Error(result.error);
        player.money = result.money;
      }
      await this.store.saveMissionProgress(player.id, missionId, "succeeded", pending.progress);
      session.completed.add(missionId);
      session.paidCash.set(missionId, pending.progress.cash);
      session.pending.delete(missionId);
    }
  }

  async detach(player) {
    const session = player.missions;
    session.detached = true;
    if (this.docksideRuns) {
      const run = session.runner.run;
      if (run?.status === "active") {
        this.docksideRuns.set(player.id, {
          mission: run.mission,
          stepIndex: run.stepIndex,
          elapsed: run.elapsed,
          leftAt: Date.now(),
          carPose: player.docksideCarPose ?? null,
          travisCarPose: player.travisCarPose ?? null,
        });
      } else this.docksideRuns.delete(player.id);
    }
    await player.analyticsPending;
    await session.wake?.saving;
    await session.inFlight;
    if (session.pending.size) await this.flush(player, false);
  }
}
