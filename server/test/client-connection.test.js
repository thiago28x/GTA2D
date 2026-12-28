import { expect, test } from "bun:test";
import { NetClient, NET_STATE } from "../../game3d/net.js";
import { resolveDefaultWsUrl, withSocketSession } from "../../game3d/socket-endpoint.js";
import { C2S, PROTOCOL_VERSION, S2C, decodeMessage, encodeMessage } from "../../shared/protocol.js";

class TestSocket {
  constructor(url) {
    this.url = new URL(url);
    this.events = new Map();
    this.readyState = 0;
    this.commands = [];
    this.closes = 0;
  }
  addEventListener(name, fn) { this.events.set(name, fn); }
  emit(name, data) { this.events.get(name)?.(data); }
  open() { this.readyState = 1; this.emit("open"); }
  receive(message) { this.emit("message", { data: encodeMessage(message) }); }
  send(body) { if (this.throwSend) throw Error("closing"); this.commands.push(decodeMessage(body)); }
  close() { this.closes++; this.readyState = 3; this.emit("close"); }
}

function virtualClock() {
  const tasks = new Map();
  let seq = 0, time = 0;
  function add(fn, ms, repeat = false) {
    const id = seq++;
    tasks.set(id, { fn, when: time + ms, every: repeat ? ms : 0 });
    return id;
  }
  return {
    now: () => time,
    renderTime: () => time,
    setTimeout: add,
    setInterval: (fn, ms) => add(fn, ms, true),
    clearTimeout: id => tasks.delete(id),
    clearInterval: id => tasks.delete(id),
    pending: () => tasks.size,
    advance(ms) {
      const end = time + ms;
      while (true) {
        const next = [...tasks.entries()].sort((a, b) => a[1].when - b[1].when)[0];
        if (!next || next[1].when > end) break;
        const [id, task] = next;
        time = task.when;
        tasks.delete(id);
        if (task.every) tasks.set(id, { ...task, when: time + task.every });
        task.fn();
      }
      time = end;
    },
  };
}

function fixture(options = {}) {
  const clock = virtualClock(), sockets = [], statuses = [], welcomed = [], lobby = [], authClosed = [];
  const client = new NetClient({
    wsUrl: "wss://game.example.invalid/ws?regionId=vice-key-1",
    token: "synthetic-session", localDev: true, clock,
    openTimeoutMs: 30, welcomeTimeoutMs: 50,
    createSocket(url) { const socket = new TestSocket(url); sockets.push(socket); return socket; },
    onStatusChange: status => statuses.push(status),
    onWelcome: message => welcomed.push(message),
    onLobbyRedirect: (code, message) => lobby.push({ code, message }),
    onAuthClosed: code => authClosed.push(code),
    ...options,
  });
  return { client, clock, sockets, statuses, welcomed, lobby, authClosed };
}

test("public game endpoint follows config; only loopback may select a loopback fixture", () => {
  const configured = resolveDefaultWsUrl({
    location: new URL("https://game.example.invalid/game.html?regionId=vice-key-1&ws=wss%3A%2F%2Funused.example.invalid%2Fws"),
    __GAME_CONFIG__: { apiUrl: "https://api.example.invalid" },
  });
  expect(configured).toBe("wss://api.example.invalid/ws?regionId=vice-key-1");
  const local = resolveDefaultWsUrl({
    location: new URL("http://localhost:5173/game.html?regionId=vice-key-1&ws=ws%3A%2F%2F127.0.0.1%3A5187%2Fws"),
  });
  expect(local).toBe("ws://127.0.0.1:5187/ws?regionId=vice-key-1");
  const rejected = resolveDefaultWsUrl({
    location: new URL("http://localhost:5173/game.html?ws=wss%3A%2F%2Funused.example.invalid%2Fws"),
  });
  expect(rejected).toBe("ws://localhost:3001/ws");
  const oneToken = new URL(withSocketSession("wss://game.example.invalid/ws?token=old&token=old", "only"));
  expect(oneToken.searchParams.getAll("token")).toEqual(["only"]);
});

