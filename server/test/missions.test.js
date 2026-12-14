import { expect, test } from "bun:test";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { isOnLandOrBridge } from "../../shared/island-math.js";
import {
  createMissionRunner, getMissionState, startMission, stepMission,
} from "../../shared/missions.js";
import { C2S, S2C, PROTOCOL_VERSION } from "../../shared/protocol.js";
import { createStore } from "../db/store.js";
import { createGameServer } from "../index.js";
import { MissionService } from "../services/mission-service.js";
import { loadRegionMap } from "../world/map-loader.js";

const missionId = "dockside_drop";

test("Dockside Drop uses clear road anchors, requires a vehicle, and times only the delivery", () => {
  const map = loadRegionMap();
  const { colliders } = buildIslandStaticLayout({ map });
  const runner = createMissionRunner(map.regionId);
  const { MARINA: origin, BAIT_SHOP: destination } = runner.anchors;
  for (const { x, z } of [origin, destination]) {
    expect(isOnLandOrBridge(x, z, 1.6, map)).toBe(true);
    expect(colliders.some((c) =>
      Math.abs(x - c.x) <= c.halfW + 1 && Math.abs(z - c.z) <= c.halfD + 1)).toBe(false);
  }
  expect(startMission(createMissionRunner("mangrove-bay-2"), missionId)).toBe(false);
  expect(startMission(runner, "constructor")).toBe(false);
  expect(startMission(runner, missionId)).toBe(true);
  expect(startMission(runner, missionId)).toBe(false);
  stepMission(runner, { ...origin, mode: "foot" }, 60);
  expect(getMissionState(runner)).toMatchObject({ stepIndex: 0, remainingSec: null });

  stepMission(runner, { ...origin, mode: "vehicle" }, 0.05);
  expect(getMissionState(runner)).toMatchObject({ stepIndex: 1, remainingSec: 45 });
  stepMission(runner, { ...destination, mode: "foot" }, 44);
  expect(getMissionState(runner)).toMatchObject({ status: "active", remainingSec: 1 });
  stepMission(runner, { ...destination, mode: "vehicle" }, 1);
  expect(getMissionState(runner)).toMatchObject({ status: "failed", objective: null });

  expect(startMission(runner, missionId)).toBe(true);
  stepMission(runner, { ...origin, mode: "vehicle" }, 0.05);
  stepMission(runner, { ...destination, mode: "vehicle" }, 0.05);
  expect(getMissionState(runner)).toMatchObject({ status: "succeeded", objective: null });
});

test("reward settlement recovers after restart between ledger credit and progress save", async () => {
  const store = createStore();
  const account = await store.loadOrCreatePlayer({
    id: "mission_driver", username: "Driver", spawn: { x: 0, z: 0, heading: 0 },
  });
  const progress = { version: 1, cash: 750 };
  await store.saveMissionProgress(account.id, missionId, "reward_pending", progress);
  await store.applyEconomyTx({
    playerId: account.id, idempotencyKey: `mission:${missionId}:${account.id}`, deltaMoney: 750,
  });
  const service = new MissionService(store, "vice-key-1");
  await service.attach(account);
  const view = service.view(account);
  expect(view).toMatchObject({ ready: true, run: null, money: 1250 });
  expect(view.catalog.find((entry) => entry.id === missionId))
    .toMatchObject({ completed: true, rewardPending: false });
  expect(await store.getMissionProgress(account.id)).toEqual([
    { missionId, status: "succeeded", progress },
  ]);
});

function waitFor(socket, predicate) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.removeEventListener("message", onMessage);
      reject(new Error("Mission WebSocket state was not received"));
    }, 2000);
    function onMessage(event) {
      const packet = JSON.parse(event.data);
      if (!predicate(packet)) return;
      clearTimeout(timer);
      socket.removeEventListener("message", onMessage);
      resolve(packet);
    }
    socket.addEventListener("message", onMessage);
  });
}

