import { expect, test } from "bun:test";
import { createStore } from "../db/store.js";
import { GameRoom } from "../world/room.js";
import { RoomRegistry } from "../services/room-registry.js";
import { createGameServer } from "../index.js";
import { C2S, PROTOCOL_VERSION, S2C, decodeMessage, encodeMessage } from "../../shared/protocol.js";

test("GameRoom.setWorldTime shifts room clock and broadcasts S2C.WORLD_CLOCK", async () => {
  const store = await createStore({ memory: true });
  const room = new GameRoom({ store, trafficCount: 0, dayCycleSeconds: 1200 });
  const sent = [];
  await room.addPlayer({
    id: "p1",
    username: "DriverOne",
    sendFn: (raw) => sent.push(decodeMessage(raw)),
  });

  const nowMs = 1_700_000_000_000;
  expect(room.setWorldTime(Number.NaN, nowMs)).toBe(false);
  expect(room.setWorldTime(0.875, nowMs)).toBe(true);
  expect(room.getWorldTime(nowMs)).toBeCloseTo(0.875, 6);

  // Clock continues advancing from the new offset
  expect(room.getWorldTime(nowMs + 300_000)).toBeCloseTo(0.125, 6);

  const clockMsg = sent.find((m) => m.type === S2C.WORLD_CLOCK);
  expect(clockMsg).toBeTruthy();
  expect(clockMsg.worldClock.serverTime).toBe(nowMs);
  expect(clockMsg.worldClock.dayCycleSeconds).toBe(1200);
  expect(clockMsg.worldClock.offsetSec).toBe(room.worldClockOffsetSec);
});

test("RoomRegistry.setWorldTime updates all active rooms and future rooms", async () => {
  const store = await createStore({ memory: true });
  const registry = new RoomRegistry({
    store,
    config: { maxPlayers: 4, tickRate: 20, snapshotRate: 15, interestRadius: 68, checkpointIntervalMs: 60000 },
    defaultRoomOptions: { trafficCount: 0 },
  });

  const r1 = registry.createRoom("vice-key-1").room;
  const r2 = registry.createRoom("mangrove-bay-2").room;
  const nowMs = 1_700_000_000_000;

  expect(registry.setWorldTime(0.25, nowMs)).toBe(true);
  expect(r1.getWorldTime(nowMs)).toBeCloseTo(0.25, 6);
  expect(r2.getWorldTime(nowMs)).toBeCloseTo(0.25, 6);

  const r3 = registry.createRoom("rust-harbor-3").room;
  expect(r3.getWorldTime(nowMs)).toBeCloseTo(0.25, 6);

  await r1.stop();
  await r2.stop();
  await r3.stop();
});

async function connectAndJoin(wsUrl, token, regionId) {
  const ws = new WebSocket(`${wsUrl}?token=${encodeURIComponent(token)}&regionId=${encodeURIComponent(regionId)}`);
  const messages = [];
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("WS join timeout")), 5000);
    ws.addEventListener("open", () => {
      ws.send(encodeMessage({ type: C2S.JOIN, protocol: PROTOCOL_VERSION, regionId }));
    });
    ws.addEventListener("message", (ev) => {
      const msg = decodeMessage(ev.data);
      messages.push(msg);
      if (msg.type === S2C.WELCOME) {
        clearTimeout(timer);
        resolve();
      } else if (msg.type === S2C.ERROR) {
        clearTimeout(timer);
        reject(new Error(msg.message || msg.code));
      }
    });
    ws.addEventListener("error", () => {
      clearTimeout(timer);
      reject(new Error("WS error"));
    });
  });
  return { ws, messages };
}

test("WS dev_world_time updates the whole localhost dev server and is ignored in production", async () => {
  const devSrv = await createGameServer({
    host: "127.0.0.1",
    port: 0,
    databaseUrl: "",
    devMode: true,
    trustProxy: false,
    liveViceKeyStory: false,
    trafficCount: 0,
    colliders: [],
    parkedVehicles: [],
    cpuSoftCapPct: 101,
    cpuHardCapPct: 101,
    localDev: { checkout: { branch: "test" }, reload: { inject: (html) => html } },
  });

  try {
    const signupA = await fetch(`${devSrv.url}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "a@example.com", username: "PlayerA", password: "Password123!" }),
    }).then((r) => r.json());
    const signupB = await fetch(`${devSrv.url}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "b@example.com", username: "PlayerB", password: "Password123!" }),
    }).then((r) => r.json());

    const a = await connectAndJoin(devSrv.wsUrl, signupA.token, "vice-key-1");
    const b = await connectAndJoin(devSrv.wsUrl, signupB.token, "vice-key-1");
    const extraRoom = devSrv.roomRegistry.createRoom("mangrove-bay-2").room;

    const waitClock = (client) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Timed out waiting for S2C.WORLD_CLOCK")), 3000);
      const onMsg = (ev) => {
        const msg = decodeMessage(ev.data);
        if (msg.type === S2C.WORLD_CLOCK) {
          clearTimeout(timer);
          client.ws.removeEventListener("message", onMsg);
          resolve(msg);
        }
      };
      client.ws.addEventListener("message", onMsg);
    });

    const pA = waitClock(a);
    const pB = waitClock(b);
    a.ws.send(encodeMessage({ type: C2S.DEV_WORLD_TIME, worldTime: 0.5 }));

    const [clockA, clockB] = await Promise.all([pA, pB]);
    expect(clockA.worldClock.offsetSec).toBe(clockB.worldClock.offsetSec);

    const roomA = devSrv.roomRegistry.getRoom("vice-key-1");
    expect(roomA.getWorldTime(clockA.worldClock.serverTime)).toBeCloseTo(0.5, 6);
    expect(extraRoom.getWorldTime(clockA.worldClock.serverTime)).toBeCloseTo(0.5, 6);

    a.ws.close();
    b.ws.close();
  } finally {
    await devSrv.stop();
  }

  const prodSrv = await createGameServer({
    host: "127.0.0.1",
    port: 0,
    databaseUrl: "",
    devMode: false,
    liveViceKeyStory: false,
    trafficCount: 0,
    colliders: [],
    parkedVehicles: [],
    cpuSoftCapPct: 101,
    cpuHardCapPct: 101,
  });

  try {
    const signup = await fetch(`${prodSrv.url}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "prod@example.com", username: "ProdUser", password: "Password123!" }),
    }).then((r) => r.json());

    const client = await connectAndJoin(prodSrv.wsUrl, signup.token, "vice-key-1");
    const beforeOffset = prodSrv.roomRegistry.getRoom("vice-key-1").worldClockOffsetSec;
    client.ws.send(encodeMessage({ type: C2S.DEV_WORLD_TIME, worldTime: 0.5 }));
    await new Promise((r) => setTimeout(r, 150));
    expect(prodSrv.roomRegistry.getRoom("vice-key-1").worldClockOffsetSec).toBe(beforeOffset);
    expect(client.messages.some((m) => m.type === S2C.WORLD_CLOCK)).toBe(false);
    client.ws.close();
  } finally {
    await prodSrv.stop();
  }
});