test("stalled open is bounded, stale socket events are ignored and a retry can actually join", () => {
  const { client, clock, sockets, statuses, welcomed } = fixture();
  client.connect();
  expect(client.state).toBe(NET_STATE.CONNECTING);
  clock.advance(30);
  expect(client.state).toBe(NET_STATE.RECONNECT_WAIT);
  expect(statuses.at(-1).detail).toBe("Connection timed out");
  const first = sockets[0];
  expect(first.closes).toBe(1);
  first.open();
  first.receive({ type: S2C.WELCOME, playerId: "stale" });
  expect(first.commands).toHaveLength(0);
  clock.advance(250);
  const second = sockets[1];
  expect(client.ws).toBe(second);
  second.open();
  expect(second.commands).toEqual([{ type: C2S.JOIN, protocol: PROTOCOL_VERSION, nearbyVehicleWelcome: true }]);
  second.receive({ type: S2C.WELCOME, playerId: "accepted", regionId: "vice-key-1" });
  expect(client.isOnline).toBe(true);
  expect(welcomed.map(w => w.playerId)).toEqual(["accepted"]);
  clock.advance(60);
  expect(second.closes).toBe(0);
  client.disconnect();
  expect(clock.pending()).toBe(0);
});

test("an initial one-use ticket that might be spent returns to lobby instead of silently changing rooms", () => {
  const { client, clock, sockets, lobby, welcomed } = fixture({
    wsUrl: "wss://game.example.invalid/ws?regionId=vice-key-1&roomId=friend-room&ticket=one-use",
  });
  client.connect();
  sockets[0].open();
  clock.advance(50);
  expect(client.state).toBe(NET_STATE.AUTH_TERMINATED);
  expect(lobby.map(result => result.code)).toEqual(["JOIN_INTERRUPTED"]);
  sockets[0].receive({ type: S2C.WELCOME, playerId: "stale" });
  clock.advance(1000);
  expect(sockets).toHaveLength(1);
  expect(welcomed).toHaveLength(0);
  expect(clock.pending()).toBe(0);
});

test("server-silent welcomes back off until admission and confirmed rejoin preserves the island but drops stale state", () => {
  const { client, clock, sockets, welcomed } = fixture({
    wsUrl: "wss://game.example.invalid/ws?regionId=vice-key-1&roomId=prior&spawnX=123",
  });
  client.connect();
  sockets[0].open();
  clock.advance(50);
  expect(client.state).toBe(NET_STATE.RECONNECT_WAIT);
  clock.advance(250);
  sockets[1].open();
  clock.advance(50 + 250);
  expect(sockets).toHaveLength(2); // Opening without WELCOME did not reset the backoff.
  clock.advance(100);
  sockets[2].open();
  sockets[2].receive({ type: S2C.WELCOME, playerId: "ok", regionId: "vice-key-1" });
  client.beginVisit("prior-visit");
  client.indoorSteps.push([0.1, 0, 1]);
  client.pendingInputs.push({ seq: 7 });
  sockets[2].close();
  expect(client.pendingInputs).toHaveLength(0);
  expect(client.indoorSteps).toHaveLength(0);
  expect(client.visitId).toBeNull();
  clock.advance(250);
  expect(sockets[3].url.searchParams.get("regionId")).toBe("vice-key-1");
  expect(sockets[3].url.searchParams.has("roomId")).toBe(false);
  expect(sockets[3].url.searchParams.has("spawnX")).toBe(false);
  expect(welcomed).toHaveLength(1);
  client.disconnect();
  expect(clock.pending()).toBe(0);
});

test("vehicle decisions follow socket order across stalls, legacy rooms and reconnection", () => {
  const accepted = [];
  const {client, clock, sockets} = fixture({
    onSnapshot: msg => accepted.push(client.acceptMovement(msg.self)),
  });
  client.connect();
  const first = sockets[0];
  first.open();
  first.receive({type:S2C.WELCOME, playerId:"local"});
  client.sendVehicleEnter(8);
  clock.advance(2500);
  first.receive({type:S2C.SNAPSHOT, self:{mode:"foot",lastSeq:0}});
  expect(client.takeFootPose()).toBeNull();
  client.sendInput({}, .05);
  first.receive({type:S2C.SNAPSHOT, self:{mode:"vehicle",vehicleId:8,lastSeq:1}});
  client.sendVehicleExit();
  client.sendInput({}, .05);
  // A server rate limit can drop the request but accept a later command.
  first.receive({type:S2C.SNAPSHOT, self:{mode:"vehicle",vehicleId:8,lastSeq:2,vehicleActionId:1}});
  client.sendVehicleExit();
  first.close();
  clock.advance(250);
  const second = sockets[1];
  second.open();
  second.receive({type:S2C.WELCOME, playerId:"local"});
  second.receive({type:S2C.SNAPSHOT, self:{mode:"foot",lastSeq:0,vehicleActionId:0}});
  expect(accepted).toEqual([false,true,true,true]);
  expect(client.takeFootPose()?.mode).toBe("foot");
  client.disconnect();
});

