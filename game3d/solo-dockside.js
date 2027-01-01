import { DOCKSIDE_MISSION as id, DOCKSIDE_OFFER, docksideLocations, marinaPlacementColliders } from "../shared/dockside-playtest.js";
import { MISSIONS, createMissionRunner, startMission, abandonMission, stepMission, getMissionState } from "../shared/missions.js";
import { resolveMissionNpc } from "../shared/npc-registry.js";
import { encodeMessage, S2C } from "../shared/protocol.js";

// A Solo wallet and its reward ledger last one sandbox session. Keep only
// interrupted stages across refresh, never a player-supplied pose or reward.
export function soloDockside(map, colliders, economy) {
  const mission = MISSIONS[id];
  let obstacles;
  const sites = docksideLocations(map, {
    allowUnplaced: true,
    getMarinaColliders: () => obstacles ??= marinaPlacementColliders(map, { colliders }),
  });
  if (!sites.car || mission.steps.some(step => !sites[step.anchor])) return null;
  const key = "turboVice.soloDockside.v" + mission.version;
  const giver = resolveMissionNpc(mission.giver);
  const offer = { id: DOCKSIDE_OFFER, missionId: id };
  const replies = new Map();

  function save(run) {
    try {
      if (run?.status === "active") sessionStorage.setItem(key, mission.steps[run.stepIndex].id);
      else sessionStorage.removeItem(key);
    } catch {}
  }

  const missions = {
    wakeUpBrokeInProgress: () => false,
    attach(player) {
      const runner = createMissionRunner(map.regionId);
      runner.catalog = [mission];
      runner.anchors = { ...runner.anchors, ...sites };
      player.missions = { runner, completed: new Set() };
      let saved;
      try { saved = sessionStorage.getItem(key); } catch {}
      const step = mission.steps.find(s => s.id === saved);
      if (!step || !startMission(runner, id, player)) return;
      // A refreshed driver spawns on foot. Restart the ambush only once
      // Travis has loaded and boarded again, with the van at Citrus.
      if (step.modifiers.docksideStage === "delivery") {
        runner.run.stepIndex = mission.steps.findIndex(s => s.modifiers.docksideStage === "load");
        const { x, z, parkingBox } = sites.MARINA_LOAD;
        player.docksideCarPose = { x, z, heading: parkingBox.heading };
      } else runner.run.stepIndex = mission.steps.indexOf(step);
    },
    detach(player) {
      player.missions.detached = true;
      this.stepsAuthority.cleanupDockside(player, player.missions.runner.run);
    },
    view(player) {
      const { runner, completed, paying } = player.missions;
      const run = getMissionState(runner);
      const caption = runner.run?.dockside?.caption;
      if (paying) run.status = "reward_pending";
      return {
        ready: true, run, money: player.money,
        offer: completed.has(id) || paying || run?.status === "active" ? null : offer,
        catalog: [{ id, title: mission.title, briefing: mission.briefing, giver,
          rewardCash: mission.reward.cash, firstClearOnly: true,
          completed: completed.has(id), rewardPending: !!paying }],
        ...(caption && run.status === "active" ? { storyReaction: { ...caption,
          speaker: caption.speaker === "worker" ? resolveMissionNpc({npcId:"travis-philips"}) : giver,
        } } : {}),
      };
    },
    publish(player, phoneResult) {
      if (!player.missions.detached) player.sendFn(encodeMessage({
        type: S2C.MISSION_STATE, ...this.view(player), phoneResult,
      }));
    },
    action(player, { action, missionId, requestId }) {
      const { runner, completed, paying } = player.missions;
      if (missionId !== (action === "accept_offer" ? DOCKSIDE_OFFER : id)) return;
      const phone = ["phone_start", "phone_restart", "phone_resume"].includes(action);
      if (phone && !requestId) return;
      if (phone && replies.has(requestId)) return this.publish(player, replies.get(requestId));
      const old = runner.run;
      let code;
      if (paying || player.pendingRespawn || player.storyFreeze) code = "NOT_READY";
      else if (completed.has(id)) code = "COMPLETED";
      else if (action === "phone_resume") {
        if (old?.status !== "active") code = "NOT_ACTIVE";
      } else if (action === "abandon") {
        if (!abandonMission(runner)) return;
        this.stepsAuthority.cleanupDockside(player, old);
      } else if (["phone_start", "phone_restart", "start", "accept_offer"].includes(action)) {
        if (action === "phone_restart" && old) {
          abandonMission(runner);
          this.stepsAuthority.cleanupDockside(player, old);
        }
        if (!startMission(runner, id, player)) code = "ANOTHER_MISSION";
      } else return;
      save(runner.run);
      const result = phone ? { action, requestId, missionId, ok: !code, code } : undefined;
      if (phone) {
        replies.set(requestId, result);
        if (replies.size > 24) replies.delete(replies.keys().next().value);
      }
      this.publish(player, result);
    },
    step(player, dt) {
      const session = player.missions;
      const { runner } = session;
      const run = runner.run;
      if (run?.status !== "active") return;
      const index = run.stepIndex;
      if (!stepMission(runner, player, dt, this.stepsAuthority)) return;
      if (index !== run.stepIndex || run.status !== "active") save(run);
      if (run.status !== "active") this.stepsAuthority.cleanupDockside(player, run);
      if (run.status === "succeeded") {
        session.paying = true;
        economy.applyEconomyTx({
          playerId: player.id, idempotencyKey: "mission:" + player.id + ":" + id,
          reason: "mission_reward", deltaMoney: mission.reward.cash, meta: { missionId: id },
        }).then(result => {
          session.paying = false;
          if (result.ok) {
            player.money = result.money;
            session.completed.add(id);
            if (!result.idempotentReplay) this.onComplete(player, mission);
          } else {
            run.status = "failed";
            run.failureReason = result.error;
          }
          this.publish(player);
        });
      }
      this.publish(player);
    },
  };
  // Do not pass the Workshop spawn override into the sandbox.
  return { missions, docksidePlaytest: { live: true, car: sites.car } };
}
