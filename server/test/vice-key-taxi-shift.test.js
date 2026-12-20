import { expect, test } from "bun:test";
import catalog from "../../data/missions/story-workshop.json" with { type: "json" };
import { MissionService } from "../services/mission-service.js";
import { createStore } from "../db/store.js";

const VICE = "vice-key-1", FARE = "taxi_diner_shift", TRIAL = "martas_check_in";
const taxi = { mode: "vehicle", vehicleModel: "yellowTaxiCab", vehicleId: 7 };
const spot = { x: 0, z: 0, radius: 4 };
const pos = { x: 1, z: 0, heading: 0 };
const send = (svc, player, action = "start", missionId = FARE) => svc.action(player, { action, missionId });

function service(store) {
  const svc = new MissionService(store, VICE, {
    live: true, workshop: { snapshot: () => catalog },
    MARINA: spot, BAIT_SHOP: spot, workshopAnchors: {},
  });
  svc.publish = () => {};
  svc.stepsAuthority = {
    stepDepotCab: (player, run) => {
      if (!run.depotCabId) run.depotCabId = 7;
      return { driving: player.vehicleId === run.depotCabId };
    },
    depotCabPose: (_player, run) => run.depotCabId === 7 ? pos : null,
    cleanupDepotCab: (_player, run) => { run.depotCabId = null; },
  };
  return svc;
}

test("only saved Marta clearance unlocks Alvarez; her fares reuse one cab and pay once per attempt", async () => {
  const store = createStore();
  const player = await store.loadOrCreatePlayer({
    id: "vice_taxi", username: "Cabbie", spawn: { x: 0, z: 0, heading: 0 },
  });
  let svc = service(store);
  await svc.attach(player);
  expect(svc.view(player).taxiJobs).toBeUndefined();
  expect(svc.view(player).catalog.some((e) => e.id === FARE)).toBe(false);
  send(svc, player);
  expect(player.missions.runner.run?.mission.id).not.toBe(FARE);
  await store.saveMissionProgress(player.id, TRIAL, "succeeded", { version: 2, cash: 350 });
  await svc.attach(player);
  const view = svc.view(player);
  expect(view.taxiSms.sender).toBe("Nico Jetlag");
  expect(view.catalog.filter(({ id }) => id.startsWith("taxi_")).map(({ id }) => id)).toEqual([FARE]);
  expect(view.taxiJobs.onShift).toBe(false);
  const initialMoney = player.money;
  const attemptIds = [];
  for (let i = 0; i < 2; i++) {
    send(svc, player);
    const { run, anchors } = player.missions.runner;
    expect(run.mission.id).toBe(FARE);
    if (i) expect(run.depotCabId).toBe(7);
    attemptIds.push(run.attemptId);
    for (const [stepIndex, step] of run.mission.steps.entries()) {
      if (i && stepIndex === 2) {
        await svc.detach(player);
        svc = service(store);
        await svc.attach(player);
        expect(player.missions.runner.run).toMatchObject({ stepIndex: 2, attemptId: attemptIds[i] });
      }
      Object.assign(player, anchors[step.anchor], taxi);
      svc.step(player, 0.1);
    }
    await player.missions.inFlight;
    await svc.flush(player, false);
    expect(player.money).toBe(initialMoney + (i + 1) * 400);
    expect(player.missions.taxiShift.depotCabId).toBe(7);
  }
  expect(attemptIds[0]).not.toBe(attemptIds[1]);
  const last = (await store.getMissionProgress(player.id)).find(({ missionId }) => missionId === FARE);
  expect(last.status).toBe("succeeded");
  // Simulate a lost completion acknowledgement after ledger credit: replaying
  // the persisted receipt must not award this completed fare again.
  await store.saveMissionProgress(player.id, FARE, "reward_pending", last.progress);
  await svc.detach(player);
  svc = service(store);
  await svc.attach(player);
  expect(player.money).toBe(initialMoney + 800);
  expect(svc.view(player).taxiJobs.onShift).toBe(true);
  expect(player.missions.taxiShift.depotCabPose).toEqual(pos);
  expect(svc.view(player).catalog.find((e) => e.id === FARE).completed).toBe(false);
  send(svc, player, "end_shift", "");
  await svc.detach(player);
  await service(store).attach(player);
  expect(player.missions.taxiShift).toBeNull();
});
