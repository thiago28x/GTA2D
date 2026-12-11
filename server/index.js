import { extname, resolve, sep } from "path";
import { loadConfig } from "./config.js";
import { createStore } from "./db/store.js";
import { GameRoom } from "./world/room.js";
import { createAuthService } from "./auth/auth-service.js";
import { createAuthRoutes } from "./http/auth-routes.js";
import { createAdminRoutes } from "./http/admin-routes.js";
import { bearer, corsHeaders, err } from "./http/util.js";
import { createRateLimiter } from "./realtime/rate-limiter.js";
import { buildIslandStaticLayout } from "../shared/island-layout.js";
import {
  C2S,
  S2C,
  NET_DEFAULTS,
  PROTOCOL_VERSION,
  decodeMessage,
  encodeMessage,
} from "../shared/protocol.js";

const ROOT = resolve(import.meta.dir, "..");
const ROOT_PREFIX = ROOT.endsWith(sep) ? ROOT : ROOT + sep;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
};

const PUBLIC_ROOT_FILES = new Set([
  "game.html",
  "landing.html",
  "setup.html",
  "setup.js",
  "admin.html",
  "admin.js",
  "index.html",
]);

const PUBLIC_STATIC_DIRS = new Set([
  "assets",
  "buildings3d",
  "cars3d",
  "css",
  "data",
  "game3d",
  "js",
  "npcs3d",
  "shared",
]);

function isLoopbackIp(ip) {
  return ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
}

function resolveClientIp(req, srv, trustProxy) {
  const direct = srv.requestIP(req)?.address || "unknown";
  if (!trustProxy || !isLoopbackIp(direct)) return direct;
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return direct;
}

function resolvePublicOrigin(req, url, config) {
  if (config.apiUrl) return config.apiUrl;
  if (config.trustProxy) {
    const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const host = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || req.headers.get("host")?.trim();
    if (proto && host) return `${proto}://${host}`;
  }
  return url.origin;
}

function isAllowedStaticPath(relPath) {
  if (!relPath.startsWith("/") || relPath.includes("\\") || relPath.includes("\0")) return false;
  const parts = relPath.slice(1).split("/");
  if (parts.length === 0 || parts.some((p) => !p || p === "." || p === ".." || p.startsWith("."))) {
    return false;
  }
  if (parts.length === 1) return PUBLIC_ROOT_FILES.has(parts[0]);
  return PUBLIC_STATIC_DIRS.has(parts[0]);
}

// Explicit server-side WebSocket connection lifecycle state machine
const SOCKET_STATE = {
  HANDSHAKING: "handshaking",
  JOINING: "joining",
  ACTIVE: "active",
  ABORTED: "aborted",
  CLOSING: "closing",
  CLOSED: "closed",
};

