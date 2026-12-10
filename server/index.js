import { extname, resolve } from "path";
import { loadConfig } from "./config.js";
import { createStore } from "./db/store.js";
import { GameRoom } from "./world/room.js";
import { C2S, S2C, decodeMessage, encodeMessage } from "../shared/protocol.js";

const ROOT = resolve(import.meta.dir, "..");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

export async function createGameServer(overrides = {}) {
  const config = { ...loadConfig(), ...overrides };
  const store = overrides.store || createStore({ databaseUrl: config.databaseUrl });
  await store.init();

  const room = new GameRoom({
    roomId: config.roomId,
    maxPlayers: config.maxPlayers,
    tickRate: config.tickRate,
    snapshotRate: config.snapshotRate,
    interestRadius: config.interestRadius,
    checkpointIntervalMs: config.checkpointIntervalMs,
    store,
    colliders: overrides.colliders || [],
  });
  room.start();

  const startedAt = Date.now();

  const server = Bun.serve({
    port: config.port,
    async fetch(req, srv) {
      const url = new URL(req.url);

      if (url.pathname === "/health") {
        const mem = process.memoryUsage();
        return Response.json({
          ok: true,
          dbMode: store.mode,
          uptimeSec: Math.round((Date.now() - startedAt) / 1000),
          memoryMb: Number((mem.rss / (1024 * 1024)).toFixed(1)),
          ...room.getStats(),
        });
      }

      if (url.pathname === "/ws") {
        const upgraded = srv.upgrade(req, { data: { playerId: null } });
        if (upgraded) return undefined;
        return new Response("WebSocket upgrade failed", { status: 400 });
      }

      if (config.serveStatic) {
        const relPath = decodeURIComponent(url.pathname === "/" ? "/game.html" : url.pathname);
        const filePath = resolve(ROOT, "." + relPath);
        if (!filePath.startsWith(ROOT)) {
          return new Response("Forbidden", { status: 403 });
        }
        const file = Bun.file(filePath);
        if (await file.exists()) {
          const ext = extname(filePath).toLowerCase();
          return new Response(file, {
            headers: { "Content-Type": MIME[ext] || "application/octet-stream" },
          });
        }
      }

      return new Response("Not Found", { status: 404 });
    },
    websocket: {
      async message(ws, raw) {
        const msg = decodeMessage(raw);
        if (!msg) return;

        if (msg.type === C2S.JOIN) {
          if (ws.data.playerId) return;
          const requestedId =
            typeof msg.playerId === "string" && msg.playerId.trim()
              ? msg.playerId.trim().slice(0, 48)
              : crypto.randomUUID();

          const res = await room.addPlayer({
            id: requestedId,
            username: msg.username,
            sendFn: (payload) => ws.send(payload),
            closeFn: (code, reason) => ws.close(code, reason),
          });

          if (!res.ok) {
            ws.send(encodeMessage({ type: S2C.ERROR, code: res.code, message: res.message }));
            ws.close(1013, res.code);
            return;
          }

          ws.data.playerId = res.player.id;
          ws.send(encodeMessage(res.welcomePayload));
          return;
        }

        const playerId = ws.data.playerId;
        if (!playerId) return;

        if (msg.type === C2S.INPUT) {
          room.enqueueInput(playerId, msg);
        } else if (msg.type === C2S.PING) {
          ws.send(encodeMessage({ type: S2C.PONG, t: msg.t, serverTime: Date.now() }));
        } else if (msg.type === C2S.CHAT) {
          room.broadcastNearbyChat(playerId, msg.text);
        }
      },
      async close(ws) {
        const playerId = ws.data?.playerId;
        if (playerId) {
          ws.data.playerId = null;
          await room.removePlayer(playerId);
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
      await room.stop();
      server.stop(true);
      await store.close();
    },
  };
}

if (import.meta.main) {
  const srv = await createGameServer();
  console.log(
    `[vice-key-mmo] Room=${srv.room.roomId} Cap=${srv.room.maxPlayers} DB=${srv.store.mode} HTTP=${srv.url} WS=${srv.wsUrl}`
  );

  const shutdown = async () => {
    console.log("\n[vice-key-mmo] Shutting down gracefully...");
    await srv.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
