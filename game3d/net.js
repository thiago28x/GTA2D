import { NET_DEFAULTS, C2S, S2C, PROTOCOL_VERSION, decodeMessage, encodeMessage } from "../shared/protocol.js";
import { RESUME_WINDOW_MS } from "./dev-resume.js";

export function buildJoinUrl(wsUrl, resumeRegionId) {
  if (!resumeRegionId) return wsUrl;
  const url = new URL(wsUrl);
  // Lobby tickets are single-use. Re-enter the same island through normal
  // admission; the old room instance may no longer exist after a restart.
  url.searchParams.delete("ticket");
  url.searchParams.delete("roomId");
  url.searchParams.delete("spawnX");
  url.searchParams.delete("spawnZ");
  url.searchParams.delete("spawnHeading");
  url.searchParams.set("regionId", resumeRegionId);
  return url.toString();
}

function resolveDefaultWsUrl() {
  if (typeof window === "undefined") return "ws://localhost:3001/ws";
  const params = new URLSearchParams(window.location.search);
  const override = params.get("ws");
  const ticket = params.get("ticket");
  const roomId = params.get("roomId");
  const regionId = params.get("regionId");
  const spawnX = params.get("spawnX");
  const spawnZ = params.get("spawnZ");
  const spawnHeading = params.get("spawnHeading");

  let base;
  if (override) {
    base = override;
  } else {
    const apiUrl = window.__GAME_CONFIG__?.apiUrl;
    if (apiUrl) {
      try {
        const u = new URL(apiUrl);
        u.protocol = u.protocol === "https:" ? "wss:" : "ws:";
        u.pathname = "/ws";
        u.search = "";
        base = u.toString();
      } catch {}
    }
    if (!base) {
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const host = window.location.hostname || "localhost";
      base = window.location.port !== "5173"
        ? `${proto}//${window.location.host}/ws`
        : `${proto}//${host}:3001/ws`;
    }
  }

  try {
    const u = new URL(base, window.location.href);
    if (ticket && !u.searchParams.has("ticket")) u.searchParams.set("ticket", ticket);
    if (roomId && !u.searchParams.has("roomId")) u.searchParams.set("roomId", roomId);
    if (regionId && !u.searchParams.has("regionId")) u.searchParams.set("regionId", regionId);
    if (spawnX && !u.searchParams.has("spawnX")) u.searchParams.set("spawnX", spawnX);
    if (spawnZ && !u.searchParams.has("spawnZ")) u.searchParams.set("spawnZ", spawnZ);
    if (spawnHeading && !u.searchParams.has("spawnHeading")) u.searchParams.set("spawnHeading", spawnHeading);
    return u.toString();
  } catch {
    return base;
  }
}

// Explicit network lifecycle state machine
export const NET_STATE = {
  DISCONNECTED: "disconnected",
  CONNECTING: "connecting",
  AWAITING_WELCOME: "awaiting_welcome",
  ONLINE: "online",
  RECONNECT_WAIT: "reconnect_wait",
  AUTH_TERMINATED: "auth_terminated",
};

export class NetClient {
  constructor({
    wsUrl = resolveDefaultWsUrl(),
    token = "",
    localDev = false,
    initialResume = null,
    onWelcome,
    onSnapshot,
    onPlayerMeta,
    onVehicleMeta,
    onMissionState,
    onNpcState,
    onInteriorState,
    onInteriorResult,
    onShopResult,
    onResprayResult,
    onPickupResult,
    onPickupTaken,
    onChat,
    onChatHistory,
    onPlayerEvent,
    onServerVersion,
    onProtocolMismatch,
    onStatusChange,
    onAuthClosed,
    onLobbyRedirect,
  } = {}) {
    this.wsUrl = wsUrl;
    this.token = token;
    this.onAuthClosed = onAuthClosed || (() => {});
    this.onLobbyRedirect = onLobbyRedirect || (() => {});
    this.onWelcome = onWelcome || (() => {});
    this.onSnapshot = onSnapshot || (() => {});
    this.onPlayerMeta = onPlayerMeta || (() => {});
    this.onVehicleMeta = onVehicleMeta || (() => {});
    this.onMissionState = onMissionState || (() => {});
    this.onNpcState = onNpcState || (() => {});
    this.onInteriorState = onInteriorState || (() => {});
    this.onInteriorResult = onInteriorResult || (() => {});
    this.onShopResult = onShopResult || (() => {});
    this.onResprayResult = onResprayResult || (() => {});
    this.onPickupResult = onPickupResult || (() => {});
    this.onPickupTaken = onPickupTaken || (() => {});
    this.onChat = onChat || (() => {});
    this.onChatHistory = onChatHistory || (() => {});
    this.onPlayerEvent = onPlayerEvent || (() => {});
    this.onServerVersion = onServerVersion || (() => {});
    this.onProtocolMismatch = onProtocolMismatch || (() => {});
    this.onStatusChange = onStatusChange || (() => {});

    this.state = NET_STATE.DISCONNECTED;
    this.playerId = "";
    this.netId = 0;

    this.ws = null;
    this.rttMs = null;
    this.seq = 0;
    this.unsentInput = null;
    this.pendingInputs = [];
    this.playerCount = 1;
    this.beginVisit(null);

    this.reconnectBaseMs = localDev ? 250 : 2000;
    this.reconnectMaxMs = localDev ? 1500 : 5000;
    this.resumeRegionId = initialResume?.regionId ?? null;
    this.resumeUntil = initialResume?.until ?? 0;
    this._reconnectDelayMs = this.reconnectBaseMs;
    this._reconnectTimer = null;
    this._resumeTimer = null;
    this._pingTimer = null;
  }