test("online clients can run independently, abandon, replay, and claim their first-clear payout once", async () => {
  const store = createStore();
  const { MARINA: origin, BAIT_SHOP: destination } = createMissionRunner("vice-key-1").anchors;
  const parking = { x: origin.x - 10, z: origin.z };
  const server = await createGameServer({
    port: 0, store, colliders: [], trafficCount: 0,
    parkedVehicles: [{ modelId: "redHatchback", ...parking, heading: Math.PI / 2 }],
  });
  const sockets = [];
  async function join(email) {
    const response = await fetch(`${server.url}/auth/signup`, {
      method: "POST", body: JSON.stringify({ email, password: "mission-pass-123" }),
    });
    const { token } = await response.json();
    const socket = new WebSocket(`${server.wsUrl}?token=${token}`);
    sockets.push(socket);
    await new Promise((resolve) => socket.addEventListener("open", resolve, { once: true }));
    const welcome = waitFor(socket, (packet) => packet.type === S2C.WELCOME);
    socket.send(JSON.stringify({ type: C2S.JOIN, protocol: PROTOCOL_VERSION }));
    return { socket, welcome: await welcome };
  }
  function missionAction(socket, action, status, extra = {}) {
    const state = waitFor(socket, (m) => m.type === S2C.MISSION_STATE && m.run?.status === status);
    socket.send(JSON.stringify({ type: C2S.MISSION_ACTION, action, missionId, ...extra }));
    return state;
  }
  try {
    const { socket: driver, welcome } = await join("missiondriver@test.dev");
    const { socket: peer, welcome: peerWelcome } = await join("missionpeer@test.dev");
    const peersStates = [];
    peer.addEventListener("message", (event) => {
      const packet = JSON.parse(event.data);
      if (packet.type === S2C.MISSION_STATE) peersStates.push(packet.run.status);
    });
    expect(welcome.missions.catalog[0]).toMatchObject({ id: missionId, completed: false });
    await missionAction(peer, "start", "active");
    await missionAction(peer, "abandon", "abandoned");

    const player = server.room.players.get(welcome.playerId);
    Object.assign(player, { x: parking.x, z: parking.z + 3 });
    const vehicleId = welcome.vehicles[0].n;
    const entered = waitFor(driver, (packet) =>
      packet.type === S2C.SNAPSHOT && packet.self.vehicleId === vehicleId);
    driver.send(JSON.stringify({ type: C2S.VEHICLE_ENTER, vehicleId }));
    await entered;

    const vehicle = server.room.vehicles.get(vehicleId);
    for (let run = 0; run < 2; run++) {
      const active = await missionAction(driver, "start", "active", {
        playerId: peerWelcome.playerId, x: destination.x, z: destination.z, rewardCash: 9000,
      });
      expect(active.run.stepIndex).toBe(0);
      const succeeded = waitFor(driver, (packet) =>
        packet.type === S2C.MISSION_STATE && packet.run.status === "succeeded");
      // Position the test car on the route and let the room derive mission progress.
      Object.assign(vehicle, origin);
      server.room.step(0.05);
      Object.assign(vehicle, destination);
      server.room.step(0.05);
      const succeededState = await succeeded;
      expect(succeededState.money).toBe(1250);
      expect(succeededState.catalog.find((entry) => entry.id === missionId).completed).toBe(true);
    }
    expect(peersStates).toEqual(["active", "abandoned"]);
    expect(await store.getMissionProgress(peerWelcome.playerId)).toEqual([]);
    expect(store.ledger.size).toBe(1);
  } finally {
    for (const socket of sockets) socket.close();
    await server.stop();
  }
});

