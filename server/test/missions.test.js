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
  expect(service.view(account)).toMatchObject({
    ready: true, run: null, money: 1250,
    catalog: [{ id: missionId, completed: true, rewardPending: false }],
  });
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
      expect(await succeeded).toMatchObject({ money: 1250, catalog: [{ completed: true }] });
    }
    expect(peersStates).toEqual(["active", "abandoned"]);
    expect(await store.getMissionProgress(peerWelcome.playerId)).toEqual([]);
    expect(store.ledger.size).toBe(1);
  } finally {
    for (const socket of sockets) socket.close();
    await server.stop();
  }
});
