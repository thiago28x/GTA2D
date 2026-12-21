import { expect, test } from "bun:test";
import { createStore } from "../db/store.js";
import { GameRoom } from "../world/room.js";
import { createGameServer } from "../index.js";
import { C2S, PROTOCOL_VERSION, S2C } from "../../shared/protocol.js";

test("T dev spawn: random car with player inside, again swaps and deletes last", async () => {
  const store = await createStore({ memory: true });
  const room = new GameRoom({ store, trafficCount: 0 });
  const { player } = await room.addPlayer({ id: "dev", username: "dev" });
  player.x = 10; player.z = 20; player.heading = 1.2;

  const first = room.handleDevSpawnCar(player.id);
  expect(first.ok).toBe(true);
  expect(player.vehicleId).toBe(first.vehicle.netId);
  expect(player.mode).toBe("vehicle");
  expect(first.vehicle.x).toBe(10);
  expect(first.vehicle.z).toBe(20);
  expect(first.vehicle.spec.pools).not.toContain("emergency");

  // Swap while "driving": position/heading/speed carry over, old car deleted.
  player.speed = 9;
  const second = room.handleDevSpawnCar(player.id);
  expect(second.ok).toBe(true);
  expect(second.vehicle.netId).not.toBe(first.vehicle.netId);
  expect(second.vehicle.modelId).not.toBe(first.vehicle.modelId);
  expect(room.vehicles.get(first.vehicle.netId)).toBeFalsy();
  expect(player.vehicleId).toBe(second.vehicle.netId);
  expect(player.speed).toBe(9);
  expect(second.vehicle.x).toBe(10);

  // Third press keeps swapping, never stacks cars.
  const before = room.vehicles.vehicles.size;
  const third = room.handleDevSpawnCar(player.id);
  expect(third.ok).toBe(true);
  expect(room.vehicles.vehicles.size).toBe(before);
  expect(room.vehicles.get(second.vehicle.netId)).toBeFalsy();
});

test("WS dev_spawn_car is ignored when devMode is false (production)", async () => {
  const srv = await createGameServer({
    host: "127.0.0.1",
    port: 0,
    databaseUrl: "",
    devMode: false,
    trafficCount: 0,
    colliders: [],
    parkedVehicles: [],
    cpuSoftCapPct: 101,
    cpuHardCapPct: 101,
  });

  try {
    const signupRes = await fetch(`${srv.url}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "prod-player@example.com",
        username: "ProdPlayer",
        password: "Password123!",
      }),
    });
    expect(signupRes.status).toBe(200);
    const { token } = await signupRes.json();

    const { ws, welcome } = await new Promise((resolve, reject) => {
      const sock = new WebSocket(`${srv.wsUrl}?token=${encodeURIComponent(token)}`);
      const timer = setTimeout(() => {
        try { sock.close(); } catch {}
        reject(new Error("Timed out waiting for welcome"));
      }, 4000);
      sock.addEventListener("open", () => {
        sock.send(JSON.stringify({ type: C2S.JOIN, protocol: PROTOCOL_VERSION }));
      });
      sock.addEventListener("message", ({ data }) => {
        const msg = JSON.parse(data);
        if (msg.type === S2C.WELCOME) {
          clearTimeout(timer);
          resolve({ ws: sock, welcome: msg });
        } else if (msg.type === S2C.ERROR) {
          clearTimeout(timer);
          reject(new Error(`WS error ${msg.code}: ${msg.message}`));
        }
      });
    });

    try {
      const vehiclesBefore = srv.room.vehicles.vehicles.size;
      ws.send(JSON.stringify({ type: C2S.DEV_SPAWN_CAR }));
      await new Promise((r) => setTimeout(r, 120));
      const player = srv.room.players.get(welcome.playerId);
      expect(player.vehicleId).toBeNull();
      expect(player.mode).toBe("foot");
      expect(srv.room.vehicles.vehicles.size).toBe(vehiclesBefore);
    } finally {
      ws.close();
    }
  } finally {
    await srv.stop();
  }
});
