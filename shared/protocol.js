import { VEHICLE_IDS } from "./vehicle-catalog.js";

export const PROTOCOL_VERSION = 2;
// Optional positional overlay for live public chat; the global log is unchanged.
export const WORLD_CHAT_RADIUS = 24;

export const NET_DEFAULTS = {
  TICK_RATE: 20,
  SNAPSHOT_RATE: 15,
  CELL_SIZE: 32,
  INTEREST_RADIUS: 68,
  DAY_CYCLE_SECONDS: 1200,
  RESPAWN_DELAY_SECONDS: 3,
  MAX_INPUT_DT: 0.1,
  MAX_CATCHUP_SECONDS: 0.2,
  MAX_INPUT_QUEUE: 32,
  HANDSHAKE_TIMEOUT_MS: 5000,
};

export const C2S = {
  JOIN: "join",
  ATTACK: "attack",
  INPUT: "input",
  VEHICLE_ENTER: "vehicle_enter",
  VEHICLE_EXIT: "vehicle_exit",
  DEV_SPAWN_CAR: "dev_spawn_car",
  MISSION_ACTION: "mission_action",
  FOAM_REPAIR: "foam_repair",
  RESPRAY_QUOTE: "respray_quote",
  RESPRAY_CONFIRM: "respray_confirm",
  NPC_ACTION: "npc_action",
  INTERIOR_ENTER: "interior_enter",
  INTERIOR_MOVE: "interior_move",
  INTERIOR_EXIT: "interior_exit",
  INTERIOR_TRANSACT: "interior_transact",
  PICKUP_CLAIM: "pickup_claim",
  PING: "ping",
  CHAT: "chat",
  PLAYER_ACTION: "player_action",
  SHOP_BUY: "shop_buy",
};

export const S2C = {
  WELCOME: "welcome",
  SNAPSHOT: "snapshot",
  PLAYER_META: "player_meta",
  VEHICLE_META: "vehicle_meta",
  MISSION_STATE: "mission_state",
  RESPRAY_RESULT: "respray_result",
  NPC_STATE: "npc_state",
  INTERIOR_STATE: "interior_state",
  INTERIOR_RESULT: "interior_result",
  PICKUP_RESULT: "pickup_result",
  PICKUP_TAKEN: "pickup_taken",
  PONG: "pong",
  ERROR: "error",
  CHAT: "chat",
  CHAT_HISTORY: "chat_history",
  PLAYER_EVENT: "player_event",
  SHOP_RESULT: "shop_result",
  SERVER_VERSION: "server_version",
};

export const PLAYER_MODE = {
  ON_FOOT: "foot",
  SWIMMING: "swim",
  IN_VEHICLE: "vehicle",
};

export const VEHICLE_STATE = {
  PARKED: "parked",
  TRAFFIC: "traffic",
  DRIVEN: "driven",
  COASTING: "coasting",
  SINKING: "sinking",
  WRECKED: "wrecked",
};

export const CAR_MODELS = [...VEHICLE_IDS];

export function sanitizeUsername(raw) {
  const cleaned = String(raw ?? "")
    .replace(/[^a-zA-Z0-9_]/g, "")
    .trim()
    .slice(0, 20);
  return cleaned.length >= 3 ? cleaned : "Driver";
}

export function sanitizeInput(raw) {
  const seq = Number.isFinite(Number(raw?.seq)) ? Math.max(0, Math.floor(Number(raw.seq))) : 0;
  const rawDt = Number(raw?.dt);
  const dt = Number.isFinite(rawDt)
    ? Math.max(0, Math.min(NET_DEFAULTS.MAX_INPUT_DT, rawDt))
    : 1 / NET_DEFAULTS.TICK_RATE;
  const rawAz = Number(raw?.azimuth);
  const azimuth = Number.isFinite(rawAz) ? rawAz : 0;

  return {
    seq,
    dt,
    ...(Number.isFinite(raw?.throttle) && Number.isFinite(raw?.steer) ? {
      throttle: Math.max(-1, Math.min(1, raw.throttle)),
      steer: Math.max(-1, Math.min(1, raw.steer)),
    } : {}),
    up: Boolean(raw?.up),
    down: Boolean(raw?.down),
    left: Boolean(raw?.left),
    right: Boolean(raw?.right),
    brake: Boolean(raw?.brake),
    sprint: Boolean(raw?.sprint),
    jump: Boolean(raw?.jump),
    horn: Boolean(raw?.horn),
    azimuth,
    ...(Number.isFinite(raw?.turret) ? {
      turret: Math.max(-Math.PI * 2, Math.min(Math.PI * 2, raw.turret)),
    } : {}),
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
