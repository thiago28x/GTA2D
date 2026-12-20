import { describe, expect, test } from "bun:test";
import { createStore } from "../db/store.js";
import { GameRoom } from "../world/room.js";
import { cleanStats } from "../../shared/player-stats.js";

describe("lifetime stats", () => {
  test("bumpStats accumulates, getStats reads, cleanStats zero-fills", async () => {
    const store = createStore();
    await store.init();
    await store.loadOrCreatePlayer({ id: "s1", username: "Stats", spawn: { x: 0, z: 0, heading: 0 } });
    await store.bumpStats("s1", { copsKilled: 2, runOvers: 1 });
    await store.bumpStats("s1", { copsKilled: 3 });
    const stats = cleanStats(await store.getStats("s1"));
    expect(stats.copsKilled).toBe(5);
    expect(stats.runOvers).toBe(1);
    expect(stats.deathsByCop).toBe(0);
  });

  test("economy tx tracks cash earned/spent/biggest payout, replays don't double count", async () => {
    const store = createStore();
    await store.init();
    await store.loadOrCreatePlayer({ id: "s2", username: "Cash", spawn: { x: 0, z: 0, heading: 0 } });
    await store.applyEconomyTx({ playerId: "s2", idempotencyKey: "a", deltaMoney: 300, reason: "test" });
    await store.applyEconomyTx({ playerId: "s2", idempotencyKey: "a", deltaMoney: 300, reason: "test" });
    await store.applyEconomyTx({ playerId: "s2", idempotencyKey: "b", deltaMoney: 50, reason: "test" });
    await store.applyEconomyTx({ playerId: "s2", idempotencyKey: "c", deltaMoney: -120, reason: "test" });
    const stats = await store.getStats("s2");
    expect(stats.cashEarned).toBe(350);
    expect(stats.biggestPayout).toBe(300);
    expect(stats.cashSpent).toBe(120);
  });

  test("room hooks: crime kinds, fines, flush on checkpoint", async () => {
    const store = createStore();
    await store.init();
    const room = new GameRoom({ maxPlayers: 2, store, trafficCount: 0 });
    await room.addPlayer({ id: "s3", username: "Hook", sendFn: () => {} });
    const player = room.players.get("s3");
    room.awardCrime(player, "killPolice");
    room.awardCrime(player, "runOver");
    room.awardCrime(player, "destroyVehicle");
    room.issueFine(player, 75, "BUSTED");
    await room.checkpointAll();
    await new Promise((r) => setTimeout(r, 30));
    const stats = await store.getStats("s3");
    expect(stats.copsKilled).toBe(1);
    expect(stats.runOvers).toBe(1);
    expect(stats.vehiclesWrecked).toBe(1);
    expect(stats.finesPaid).toBe(75);
  });
});