test("taxi fares need a yellow taxi, carry a named passenger, and anchor on clear land", async () => {
  const map = loadRegionMap();
  const { colliders, initialParkedVehicles } = buildIslandStaticLayout({ map });
  // A fare is only playable if a cab actually spawns near the parkway spawn.
  const taxis = initialParkedVehicles.filter((v) => v.modelId === "yellowTaxiCab");
  expect(taxis.length).toBeGreaterThanOrEqual(1);
  expect(Math.hypot(taxis[0].x + 6, taxis[0].z - 1)).toBeLessThan(20);

  const runner = createMissionRunner(map.regionId);
  const taxiIds = runner.catalog.map((m) => m.id).filter((id) => id.startsWith("taxi_"));
  expect(taxiIds).toEqual(["taxi_hotel_run", "taxi_surf_shop", "taxi_diner_shift"]);

  // Fares are invisible and unstartable outside a taxi; visible inside one.
  const store = createStore();
  const cabbie = await store.loadOrCreatePlayer({
    id: "taxi_visibility", username: "Cabbie", spawn: { x: 0, z: 0, heading: 0 },
  });
  const service = new MissionService(store, map.regionId);
  await service.attach(cabbie);
  const visibleIds = () => service.view(cabbie).catalog.map((entry) => entry.id);
  const repoIds = ["repo_muscle", "repo_convertible", "repo_luxury"];
  cabbie.vehicleModel = null;
  expect(visibleIds()).toEqual(["dockside_drop", ...repoIds]);
  cabbie.vehicleModel = "redHatchback";
  expect(visibleIds()).toEqual(["dockside_drop", ...repoIds]);
  cabbie.vehicleModel = "yellowTaxiCab";
  expect(visibleIds()).toEqual(["dockside_drop", ...taxiIds, ...repoIds]);

  for (const id of taxiIds) {
    const run = createMissionRunner(map.regionId);
    expect(startMission(run, id)).toBe(false);
    expect(startMission(run, id, { vehicleModel: "redHatchback" })).toBe(false);
    expect(startMission(run, id, { vehicleModel: "yellowTaxiCab" })).toBe(true);
    const pickup = getMissionState(run).objective;
    expect(pickup).toMatchObject({ role: "pickup", vehicleModel: "yellowTaxiCab" });
    expect(pickup.passenger.name).toBeTruthy();
    expect(pickup.passenger.presetId).toBeTruthy();
    for (const anchor of [pickup]) {
      expect(isOnLandOrBridge(anchor.x, anchor.z, 1.6, map)).toBe(true);
      expect(colliders.some((c) =>
        Math.abs(anchor.x - c.x) <= c.halfW + 1 && Math.abs(anchor.z - c.z) <= c.halfD + 1)).toBe(false);
    }
    // Wrong car and on foot don't count; the yellow taxi does.
    stepMission(run, { ...pickup, mode: "vehicle", vehicleModel: "redHatchback" }, 0.05);
    expect(getMissionState(run).stepIndex).toBe(0);
    stepMission(run, { ...pickup, mode: "foot", vehicleModel: "yellowTaxiCab" }, 0.05);
    expect(getMissionState(run).stepIndex).toBe(0);
    stepMission(run, { ...pickup, mode: "vehicle", vehicleModel: "yellowTaxiCab" }, 0.05);
    const dropoff = getMissionState(run).objective;
    expect(dropoff).toMatchObject({ role: "dropoff", vehicleModel: "yellowTaxiCab" });
    expect(dropoff.passenger).toEqual(pickup.passenger);
    expect(isOnLandOrBridge(dropoff.x, dropoff.z, 1.6, map)).toBe(true);
    // Pickup and dropoff are a real drive apart, not the same corner.
    expect(Math.hypot(dropoff.x - pickup.x, dropoff.z - pickup.z)).toBeGreaterThan(50);
    stepMission(run, { ...dropoff, mode: "vehicle", vehicleModel: "yellowTaxiCab" }, 0.05);
    expect(getMissionState(run)).toMatchObject({ status: "succeeded", objective: null });
  }

  // Stepping out mid-fare hides the other fares but keeps the active one
  // listed so it can still be abandoned.
  cabbie.sendFn = () => {};
  service.action(cabbie, { action: "start", missionId: "taxi_hotel_run" });
  expect(service.view(cabbie).run).toMatchObject({ missionId: "taxi_hotel_run", status: "active" });
  cabbie.vehicleModel = null;
  expect(visibleIds()).toEqual(["dockside_drop", "taxi_hotel_run", ...repoIds]);
});

