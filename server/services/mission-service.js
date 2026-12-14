import {
  abandonMission, createMissionRunner, getMissionState, requiredVehicleModel,
  startMission, stepMission,
} from "../../shared/missions.js";
import { encodeMessage, S2C } from "../../shared/protocol.js";
import { resolveMissionNpc } from "../../shared/npc-registry.js";

export class MissionService {
  constructor(store, regionId) {
    this.store = store;
    this.regionId = regionId;
  }

  async attach(player) {
    const runner = createMissionRunner(this.regionId);
    player.missions = {
      runner,
      completed: new Set(),
      pending: new Map(),
      ready: runner.catalog.length === 0,
      inFlight: null,
      retryAt: 0,
      detached: false,
    };
    if (!player.missions.ready) await this.flush(player, false);
  }

  view(player) {
    const { runner, ready, completed, pending } = player.missions;
    const run = getMissionState(runner);
    if (run && pending.has(run.missionId)) run.status = "reward_pending";
    return {
      ready,
      // Vehicle-locked missions (taxi fares) are only visible while driving
      // that vehicle. The active run stays listed so it can be abandoned
      // after stepping out mid-fare.
      catalog: runner.catalog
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
        })),
      run,
      money: player.money,
    };
  }

  publish(player) {
    if (!player.missions.detached) {
      player.sendFn(encodeMessage({ type: S2C.MISSION_STATE, ...this.view(player) }));
    }
  }

  action(player, message) {
    const { runner, ready, pending } = player.missions;
    if (!ready) return;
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
        if (!session.runner.catalog.some((mission) => mission.id === missionId)) continue;
        if (status === "succeeded") session.completed.add(missionId);
        if (status === "reward_pending") session.pending.set(missionId, { progress, saved: true });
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
    await player.analyticsPending;
    await session.inFlight;
    if (session.pending.size) await this.flush(player, false);
  }
}
