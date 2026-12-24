import { describe, expect, test } from "bun:test";
import { REGIONS, isRegionUnlocked } from "../../shared/regions.js";
import { C2S, PROTOCOL_VERSION, S2C, decodeMessage, encodeMessage } from "../../shared/protocol.js";
import { createGameServer } from "../index.js";

function waitForMessage(ws, predicate, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.removeEventListener("message", onMsg);
      reject(new Error("Timed out waiting for WebSocket message"));
    }, timeoutMs);

    function onMsg(ev) {
      const msg = decodeMessage(ev.data);
      if (msg && predicate(msg)) {
        clearTimeout(timer);
        ws.removeEventListener("message", onMsg);
        resolve(msg);
      }
    }
    ws.addEventListener("message", onMsg);
  });
}

async function openWs(url, trackedSockets) {
  const ws = new WebSocket(url);
  trackedSockets.push(ws);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out opening WS: ${url}`)), 3000);
    ws.addEventListener(
      "open",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true }
    );
    ws.addEventListener(
      "error",
      () => {
        clearTimeout(timer);
        reject(new Error(`WebSocket error opening: ${url}`));
      },
      { once: true }
    );
  });
  return ws;
}

async function closeTrackedSockets(trackedSockets) {
  for (const ws of trackedSockets) {
    try {
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    } catch {}
  }
  trackedSockets.length = 0;
}

async function signupPlayer(baseUrl, email, password = "password123") {
  const res = await fetch(`${baseUrl}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return res.json();
}

