import { expect, test } from "bun:test";
import { C2S, PROTOCOL_VERSION, S2C } from "../../shared/protocol.js";
import { WAKE_STEPS, WAKE_UP_BROKE, WAKE_VERSION } from "../../shared/wake-up-broke.js";
import { createStore } from "../db/store.js";
import { createGameServer } from "../index.js";

const VICE = "vice-key-1";
const MANGROVE = "mangrove-bay-2";
const options = {
  port: 0, host: "127.0.0.1", devMode: false, trustProxy: false, trafficCount: 0,
  cpuSoftCapPct: 101, cpuHardCapPct: 101, enabledRegions: { [VICE]: true, [MANGROVE]: true },
};
function send(socket, body) { socket.send(JSON.stringify(body)); }
function receive(socket, predicate) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.removeEventListener("message", onMessage);
      reject(new Error("Timed out waiting for story protocol state"));
    }, 5000);
    function onMessage({ data }) {
      const event = JSON.parse(data);
      if (!predicate(event)) return;
      clearTimeout(timer);
      socket.removeEventListener("message", onMessage);
      resolve(event);
    }
    socket.addEventListener("message", onMessage);
  });
}
async function signup(server, username) {
  const response = await fetch(server.url + "/auth/signup", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: username + "@example.com", username, password: "disposable123" }),
  });
  expect(response.ok).toBe(true);
  const { user, token } = await response.json();
  const setup = await fetch(server.url + "/me/setup", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({ playerMesh: user.playerMesh }),
  });
  expect(setup.status).toBe(200);
  return { id: user.id, token };
}
function lobbyJoin(server, token, regionId) {
  return fetch(server.url + "/lobby/join", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({ regionId }),
  });
}
async function enter(server, { token }, regionId = VICE, ticket) {
  const url = new URL(server.wsUrl);
  url.searchParams.set("token", token);
  if (ticket) url.searchParams.set("ticket", ticket);
  const socket = new WebSocket(url);
  const joined = receive(socket, x => x.type === S2C.WELCOME || x.type === S2C.ERROR);
  socket.addEventListener("open", () => send(socket, { type: C2S.JOIN, protocol: PROTOCOL_VERSION, regionId }), { once: true });
  return { socket, welcome: await joined };
}
async function close(socket, server, playerId) {
  socket.close();
  for (let i = 0; i < 100 && server.room.players.has(playerId); i++) await Bun.sleep(25);
}

test("ordinary players own isolated story cars and resume an active mission after server restart", async () => {
  const store = createStore();
  let server = await createGameServer({ ...options, store, liveViceKeyStory: true });
  try {
    const alice = await signup(server, "release_alice");
    const bob = await signup(server, "release_bob");
    const first = await enter(server, alice);
    const second = await enter(server, bob);
    expect(first.welcome.missions.run).toMatchObject({ missionId: WAKE_UP_BROKE, status: "active" });
    const own = (id) => [...server.room.vehicles.vehicles.values()].find(v => v.travisOpeningCar && v.storyVehicleOwner === id);
    expect(first.welcome.vehicles.some(v => v.n === own(alice.id).netId)).toBe(true);
    expect(second.welcome.vehicles.some(v => v.n === own(alice.id).netId)).toBe(false);
    expect(server.room.handleVehicleEnter(bob.id, own(alice.id).netId).ok).toBe(false);
    const active = receive(first.socket, x => x.type === S2C.MISSION_STATE && x.run?.missionId === "get_travis_a_car");
    send(first.socket, { type: C2S.MISSION_ACTION, action: "finish_intro", missionId: WAKE_UP_BROKE });
    expect((await active).run.objective).toMatchObject({ mode: "foot", kind: "reach_zone" });
    const player = server.room.players.get(alice.id);
    const car = own(alice.id);
    const atHouse = receive(first.socket, x => x.type === S2C.MISSION_STATE && x.run?.objective?.kind === "take_car");
    Object.assign(player, { x: car.x, z: car.z + 1 });
    expect((await atHouse).run.objective).toMatchObject({ mode: "vehicle", vehicleModel: car.modelId });
    const advanced = receive(first.socket, x => x.type === S2C.MISSION_STATE && x.run?.stepIndex === 1);
    send(first.socket, { type: C2S.VEHICLE_ENTER, vehicleId: car.netId });
    await advanced;
    await close(first.socket, server, alice.id);
    await close(second.socket, server, bob.id);
    for (let i = 0; i < 100 && !(await store.getMissionProgress(alice.id)).some(r => r.missionId === "vice_key_story_checkpoint"); i++) await Bun.sleep(25);
    await server.stop();
    server = await createGameServer({ ...options, store, liveViceKeyStory: true });
    const resumed = await enter(server, alice);
    expect(resumed.welcome.missions.run).toMatchObject({ missionId: "get_travis_a_car", stepIndex: 1, status: "active" });
    expect(resumed.welcome.money).toBe(first.welcome.money);
    expect(resumed.welcome.vehicles.some(v => v.n === own(alice.id).netId)).toBe(true);
    await close(resumed.socket, server, alice.id);
  } finally {
    await server.stop();
  }
}, 18000);

