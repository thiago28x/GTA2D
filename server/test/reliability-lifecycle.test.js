import { expect, test } from "bun:test";
import { createGameServer } from "../index.js";
import { createStore } from "../db/store.js";
import { GameRoom } from "../world/room.js";
import { C2S, S2C, PROTOCOL_VERSION, decodeMessage, encodeMessage } from "../../shared/protocol.js";

function deferred() {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
}
async function waitUntil(predicate, ms = 2000) {
  const deadline = Date.now() + ms;
  while (!predicate()) {
    if (Date.now() >= deadline) throw Error("Timed out waiting for condition");
    await Bun.sleep(10);
  }
}
function event(ws, name) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(Error("Timed out waiting for " + name)), 5000);
    ws.addEventListener(name, value => { clearTimeout(t); resolve(value); }, { once: true });
  });
}
function welcome(ws) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("No WELCOME")), 5000);
    ws.addEventListener("message", e => {
      const m = decodeMessage(e.data);
      if (m?.type !== S2C.WELCOME) return;
      clearTimeout(timer);
      resolve(m);
    });
  });
}
async function joinSocket(server, token, roomId) {
  const ws = new WebSocket(server.wsUrl + "?" + new URLSearchParams({
    token, roomId, regionId: "vice-key-1",
  }));
  await event(ws, "open");
  return ws;
}

for (const sameRoom of [true, false]) test("superseded in-flight JOIN leaves exactly one player " + (sameRoom ? "in the same room" : "across rooms"), async () => {
  const srv = await createGameServer({ port: 0, databaseUrl: "", trafficCount: 0, colliders: [], parkedVehicles: [] });
  const release = deferred(), entered = deferred();
  let a, b;
  try {
    const response = await fetch(srv.url + "/auth/signup", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "join-race@example.test", password: "password123" }),
    });
    const { token, user } = await response.json();
    expect(response.status).toBe(200);
    const target = sameRoom ? srv.room : srv.roomRegistry.createRoom("vice-key-1").room;
    const load = srv.store.loadOrCreatePlayer.bind(srv.store);
    let calls = 0;
    srv.store.loadOrCreatePlayer = async (...args) => {
      if (++calls === 1) { entered.resolve(); await release.promise; }
      return load(...args);
    };
    a = await joinSocket(srv, token, srv.room.roomId);
    a.send(encodeMessage({ type: C2S.JOIN, protocol: PROTOCOL_VERSION }));
    await entered.promise;
    const oldClosed = event(a, "close");
    b = await joinSocket(srv, token, target.roomId);
    const welcomed = welcome(b);
    b.send(encodeMessage({ type: C2S.JOIN, protocol: PROTOCOL_VERSION }));
    await oldClosed;
    expect(calls).toBe(1); // successor is reserved but cannot load stale state
    release.resolve();
    const view = await welcomed;
    expect(view.roomId).toBe(target.roomId);
    expect(calls).toBe(2);
    expect(srv.roomRegistry.getTotalPlayers()).toBe(1);
    expect(target.players.get(user.id).netId).toBe(view.netId);
    expect(target.playersByNetId.size).toBe(1);
    expect(target.grid.size).toBe(1);
    if (!sameRoom) {
      expect(srv.room.players.size).toBe(0);
      expect(srv.room.playersByNetId.size).toBe(0);
      expect(srv.room.grid.size).toBe(0);
    }
    // stop must explicitly wait for final player cleanup, even if close
    // callbacks have not run yet.
    let saved = false;
    const save = srv.store.savePlayerCheckpoint.bind(srv.store);
    srv.store.savePlayerCheckpoint = async (...args) => {
      await Bun.sleep(20);
      await save(...args);
      saved = true;
    };
    await srv.stop();
    expect(saved).toBe(true);
    expect(target.players.size).toBe(0);
  } finally {
    release.resolve();
    try { a?.close(); b?.close(); } catch {}
    await srv.stop();
  }
}, 10000);