test("repo jobs start on foot, need the target car, report heat once, and deliver to the impound lot", async () => {
  const map = loadRegionMap();
  const { colliders, initialParkedVehicles } = buildIslandStaticLayout({ map });
  const jobs = [
    { id: "repo_muscle", model: "classicMuscle", anchor: "NORTH_LOOP_HOUSE", owner: "Dre", cash: 500, timer: 90 },
    { id: "repo_convertible", model: "redConvertible", anchor: "SOUTH_LOOP_HOUSE", owner: "Valentina", cash: 550, timer: 120 },
    { id: "repo_luxury", model: "silverLuxurySedan", anchor: "VICE_KEY_HOTEL", owner: "Mr. Castellano", cash: 700, timer: 120 },
  ];
  const probe = createMissionRunner(map.regionId);
  const lot = probe.anchors.REPO_LOT;
  expect(lot).toMatchObject({ x: -48, z: 31, radius: 7 });
  expect(isOnLandOrBridge(lot.x, lot.z, 1.6, map)).toBe(true);

  // Visible in the catalog on foot (unlike taxi fares) and in any car.
  const store = createStore();
  const repoMan = await store.loadOrCreatePlayer({
    id: "repo_visibility", username: "Repo", spawn: { x: 0, z: 0, heading: 0 },
  });
  const service = new MissionService(store, map.regionId);
  await service.attach(repoMan);
  repoMan.vehicleModel = null;
  const visible = service.view(repoMan).catalog;
  for (const job of jobs) {
    expect(visible.find((entry) => entry.id === job.id))
      .toMatchObject({ rewardCash: job.cash, completed: false });
  }
  expect(visible.some((entry) => entry.id.startsWith("taxi_"))).toBe(false);

  for (const job of jobs) {
    const anchor = probe.anchors[job.anchor];
    // A guaranteed target car actually spawns near its anchor.
    const target = initialParkedVehicles.find((v) => v.modelId === job.model
      && Math.hypot(v.x - anchor.x, v.z - anchor.z) <= 12);
    expect(target).toBeTruthy();
    expect(isOnLandOrBridge(anchor.x, anchor.z, 1.6, map)).toBe(true);
    expect(colliders.some((c) =>
      Math.abs(anchor.x - c.x) <= c.halfW + 1 && Math.abs(anchor.z - c.z) <= c.halfD + 1)).toBe(false);

    const heat = [];
    const hooks = { reportHeat: (points) => heat.push(points) };
    const run = createMissionRunner(map.regionId);
    // Starts on foot and in an unrelated car: no startVehicleModel lock.
    expect(startMission(run, job.id, { vehicleModel: null, mode: "foot" })).toBe(true);
    const pickup = getMissionState(run).objective;
    expect(pickup).toMatchObject({
      role: "repo_pickup", vehicleModel: job.model, x: anchor.x, z: anchor.z,
    });
    expect(pickup.owner.name).toBe(job.owner);
    expect(pickup.owner.presetId).toBeTruthy();
    expect(pickup.ownerSpot.x).toBeFinite();
    expect(getMissionState(run).remainingSec).toBeNull();

    // On foot or in the wrong car inside the ring does not take the car,
    // and reports no heat.
    stepMission(run, { ...anchor, mode: "foot", vehicleModel: job.model }, 0.05, hooks);
    stepMission(run, { ...anchor, mode: "vehicle", vehicleModel: "redHatchback" }, 0.05, hooks);
    expect(getMissionState(run).stepIndex).toBe(0);
    expect(heat).toEqual([]);

    // In the target car inside the ring: pickup completes, heat fires once
    // (4 points = 1 star), delivery timer starts.
    stepMission(run, { ...target, mode: "vehicle", vehicleModel: job.model }, 0.05, hooks);
    // Sedan spawns just outside its ring; drive into the ring to complete.
    if (getMissionState(run).stepIndex === 0) {
      stepMission(run, { ...anchor, mode: "vehicle", vehicleModel: job.model }, 0.05, hooks);
    }
    const deliver = getMissionState(run).objective;
    expect(deliver).toMatchObject({
      role: "repo_deliver", vehicleModel: job.model, x: lot.x, z: lot.z,
    });
    expect(deliver.owner.name).toBe(job.owner);
    expect(getMissionState(run).remainingSec).toBe(job.timer);
    expect(heat).toEqual([4]);

    // Wrong car at the impound lot does not deliver; no extra heat.
    stepMission(run, { ...lot, mode: "vehicle", vehicleModel: "yellowTaxiCab" }, 0.05, hooks);
    expect(getMissionState(run)).toMatchObject({ status: "active", stepIndex: 1 });
    expect(heat).toEqual([4]);

    // Timer runs out before delivery: failed, still no extra heat.
    stepMission(run, { x: 0, z: 0, mode: "vehicle", vehicleModel: job.model }, job.timer, hooks);
    expect(getMissionState(run)).toMatchObject({ status: "failed", objective: null });
    expect(heat).toEqual([4]);

    // Full run succeeds; heat fires exactly once per pickup.
    expect(startMission(run, job.id, { vehicleModel: "redHatchback", mode: "vehicle" })).toBe(true);
    stepMission(run, { ...anchor, mode: "vehicle", vehicleModel: job.model }, 0.05, hooks);
    stepMission(run, { ...lot, mode: "vehicle", vehicleModel: job.model }, 0.05, hooks);
    expect(getMissionState(run)).toMatchObject({ status: "succeeded", objective: null });
    expect(heat).toEqual([4, 4]);
  }
});