test("JOIN send error and auth termination both settle without double retry", () => {
  const { client, clock, sockets, authClosed } = fixture();
  client.connect();
  sockets[0].throwSend = true;
  sockets[0].open();
  expect(client.state).toBe(NET_STATE.RECONNECT_WAIT);
  expect(sockets[0].closes).toBe(1);
  clock.advance(250);
  sockets[1].emit("close", { code: 4002, reason: "taken_over" });
  expect(authClosed).toEqual([4002]);
  expect(client.state).toBe(NET_STATE.AUTH_TERMINATED);
  clock.advance(1000);
  expect(sockets).toHaveLength(2);
  expect(clock.pending()).toBe(0);
});

test("heartbeat recovers a silent established socket but does not punish hidden tabs", () => {
  let visible = true;
  const { client, clock, sockets } = fixture({ silenceTimeoutMs: 8000, isVisible: () => visible });
  client.connect();
  sockets[0].open();
  sockets[0].receive({ type: S2C.WELCOME, playerId: "ok", regionId: "vice-key-1" });
  clock.advance(4000);
  expect(sockets[0].commands.at(-1).type).toBe(C2S.PING);
  sockets[0].receive({ type: S2C.PONG, t: 4000 });
  clock.advance(4000);
  visible = false;
  clock.advance(12000);
  expect(client.isOnline).toBe(true);
  visible = true;
  clock.advance(4000);
  expect(client.isOnline).toBe(true);
  clock.advance(4000);
  expect(client.state).toBe(NET_STATE.RECONNECT_WAIT);
  expect(sockets[0].closes).toBe(1);
  client.disconnect();
  expect(clock.pending()).toBe(0);
});

test("first drawn frame has a visible boot deadline and no background timer leak", async () => {
  const { waitForFirstFrame } = await import("../../game3d/loading.js");
  const clock = virtualClock();
  const doc = new EventTarget();
  doc.hidden = true;
  const never = new Promise(() => {});
  const options = { doc, timeoutMs: 30, schedule: clock.setTimeout, cancel: clock.clearTimeout };
  const result = waitForFirstFrame(never, options);
  clock.advance(120);
  expect(clock.pending()).toBe(0);
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  expect(clock.pending()).toBe(1);
  clock.advance(30);
  await expect(result).rejects.toThrow("first game frame");
  expect(clock.pending()).toBe(0);
  await expect(waitForFirstFrame(Promise.resolve("rendered"), options)).resolves.toBe("rendered");
  expect(clock.pending()).toBe(0);
});

test("the real realtime client welcomes and rejoins a disposable loopback room", async () => {
  const { createGameServer } = await import("../index.js");
  const server = await createGameServer({
    host: "127.0.0.1", port: 0, databaseUrl: "", trafficCount: 0,
    liveViceKeyStory: false, serveStatic: false, devMode: true,
  });
  let client, timeout;
  try {
    const response = await fetch(server.url + "/auth/signup", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "client-join@example.invalid", password: "fixture-password-123" }),
    });
    const profile = await response.json();
    expect(typeof profile.token).toBe("string");
    const welcomes = await new Promise((resolve, reject) => {
      timeout = setTimeout(() => reject(new Error("loopback welcome timed out")), 4500);
      const received = [];
      client = new NetClient({
        wsUrl: server.wsUrl, token: profile.token, localDev: true,
        onWelcome: message => {
          received.push(message);
          if (received.length === 1) client.ws.close();
          else resolve(received);
        },
        onLobbyRedirect: code => reject(new Error(code)),
        onAuthClosed: code => reject(new Error(String(code))),
      });
      client.connect();
    });
    expect(welcomes).toHaveLength(2);
    expect(welcomes[1].playerId).toBe(welcomes[0].playerId);
    expect(welcomes[1].regionId).toBe("vice-key-1");
    expect(client.isOnline).toBe(true);
  } finally {
    clearTimeout(timeout);
    client?.disconnect();
    await server.stop();
  }
});

test("an unavailable, disabled or unknown map leaves for the lobby without looping", () => {
  for (const code of ["MAP_UNAVAILABLE", "REGION_DISABLED", "UNKNOWN_REGION"]) {
    const { client, clock, sockets, lobby } = fixture();
    client.connect();
    sockets[0].open();
    sockets[0].receive({ type: S2C.ERROR, code, message: "No map" });
    expect(client.state).toBe(NET_STATE.AUTH_TERMINATED);
    expect(lobby.map(result => result.code)).toEqual([code]);
    expect(clock.pending()).toBe(0);
  }
});