test("story gate requires both receipts, without revoking legacy access or granting levels", async () => {
  const store = createStore();
  let server = await createGameServer({ ...options, store, liveViceKeyStory: false });
  try {
    const legacy = await signup(server, "release_legacy");
    await store.saveCrimeStats(legacy.id, { points: 10000, level: 10, counters: {} });
    await server.stop();
    server = await createGameServer({ ...options, store, liveViceKeyStory: true });
    const current = await signup(server, "release_current");
    expect((await lobbyJoin(server, legacy.token, MANGROVE)).status).toBe(200);
    expect((await lobbyJoin(server, current.token, MANGROVE)).status).toBe(403);
    const denied = await enter(server, current, MANGROVE);
    expect(denied.welcome).toMatchObject({ type: S2C.ERROR, code: "LEVEL_LOCKED" });
    await store.saveMissionProgress(current.id, "pay_redban", "succeeded", { debtCash: 2500, homeId: "vk-lot-15" });
    expect((await lobbyJoin(server, current.token, MANGROVE)).status).toBe(403);
    await store.saveMissionProgress(current.id, "leave_vice_key", "succeeded", {});
    const status = await (await fetch(server.url + "/lobby/status", {
      headers: { Authorization: "Bearer " + current.token },
    })).json();
    expect(status.regions.find(({ id }) => id === MANGROVE)).toMatchObject({ unlocked: true, storyGate: true });
    const admitted = await (await lobbyJoin(server, current.token, MANGROVE)).json();
    const joined = await enter(server, current, MANGROVE, admitted.ticket);
    expect(joined.welcome).toMatchObject({ type: S2C.WELCOME, regionId: MANGROVE, level: 1 });
    joined.socket.close();
  } finally {
    await server.stop();
  }
}, 15000);

test("two normal accounts can reserve and board separate Marta cabs while ambient traffic runs", async () => {
  const store = createStore();
  const server = await createGameServer({ ...options, trafficCount: 1, store, databaseUrl: "", liveViceKeyStory: true });
  const sessions = [];
  try {
    expect([...server.room.vehicles.vehicles.values()].some(v => v.trafficData)).toBe(true);
    const players = await Promise.all(["marta_alice", "marta_bob"].map(async username => {
      const profile = await signup(server, username);
      await store.saveMissionProgress(profile.id, WAKE_UP_BROKE, "succeeded", { version: WAKE_VERSION, stepIndex: WAKE_STEPS.length });
      await store.saveMissionProgress(profile.id, "get_travis_a_car", "succeeded", { version: 1, cash: 0 });
      await store.saveMissionProgress(profile.id, "dockside_drop", "succeeded", { version: 1, cash: 750 });
      const session = await enter(server, profile);
      sessions.push(session.socket);
      expect(session.welcome.missions.offer?.missionId).toBe("martas_check_in");
      return { ...session, id: profile.id, player: server.room.players.get(profile.id) };
    }));
    await Promise.all(players.map(async ({ socket, welcome }) => {
      const active = receive(socket, x => x.type === S2C.MISSION_STATE && x.run?.missionId === "martas_check_in" && x.run?.status === "active");
      send(socket, { type: C2S.MISSION_ACTION, action: "accept_offer", missionId: welcome.missions.offer.id });
      return active;
    }));
    const reserved = ({ id }) => [...server.room.vehicles.vehicles.values()].find(car => car.depotCabOwner === id);
    for (let i = 0; i < 100 && !players.every(reserved); i++) await Bun.sleep(25);
    const [alice, bob] = players;
    const [aCab, bCab] = players.map(reserved);
    expect(aCab?.modelId).toBe("yellowTaxiCab");
    expect(bCab?.modelId).toBe("yellowTaxiCab");
    expect(aCab.netId).not.toBe(bCab.netId);
    expect(Math.hypot(aCab.x - bCab.x, aCab.z - bCab.z)).toBeGreaterThanOrEqual(2.45);
    Object.assign(bob.player, { x: aCab.x, z: aCab.z + 1 });
    expect(server.room.handleVehicleEnter(bob.id, aCab.netId)).toMatchObject({ ok: false, code: "VEHICLE_OCCUPIED" });
    await Promise.all([[alice, aCab], [bob, bCab]].map(async ([{ player, socket }, car]) => {
      Object.assign(player, { x: car.x, z: car.z + 1 });
      const pickedUp = receive(socket, x => x.type === S2C.MISSION_STATE && x.run?.stepIndex === 1);
      send(socket, { type: C2S.VEHICLE_ENTER, vehicleId: car.netId });
      const goal = await pickedUp;
      expect(goal.run.objective).toMatchObject({ role: "pickup", passenger: { npcId: "marta" } });
    }));
  } finally {
    for (const socket of sessions) socket.close();
    await server.stop();
  }
}, 20000);