  get isOnline() {
    return this.state === NET_STATE.ONLINE && this.ws?.readyState === WebSocket.OPEN;
  }

  _transition(nextState, detail = "") {
    this.state = nextState;
    const status =
      nextState === NET_STATE.ONLINE
        ? "online"
        : nextState === NET_STATE.CONNECTING || nextState === NET_STATE.AWAITING_WELCOME
          ? "connecting"
          : "offline";
    this.onStatusChange({
      status,
      netState: nextState,
      detail,
      rttMs: this.rttMs,
      playerCount: this.playerCount,
    });
  }

  _clearResumeTimer() {
    clearTimeout(this._resumeTimer);
    this._resumeTimer = null;
  }

  _expireResume() {
    if (this.state === NET_STATE.AUTH_TERMINATED) return;
    this.disconnect();
    this._transition(NET_STATE.AUTH_TERMINATED, "resume_expired");
    this.onLobbyRedirect("RESUME_EXPIRED", "Connection timed out. Choose an island to rejoin.");
  }

  connect() {
    if (
      this.state === NET_STATE.AUTH_TERMINATED ||
      this.state === NET_STATE.CONNECTING ||
      this.state === NET_STATE.AWAITING_WELCOME ||
      this.state === NET_STATE.ONLINE
    ) {
      return;
    }

    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }

    if (this.resumeUntil) {
      const remaining = this.resumeUntil - Date.now();
      if (remaining <= 0) return this._expireResume();
      if (this._resumeTimer === null) this._resumeTimer = setTimeout(() => this._expireResume(), remaining);
    }

