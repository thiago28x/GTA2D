import { NET_DEFAULTS, C2S, S2C, PLAYER_MODE, PROTOCOL_VERSION, decodeMessage, encodeMessage } from "../shared/protocol.js";
import { RESUME_WINDOW_MS } from "./dev-resume.js";

import { buildJoinUrl, resolveDefaultWsUrl, withSocketSession } from "./socket-endpoint.js";
export { buildJoinUrl } from "./socket-endpoint.js";

const SOCKET_OPEN = 1;
const CONNECTION_TIMEOUT = "Connection timed out";
const PING_INTERVAL_MS = 4000;
const systemClock = {
  now: () => Date.now(),
  renderTime: () => performance.now(),
  setTimeout: (fn, delay) => setTimeout(fn, delay),
  clearTimeout: timer => clearTimeout(timer),
  setInterval: (fn, delay) => setInterval(fn, delay),
  clearInterval: timer => clearInterval(timer),
};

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
    nearbyVehicleWelcome = true,
    openTimeoutMs = 10000,
    welcomeTimeoutMs = NET_DEFAULTS.HANDSHAKE_TIMEOUT_MS + 7000,
    silenceTimeoutMs = 24000,
    isVisible = () => !globalThis.document?.hidden,
    createSocket = url => new WebSocket(url),
    clock = systemClock,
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
    onChatControl,
    onPlayerEvent,
    onServerVersion,
    onWorldClock,
    onProtocolMismatch,
    onStatusChange,
    onAuthClosed,
    onLobbyRedirect,
  } = {}) {
    this.wsUrl = wsUrl;
    this.token = token;
    this.nearbyVehicleWelcome = nearbyVehicleWelcome;
    this.openTimeoutMs = openTimeoutMs;
    this.welcomeTimeoutMs = welcomeTimeoutMs;
    this.silenceTimeoutMs = silenceTimeoutMs;
    this.isVisible = isVisible;
    this.createSocket = createSocket;
    this.clock = clock;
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
    this.onChatControl = onChatControl || (() => {});
    this.onChatHistory = onChatHistory || (() => {});
    this.onPlayerEvent = onPlayerEvent || (() => {});
    this.onServerVersion = onServerVersion || (() => {});
    this.onWorldClock = onWorldClock || (() => {});
    this.onProtocolMismatch = onProtocolMismatch || (() => {});
    this.onStatusChange = onStatusChange || (() => {});

    this.state = NET_STATE.DISCONNECTED;
    this.playerId = "";
    this.netId = 0;

    this.ws = null;
    this.rttMs = null;
    this.seq = 0;
    this.vehicleActionId = 0;
    this.confirmedVehicleAction = 0;
    this.vehicleActionAfterSeq = null;
    this.replayFloor = 0;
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
    this._connectionTimer = null;
    this._sentInitialTicket = false;
    this._lastServerActivity = null;
    this._lastPingAt = null;
  }

  get isOnline() {
    return this.state === NET_STATE.ONLINE && this.ws?.readyState === SOCKET_OPEN;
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
    this.clock.clearTimeout(this._resumeTimer);
    this._resumeTimer = null;
  }

  _expireResume() {
    if (this.state === NET_STATE.AUTH_TERMINATED) return;
    this.disconnect();
    this._transition(NET_STATE.AUTH_TERMINATED, "resume_expired");
    this.onLobbyRedirect("RESUME_EXPIRED", "Connection timed out. Choose an island to rejoin.");
  }

  _clearConnectionTimer() {
    this.clock.clearTimeout(this._connectionTimer);
    this._connectionTimer = null;
  }

  _armConnectionTimer(ws, expectedState, delay) {
    this._clearConnectionTimer();
    this._connectionTimer = this.clock.setTimeout(() => {
      if (this.ws !== ws || this.state !== expectedState) return;
      this._failConnection(ws, CONNECTION_TIMEOUT);
    }, delay);
  }

  _dropConnection(ws) {
    if (this.ws !== ws) return false;
    this.ws = null;
    this._clearConnectionTimer();
    this._stopPingLoop();
    this.rttMs = null;
    this.vehicleActionAfterSeq = null;
    this.replayFloor = 0;
    this.unsentInput = null;
    this.playerCount = 1;
    this.pendingInputs = [];
    this.beginVisit(null);
    return true;
  }

  _failConnection(ws, detail) {
    if (!this._dropConnection(ws)) return;
    // Ignore late open, WELCOME and close events from this superseded attempt.
    try { ws.close(); } catch {}
    this._retryAfterClose(detail);
  }

  _retryAfterClose(detail) {
    if (this.state === NET_STATE.AUTH_TERMINATED || this.state === NET_STATE.DISCONNECTED) return;
    if (!this.resumeRegionId && this._sentInitialTicket) {
      // The server may have consumed the ticket even though its WELCOME was
      // lost. Re-enter via the lobby; do not silently drop its room/friend.
      this._clearResumeTimer();
      this._transition(NET_STATE.AUTH_TERMINATED, detail);
      this.onLobbyRedirect("JOIN_INTERRUPTED", "Room connection interrupted. Choose a room to rejoin.");
      return;
    }
    if (this.resumeRegionId && !this.resumeUntil) this.resumeUntil = this.clock.now() + RESUME_WINDOW_MS;
    this._scheduleReconnect(detail);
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

    if (this._reconnectTimer !== null) {
      this.clock.clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }

    if (this.resumeUntil) {
      const remaining = this.resumeUntil - this.clock.now();
      if (remaining <= 0) return this._expireResume();
      if (this._resumeTimer === null) this._resumeTimer = this.clock.setTimeout(() => this._expireResume(), remaining);
    }

    this._transition(NET_STATE.CONNECTING);
    if (this.state !== NET_STATE.CONNECTING) return;
    let ws, usesTicket;
    try {
      const joinUrl = buildJoinUrl(this.wsUrl, this.resumeRegionId);
      usesTicket = Boolean(new URL(joinUrl).searchParams.get("ticket"));
      ws = this.createSocket(withSocketSession(joinUrl, this.token));
    } catch {
      this._scheduleReconnect();
      return;
    }
    this.ws = ws;
    this._armConnectionTimer(ws, NET_STATE.CONNECTING, this.openTimeoutMs);

    ws.addEventListener("open", () => {
      if (this.ws !== ws || this.state !== NET_STATE.CONNECTING) return;
      this.seq = 0;
      this.vehicleActionId = 0;
      this.confirmedVehicleAction = 0;
      this.vehicleActionAfterSeq = null;
      this.replayFloor = 0;
      this.pendingInputs = [];
      this._transition(NET_STATE.AWAITING_WELCOME);
      if (this.ws !== ws || this.state !== NET_STATE.AWAITING_WELCOME) return;
      this._armConnectionTimer(ws, NET_STATE.AWAITING_WELCOME, this.welcomeTimeoutMs);
      try {
        ws.send(encodeMessage({ type: C2S.JOIN, protocol: PROTOCOL_VERSION,
          ...(this.nearbyVehicleWelcome ? { nearbyVehicleWelcome: true } : {}),
        }));
        this._sentInitialTicket = usesTicket;
      } catch { this._failConnection(ws, CONNECTION_TIMEOUT); }
    });

    ws.addEventListener("message", (ev) => {
      if (this.ws !== ws) return;
      const msg = decodeMessage(ev.data);
      if (!msg) return;
      this._lastServerActivity = this.clock.renderTime();

      if (msg.type === S2C.WELCOME) {
        if (this.state !== NET_STATE.AWAITING_WELCOME) return;
        this._clearConnectionTimer();
        this._reconnectDelayMs = this.reconnectBaseMs;
        this._sentInitialTicket = false;
        this.resumeRegionId = msg.regionId || this.resumeRegionId;
        this.resumeUntil = 0;
        this._clearResumeTimer();
        this.playerId = msg.playerId;
        this.netId = msg.netId || 0;
        this.pendingInputs = [];
        this._startPingLoop();
        this._transition(NET_STATE.ONLINE);
        if (this.ws !== ws || this.state !== NET_STATE.ONLINE) return;
        this.unsentInput = null;
        this.onWelcome(msg);
        return;
      }

      if (msg.type === S2C.ERROR) {
        this._dropConnection(ws);
        const detail = msg.message || msg.code || "server_error";
        if (msg.code === "PROTOCOL_MISMATCH") {
          this.onProtocolMismatch(msg);
        }
        const lobbyCodes = new Set(["ROOM_FULL", "SERVER_BUSY", "INVALID_TICKET", "LEVEL_LOCKED",
          "UNKNOWN_REGION", "REGION_DISABLED", "MAP_UNAVAILABLE"]);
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
        this.rttMs = Math.max(0, Math.round(this.clock.renderTime() - msg.t));
        this._transition(NET_STATE.ONLINE);
      } else if (msg.type === S2C.CHAT) {
        this.onChat(msg);
      } else if (msg.type === S2C.CHAT_HISTORY) {
        this.onChatHistory(msg.messages || [], msg);
      } else if (msg.type === S2C.CHAT_CONTROL) {
        this.onChatControl(msg);
      } else if (msg.type === S2C.PLAYER_EVENT) {
        this.onPlayerEvent(msg);
      } else if (msg.type === S2C.SERVER_VERSION) {
        this.onServerVersion(msg);
      } else if (msg.type === S2C.WORLD_CLOCK) {
        this.onWorldClock(msg);
      }
    });

    ws.addEventListener("close", (ev) => {
      if (!this._dropConnection(ws)) return;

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

      this._retryAfterClose();
    });

    ws.addEventListener("error", () => {
      // Close handler manages backoff & cleanup
    });
  }

  _startPingLoop() {
    this._stopPingLoop();
    this._pingTimer = this.clock.setInterval(() => {
      const ws = this.ws;
      if (ws?.readyState === SOCKET_OPEN && this.state === NET_STATE.ONLINE) {
        const now = this.clock.renderTime();
        // Hidden/suspended tabs (or a long main-thread stall) should have a
        // fresh observation window, not an immediate false timeout on resume.
        if (!this.isVisible() || this._lastPingAt === null || now - this._lastPingAt > PING_INTERVAL_MS * 2) {
          this._lastServerActivity = now;
        }
        this._lastPingAt = now;
        if (now - this._lastServerActivity >= this.silenceTimeoutMs) {
          this._failConnection(ws, CONNECTION_TIMEOUT);
          return;
        }
        try { ws.send(encodeMessage({ type: C2S.PING, t: now })); }
        catch { this._failConnection(ws, CONNECTION_TIMEOUT); }
      }
    }, PING_INTERVAL_MS);
  }

  _stopPingLoop() {
    this._lastPingAt = null;
    this._lastServerActivity = null;
    if (this._pingTimer !== null) {
      this.clock.clearInterval(this._pingTimer);
      this._pingTimer = null;
    }
  }

  _scheduleReconnect(detail = "") {
    if (this.state === NET_STATE.AUTH_TERMINATED || this._reconnectTimer !== null) return;
    this._transition(NET_STATE.RECONNECT_WAIT, detail);
    if (this.state !== NET_STATE.RECONNECT_WAIT) return;
    const delay = this.resumeUntil ? Math.max(0, Math.min(this._reconnectDelayMs, this.resumeUntil - this.clock.now())) : this._reconnectDelayMs;
    this._reconnectDelayMs = Math.min(this.reconnectMaxMs, Math.round(this._reconnectDelayMs * 1.4));
    this._reconnectTimer = this.clock.setTimeout(() => {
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
          Boolean(prev.roadAssist) !== Boolean(input.roadAssist) ||
          Boolean(prev.serviceBrake) !== Boolean(input.serviceBrake) ||
          Boolean(prev.mapStop) !== Boolean(input.mapStop) ||
          (prev.moveX === undefined) !== (input.moveX === undefined) ||
          (prev.throttle === undefined) !== (input.throttle === undefined) ||
          prev.mobileAccelScale !== input.mobileAccelScale ||
          Boolean(prev.jump) !== Boolean(input.jump) || Boolean(prev.horn) !== Boolean(input.horn)) {
        this.sendInput(prev, prev.dt);
      } else if (input.throttle !== undefined || input.moveX !== undefined) {
        // Blend only the portion of this frame inside the unfinished tick.
        // Direction changes and releases still flush immediately above.
        const used = Math.min(dt, step - prev.dt);
        const duration = prev.dt + used;
        const weight = used / duration;
        const blended = {
          ...sample, dt: duration,
          ...(input.throttle !== undefined ? {
            throttle: prev.throttle + (input.throttle - prev.throttle) * weight,
            steer: prev.steer + (input.steer - prev.steer) * weight,
          } : {}),
          ...(input.moveX !== undefined ? {
            moveX: prev.moveX + (input.moveX - prev.moveX) * weight,
            moveY: prev.moveY + (input.moveY - prev.moveY) * weight,
          } : {}),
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
      ...(input.throttle !== undefined ? {
        throttle: input.throttle, steer: input.steer,
        ...(input.roadAssist ? { roadAssist: true } : {}),
        ...(Number.isFinite(input.mobileAccelScale) ? { mobileAccelScale: input.mobileAccelScale } : {}),
      } : {}),
      ...(input.moveX !== undefined ? { moveX: input.moveX, moveY: input.moveY } : {}),
      ...(input.serviceBrake ? { serviceBrake: true } : {}),
      ...(input.mapStop ? { mapStop: true } : {}),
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
      this.replayFloor = this.pendingInputs.shift().seq;
    }
    this.ws.send(encodeMessage({ type: C2S.INPUT, ...packet }));
    return seq;
  }

  sendAttack(weaponId, heading, shotId, treeAssist) {
    if (this.isOnline) this.ws.send(encodeMessage({ type: C2S.ATTACK, weaponId, heading, shotId, treeAssist }));
  }

  sendVehicleEnter(vehicleId) {
    if (!this.isOnline) return false;
    this.footPose = null;
    // Deliver even the fractional final walking step before the range check.
    if (this.unsentInput) this.sendInput(this.unsentInput, this.unsentInput.dt);
    this.unsentInput = null;
    this.vehicleActionAfterSeq = this.seq;
    this.ws.send(encodeMessage({ type: C2S.VEHICLE_ENTER, vehicleId, actionId: ++this.vehicleActionId }));
    return true;
  }

  sendVehicleExit() {
    if (!this.isOnline) return false;
    this.footPose = null;
    this.unsentInput = null;
    this.vehicleActionAfterSeq = this.seq;
    this.ws.send(encodeMessage({ type: C2S.VEHICLE_EXIT, actionId: ++this.vehicleActionId }));
    return true;
  }

  // Movement alone waits for the ordered request. Keep consuming the rest
  // of each snapshot (damage, remote actors, vehicle deltas and events).
  acceptMovement(self) {
    if (!self) return false;
    const ack = self.lastSeq ?? 0;
    // Never replay a suffix on top of a pose that needs missing history.
    if (ack < this.replayFloor) return false;
    if (self.vehicleActionId != null && self.vehicleActionId < this.confirmedVehicleAction) return false;
    if (this.vehicleActionAfterSeq !== null) {
      // A later input on the same ordered socket is also proof the room
      // passed this request, even on older servers or after rate limiting.
      if (self.vehicleActionId !== this.vehicleActionId && ack <= this.vehicleActionAfterSeq) return false;
      this.vehicleActionAfterSeq = null;
    }
    if (self.vehicleActionId != null) this.confirmedVehicleAction = self.vehicleActionId;
    this.footPose = self.mode === PLAYER_MODE.ON_FOOT || self.mode === PLAYER_MODE.SWIMMING ? self : null;
    return true;
  }

  // A stalled browser can drain several snapshots before the next frame.
  // Only replay the most recent walk, once, against the latest obstacles.
  takeFootPose() {
    const pose = this.footPose;
    this.footPose = null;
    return pose;
  }

  sendDevSpawnCar() {
    if (!this.isOnline) return false;
    this.unsentInput = null;
    this.ws.send(encodeMessage({ type: C2S.DEV_SPAWN_CAR }));
    return true;
  }

  sendDevWorldTime(worldTime) {
    if (!this.isOnline) return false;
    this.ws.send(encodeMessage({ type: C2S.DEV_WORLD_TIME, worldTime }));
    return true;
  }

  sendMissionAction(action, missionId, choice = null) {
    if (!this.isOnline) return false;
    const interaction = action === "interact" || action === "choose";
    if (interaction && this.visitId) this.flushInteriorInput();
    this.ws.send(encodeMessage({
      type: C2S.MISSION_ACTION, action, missionId,
      ...(choice?.requestId && ["phone_resume","phone_restart","phone_start","phone_reset"].includes(action) ? {requestId:choice.requestId} : {}),
      ...(choice && interaction ? {
        stepId: choice.stepId,
        ...(action === "choose" ? { optionId: choice.optionId } : {}),
        ...(choice.visitId ? { visitId: choice.visitId } : {}),
      } : {}),
    }));
    return true;
  }

  sendCollectionAction(payload) {
    if (!this.isOnline) return false;
    this.flushInteriorInput();
    this.ws.send(encodeMessage({type:C2S.COLLECTION_ACTION,...payload,visitId:this.visitId}));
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
    this.footPose = null;
    this.visitId = visitId;
    this.indoorSteps = [];
    this.indoorTime = 0;
  }

  recordInteriorInput(input, azimuth, dt, moving) {
    if (!this.visitId || !this.isOnline || dt <= 0) return;
    const keys = (+!!input.up) | (input.down<<1) | (input.left<<2) | (input.right<<3) | (input.sprint<<4);
    if (!(keys & 15) && !moving && !this.indoorSteps.length) return;
    this.indoorSteps.push(input.moveX === undefined ? [dt, azimuth, keys]
      : [dt, azimuth, keys, input.moveX, input.moveY]);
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

  sendInteriorEnter(doorId, { viaGarage = false, bayIndex = null } = {}) {
    if (!this.isOnline) return false;
    this.unsentInput = null;
    this.ws.send(encodeMessage({
      type: C2S.INTERIOR_ENTER,
      doorId,
      ...(viaGarage ? { viaGarage: true } : {}),
      ...(Number.isInteger(bayIndex) ? { bayIndex } : {}),
    }));
    return true;
  }

  sendInteriorExit({ vehicleId = null } = {}) {
    if (!this.isOnline) return false;
    this.unsentInput = null;
    this.flushInteriorInput();
    this.ws.send(encodeMessage({ type: C2S.INTERIOR_EXIT, visitId:this.visitId, ...(vehicleId != null ? { vehicleId } : {}) }));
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

  chatControl(action, fields) {
    if (!this.isOnline) return false;
    this.ws.send(encodeMessage({ type: C2S.CHAT_CONTROL, action, ...fields }));
    return true;
  }

  sendChat(text, friendsOnly = false) {
    if (!this.isOnline) return false;
    const clean = String(text ?? "")
      .replace(/[\r\n\t]+/g, " ")
      .trim()
      .slice(0, 140);
    if (!clean) return false;
    this.ws.send(encodeMessage({ type: C2S.CHAT, text: clean, friendsOnly }));
    return true;
  }

  acknowledge(lastSeq) {
    if (!lastSeq) return;
    this.replayFloor = Math.max(this.replayFloor, lastSeq);
    while (this.pendingInputs.length > 0 && this.pendingInputs[0].seq <= lastSeq) {
      this.pendingInputs.shift();
    }
  }

  disconnect() {
    this._clearConnectionTimer();
    this._stopPingLoop();
    this._clearResumeTimer();
    if (this._reconnectTimer !== null) {
      this.clock.clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    const ws = this.ws;
    if (ws) this._dropConnection(ws);
    this._sentInitialTicket = false;
    this._transition(NET_STATE.DISCONNECTED);
    if (ws) {
      try { ws.close(); } catch {}
    }
  }
}
