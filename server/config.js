export const CAPACITOR_ANDROID_ORIGIN = "https://localhost";

function parseCorsOrigins(env) {
  const configured = String(env.CORS_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const allowCapacitor = String(env.ALLOW_CAPACITOR_ORIGIN ?? "true").toLowerCase() !== "false";
  if (allowCapacitor && !configured.includes(CAPACITOR_ANDROID_ORIGIN)) {
    configured.push(CAPACITOR_ANDROID_ORIGIN);
  }
  return configured;
}

function num(val, fallback) {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function loadConfig(env = process.env) {
  return {
    host: String(env.HOST || "0.0.0.0").trim() || "0.0.0.0",
    port: num(env.PORT, 3001),
    roomId: String(env.ROOM_ID || "vice-key-1").trim() || "vice-key-1",
    maxPlayers: Math.floor(num(env.MAX_PLAYERS, 30)),
    maxRooms: Math.floor(num(env.MAX_ROOMS, 8)),
    memoryBudgetMb: num(env.MEMORY_BUDGET_MB, 1200),
    memorySoftCapMb: num(env.MEMORY_SOFT_CAP_MB, 950),
    memoryHardCapMb: num(env.MEMORY_HARD_CAP_MB, 1150),
    cpuSoftCapPct: num(env.CPU_SOFT_CAP_PCT, 78),
    cpuHardCapPct: num(env.CPU_HARD_CAP_PCT, 90),
    emptyRoomTtlMs: Math.floor(num(env.EMPTY_ROOM_TTL_MS, 180000)),
    ticketTtlMs: Math.floor(num(env.TICKET_TTL_MS, 30000)),
    tickRate: Math.floor(num(env.TICK_RATE, 20)),
    snapshotRate: Math.floor(num(env.SNAPSHOT_RATE, 15)),
    interestRadius: num(env.INTEREST_RADIUS, 68),
    checkpointIntervalMs: Math.floor(num(env.CHECKPOINT_INTERVAL_MS, 30000)),
    serveStatic: String(env.SERVE_STATIC || "false").toLowerCase() === "true",
    gameBundle: !["0", "false"].includes(String(env.GAME_BUNDLE ?? "1").toLowerCase()),
    releaseAssetsDirectory: String(env.GAME_RELEASE_ASSETS_DIR || "").trim(),
    databaseUrl: String(env.DATABASE_URL || "").trim(),
    gameVersion: String(env.GAME_VERSION || "0.1.0").trim() || "0.1.0",
    apiUrl: String(env.API_URL || "").trim().replace(/\/+$/, ""),
    liveViceKeyStory: String(env.VICE_KEY_STORY ?? "true").toLowerCase() === "true",
    devMode: String(env.DEV_MODE || "true").toLowerCase() === "true",
    googleClientId: String(env.GOOGLE_CLIENT_ID || "").trim(),
    metaPixelId: String(env.META_PIXEL_ID || "").trim(),
    trustProxy: String(env.TRUST_PROXY ?? "true").toLowerCase() === "true",
    adminEmails: String(env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean),
    corsOrigins: parseCorsOrigins(env),
  };
}