async function lobbyJoinHttp(baseUrl, token, payload) {
  const res = await fetch(`${baseUrl}/lobby/join`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return { status: res.status, body: await res.json() };
}

async function connectGameWs({ srv, token, ticket = "", roomId = "", regionId = "", trackedSockets }) {
  const params = new URLSearchParams({ token });
  if (ticket) params.set("ticket", ticket);
  if (roomId) params.set("roomId", roomId);
  if (regionId) params.set("regionId", regionId);

  const ws = await openWs(`${srv.wsUrl}?${params.toString()}`, trackedSockets);
  const replyP = waitForMessage(ws, (m) => m.type === S2C.WELCOME || m.type === S2C.ERROR);
  ws.send(encodeMessage({ type: C2S.JOIN, protocol: PROTOCOL_VERSION }));
  const reply = await replyP;
  return { ws, reply };
}

describe("10-island lobby, multi-room scaling, VPS capacity guard & tickets", () => {
  test("10-island progression & unlock-based level gating", async () => {
    expect(REGIONS.length).toBe(10);
    expect(REGIONS[0].id).toBe("vice-key-1");
    expect(REGIONS[0].minLevel).toBe(1);
    expect(REGIONS[9].id).toBe("miami-core-10");
    expect(REGIONS[9].minLevel).toBe(46);
    // Crime-leveling gates for the 5 live islands.
    expect(REGIONS.slice(0, 5).map((r) => r.minLevel)).toEqual([1, 3, 6, 10, 15]);
    expect(isRegionUnlocked("vice-key-1", 1)).toBe(true);
    expect(isRegionUnlocked("mangrove-bay-2", 1)).toBe(false);

    const srv = await createGameServer({
      port: 0,
      databaseUrl: "",
      liveViceKeyStory:false,
      trafficCount: 0,
      colliders: [],
      parkedVehicles: [],
    });

    try {
      const a1 = await signupPlayer(srv.url, "lvl1@test.dev");

      const statusRes = await fetch(`${srv.url}/lobby/status`, {
        headers: { Authorization: `Bearer ${a1.token}` },
      });
      expect(statusRes.status).toBe(200);
      const statusData = await statusRes.json();
      expect(statusData.regions.length).toBe(10);
      expect(statusData.regions.find((r) => r.id === "vice-key-1").unlocked).toBe(true);
      expect(statusData.regions.find((r) => r.id === "mangrove-bay-2").unlocked).toBe(false);

      const lockedJoin = await lobbyJoinHttp(srv.url, a1.token, { regionId: "mangrove-bay-2" });
      expect(lockedJoin.status).toBe(403);
      expect(lockedJoin.body.error).toBe("LEVEL_LOCKED");
      expect(lockedJoin.body.requiredLevel).toBe(3);

      // Upgrade player to Lv 3 and verify unlock-based revisit (both Lv 3 and Lv 1 islands allowed)
      srv.store.players.get(a1.user.id).level = 3;

      const joinIsland2 = await lobbyJoinHttp(srv.url, a1.token, { regionId: "mangrove-bay-2" });
      expect(joinIsland2.status).toBe(200);
      expect(joinIsland2.body.ok).toBe(true);
      expect(joinIsland2.body.status).toBe("admitted");
      expect(joinIsland2.body.regionId).toBe("mangrove-bay-2");
      expect(typeof joinIsland2.body.ticket).toBe("string");

      const revisitIsland1 = await lobbyJoinHttp(srv.url, a1.token, { regionId: "vice-key-1" });
      expect(revisitIsland1.status).toBe(200);
      expect(revisitIsland1.body.ok).toBe(true);
      expect(revisitIsland1.body.status).toBe("admitted");
      expect(revisitIsland1.body.regionId).toBe("vice-key-1");
      expect(typeof revisitIsland1.body.ticket).toBe("string");
    } finally {
      await srv.stop();
    }
  });

  test("Multi-room auto-spin under healthy VPS capacity", async () => {
    const srv = await createGameServer({
      port: 0,
      databaseUrl: "",
      maxPlayers: 2,
      maxRooms: 4,
      trafficCount: 0,
      colliders: [],
      parkedVehicles: [],
      systemMonitorOptions: {
        overrideMetrics: { rssMb: 200, cpuPct: 10, eventLoopLagMs: 1, maxTickMs: 1 },
      },
    });
    const trackedSockets = [];

    try {
      const a1 = await signupPlayer(srv.url, "spin1@test.dev");
      const a2 = await signupPlayer(srv.url, "spin2@test.dev");
      const a3 = await signupPlayer(srv.url, "spin3@test.dev");

      const j1 = await lobbyJoinHttp(srv.url, a1.token, { regionId: "vice-key-1" });
      expect(j1.body.status).toBe("admitted");
      expect(j1.body.roomId).toBe("vice-key-1");
      const c1 = await connectGameWs({ srv, token: a1.token, ticket: j1.body.ticket, trackedSockets });
      expect(c1.reply.type).toBe(S2C.WELCOME);

      const j2 = await lobbyJoinHttp(srv.url, a2.token, { regionId: "vice-key-1" });
      expect(j2.body.status).toBe("admitted");
      expect(j2.body.roomId).toBe("vice-key-1");
      const c2 = await connectGameWs({ srv, token: a2.token, ticket: j2.body.ticket, trackedSockets });
      expect(c2.reply.type).toBe(S2C.WELCOME);

      expect(srv.roomRegistry.rooms.size).toBe(1);

      const j3 = await lobbyJoinHttp(srv.url, a3.token, { regionId: "vice-key-1" });
      expect(j3.status).toBe(200);
      expect(j3.body.status).toBe("admitted");
      expect(j3.body.roomId).toBe("vice-key-1#2");
      expect(srv.roomRegistry.rooms.size).toBe(2);

      const c3 = await connectGameWs({ srv, token: a3.token, ticket: j3.body.ticket, trackedSockets });
      expect(c3.reply.type).toBe(S2C.WELCOME);
      expect(c3.reply.roomId).toBe("vice-key-1#2");
    } finally {
      await closeTrackedSockets(trackedSockets);
      await srv.stop();
    }
  });

  test("Live VPS capacity protection + FIFO auto-queue", async () => {
    const srv = await createGameServer({
      port: 0,
      databaseUrl: "",
      maxPlayers: 2,
      maxRooms: 4,
      trafficCount: 0,
      colliders: [],
      parkedVehicles: [],
    });
    const trackedSockets = [];

    try {
      // Above soft cap (950 MB / 78% CPU) so new rooms cannot spin, below hard cap (1150 MB / 90% CPU)
      srv.systemMonitor.setOverrideMetrics({ rssMb: 1100, cpuPct: 85, eventLoopLagMs: 1, maxTickMs: 1 });

      const a1 = await signupPlayer(srv.url, "q1@test.dev");
      const a2 = await signupPlayer(srv.url, "q2@test.dev");
      const a3 = await signupPlayer(srv.url, "q3@test.dev");
      const a4 = await signupPlayer(srv.url, "q4@test.dev");

      for (const acc of [a1, a2]) {
        const j = await lobbyJoinHttp(srv.url, acc.token, { regionId: "vice-key-1" });
        expect(j.body.status).toBe("admitted");
        const c = await connectGameWs({ srv, token: acc.token, ticket: j.body.ticket, trackedSockets });
        expect(c.reply.type).toBe(S2C.WELCOME);
      }

      const lws3 = await openWs(`${srv.lobbyWsUrl}?token=${a3.token}`, trackedSockets);
      const lws4 = await openWs(`${srv.lobbyWsUrl}?token=${a4.token}`, trackedSockets);

      const q3P = waitForMessage(lws3, (m) => m.type === "lobby_queue_update");
      lws3.send(encodeMessage({ type: "lobby_join", regionId: "vice-key-1" }));
      const q3 = await q3P;
      expect(q3.position).toBe(1);
      expect(q3.regionId).toBe("vice-key-1");

      const q4P = waitForMessage(lws4, (m) => m.type === "lobby_queue_update");
      lws4.send(encodeMessage({ type: "lobby_join", regionId: "vice-key-1" }));
      const q4 = await q4P;
      expect(q4.position).toBe(2);
      expect(q4.regionId).toBe("vice-key-1");
      expect(srv.roomRegistry.rooms.size).toBe(1);
    } finally {
      await closeTrackedSockets(trackedSockets);
      await srv.stop();
    }
  });

  test("Slot release, instant admission & reserved ticket protection", async () => {
    const srv = await createGameServer({
      port: 0,
      databaseUrl: "",
      maxPlayers: 2,
      maxRooms: 4,
      trafficCount: 0,
      colliders: [],
      parkedVehicles: [],
    });
    const trackedSockets = [];

    try {
      srv.systemMonitor.setOverrideMetrics({ rssMb: 1100, cpuPct: 85, eventLoopLagMs: 1, maxTickMs: 1 });

      const a1 = await signupPlayer(srv.url, "res1@test.dev");
      const a2 = await signupPlayer(srv.url, "res2@test.dev");
      const a3 = await signupPlayer(srv.url, "res3@test.dev");
      const a5 = await signupPlayer(srv.url, "res5@test.dev");

      const j1 = await lobbyJoinHttp(srv.url, a1.token, { regionId: "vice-key-1" });
      const c1 = await connectGameWs({ srv, token: a1.token, ticket: j1.body.ticket, trackedSockets });
      expect(c1.reply.type).toBe(S2C.WELCOME);

      const j2 = await lobbyJoinHttp(srv.url, a2.token, { regionId: "vice-key-1" });
      const c2 = await connectGameWs({ srv, token: a2.token, ticket: j2.body.ticket, trackedSockets });
      expect(c2.reply.type).toBe(S2C.WELCOME);

      // Player 3 joins queue via lobby WS
      const lws3 = await openWs(`${srv.lobbyWsUrl}?token=${a3.token}`, trackedSockets);
      const q3P = waitForMessage(lws3, (m) => m.type === "lobby_queue_update");
      lws3.send(encodeMessage({ type: "lobby_join", regionId: "vice-key-1" }));
      const q3 = await q3P;
      expect(q3.position).toBe(1);

      // Player 1 disconnects -> player 3 is instantly admitted and holds a reserved ticket
      const admittedP = waitForMessage(lws3, (m) => m.type === "lobby_admitted");
      c1.ws.close();
      const admitted = await admittedP;
      expect(admitted.roomId).toBe("vice-key-1");
      expect(typeof admitted.ticket).toBe("string");

      // Unqueued player 5 tries to steal the slot directly on /ws without a ticket
      const stealAttempt = await connectGameWs({
        srv,
        token: a5.token,
        roomId: "vice-key-1",
        trackedSockets,
      });
      expect(stealAttempt.reply.type).toBe(S2C.ERROR);
      expect(stealAttempt.reply.code).toBe("ROOM_FULL");

      // Player 3 uses their reserved ticket and joins cleanly
      const c3 = await connectGameWs({
        srv,
        token: a3.token,
        ticket: admitted.ticket,
        trackedSockets,
      });
      expect(c3.reply.type).toBe(S2C.WELCOME);
      expect(c3.reply.roomId).toBe("vice-key-1");
    } finally {
      await closeTrackedSockets(trackedSockets);
      await srv.stop();
    }
  });

  test("Ticket expiration & empty-room reaping", async () => {
    const srv = await createGameServer({
      port: 0,
      databaseUrl: "",
      liveViceKeyStory:false,
      maxPlayers: 1,
      ticketTtlMs: 80,
      emptyRoomTtlMs: 100,
      trafficCount: 0,
      colliders: [],
      parkedVehicles: [],
    });
    const trackedSockets = [];

    try {
      const a1 = await signupPlayer(srv.url, "reap1@test.dev");
      srv.store.players.get(a1.user.id).level = 6;

      const j2 = await lobbyJoinHttp(srv.url, a1.token, { regionId: "mangrove-bay-2" });
      expect(j2.status).toBe(200);
      expect(j2.body.status).toBe("admitted");
      expect(j2.body.roomId).toBe("mangrove-bay-2");
      expect(srv.roomRegistry.rooms.has("mangrove-bay-2")).toBe(true);

      // Wait for ticket TTL (80ms) to expire; background timer or manual sweep removes it
      await Bun.sleep(130);
      srv.roomRegistry.sweepExpiredTickets();
      expect(srv.roomRegistry.tickets.size).toBe(0);
      expect(srv.roomRegistry.getPlayerTicket(a1.user.id)).toBeNull();

      const expiredAttempt = await connectGameWs({
        srv,
        token: a1.token,
        ticket: j2.body.ticket,
        trackedSockets,
      });
      expect(expiredAttempt.reply.type).toBe(S2C.ERROR);
      expect(expiredAttempt.reply.code).toBe("INVALID_TICKET");

      // Mark emptySince if not already marked by timer, wait past emptyRoomTtlMs (100ms), and reap
      srv.roomRegistry.reapEmptyRooms();
      await Bun.sleep(130);
      srv.roomRegistry.reapEmptyRooms();

      expect(srv.roomRegistry.rooms.has("mangrove-bay-2")).toBe(false);
      expect(srv.roomRegistry.rooms.has("vice-key-1")).toBe(true);
    } finally {
      await closeTrackedSockets(trackedSockets);
      await srv.stop();
    }
  });
});
