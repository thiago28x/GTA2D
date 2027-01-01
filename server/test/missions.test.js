import { expect, test } from "bun:test";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { isOnLandOrBridge } from "../../shared/island-math.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { taxiDepotLocation } from "../../shared/vice-key-locations.js";
import { canMoveTo } from "../../shared/vehicle-physics.js";
import {
  createMissionRunner, getMissionState, startMission, stepMission,
} from "../../shared/missions.js";
import { stepDocksideStage } from "../../shared/dockside-mission.js";
import { C2S, S2C, PROTOCOL_VERSION } from "../../shared/protocol.js";
import { createStore } from "../db/store.js";
import { createGameServer } from "../index.js";
import { MissionService } from "../services/mission-service.js";
import { loadRegionMap } from "../world/map-loader.js";

const missionId = "dockside_drop";

test("Dockside Drop meets Redban, loads the van at the warehouse, and times only the delivery", () => {
  const map = loadRegionMap();
  const { colliders } = buildIslandStaticLayout({ map });
  const runner = createMissionRunner(map.regionId);
  const { REDBAN_MEET: meet, MARINA_VAN: vanSpot, MARINA_LOAD: load, BAIT_SHOP: destination } = runner.anchors;
  for (const { x, z } of [meet, vanSpot, load, destination]) {
    expect(isOnLandOrBridge(x, z, 1.6, map)).toBe(true);
  }
  for (const { x, z } of [vanSpot, load, destination]) {
    expect(canMoveTo(x, z, colliders, getVehicleSpec("cargoVan").radius, 1.6, map)).toBe(true);
  }
  expect(startMission(createMissionRunner("mangrove-bay-2"), missionId)).toBe(false);
  expect(startMission(runner, "constructor")).toBe(false);
  expect(startMission(runner, missionId)).toBe(true);
  expect(startMission(runner, missionId)).toBe(false);

  // Stage authority with a controllable clock, mirroring room-dockside.
  let now = 1_000_000;
  const van = { ...vanSpot, speed: 0 };
  const authority = {
    stepDockside: (player, run, stage, target, dt) => stepDocksideStage(player, run, stage, {
      now, dtMs: dt * 1000, target,
      drivingVan: player.mode === "vehicle" && player.vehicleModel === "cargoVan",
      vanPos: van, vanSpeed: van.speed,
      timeLimitSec: run.mission.steps[run.stepIndex]?.modifiers?.timeLimitSec,
      elapsedSec: run.elapsed,
    }),
  };
  const step = (player, dt = 0.05) => stepMission(runner, player, dt, authority);

  // Meet: driving up does nothing; on foot the introduction plays out.
  step({ ...meet, mode: "vehicle", vehicleModel: "cargoVan" }, 60);
  expect(getMissionState(runner)).toMatchObject({ stepIndex: 0, remainingSec: null });
  step({ ...meet, mode: "foot" });
  expect(runner.run.dockside.caption.line).toContain("Redban Sunburn");
  for (let i = 0; i < 6 && runner.run.stepIndex === 0; i++) { now += 6000; step({ ...meet, mode: "foot" }); }
  expect(getMissionState(runner)).toMatchObject({ stepIndex: 1, remainingSec: null });

  // Van: only Redban's cargo van counts.
  step({ ...vanSpot, mode: "vehicle", vehicleModel: "redHatchback" });
  expect(runner.run.stepIndex).toBe(1);
  step({ ...vanSpot, mode: "vehicle", vehicleModel: "cargoVan" });
  expect(runner.run.stepIndex).toBe(2);

  // Load: touching the dock at speed never starts loading; stopping does.
  Object.assign(van, { ...load, speed: 12 });
  step({ ...load, mode: "vehicle", vehicleModel: "cargoVan" }, 1);
  expect(runner.run.dockside.phase).toBe("waiting");
  van.speed = 0;
  for (let i = 0; i < 12; i++) step({ ...load, mode: "vehicle", vehicleModel: "cargoVan" });
  expect(runner.run.dockside.phase).toBe("loading");
  // Driving off mid-load resets the sequence.
  van.speed = 9;
  step({ ...load, mode: "vehicle", vehicleModel: "cargoVan" });
  expect(runner.run.dockside.phase).toBe("waiting");
  van.speed = 0;
  for (let i = 0; i < 12; i++) step({ ...load, mode: "vehicle", vehicleModel: "cargoVan" });
  now += 9000;
  step({ ...load, mode: "vehicle", vehicleModel: "cargoVan" });
  expect(getMissionState(runner)).toMatchObject({ stepIndex: 3, remainingSec: runner.run.mission.steps[3].modifiers.timeLimitSec });

  // Delivery: the clock runs, and the van must stop to unload.
  Object.assign(van, { ...destination, speed: 8 });
  step({ ...destination, mode: "vehicle", vehicleModel: "cargoVan" }, getMissionState(runner).remainingSec - 1);
  expect(getMissionState(runner)).toMatchObject({ status: "active", remainingSec: 1 });
  van.speed = 0;
  step({ ...destination, mode: "vehicle", vehicleModel: "cargoVan" }, 1);
  expect(getMissionState(runner)).toMatchObject({ status: "failed", objective: null });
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

test("only direct local development exposes and accepts phone mission resets", async () => {
  const localDev = { checkout: { branch: "test" }, reload: { inject: html => html } };
  for (const local of [false, true]) {
    const server = await createGameServer({
      host: "127.0.0.1", port: 0, databaseUrl: "", trafficCount: 0, serveStatic: true,
      liveViceKeyStory: false, devMode: true, trustProxy: false, ...(local ? { localDev } : {}),
    });
    let socket;
    try {
      const page = headers => fetch(server.url + "/game.html", { headers }).then(r => r.text());
      expect((await page()).includes('"missionResetLabel":')).toBe(local);
      expect(await page({ "X-Forwarded-For": "203.0.113.5" })).not.toContain('"missionResetLabel":');
      const response = await fetch(server.url + "/auth/signup", {
        method: "POST", body: JSON.stringify({ email: "reset@test.dev", password: "mission-pass-123" }),
      });
      const { token } = await response.json();
      socket = new WebSocket(server.wsUrl + "?token=" + token);
      await new Promise(resolve => socket.addEventListener("open", resolve, { once: true }));
      const send = packet => socket.send(JSON.stringify(packet));
      const joined = waitFor(socket, m => m.type === S2C.WELCOME);
      send({ type: C2S.JOIN, protocol: PROTOCOL_VERSION });
      const player = server.room.players.get((await joined).playerId);
      player.missions.completed.add(missionId);
      const reset = { type: C2S.MISSION_ACTION, action: "phone_reset", missionId, requestId: "reset1", allowMissionReset: true };
      const flush = async () => {
        const pong = waitFor(socket, m => m.type === S2C.PONG);
        send(reset);
        send({ type: C2S.PING, t: 1 });
        await pong;
      };
      await flush();
      const run = player.missions.runner.run;
      if (!local) {
        expect(run).toBeNull();
        continue;
      }
      expect(run).toMatchObject({ status: "active", stepIndex: 0, mission: { id: missionId } });
      expect(run).toBe(player.missions.playtestRun);
      expect(player.missions.completed.has(missionId)).toBe(true);
      await flush();
      expect(player.missions.runner.run).toBe(run);
    } finally {
      socket?.close();
      await server.stop();
    }
  }
}, 30000);

test("online clients can run independently, abandon, replay, and claim their first-clear payout once", async () => {
  const store = createStore();
  const anchors = createMissionRunner("vice-key-1").anchors;
  const { REDBAN_MEET: meet, MARINA_LOAD: load, BAIT_SHOP: destination } = anchors;
  const parking = { x: anchors.MARINA_VAN.x, z: anchors.MARINA_VAN.z };
  const server = await createGameServer({
    port: 0, store, colliders: [], trafficCount: 0, liveViceKeyStory: false,
    parkedVehicles: [{ modelId: "cargoVan", colorHex: 0x38adbc, ...parking, heading: 0 }],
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
    const vehicleId = welcome.vehicles[0].n;

    const vehicle = server.room.vehicles.get(vehicleId);
    for (let run = 0; run < 2; run++) {
      if (player.vehicleId) {
        const exited = waitFor(driver, (packet) => packet.type === S2C.SNAPSHOT && !packet.self.vehicleId);
        driver.send(JSON.stringify({ type: C2S.VEHICLE_EXIT }));
        await exited;
      }
      Object.assign(player, { x: meet.x, z: meet.z });
      const active = await missionAction(driver, "start", "active", {
        playerId: peerWelcome.playerId, x: destination.x, z: destination.z, rewardCash: 9000,
      });
      expect(active.run.stepIndex).toBe(0);
      const succeeded = waitFor(driver, (packet) =>
        packet.type === S2C.MISSION_STATE && packet.run.status === "succeeded");
      const runState = () => player.missions.runner.run;
      // Meet Redban on foot; fast-forward the introduction lines.
      for (let i = 0; i < 8 && runState().stepIndex === 0; i++) {
        server.room.step(0.05);
        if (runState().dockside) runState().dockside.phaseStartedAt -= 10000;
      }
      expect(runState().stepIndex).toBe(1);
      // Take the van, stop at the loading dock, let the worker load it.
      Object.assign(player, { x: vehicle.x, z: vehicle.z + 2 });
      const enteredVan = waitFor(driver, (packet) =>
        packet.type === S2C.SNAPSHOT && packet.self.vehicleId === vehicleId);
      driver.send(JSON.stringify({ type: C2S.VEHICLE_ENTER, vehicleId }));
      await enteredVan;
      server.room.step(0.05);
      expect(runState().stepIndex).toBe(2);
      Object.assign(vehicle, { ...load, speed: 0 });
      for (let i = 0; i < 14; i++) server.room.step(0.05);
      expect(runState().dockside.phase).toBe("loading");
      runState().dockside.phaseStartedAt -= 20000;
      server.room.step(0.05);
      expect(runState().stepIndex).toBe(3);
      runState().docksideChase.phase = "cleared";
      Object.assign(vehicle, { ...destination, speed: 0 });
      server.room.step(0.05);
      runState().dockside.phaseStartedAt -= 5000;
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

test("Vice Key taxi fares appear on foot and require the depot cab for every step", async () => {
  const map = loadRegionMap();
  const { initialParkedVehicles } = buildIslandStaticLayout({ map });
  const { stalls } = taxiDepotLocation(map);
  const depotCars = initialParkedVehicles.filter((v) => stalls.some((s) => Math.hypot(v.x - s.x, v.z - s.z) < 0.1));
  expect(depotCars.length).toBeGreaterThan(0);
  expect(depotCars.every((v) => v.modelId === "yellowTaxiCab")).toBe(true);
  const runner = createMissionRunner(map.regionId);
  const taxiIds = runner.catalog.map((m) => m.id).filter((id) => id.startsWith("taxi_"));
  expect(taxiIds).toEqual(["taxi_hotel_run", "taxi_surf_shop", "taxi_diner_shift"]);

  const store = createStore();
  const cabbie = await store.loadOrCreatePlayer({
    id: "taxi_visibility", username: "Cabbie", spawn: { x: 0, z: 0, heading: 0 },
  });
  const service = new MissionService(store, map.regionId, null, map);
  await service.attach(cabbie);
  expect(service.view(cabbie).catalog.map((entry) => entry.id)).toEqual(["dockside_drop", ...taxiIds]);

  for (const id of taxiIds) {
    const run = createMissionRunner(map.regionId);
    expect(startMission(run, id)).toBe(true);
    expect(getMissionState(run)).toMatchObject({ stepCount: 3, remainingSec: null });
    const depot = getMissionState(run).objective;
    expect(isOnLandOrBridge(depot.x, depot.z, 1.6, map)).toBe(true);
    const cab = { mode: "vehicle", vehicleModel: "yellowTaxiCab", vehicleId: 7 };
    const authority = { stepDepotCab: (player) => ({ driving: player.vehicleId === 7 }) };
    stepMission(run, { ...depot, ...cab, vehicleId: 9 }, 0.05, authority);
    expect(getMissionState(run).stepIndex).toBe(0);
    stepMission(run, { ...depot, ...cab }, 0.05, authority);
    const pickup = getMissionState(run).objective;
    expect(pickup).toMatchObject({ role: "pickup", vehicleModel: "yellowTaxiCab" });
    expect(pickup.passenger.name).toBeTruthy();
    stepMission(run, { ...pickup, ...cab, vehicleId: 9 }, 0.05, authority);
    expect(getMissionState(run).stepIndex).toBe(1);
    stepMission(run, { ...pickup, ...cab }, 0.05, authority);
    const dropoff = getMissionState(run).objective;
    expect(dropoff).toMatchObject({ role: "dropoff", vehicleModel: "yellowTaxiCab" });
    expect(dropoff.passenger).toEqual(pickup.passenger);
    stepMission(run, { ...dropoff, ...cab }, 0.05, authority);
    expect(getMissionState(run)).toMatchObject({ status: "succeeded", objective: null });
  }
});
