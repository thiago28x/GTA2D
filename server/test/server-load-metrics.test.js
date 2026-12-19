import { describe, expect, test } from "bun:test";
import { createGameServer } from "../index.js";

describe("server load metrics for the admin dashboard", () => {
  test("detailed health exposes process CPU, tick stats and traffic counters", async () => {
    const srv = await createGameServer({ port: 0, databaseUrl: "", liveViceKeyStory: false });
    try {
      const signup = await fetch(`${srv.url}/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "loadmetrics@test.dev", password: "password123" }),
      });
      const { token } = await signup.json();
      const ws = new WebSocket(`${srv.wsUrl}?token=${token}`);
      await new Promise((resolve, reject) => {
        ws.addEventListener("open", resolve, { once: true });
        ws.addEventListener("error", reject, { once: true });
      });
      ws.send(JSON.stringify({ type: "join", protocol: 2 }));
      // Let a few ticks + snapshot broadcasts run.
      await new Promise((resolve) => setTimeout(resolve, 600));

      const health = await (await fetch(`${srv.url}/health`)).json();
      expect(health.ok).toBe(true);
      expect(typeof health.vps.processCpuPct).toBe("number");
      expect(health.vps.loadAvg).toHaveLength(3);
      expect(typeof health.vps.heapUsedMb).toBe("number");
      expect(health.vps.tickSoftMs).toBeGreaterThan(0);
      expect(health.vps.tickHardMs).toBeGreaterThan(health.vps.tickSoftMs);
      expect(health.vps.eventLoopHardLagMs).toBeGreaterThan(health.vps.eventLoopSoftLagMs);
      expect(health.connections.inGame).toBe(1);
      expect(health.wsInbound.messages).toBeGreaterThan(0);
      expect(health.wsInbound.bytes).toBeGreaterThan(0);

      const room = health.rooms[0];
      expect(room.players).toBe(1);
      expect(room.tickRate).toBeGreaterThan(0);
      expect(room.tickAvgMs).toBeGreaterThan(0);
      expect(room.tickP95Ms).toBeGreaterThanOrEqual(room.tickAvgMs * 0.5);
      expect(room.tickMaxMs).toBeGreaterThanOrEqual(room.tickP95Ms);
      expect(room.snapshotsSent).toBeGreaterThan(0);
      expect(room.snapshotBytes).toBeGreaterThan(0);
      ws.close();
    } finally {
      await srv.stop();
    }
  });
});
