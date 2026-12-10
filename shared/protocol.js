export const PROTOCOL_VERSION = 1;

export const NET_DEFAULTS = {
  TICK_RATE: 20,
  SNAPSHOT_RATE: 15,
  CELL_SIZE: 48,
  INTEREST_RADIUS: 96,
  DAY_CYCLE_SECONDS: 1200,
  MAX_INPUT_DT: 0.1,
  MAX_INPUT_QUEUE: 32,
};

export const C2S = {
  JOIN: "join",
  INPUT: "input",
  PING: "ping",
  CHAT: "chat",
};

export const S2C = {
  WELCOME: "welcome",
  SNAPSHOT: "snapshot",
  PONG: "pong",
  ERROR: "error",
  CHAT: "chat",
};

export const CAR_MODELS = [
  "redHatchback",
  "tanCompactSedan",
  "slateBoxySedan",
  "silverLuxurySedan",
  "yellowTaxiCab",
];

export function sanitizeUsername(raw) {
  const cleaned = String(raw ?? "")
    .replace(/[^a-zA-Z0-9 _-]/g, "")
    .trim()
    .slice(0, 20);
  return cleaned || "Driver";
}

export function sanitizeInput(raw) {
  const seq = Number.isFinite(Number(raw?.seq)) ? Math.max(0, Math.floor(Number(raw.seq))) : 0;
  const rawDt = Number(raw?.dt);
  const dt = Number.isFinite(rawDt)
    ? Math.max(0, Math.min(NET_DEFAULTS.MAX_INPUT_DT, rawDt))
    : 1 / NET_DEFAULTS.TICK_RATE;

  return {
    seq,
    dt,
    up: Boolean(raw?.up),
    down: Boolean(raw?.down),
    left: Boolean(raw?.left),
    right: Boolean(raw?.right),
    brake: Boolean(raw?.brake),
  };
}

export function encodeMessage(msg) {
  return JSON.stringify(msg);
}

export function decodeMessage(raw) {
  try {
    const text = typeof raw === "string" ? raw : new TextDecoder().decode(raw);
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || typeof parsed.type !== "string") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