export async function createGameServer(overrides = {}) {
  const config = { ...loadConfig(), ...overrides };
  const store = overrides.store || createStore({ databaseUrl: config.databaseUrl });
  await store.init();

  const layout =
    overrides.colliders !== undefined || overrides.parkedVehicles !== undefined
      ? { colliders: overrides.colliders || [], initialParkedVehicles: overrides.parkedVehicles || [] }
      : buildIslandStaticLayout();

  const room = new GameRoom({
    roomId: config.roomId,
    maxPlayers: config.maxPlayers,
    tickRate: config.tickRate,
    snapshotRate: config.snapshotRate,
    interestRadius: config.interestRadius,
    checkpointIntervalMs: config.checkpointIntervalMs,
    store,
    colliders: layout.colliders,
    parkedVehicles: layout.initialParkedVehicles,
    trafficCount: overrides.trafficCount !== undefined ? overrides.trafficCount : 20,
  });
  room.start();

  const auth = createAuthService({ store, adminEmails: config.adminEmails, devMode: config.devMode });
  const sockets = new Map(); // playerId -> active ws
  const pendingJoins = new Map(); // playerId -> joining ws
  const pendingRemovals = new Map(); // playerId -> Promise (prevents checkpoint vs load race)

  function clearHandshakeTimer(ws) {
    if (ws.data?.handshakeTimer) {
      clearTimeout(ws.data.handshakeTimer);
      ws.data.handshakeTimer = null;
    }
  }

  function scheduleRemovePlayer(playerId) {
    const prev = pendingRemovals.get(playerId) || Promise.resolve();
    const p = prev
      .then(() => room.removePlayer(playerId))
      .catch(() => {})
      .finally(() => {
        if (pendingRemovals.get(playerId) === p) pendingRemovals.delete(playerId);
      });
    pendingRemovals.set(playerId, p);
    return p;
  }

  const kickPlayer = (id, code, reason) => {
    let kicked = false;
    const pending = pendingJoins.get(id);
    if (pending) {
      pendingJoins.delete(id);
      pending.data.state = SOCKET_STATE.ABORTED;
      clearHandshakeTimer(pending);
      try { pending.close(code, reason); } catch {}
      kicked = true;
    }
    const ws = sockets.get(id);
    if (ws) {
      sockets.delete(id);
      ws.data.state = SOCKET_STATE.CLOSING;
      ws.data.playerId = null;
      clearHandshakeTimer(ws);
      try { ws.close(code, reason); } catch {}
      scheduleRemovePlayer(id);
      kicked = true;
    }
    return kicked;
  };

  const online = { has: (id) => sockets.has(id), count: () => sockets.size };
  const authRoutes = createAuthRoutes({ auth, kickPlayer });
  const adminRoutes = createAdminRoutes({ auth, store, online, kickPlayer });
  const wsMsgLimit = 120; // messages per second per socket
  const chatLimiter = createRateLimiter({ max: 2, windowMs: 1000 }); // 2 chat messages/sec per player
  const startedAt = Date.now();

  const server = Bun.serve({
    hostname: config.host,
    port: config.port,
    async fetch(req, srv) {
      const url = new URL(req.url);
      const cors = corsHeaders(req, config);
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

      if (url.pathname === "/health") {
        const directIp = srv.requestIP(req)?.address || "";
        const stats = room.getStats();
        let detailed = isLoopbackIp(directIp) && !req.headers.get("x-forwarded-for") && !req.headers.get("cf-connecting-ip");
        if (!detailed) {
          const token = bearer(req);
          if (token) {
            const u = await auth.authenticate(token);
            if (u?.role === "admin") detailed = true;
          }
        }
        if (!detailed) {
          return Response.json({ ok: true, players: stats.players }, { headers: cors });
        }
        const mem = process.memoryUsage();
        return Response.json(
          {
            ok: true,
            dbMode: store.mode,
            uptimeSec: Math.round((Date.now() - startedAt) / 1000),
            memoryMb: Number((mem.rss / (1024 * 1024)).toFixed(1)),
            ...stats,
          },
          { headers: cors }
        );
      }

      try {
        const ip = resolveClientIp(req, srv, config.trustProxy);
        const res = (await authRoutes(req, url, cors, ip)) || (await adminRoutes(req, url, cors));
        if (res) return res;
      } catch (e) {
        console.error("[http] error", e);
        return err(500, "server_error", "Internal error.", cors);
      }

      if (url.pathname === "/ws") {
        const user = await auth.authenticate(url.searchParams.get("token"));
        if (!user) return new Response("Unauthorized", { status: 401, headers: cors });
        const upgraded = srv.upgrade(req, {
          data: {
            state: SOCKET_STATE.HANDSHAKING,
            playerId: null,
            user,
            handshakeTimer: null,
            win: { t: 0, n: 0 },
          },
        });
        if (upgraded) return undefined;
        return new Response("WebSocket upgrade failed", { status: 400 });
      }

      if (config.serveStatic) {
        let relPath;
        try {
          relPath = decodeURIComponent(url.pathname === "/" ? "/game.html" : url.pathname);
        } catch {
          return new Response("Bad Request", { status: 400 });
        }
        if (!isAllowedStaticPath(relPath)) {
          return new Response("Forbidden", { status: 403 });
        }
        const filePath = resolve(ROOT, "." + relPath);
        if (!filePath.startsWith(ROOT_PREFIX)) {
          return new Response("Forbidden", { status: 403 });
        }
        const file = Bun.file(filePath);
        if (await file.exists()) {
          const ext = extname(filePath).toLowerCase();
          const contentType = MIME[ext] || "application/octet-stream";
          if (ext === ".html") {
            const html = await file.text();
            const gameConfig = {
              version: config.gameVersion,
              devMode: config.devMode,
              apiUrl: resolvePublicOrigin(req, url, config),
            };
            const serialized = JSON.stringify(gameConfig).replace(/</g, "\\u003c");
            const configScript = `<script>window.__GAME_CONFIG__ = ${serialized};</script>\n`;
            const injected = html.includes("</head>")
              ? html.replace("</head>", `${configScript}</head>`)
              : configScript + html;
            return new Response(injected, {
              headers: {
                "Content-Type": contentType,
                "Cache-Control": "no-store, must-revalidate",
              },
            });
          }
          return new Response(file, {
            headers: { "Content-Type": contentType },
          });
        }
      }

      return new Response("Not Found", { status: 404 });
    },
    websocket: {
      maxPayloadLength: 8192,
      open(ws) {
        ws.data.handshakeTimer = setTimeout(() => {
          if (ws.data.state === SOCKET_STATE.HANDSHAKING) {
            ws.data.state = SOCKET_STATE.CLOSING;
            try { ws.close(4008, "handshake_timeout"); } catch {}
          }
        }, NET_DEFAULTS.HANDSHAKE_TIMEOUT_MS);
      },
      async message(ws, raw) {
        if (ws.data.state === SOCKET_STATE.CLOSING || ws.data.state === SOCKET_STATE.CLOSED || ws.data.state === SOCKET_STATE.ABORTED) {
          return;
        }
        const now = Date.now();
        const w = ws.data.win;
        if (now - w.t >= 1000) {
          w.t = now;
          w.n = 0;
        }
        if (++w.n > wsMsgLimit) {
          if (w.n > wsMsgLimit * 4) ws.close(1008, "rate_limited");
          return;
        }
        const msg = decodeMessage(raw);
        if (!msg) return;

        if (msg.type === C2S.JOIN) {
          // Only valid from HANDSHAKING — prevents concurrent duplicate JOIN races
          if (ws.data.state !== SOCKET_STATE.HANDSHAKING) return;
          if (msg.protocol !== undefined && Number(msg.protocol) !== PROTOCOL_VERSION) {
            ws.data.state = SOCKET_STATE.CLOSING;
            ws.send(encodeMessage({ type: S2C.ERROR, code: "PROTOCOL_MISMATCH", message: `Expected protocol v${PROTOCOL_VERSION}.` }));
            ws.close(1008, "protocol_mismatch");
            return;
          }

          clearHandshakeTimer(ws);
          const user = ws.data.user;
          const alreadyOccupying = sockets.has(user.id) || pendingJoins.has(user.id);
          if (!alreadyOccupying && sockets.size + pendingJoins.size >= room.maxPlayers) {
            ws.data.state = SOCKET_STATE.CLOSING;
            ws.send(encodeMessage({ type: S2C.ERROR, code: "ROOM_FULL", message: `Room is full (${room.maxPlayers}/${room.maxPlayers}).` }));
            ws.close(1013, "ROOM_FULL");
            return;
          }

          // Synchronously take over any previous active or pending socket for this account
          kickPlayer(user.id, 4002, "taken_over");

          // Transition synchronously BEFORE any await
          ws.data.state = SOCKET_STATE.JOINING;
          pendingJoins.set(user.id, ws);

          // Wait for any in-flight disconnect checkpoint to flush before loading fresh state
          const inflightRemoval = pendingRemovals.get(user.id);
          if (inflightRemoval) await inflightRemoval;

          // Abort cleanly if socket closed or was superseded during await
          if (ws.data.state !== SOCKET_STATE.JOINING || pendingJoins.get(user.id) !== ws) {
            if (pendingJoins.get(user.id) === ws) pendingJoins.delete(user.id);
            return;
          }

          const res = await room.addPlayer({
            id: user.id,
            username: user.username,
            profile: user,
            sendFn: (payload) => ws.send(payload),
            closeFn: (code, reason) => ws.close(code, reason),
          });

          // Re-check after DB await to guarantee zero ghost players
          if (ws.data.state !== SOCKET_STATE.JOINING || pendingJoins.get(user.id) !== ws) {
            if (pendingJoins.get(user.id) === ws) pendingJoins.delete(user.id);
            if (res.ok && !sockets.has(user.id)) {
              scheduleRemovePlayer(user.id);
            }
            return;
          }

          pendingJoins.delete(user.id);

          if (!res.ok) {
            ws.data.state = SOCKET_STATE.CLOSING;
            ws.send(encodeMessage({ type: S2C.ERROR, code: res.code, message: res.message }));
            ws.close(1013, res.code);
            return;
          }

          ws.data.state = SOCKET_STATE.ACTIVE;
          ws.data.playerId = res.player.id;
          sockets.set(res.player.id, ws);
          ws.send(encodeMessage(res.welcomePayload));
          return;
        }

        if (ws.data.state !== SOCKET_STATE.ACTIVE || !ws.data.playerId) return;
        const playerId = ws.data.playerId;

        if (msg.type === C2S.INPUT) {
          room.enqueueInput(playerId, msg);
        } else if (msg.type === C2S.VEHICLE_ENTER) {
          room.handleVehicleEnter(playerId, msg.vehicleId);
        } else if (msg.type === C2S.VEHICLE_EXIT) {
          room.handleVehicleExit(playerId);
        } else if (msg.type === C2S.PING) {
          ws.send(encodeMessage({ type: S2C.PONG, t: msg.t, serverTime: Date.now() }));
        } else if (msg.type === C2S.CHAT) {
          if (!chatLimiter.check(playerId)) return;
          room.broadcastGlobalChat(playerId, msg.text);
        }
      },
      async close(ws) {
        clearHandshakeTimer(ws);
        const prevState = ws.data?.state;
        const playerId = ws.data?.playerId;
        const userId = ws.data?.user?.id;

        if (prevState === SOCKET_STATE.JOINING) {
          ws.data.state = SOCKET_STATE.ABORTED;
          if (userId && pendingJoins.get(userId) === ws) {
            pendingJoins.delete(userId);
          }
          return;
        }

        ws.data.state = SOCKET_STATE.CLOSED;
        if (playerId) {
          ws.data.playerId = null;
          if (sockets.get(playerId) === ws) {
            sockets.delete(playerId);
            await scheduleRemovePlayer(playerId);
          }
        }
      },
    },
  });

  const port = server.port;
  return {
    server,
    room,
    store,
    port,
    url: `http://127.0.0.1:${port}`,
    wsUrl: `ws://127.0.0.1:${port}/ws`,
    async stop() {
      for (const ws of sockets.values()) {
        clearHandshakeTimer(ws);
        try { ws.close(1001, "shutdown"); } catch {}
      }
      sockets.clear();
      pendingJoins.clear();
      await room.stop();
      server.stop(true);
      await store.close();
    },
  };
}

if (import.meta.main) {
  const srv = await createGameServer();
  console.log(
    `[vice-key-mmo] Room=${srv.room.roomId} Cap=${srv.room.maxPlayers} DB=${srv.store.mode} Vehicles=${srv.room.vehicles.vehicles.size} Colliders=${srv.room.colliders.length} HTTP=${srv.url} WS=${srv.wsUrl}`
  );

  const shutdown = async () => {
    console.log("\n[vice-key-mmo] Shutting down gracefully...");
    await srv.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
