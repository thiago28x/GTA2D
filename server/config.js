function num(val, fallback) {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function loadConfig(env = process.env) {
  return {
    port: num(env.PORT, 3001),
    roomId: String(env.ROOM_ID || "vice-key-1").trim() || "vice-key-1",
    maxPlayers: Math.floor(num(env.MAX_PLAYERS, 30)),
    tickRate: Math.floor(num(env.TICK_RATE, 20)),
    snapshotRate: Math.floor(num(env.SNAPSHOT_RATE, 15)),
    interestRadius: num(env.INTEREST_RADIUS, 96),
    checkpointIntervalMs: Math.floor(num(env.CHECKPOINT_INTERVAL_MS, 30000)),
    serveStatic: String(env.SERVE_STATIC || "false").toLowerCase() === "true",
    databaseUrl: String(env.DATABASE_URL || "").trim(),
    devMode: String(env.DEV_MODE || "true").toLowerCase() === "true",
    adminEmails: String(env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean),
    corsOrigins: String(env.CORS_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173").split(",").map((s) => s.trim()).filter(Boolean),
  };
}