    this._transition(NET_STATE.CONNECTING);
    let ws;
    try {
      const joinUrl = buildJoinUrl(this.wsUrl, this.resumeRegionId);
      const sep = joinUrl.includes("?") ? "&" : "?";
      ws = new WebSocket(`${joinUrl}${sep}token=${encodeURIComponent(this.token)}`);
    } catch {
      this._scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.addEventListener("open", () => {
      if (this.ws !== ws) return;
      this._reconnectDelayMs = this.reconnectBaseMs;
      this.seq = 0;
      this.pendingInputs = [];
      this._transition(NET_STATE.AWAITING_WELCOME);
      ws.send(encodeMessage({ type: C2S.JOIN, protocol: PROTOCOL_VERSION }));
    });

    ws.addEventListener("message", (ev) => {
      if (this.ws !== ws) return;
      const msg = decodeMessage(ev.data);
      if (!msg) return;

      if (msg.type === S2C.WELCOME) {
        if (this.state !== NET_STATE.AWAITING_WELCOME) return;
        this.resumeRegionId = msg.regionId || this.resumeRegionId;
        this.resumeUntil = 0;
        this._clearResumeTimer();
        this.playerId = msg.playerId;
        this.netId = msg.netId || 0;
        this.pendingInputs = [];
        this._startPingLoop();
        this._transition(NET_STATE.ONLINE);
        this.unsentInput = null;
        this.onWelcome(msg);
        return;
      }

      if (msg.type === S2C.ERROR) {
        this._stopPingLoop();
        const detail = msg.message || msg.code || "server_error";
        if (msg.code === "PROTOCOL_MISMATCH") {
          this.onProtocolMismatch(msg);
        }
        const lobbyCodes = new Set(["ROOM_FULL", "SERVER_BUSY", "INVALID_TICKET", "LEVEL_LOCKED"]);
        if (lobbyCodes.has(msg.code)) {
          this._clearResumeTimer();
          this.state = NET_STATE.AUTH_TERMINATED;
          try { ws.close(1000, msg.code); } catch {}
          this.onLobbyRedirect(msg.code, detail);
          return;
        }
        try { ws.close(1000, "protocol_error"); } catch {}
        this._transition(NET_STATE.DISCONNECTED, detail);
        return;
      }

      // Ignore gameplay frames until WELCOME completes the handshake.
      if (this.state !== NET_STATE.ONLINE) return;

      if (msg.type === S2C.PLAYER_META) {
        this.onPlayerMeta(msg);
      } else if (msg.type === S2C.VEHICLE_META) {
        this.onVehicleMeta(msg);
      } else if (msg.type === S2C.MISSION_STATE) {
        this.onMissionState(msg);
      } else if (msg.type === S2C.NPC_STATE) {
        this.onNpcState(msg);
      } else if (msg.type === S2C.INTERIOR_STATE) {
        this.onInteriorState(msg);
      } else if (msg.type === S2C.INTERIOR_RESULT) {
        this.onInteriorResult(msg);
      } else if (msg.type === S2C.SHOP_RESULT) {
        this.onShopResult(msg);
      } else if (msg.type === S2C.RESPRAY_RESULT) {
        this.onResprayResult(msg);
      } else if (msg.type === S2C.PICKUP_RESULT) {
        this.onPickupResult(msg);
      } else if (msg.type === S2C.PICKUP_TAKEN) {
        this.onPickupTaken(msg);
      } else if (msg.type === S2C.SNAPSHOT) {
        const previousCount = this.playerCount;
        this.playerCount = msg.playerCount || 1;
        this.acknowledge(msg.self?.lastSeq || 0);
        this.onSnapshot(msg, this.predictedInputs());
        if (previousCount !== this.playerCount) this._transition(NET_STATE.ONLINE);
      } else if (msg.type === S2C.PONG && typeof msg.t === "number") {
        this.rttMs = Math.max(0, Math.round(performance.now() - msg.t));
        this._transition(NET_STATE.ONLINE);
      } else if (msg.type === S2C.CHAT) {
        this.onChat(msg);
      } else if (msg.type === S2C.CHAT_HISTORY) {
        this.onChatHistory(msg.messages || []);
      } else if (msg.type === S2C.PLAYER_EVENT) {
        this.onPlayerEvent(msg);
      } else if (msg.type === S2C.SERVER_VERSION) {
        this.onServerVersion(msg);
      }
    });

    ws.addEventListener("close", (ev) => {
      if (this.ws !== ws) return;
      this.ws = null;
      this._stopPingLoop();
      this.rttMs = null;
      this.unsentInput = null;
      this.playerCount = 1;
      this.pendingInputs = [];

      if (ev && (ev.code === 4001 || ev.code === 4002)) {
        this._clearResumeTimer();
        this._transition(NET_STATE.AUTH_TERMINATED, ev.code === 4001 ? "auth" : "taken over");
        this.onAuthClosed(ev.code, ev.reason || "");
        return;
      }

      if (ev && (ev.code === 4003 || ev.code === 4009)) {
        this._clearResumeTimer();
        this._transition(NET_STATE.AUTH_TERMINATED, ev.reason || "lobby_required");
        this.onLobbyRedirect(ev.code === 4003 ? "LEVEL_LOCKED" : "INVALID_TICKET", ev.reason || "Please rejoin from the lobby.");
        return;
      }

      if (this.state !== NET_STATE.AUTH_TERMINATED && this.state !== NET_STATE.DISCONNECTED) {
        if (this.resumeRegionId && !this.resumeUntil) this.resumeUntil = Date.now() + RESUME_WINDOW_MS;
        this._scheduleReconnect();
      }
    });

    ws.addEventListener("error", () => {
      // Close handler manages backoff & cleanup
    });
  }

