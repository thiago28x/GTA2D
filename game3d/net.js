import { C2S, S2C, decodeMessage, encodeMessage, sanitizeUsername } from "../shared/protocol.js";

const STORAGE_ID_KEY = "vicekey_player_id";
const STORAGE_NAME_KEY = "vicekey_username";

function resolveDefaultWsUrl() {
  if (typeof window === "undefined") return "ws://localhost:3001/ws";
  const params = new URLSearchParams(window.location.search);
  const override = params.get("ws");
  if (override) return override;

  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const host = window.location.hostname || "localhost";
  if (window.location.port && window.location.port !== "5173") {
    return `${proto}//${window.location.host}/ws`;
  }
  return `${proto}//${host}:3001/ws`;
}

function getOrCreateIdentity() {
  let playerId = "";
  let username = "";
  try {
    playerId = localStorage.getItem(STORAGE_ID_KEY) || "";
    username = localStorage.getItem(STORAGE_NAME_KEY) || "";
  } catch {
    // Ignore storage access errors
  }

  if (!playerId) {
    playerId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `guest-${Math.random().toString(36).slice(2, 10)}`;
    try {
      localStorage.setItem(STORAGE_ID_KEY, playerId);
    } catch {}
  }

  if (!username) {
    username = `Driver-${playerId.slice(0, 4).toUpperCase()}`;
    try {
      localStorage.setItem(STORAGE_NAME_KEY, username);
    } catch {}
  }

  return { playerId, username: sanitizeUsername(username) };
}

export class NetClient {
  constructor({ wsUrl = resolveDefaultWsUrl(), onWelcome, onSnapshot, onStatusChange } = {}) {
    this.wsUrl = wsUrl;
    this.onWelcome = onWelcome || (() => {});
    this.onSnapshot = onSnapshot || (() => {});
    this.onStatusChange = onStatusChange || (() => {});

    const identity = getOrCreateIdentity();
    this.playerId = identity.playerId;
    this.username = identity.username;

    this.ws = null;
    this.status = "offline";
    this.rttMs = null;
    this.seq = 0;
    this.pendingInputs = [];
    this.playerCount = 1;

    this._reconnectDelayMs = 2000;
    this._reconnectTimer = null;
    this._pingTimer = null;
    this._stopped = false;
  }

  get isOnline() {
    return this.status === "online" && this.ws?.readyState === WebSocket.OPEN;
  }

  _setStatus(status, detail = "") {
    this.status = status;
    this.onStatusChange({
      status,
      detail,
      rttMs: this.rttMs,
      playerCount: this.playerCount,
    });
  }

  connect() {
    if (this._stopped) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this._setStatus("connecting");
    let ws;
    try {
      ws = new WebSocket(this.wsUrl);
    } catch {
      this._scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.addEventListener("open", () => {
      this._reconnectDelayMs = 2000;
      ws.send(
        encodeMessage({
          type: C2S.JOIN,
          playerId: this.playerId,
          username: this.username,
        })
      );
      this._startPingLoop();
    });

    ws.addEventListener("message", (ev) => {
      const msg = decodeMessage(ev.data);
      if (!msg) return;

      if (msg.type === S2C.WELCOME) {
        this.playerId = msg.playerId;
        this.pendingInputs = [];
        this._setStatus("online");
        this.onWelcome(msg);
      } else if (msg.type === S2C.SNAPSHOT) {
        this.playerCount = msg.playerCount || 1;
        this.acknowledge(msg.self?.lastSeq || 0);
        this.onSnapshot(msg, this.pendingInputs);
        this._setStatus("online");
      } else if (msg.type === S2C.PONG && typeof msg.t === "number") {
        this.rttMs = Math.max(0, Math.round(performance.now() - msg.t));
        this._setStatus("online");
      } else if (msg.type === S2C.ERROR) {
        this._setStatus("offline", msg.message || msg.code);
      }
    });

    ws.addEventListener("close", () => {
      this._stopPingLoop();
      if (this.ws === ws) this.ws = null;
      if (!this._stopped) {
        this._setStatus("offline");
        this._scheduleReconnect();
      }
    });

    ws.addEventListener("error", () => {
      // Close handler handles backoff & status update
    });
  }

  _startPingLoop() {
    this._stopPingLoop();
    this._pingTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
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
    if (this._stopped || this._reconnectTimer) return;
    const delay = this._reconnectDelayMs;
    this._reconnectDelayMs = Math.min(5000, Math.round(this._reconnectDelayMs * 1.4));
    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null;
      this.connect();
    }, delay);
  }

  sendInput(input, dt) {
    if (!this.isOnline) return 0;
    const seq = ++this.seq;
    const packet = {
      seq,
      dt,
      up: Boolean(input.up),
      down: Boolean(input.down),
      left: Boolean(input.left),
      right: Boolean(input.right),
      brake: Boolean(input.brake),
    };
    this.pendingInputs.push(packet);
    if (this.pendingInputs.length > 64) {
      this.pendingInputs.shift();
    }
    this.ws.send(encodeMessage({ type: C2S.INPUT, ...packet }));
    return seq;
  }

  acknowledge(lastSeq) {
    if (!lastSeq) return;
    while (this.pendingInputs.length > 0 && this.pendingInputs[0].seq <= lastSeq) {
      this.pendingInputs.shift();
    }
  }

  disconnect() {
    this._stopped = true;
    this._stopPingLoop();
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this._setStatus("offline");
  }
}