test("checkpoint keeps movement during a delayed batch and final disconnect save wins", async () => {
  const store = createStore();
  await store.init();
  const room = new GameRoom({ store, trafficCount: 0 });
  const { player } = await room.addPlayer({ id: "p", username: "P" });
  player.x = 1; player.z = 1; player.heading = 0; player.dirtyCheckpoint = true;
  const release = deferred();
  const batch = store.savePlayerCheckpointsBatch.bind(store);
  store.savePlayerCheckpointsBatch = async entries => {
    await release.promise;
    await batch(entries);
  };
  const checkpoint = room.checkpointAll();
  player.x = 10;
  expect(player.dirtyCheckpoint).toBe(true);
  release.resolve();
  await checkpoint;
  expect(player.dirtyCheckpoint).toBe(true);
  expect(player.lastSavedX).toBe(1);

  const release2 = deferred();
  store.savePlayerCheckpointsBatch = async entries => {
    await release2.promise;
    await batch(entries);
  };
  const oldBatch = room.checkpointAll();
  player.x = 20;
  const removed = room.removePlayer(player.id);
  expect(room.players.size).toBe(0);
  release2.resolve();
  await Promise.all([oldBatch, removed]);
  const result = await store.loadOrCreatePlayer({ id: "p", username: "P", spawn: { x: 0, z: 0, heading: 0 } });
  expect(result.x).toBe(20);
});

test("crime snapshots commit in order even with a delayed earlier write", async () => {
  const store = createStore();
  await store.init();
  const room = new GameRoom({ store, trafficCount: 0 });
  const { player } = await room.addPlayer({ id: "p", username: "P" });
  const release = deferred();
  const save = store.saveCrimeStats.bind(store);
  let calls = 0;
  store.saveCrimeStats = async (...args) => {
    if (++calls === 1) await release.promise;
    return save(...args);
  };
  player.crime.points = 10;
  const first = room.persistCrime(player);
  await waitUntil(() => calls === 1);
  player.crime.points = 20;
  const second = room.persistCrime(player);
  expect(calls).toBe(1);
  release.resolve();
  await Promise.all([first, second]);
  const saved = await store.loadOrCreatePlayer({ id: "p", username: "P", spawn:{ x:0, z:0, heading:0 } });
  expect(saved.crime.points).toBe(20);
  await room.removePlayer(player.id);
});

test("disconnect waits for mission settlement points and late level-up writes", async () => {
  const store=createStore({databaseUrl:""});
  const room=new GameRoom({store,trafficCount:0});
  const {player}=await room.addPlayer({id:"mission-leave",username:"MissionLeave"});
  const begin=deferred(),settle=deferred(),level=deferred();
  room.missions={detach:async p=>{
    begin.resolve();await settle.promise;
    p.crime.points=99;
    room.bumpStat(p,"missionsCompleted",1);
    p.levelUpPending=level.promise;
  }};
  let finished=false;
  const leave=room.removePlayer(player.id).then(()=>finished=true);
  await begin.promise;
  expect(room.players.size).toBe(0);
  expect(finished).toBe(false);
  settle.resolve();
  await Bun.sleep(10);
  expect(finished).toBe(false);
  level.resolve();
  await leave;
  const saved=await store.loadOrCreatePlayer({id:player.id,username:player.username,spawn:{x:0,z:0,heading:0}});
  expect(saved.crime.points).toBe(99);
  expect((await store.getStats(player.id)).missionsCompleted).toBe(1);
});

test("disconnect waits for final checkpoint even if another persistence branch rejects",async()=>{
  const store=createStore({databaseUrl:""});
  const room=new GameRoom({store,trafficCount:0});
  const {player}=await room.addPlayer({id:"leave-error",username:"LeaveError"});
  const blocked=deferred(),writing=deferred();
  const save=store.savePlayerCheckpoint.bind(store);
  store.savePlayerCheckpoint=async(...args)=>{
    writing.resolve();await blocked.promise;return save(...args);
  };
  room.missions={detach:async()=>{throw Error("fixture failure");}};
  let finished=false;
  const leave=room.removePlayer(player.id).catch(error=>{finished=true;return error;});
  await writing.promise;await Bun.sleep(10);
  expect(finished).toBe(false);
  blocked.resolve();
  expect(await leave).toBeInstanceOf(AggregateError);
  expect(finished).toBe(true);
});
