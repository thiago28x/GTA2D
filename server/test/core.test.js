import { describe, expect, test } from "bun:test";
import { SpatialGrid } from "../../shared/spatial-grid.js";
import { isOnLandOrBridge } from "../../shared/island-math.js";
import { stepVehicle } from "../../shared/vehicle-physics.js";
import { C2S, S2C, decodeMessage, encodeMessage } from "../../shared/protocol.js";
import { createStore } from "../db/store.js";
import { GameRoom } from "../world/room.js";
import { createGameServer } from "../index.js";

function waitForMessage(ws, predicate, timeoutMs = 2000) {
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

describe("Shared simulation & spatial grid", () => {
  test("SpatialGrid upserts, moves across cells, removes, and filters by radius", () => {
    const grid = new SpatialGrid(48);
    grid.upsert("a", 0, 0);
    grid.upsert("b", 30, 40); // distance = 50
    grid.upsert("c", 120, 0); // distance = 120

    expect(grid.size).toBe(3);
    expect(grid.queryRadius(0, 0, 60).sort()).toEqual(["a", "b"]);
    expect(grid.queryRadius(0, 0, 49)).toEqual(["a"]);

    // Move 'c' close and remove 'b'
    grid.upsert("c", 5, 5);
    grid.remove("b");
    expect(grid.size).toBe(2);
    expect(grid.queryRadius(0, 0, 20).sort()).toEqual(["a", "c"]);
  });

  test("stepVehicle moves forward and allows driving directly into water", () => {
    const car = { x: -6, z: 2.2, heading: Math.PI * 0.5, speed: 0 };
    for (let i = 0; i < 10; i++) {
      stepVehicle(car, { up: true, down: false, left: false, right: false, brake: false }, 0.05, []);
    }
    expect(car.x).toBeGreaterThan(-6);
    expect(car.speed).toBeGreaterThan(0);

    // Driving off shoreline into open ocean should NOT bounce back onto land
    expect(isOnLandOrBridge(0, -100, 1.5)).toBe(false);
    const oceanCar = { x: 0, z: -48, heading: Math.PI, speed: 20 };
    let res;
    for (let i = 0; i < 14; i++) {
      res = stepVehicle(oceanCar, { up: true }, 0.05, []);
    }
    expect(oceanCar.z).toBeLessThan(-60);
    expect(res.inWater).toBe(true);
  });
});

describe("Store transactions & idempotency", () => {
  test("MemoryStore supports atomic economy tx, replay idempotency, and rollbacks", async () => {
    const store = createStore();
    await store.init();

    await store.loadOrCreatePlayer({
      id: "p1",
      username: "Alice",
      spawn: { x: 0, z: 0, heading: 0 },
      vehicleModel: "redHatchback",
    });

    const buy = await store.applyEconomyTx({
      playerId: "p1",
      idempotencyKey: "buy-repair-1",
      deltaMoney: -150,
      itemId: "repair_kit",
      deltaQty: 1,
      reason: "shop_purchase",
    });
    expect(buy).toEqual({ ok: true, idempotentReplay: false, money: 350, itemQuantity: 1 });

    // Replay same key must not double charge or double grant
    const replay = await store.applyEconomyTx({
      playerId: "p1",
      idempotencyKey: "buy-repair-1",
      deltaMoney: -150,
      itemId: "repair_kit",
      deltaQty: 1,
      reason: "shop_purchase",
    });
    expect(replay).toEqual({ ok: true, idempotentReplay: true, money: 350, itemQuantity: 1 });

    // Insufficient funds must leave money and inventory untouched
    const failMoney = await store.applyEconomyTx({
      playerId: "p1",
      idempotencyKey: "buy-expensive",
      deltaMoney: -999,
      itemId: "repair_kit",
      deltaQty: 1,
    });
    expect(failMoney.ok).toBe(false);
    expect(failMoney.error).toBe("INSUFFICIENT_FUNDS");
    expect((await store.getInventory("p1"))[0].quantity).toBe(1);

    // Insufficient items rollback
    const failItem = await store.applyEconomyTx({
      playerId: "p1",
      idempotencyKey: "use-too-many",
      deltaMoney: 50,
      itemId: "repair_kit",
      deltaQty: -5,
    });
    expect(failItem.ok).toBe(false);
    expect(failItem.error).toBe("INSUFFICIENT_ITEMS");

    // Checkpoint persistence
    await store.savePlayerCheckpoint("p1", { x: 42, z: -12, heading: 1.2, vehicleModel: "yellowTaxiCab" });
    const reloaded = await store.loadOrCreatePlayer({
      id: "p1",
      username: "Alice",
      spawn: { x: 0, z: 0, heading: 0 },
      vehicleModel: "redHatchback",
    });
    expect(reloaded.x).toBe(42);
    expect(reloaded.z).toBe(-12);
    expect(reloaded.money).toBe(350);
  });
});

describe("GameRoom & live WebSocket server", () => {
  test("GameRoom enforces player cap, interest radius filtering, and disconnect checkpointing", async () => {
    const store = createStore();
    await store.init();
    const room = new GameRoom({ maxPlayers: 2, interestRadius: 60, store });

    const r1 = await room.addPlayer({ id: "p1", username: "One" });
    const r2 = await room.addPlayer({ id: "p2", username: "Two" });
    const r3 = await room.addPlayer({ id: "p3", username: "Three" });

    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(r3.ok).toBe(false);
    expect(r3.code).toBe("ROOM_FULL");

    // Move p2 200m away (outside 60m interest radius)
    r2.player.x = r1.player.x + 200;
    r2.player.z = r1.player.z;
    room.grid.upsert("p2", r2.player.x, r2.player.z);

    const snapFar = room.buildSnapshotFor("p1");
    expect(snapFar.snapshot.players).toEqual([]);

    // Move p2 nearby
    r2.player.x = r1.player.x + 15;
    r2.player.z = r1.player.z;
    room.grid.upsert("p2", r2.player.x, r2.player.z);

    const snapNear = room.buildSnapshotFor("p1");
    expect(snapNear.snapshot.players.length).toBe(1);
    expect(snapNear.snapshot.players[0].id).toBe("p2");
    expect(snapNear.newPlayerMetas.length).toBe(1);
    expect(snapNear.newPlayerMetas[0].username).toBe("Two");

    // Second snapshot does NOT resend static metadata for already-known peer
    const snapNear2 = room.buildSnapshotFor("p1");
    expect(snapNear2.newPlayerMetas.length).toBe(0);

    // Disconnect checkpoints position
    await room.removePlayer("p2");
    const reloaded = await store.loadOrCreatePlayer({
      id: "p2",
      username: "Two",
      spawn: { x: 0, z: 0, heading: 0 },
      vehicleModel: "redHatchback",
    });
    expect(reloaded.x).toBeCloseTo(r1.player.x + 15, 2);
  });

  test("End-to-end WebSocket join, on-foot movement, shared vehicle enter/drive/exit, and epoch clock", async () => {
    const parkedVehicles = [
      { modelId: "ambulance", colorHex: null, x: -4.5, z: 5.0, heading: Math.PI * 0.5 },
    ];
    const store = createStore();
    const srv = await createGameServer({
      port: 0,
      databaseUrl: "",
      store,
      maxPlayers: 30,
      tickRate: 40,
      snapshotRate: 30,
      // This is a generic, single-vehicle network fixture, not Story Mode.
      liveViceKeyStory: false,
      colliders: [],
      parkedVehicles,
      trafficCount: 0,
    });
    let ws1;
    let ws2;

    try {
      const healthRes = await fetch(`${srv.url}/health`);
      const health = await healthRes.json();
      expect(health.ok).toBe(true);
      expect(health.maxPlayers).toBe(30);
      expect(health.vehicles.parked).toBe(1);

      const signup = async (email) =>
        (await (await fetch(`${srv.url}/auth/signup`, { method: "POST", body: JSON.stringify({ email, password: "password123" }) })).json());
      const a1 = await signup("p1@test.dev");
      const a2 = await signup("p2@test.dev");
      // New accounts now get random roadside spawns. Keep this isolated
      // shared-car fixture near both clients so interest filtering is real.
      for (const [profile, x] of [[a1, -7], [a2, -8.5]]) {
        const spawn = { x, z: 7.5, heading: Math.PI * 0.5 };
        await store.loadOrCreatePlayer({ id: profile.user.id, username: profile.user.username, spawn });
        await store.savePlayerCheckpoint(profile.user.id, spawn);
      }
      ws1 = new WebSocket(`${srv.wsUrl}?token=${a1.token}`);
      ws2 = new WebSocket(`${srv.wsUrl}?token=${a2.token}`);

      await Promise.all([
        new Promise((res) => ws1.addEventListener("open", res, { once: true })),
        new Promise((res) => ws2.addEventListener("open", res, { once: true })),
      ]);

      const p1WelcomeP = waitForMessage(ws1, (m) => m.type === S2C.WELCOME);
      const p2WelcomeP = waitForMessage(ws2, (m) => m.type === S2C.WELCOME);
      const p2MetaP = waitForMessage(ws2, (m) => m.type === S2C.PLAYER_META && m.players.some((p) => p.id === a1.user.id));
      // If an earlier assertion fails, don't attribute this outstanding
      // timer's rejection to the next test. The original promise is awaited below.
      void p2MetaP.catch(() => {});

      ws1.send(encodeMessage({ type: C2S.JOIN, protocol: 2, playerId: "spoofed" }));
      ws2.send(encodeMessage({ type: C2S.JOIN, protocol: 2, playerId: "spoofed" }));

      const [w1, w2] = await Promise.all([p1WelcomeP, p2WelcomeP]);
      expect(w1.playerId).toBe(a1.user.id);
      expect(w2.playerId).toBe(a2.user.id);
      expect(w1.self.mode).toBe("foot");
      expect(w1.worldClock.dayCycleSeconds).toBe(1200);
      expect(w1.vehicles.length).toBe(1);
      expect(w1.vehicles[0].model).toBe("ambulance");
      expect(w2.vehicles[0].model).toBe("ambulance");

      // Client 2 receives static PLAYER_META for Client 1 once
      const meta2 = await p2MetaP;
      const peerMeta = meta2.players.find((p) => p.id === a1.user.id);
      expect(peerMeta.username).toBe(a1.user.username);
      expect(peerMeta.playerMesh).toBe(a1.user.playerMesh);

      // Walk on foot from ws1 (azimuth = -PI/2 -> forward is +X)
      const initialX = w1.self.x;
      for (let seq = 1; seq <= 6; seq++) {
        ws1.send(encodeMessage({ type: C2S.INPUT, seq, dt: 0.05, up: true, azimuth: -Math.PI * 0.5 }));
      }
      const snapWalk = await waitForMessage(
        ws2,
        (m) => m.type === S2C.SNAPSHOT && m.players.some((p) => p.id === a1.user.id && p.x > initialX + 0.1 && p.m === "foot")
      );
      expect(snapWalk.playerCount).toBe(2);

      // Enter the shared ambulance from ws1 and drive it!
      const ambNetId = w1.vehicles[0].n;
      ws1.send(encodeMessage({ type: C2S.VEHICLE_ENTER, vehicleId: ambNetId, actionId: 1 }));
      for (let seq = 7; seq <= 14; seq++) {
        ws1.send(encodeMessage({ type: C2S.INPUT, seq, dt: 0.05, up: true }));
      }

      const snapDrive = await waitForMessage(
        ws2,
        (m) =>
          m.type === S2C.SNAPSHOT &&
          m.players.some((p) => p.id === a1.user.id && p.m === "vehicle" && p.v === ambNetId) &&
          m.vehicles.some((v) => v.n === ambNetId && v.st === "driven" && v.x > -4.0)
      );
      expect(snapDrive.vehicles.find((v) => v.n === ambNetId).d).toBe(w1.netId);
      const seated = await waitForMessage(ws1, m => m.type === S2C.SNAPSHOT && m.self.vehicleActionId === 1);
      expect(seated.self.vehicleId).toBe(ambNetId);

      // Exit vehicle and confirm player returns on foot
      ws1.send(encodeMessage({ type: C2S.VEHICLE_EXIT, actionId: 2 }));
      const snapExit = await waitForMessage(
        ws2,
        (m) => m.type === S2C.SNAPSHOT && m.players.some((p) => p.id === a1.user.id && p.m === "foot" && p.v === 0)
      );
      expect(snapExit.players.find((p) => p.id === a1.user.id).m).toBe("foot");
      const outside = await waitForMessage(ws1, m => m.type === S2C.SNAPSHOT && m.self.vehicleActionId === 2);
      expect(outside.self.mode).toBe("foot");

      const pongP = waitForMessage(ws1, (m) => m.type === S2C.PONG);
      ws1.send(encodeMessage({ type: C2S.PING, t: 12345 }));
      const pong = await pongP;
      expect(pong.t).toBe(12345);
    } finally {
      ws1?.close();
      ws2?.close();
      await srv.stop();
    }
  });
});
