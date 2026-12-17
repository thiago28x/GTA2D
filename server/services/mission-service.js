import {
  abandonMission, createMissionRunner, getMissionState, requiredVehicleModel,
  startMission, stepMission,
} from "../../shared/missions.js";
import { encodeMessage, PLAYER_MODE, S2C } from "../../shared/protocol.js";
import { TALK_RANGE } from "../../shared/npc-relationship.js";
import {
  WAKE_UP_BROKE, WAKE_STEPS, WAKE_VERSION, WAKE_DEBT, WAKE_MARINA_CAR_RADIUS,
  wakeText, wakeDebtText, wakeUpBrokeRun,
} from "../../shared/wake-up-broke.js";
import { resolveMissionNpc } from "../../shared/npc-registry.js";
import { DOCKSIDE_MISSION, DOCKSIDE_OFFER, DOCKSIDE_CAR_NAME, docksideText } from "../../shared/dockside-playtest.js";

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
    if (this.docksidePlaytest) {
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
      wake: this.docksidePlaytest?.wakeUpBroke ? { index: 0, saving: null } : null,
      completed: new Set(),
      pending: new Map(),
      ready: runner.catalog.length === 0,
      inFlight: null,
      retryAt: 0,
      detached: false,
    };
    if (!player.missions.ready) await this.flush(player, false);
    if (this.docksideRuns && !runner.run) {
      const saved = this.docksideRuns.get(player.id);
      const mission = runner.catalog[0];
      const step = mission?.steps[saved?.stepIndex];
      if (saved && step && saved.version === mission.version) {
        const limit = step.modifiers?.timeLimitSec;
        const elapsed = saved.elapsed + (limit ? Math.max(0, Date.now() - saved.leftAt) / 1000 : 0);
        const status = limit && elapsed >= limit ? "failed" : "active";
        runner.run = { mission, status, stepIndex: saved.stepIndex, elapsed };
        if (status === "active") player.docksideCarPose = saved.carPose;
        else this.docksideRuns.delete(player.id);
      }
    }
  }

  view(player) {
    const { runner, ready, completed, pending, wake } = player.missions;
    const waking = this.wakeUpBrokeInProgress(player);
    const run = getMissionState(runner)
      ?? (wake ? wakeUpBrokeRun(wake.index, this.docksidePlaytest.wakeUpBroke) : null);
    if (run && pending.has(run.missionId)) run.status = "reward_pending";
    const wakeEntry = wake ? {
      id: WAKE_UP_BROKE,
      title: wakeText("wake.title"),
      briefing: wakeText("wake.briefing"),
      rewardCash: 0,
      giver: resolveMissionNpc({ npcId: WAKE_STEPS[wake.index]?.npcId ?? "bob-mechanic" }),
      completed: !waking,
      story: true,
    } : null;
    return {
      ready,
      ...(wake ? { wakeUpBroke: {
        index: wake.index, completed: !waking,
        debtDue: wake.index >= 2 ? WAKE_DEBT : null,
      } } : {}),
      ...(this.docksidePlaytest ? {
        offer: ready && !waking && !pending.size && !completed.has(DOCKSIDE_MISSION) && run?.status !== "active"
          ? { id: DOCKSIDE_OFFER, missionId: DOCKSIDE_MISSION }
          : null,
      } : {}),
      // Vehicle-locked missions (taxi fares) are only visible while driving
      // that vehicle. The active run stays listed so it can be abandoned
      // after stepping out mid-fare.
      catalog: (waking ? [] : runner.catalog)
        .filter((mission) => {
          const required = requiredVehicleModel(mission);
          return !required || player.vehicleModel === required
            || run?.missionId === mission.id;
        })
        .map(({ id, title, briefing, reward, giver }) => ({
          id, title, briefing, rewardCash: reward.cash,
          giver: resolveMissionNpc(giver),
          completed: completed.has(id),
          rewardPending: pending.has(id),
        }))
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


  // The car objective advances from authoritative vehicle entry, never a
  // client mission action. Talk steps still validate the NPC and proximity.
  wakeUpBrokeEnter(player) {
    const session = player.missions;
    const wake = session?.wake;
    if (!session?.ready || !wake || wake.saving || WAKE_STEPS[wake.index]?.kind !== "take_car") return;
    this.advanceWake(player);
  }

  wakeUpBrokeTalk(player, npcId, tell, storyCar) {
    if (!this.wakeUpBrokeInProgress(player)) return false;
    const { wake, ready } = player.missions;
    const step = WAKE_STEPS[wake.index];
    const pos = this.docksidePlaytest.wakeUpBroke.positions[npcId];
    if (!ready || wake.saving || !pos || player.interior || player.mode !== PLAYER_MODE.ON_FOOT ||
        Math.hypot(player.x - pos.x, player.z - pos.z) > TALK_RANGE) return true;

    const aside = {
      "luana-caminos": "wake.luana.line", "travis-philips": "wake.travis.line", "jake-duval": "wake.jake.line",
    }[npcId];
    if (aside) {
      tell({ line: wakeText(aside) }, false);
      return true;
    }
    if (step.kind !== "talk" || npcId !== step.npcId) return true;
    if (step.id === "redban" && (!storyCar ||
        Math.hypot(storyCar.x - pos.x, storyCar.z - pos.z) > WAKE_MARINA_CAR_RADIUS)) {
      tell({ line: wakeText("wake.redban.needCar") }, false);
      return true;
    }
    this.advanceWake(player, (complete) => tell({ line: wakeText(step.line, { debt: wakeDebtText() }) }, complete));
    return true;
  }

  advanceWake(player, tell) {
    const wake = player.missions.wake;
    if (wake.saving) return;
    const index = wake.index + 1;
    const complete = index === WAKE_STEPS.length;
    wake.saving = Promise.resolve(this.store.saveMissionProgress(
      player.id, WAKE_UP_BROKE, complete ? "succeeded" : "active",
      { version: WAKE_VERSION, stepIndex: index },
    )).then(() => {
      wake.index = index;
      if (!player.missions.detached) {
        // Bob's dialogue comes before the incoming phone offer.
        tell?.(complete);
        this.publish(player);
      }
    }).catch((error) => {
      console.warn("[missions] Could not save Wake Up Broke:", error.message);
    }).finally(() => { wake.saving = null; });
  }

  action(player, message) {
    const { runner, ready, pending } = player.missions;
    if (!ready || this.wakeUpBrokeInProgress(player)) return;
    if (this.docksidePlaytest && message.action !== "abandon") {
      const { completed } = player.missions;
      const acceptsOffer = message.action === "accept_offer" && message.missionId === DOCKSIDE_OFFER;
      const startsFromMenu = message.action === "start" && message.missionId === DOCKSIDE_MISSION;
      if ((acceptsOffer || startsFromMenu) && !pending.size && !completed.has(DOCKSIDE_MISSION) && !player.vehicleId) {
        if (startMission(runner, DOCKSIDE_MISSION, player)) this.publish(player);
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
          progress: { version: mission.version, cash: mission.reward.cash },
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
        if (status === "succeeded") session.completed.add(missionId);
        if (status === "reward_pending") session.pending.set(missionId, { progress, saved: true });
      }
      if (this.docksidePlaytest) {
        const mission = session.runner.catalog[0];
        if (mission && (session.completed.has(mission.id) || session.pending.has(mission.id))) {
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
      const result = await this.store.applyEconomyTx({
        playerId: player.id,
        idempotencyKey: `mission:${missionId}:${player.id}`,
        deltaMoney: pending.progress.cash,
        reason: "mission_reward",
        meta: { missionId },
      });
      if (!result.ok) throw new Error(result.error);
      await this.store.saveMissionProgress(player.id, missionId, "succeeded", pending.progress);
      player.money = result.money;
      session.completed.add(missionId);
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
          version: run.mission.version,
          stepIndex: run.stepIndex,
          elapsed: run.elapsed,
          leftAt: Date.now(),
          carPose: player.docksideCarPose ?? null,
        });
      } else this.docksideRuns.delete(player.id);
    }
    await player.analyticsPending;
    await session.wake?.saving;
    await session.inFlight;
    if (session.pending.size) await this.flush(player, false);
  }
}