  _startPingLoop() {
    this._stopPingLoop();
    this._pingTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN && this.state === NET_STATE.ONLINE) {
        this.ws.send(encodeMessage({ type: C2S.PING, t: performance.now() }));
      }
    }, 4000);
  }

  _stopPingLoop() {
    if (this._pingTimer) {
      clearInterval(this._pingTimer);
      this._pingTimer = null;
    }
  }

  _scheduleReconnect() {
    if (this.state === NET_STATE.AUTH_TERMINATED || this._reconnectTimer) return;
    this._transition(NET_STATE.RECONNECT_WAIT);
    const delay = this.resumeUntil ? Math.max(0, Math.min(this._reconnectDelayMs, this.resumeUntil - Date.now())) : this._reconnectDelayMs;
    this._reconnectDelayMs = Math.min(this.reconnectMaxMs, Math.round(this._reconnectDelayMs * 1.4));
    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null;
      if (this.state === NET_STATE.RECONNECT_WAIT) {
        this.connect();
      }
    }, delay);
  }

  // The portion of this frame below the packet interval has already moved
  // the local player. Include it in replay even before it has a sequence.
  predictedInputs() {
    return this.unsentInput ? this.pendingInputs.concat(this.unsentInput) : this.pendingInputs;
  }

  recordInput(input, azimuth, dt) {
    if (!this.isOnline) return;
    const step = 1 / NET_DEFAULTS.TICK_RATE;
    const prev = this.unsentInput;
    const sample = { ...input, azimuth };
    let remaining = dt;
    if (prev) {
      if (prev.up !== input.up || prev.down !== input.down || prev.left !== input.left ||
          prev.right !== input.right || prev.sprint !== input.sprint || prev.brake !== input.brake ||
          (prev.throttle === undefined) !== (input.throttle === undefined) ||
          Boolean(prev.jump) !== Boolean(input.jump) || Boolean(prev.horn) !== Boolean(input.horn)) {
        this.sendInput(prev, prev.dt);
      } else if (input.throttle !== undefined) {
        // Blend only the portion of this frame inside the unfinished tick.
        // Direction changes and releases still flush immediately above.
        const used = Math.min(dt, step - prev.dt);
        const duration = prev.dt + used;
        const weight = used / duration;
        const blended = {
          ...sample, dt: duration,
          throttle: prev.throttle + (input.throttle - prev.throttle) * weight,
          steer: prev.steer + (input.steer - prev.steer) * weight,
        };
        if (duration + 1e-9 < step) {
          this.unsentInput = blended;
          return;
        }
        this.sendInput(blended, step);
        remaining -= used;
      } else {
        remaining += prev.dt;
      }
    }
    while (remaining + 1e-9 >= step) {
      this.sendInput(sample, step);
      remaining -= step;
    }
    this.unsentInput = remaining > 1e-9 ? { ...sample, dt: remaining } : null;
  }

  sendInput(input, dt) {
    if (!this.isOnline) return 0;
    const seq = ++this.seq;
    const packet = {
      seq,
      dt,
      ...(input.throttle !== undefined ? { throttle: input.throttle, steer: input.steer } : {}),
      up: Boolean(input.up),
      down: Boolean(input.down),
      left: Boolean(input.left),
      right: Boolean(input.right),
      brake: Boolean(input.brake),
      sprint: Boolean(input.sprint),
      jump: Boolean(input.jump),
      horn: Boolean(input.horn),
      azimuth: Number.isFinite(input.azimuth) ? Math.round(input.azimuth * 1000) / 1000 : 0,
      ...(Number.isFinite(input.turret) ? { turret: Math.round(input.turret * 1000) / 1000 } : {}),
    };
    this.pendingInputs.push(packet);
    if (this.pendingInputs.length > 64) {
      this.pendingInputs.shift();
    }
    this.ws.send(encodeMessage({ type: C2S.INPUT, ...packet }));
    return seq;
  }

  sendAttack(weaponId, heading) {
    if (this.isOnline) this.ws.send(encodeMessage({ type: C2S.ATTACK, weaponId, heading }));
  }

  sendVehicleEnter(vehicleId) {
    if (!this.isOnline) return false;
    this.unsentInput = null;
    this.ws.send(encodeMessage({ type: C2S.VEHICLE_ENTER, vehicleId }));
    return true;
  }

  sendVehicleExit() {
    if (!this.isOnline) return false;
    this.unsentInput = null;
    this.ws.send(encodeMessage({ type: C2S.VEHICLE_EXIT }));
    return true;
  }

  sendDevSpawnCar() {
    if (!this.isOnline) return false;
    this.unsentInput = null;
    this.ws.send(encodeMessage({ type: C2S.DEV_SPAWN_CAR }));
    return true;
  }

  sendMissionAction(action, missionId, choice = null) {
    if (!this.isOnline) return false;
    this.ws.send(encodeMessage({
      type: C2S.MISSION_ACTION, action, missionId,
      ...(choice && action === "choose" ? { stepId: choice.stepId, optionId: choice.optionId } : {}),
    }));
    return true;
  }

  sendPlayerAction(payload) {
    if (!this.isOnline) return false;
    this.ws.send(encodeMessage({ type: C2S.PLAYER_ACTION, ...payload }));
    return true;
  }

  sendNpcAction(action, npcId, extras = {}) {
    if (!this.isOnline) return false;
    this.ws.send(encodeMessage({ type: C2S.NPC_ACTION, action, npcId, ...extras }));
    return true;
  }

  beginVisit(visitId) {
    this.visitId = visitId;
    this.indoorSteps = [];
    this.indoorTime = 0;
  }

  recordInteriorInput(input, azimuth, dt, moving) {
    if (!this.visitId || !this.isOnline || dt <= 0) return;
    const keys = (+!!input.up) | (input.down<<1) | (input.left<<2) | (input.right<<3) | (input.sprint<<4);
    if (!(keys & 15) && !moving && !this.indoorSteps.length) return;
    this.indoorSteps.push([dt,azimuth,keys]);
    this.indoorTime += dt;
    if (this.indoorTime >= .15 || this.indoorSteps.length >= 48 || (!(keys & 15) && !moving)) {
      this.flushInteriorInput();
    }
  }

  flushInteriorInput() {
    if (!this.visitId || !this.indoorSteps.length || !this.isOnline) return;
    this.ws.send(encodeMessage({type:C2S.INTERIOR_MOVE,visitId:this.visitId,steps:this.indoorSteps}));
    this.indoorSteps = [];
    this.indoorTime = 0;
  }

  sendInteriorEnter(doorId) {
    if (!this.isOnline) return false;
    this.unsentInput = null;
    this.ws.send(encodeMessage({ type: C2S.INTERIOR_ENTER, doorId }));
    return true;
  }

  sendInteriorExit() {
    if (!this.isOnline) return false;
    this.unsentInput = null;
    this.flushInteriorInput();
    this.ws.send(encodeMessage({ type: C2S.INTERIOR_EXIT, visitId:this.visitId }));
    return true;
  }

  sendInteriorTransact(action, txId, actorId, extra = {}) {
    if (!this.isOnline) return false;
    this.flushInteriorInput();
    this.ws.send(encodeMessage({ type: C2S.INTERIOR_TRANSACT, action, txId, actorId, visitId:this.visitId, ...extra }));
    return true;
  }

  sendShopBuy(anchorId, itemId, txId) {
    if (!this.isOnline) return false;
    this.ws.send(encodeMessage({ type: C2S.SHOP_BUY, anchorId, itemId, txId }));
    return true;
  }

  sendFoamRepair(vehicleId, damaged) {
    if (this.isOnline) this.ws.send(encodeMessage({ type: C2S.FOAM_REPAIR, vehicleId, damaged }));
  }

  sendResprayQuote() {
    if (!this.isOnline) return false;
    this.ws.send(encodeMessage({ type: C2S.RESPRAY_QUOTE }));
    return true;
  }

  sendResprayConfirm(quoteId, paintId) {
    if (!this.isOnline) return false;
    this.ws.send(encodeMessage({ type: C2S.RESPRAY_CONFIRM, quoteId, paintId }));
    return true;
  }

  sendPickupClaim(pickupId) {
    if (!this.isOnline) return false;
    this.ws.send(encodeMessage({ type: C2S.PICKUP_CLAIM, pickupId }));
    return true;
  }

  sendChat(text) {
    if (!this.isOnline) return false;
    const clean = String(text ?? "")
      .replace(/[\r\n\t]+/g, " ")
      .trim()
      .slice(0, 140);
    if (!clean) return false;
    this.ws.send(encodeMessage({ type: C2S.CHAT, text: clean }));
    return true;
  }

  acknowledge(lastSeq) {
    if (!lastSeq) return;
    while (this.pendingInputs.length > 0 && this.pendingInputs[0].seq <= lastSeq) {
      this.pendingInputs.shift();
    }
  }

  disconnect() {
    this._stopPingLoop();
    this._clearResumeTimer();
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    const ws = this.ws;
    this.ws = null;
    this._transition(NET_STATE.DISCONNECTED);
    if (ws) {
      try { ws.close(); } catch {}
    }
  }
}