test("existing players with legacy or partial progress never deadlock on Wake Up Broke and see one merged Mission 1", async () => {
  const store = createStore();
  const server = await createGameServer({ ...options, store, liveViceKeyStory: true });
  const sessions = [];
  try {
    // Case 1: veteran player with an older completed mission and no v3 wake_up_broke row (e.g. tuffy).
    const veteran = await signup(server, "legacy_veteran");
    await store.saveMissionProgress(veteran.id, WAKE_UP_BROKE, "succeeded", { version: 1, stepIndex: 1 });
    await store.saveMissionProgress(veteran.id, "dockside_drop", "succeeded", { version: 1, cash: 750 });
    const vetSession = await enter(server, veteran);
    sessions.push(vetSession.socket);
    expect(vetSession.welcome.missions.wakeUpBroke).toMatchObject({ completed: true });
    expect(vetSession.welcome.missions.catalog.some(m => m.id === WAKE_UP_BROKE)).toBe(false);
    const vetMission1 = vetSession.welcome.missions.catalog.find(m => m.id === "get_travis_a_car");
    expect(vetMission1).toMatchObject({ id: "get_travis_a_car", title: "Wake Up Broke", completed: false });
    expect(vetMission1.story).toBeUndefined();
    expect(vetSession.welcome.missions.run).toMatchObject({ missionId: "get_travis_a_car", status: "active", stepIndex: 0 });

    // Case 2: existing player who completed get_travis_a_car on an older wake version advances straight to Dockside Drop.
    const completedFirst = await signup(server, "legacy_after_m1");
    await store.saveMissionProgress(completedFirst.id, WAKE_UP_BROKE, "succeeded", { version: 1, stepIndex: 1 });
    await store.saveMissionProgress(completedFirst.id, "get_travis_a_car", "succeeded", {
      version: 2, cash: 0, respraySms: { id: "travis-respray-paid", sender: "Travis", text: "this guy owes me a favor, paint job is already paid" },
    });
    const afterSession = await enter(server, completedFirst);
    sessions.push(afterSession.socket);
    expect(afterSession.welcome.missions.wakeUpBroke).toMatchObject({ completed: true });
    expect(afterSession.welcome.missions.respraySms).toMatchObject({ id: "travis-respray-paid", historical: true });
    expect(afterSession.welcome.missions.catalog.some(m => m.id === WAKE_UP_BROKE)).toBe(false);
    expect(afterSession.welcome.missions.catalog.find(m => m.id === "get_travis_a_car")).toMatchObject({
      id: "get_travis_a_car", title: "Wake Up Broke", completed: true,
    });
    expect(afterSession.welcome.missions.offer?.missionId).toBe("dockside_drop");

    // Case 3: brand-new player sees the intro, then transitions seamlessly into merged Mission 1 without a duplicate cutscene card.
    const newcomer = await signup(server, "fresh_newcomer");
    const newSession = await enter(server, newcomer);
    sessions.push(newSession.socket);
    expect(newSession.welcome.missions.wakeUpBroke).toMatchObject({ completed: false });
    expect(newSession.welcome.missions.run).toMatchObject({ missionId: WAKE_UP_BROKE, status: "active" });
    const started = receive(newSession.socket, x => x.type === S2C.MISSION_STATE && x.run?.missionId === "get_travis_a_car");
    send(newSession.socket, { type: C2S.MISSION_ACTION, action: "finish_intro", missionId: WAKE_UP_BROKE });
    const afterIntro = await started;
    expect(afterIntro.wakeUpBroke).toMatchObject({ completed: true });
    expect(afterIntro.catalog.some(m => m.id === WAKE_UP_BROKE)).toBe(false);
    expect(afterIntro.catalog.find(m => m.id === "get_travis_a_car")).toMatchObject({
      id: "get_travis_a_car", title: "Wake Up Broke", completed: false,
    });
  } finally {
    for (const socket of sessions) socket.close();
    await server.stop();
  }
}, 20000);
