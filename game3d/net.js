import { C2S, S2C, decodeMessage, encodeMessage } from "../shared/protocol.js";

function resolveDefaultWsUrl() {
  if (typeof window === "undefined") return "ws://localhost:3001/ws";
  const params = new URLSearchParams(window.location.search);
  const override = params.get("ws");
  if (override) return override;

  const apiUrl = window.__GAME_CONFIG__?.apiUrl;
  if (apiUrl) {
    try {
      const u = new URL(apiUrl);
      u.protocol = u.protocol === "https:" ? "wss:" : "ws:";
      u.pathname = "/ws";
      u.search = "";
      return u.toString();
    } catch {}
  }

  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const host = window.location.hostname || "localhost";
  if (window.location.port && window.location.port !== "5173") {
    return `${proto}//${window.location.host}/ws`;
  }
  return `${proto}//${host}:3001/ws`;
}
export class NetClient {
  constructor({ wsUrl = resolveDefaultWsUrl(), token = "", onWelcome, onSnapshot, onStatusChange, onAuthClosed } = {}) {
    this.wsUrl = wsUrl;
    this.token = token;
    this.onAuthClosed = onAuthClosed || (() => {});
    this.onWelcome = onWelcome || (() => {});
    this.onSnapshot = onSnapshot || (() => {});
    this.onStatusChange = onStatusChange || (() => {});

    this.playerId = "";
    this.username = "";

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
      const sep = this.wsUrl.includes("?") ? "&" : "?";
      ws = new WebSocket(`${this.wsUrl}${sep}token=${encodeURIComponent(this.token)}`);
    } catch {
      this._scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.addEventListener("open", () => {
      this._reconnectDelayMs = 2000;
      ws.send(encodeMessage({ type: C2S.JOIN }));
      this._startPingLoop();
    });

    ws.addEventListener("message", (ev) => {
      const msg = decodeMessage(ev.data);
      if (!msg) return;

      if (msg.type === S2C.WELCOME) {
        this.playerId = msg.playerId;
        this.self = msg.self || null;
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

    ws.addEventListener("close", (ev) => {
      this._stopPingLoop();
      if (this.ws === ws) this.ws = null;
      if (ev && (ev.code === 4001 || ev.code === 4002)) {
        this._stopped = true;
        this._setStatus("offline", ev.code === 4001 ? "auth" : "taken over");
        this.onAuthClosed(ev.code, ev.reason || "");
        return;
      }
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
