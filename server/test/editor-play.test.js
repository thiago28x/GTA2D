import { expect, test } from "bun:test";
import { createGameServer } from "../index.js";
import { C2S, S2C, PROTOCOL_VERSION } from "../../shared/protocol.js";
import { buildJoinUrl, resolveDefaultWsUrl } from "../../game3d/socket-endpoint.js";

async function joinWs(wsUrl, regionId) {
  const socket = new WebSocket(wsUrl);
  try {
    const welcome = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("WS join timed out")), 8000);
      socket.addEventListener("open", () => {
        socket.send(JSON.stringify({ type: C2S.JOIN, protocol: PROTOCOL_VERSION, regionId }));
      });
      socket.addEventListener("error", () => {
        clearTimeout(timer);
        reject(new Error("WS error"));
      }, { once: true });
      socket.addEventListener("message", (event) => {
        const msg = JSON.parse(event.data);
        if (![S2C.WELCOME, S2C.ERROR].includes(msg.type)) return;
        clearTimeout(timer);
        if (msg.type === S2C.ERROR) reject(new Error(JSON.stringify(msg)));
        else resolve(msg);
      });
    });
    return { socket, welcome };
  } catch (err) {
    socket.close();
    throw err;
  }
}

test("editor Play grabs first admin user, works on 0.0.0.0 local dev, and spawns near camera center even on locked/disabled regions", async () => {
  const server = await createGameServer({
    host: "0.0.0.0",
    port: 0,
    serveStatic: true,
    apiUrl: "",
    databaseUrl: "",
    trustProxy: false,
    devMode: true,
    trafficCount: 0,
    cpuSoftCapPct: 101,
    cpuHardCapPct: 101,
    enabledRegions: { "vice-key-1": true, "mangrove-bay-2": false },
    localDev: {
      checkout: { root: process.cwd(), branch: "test" },
      reload: { inject: (html) => html },
    },
  });
  const baseUrl = `http://127.0.0.1:${server.port}`;
  let socket;
  try {
    // 1. Works even on an empty database by creating an onboarded admin user.
    const emptyRes = await fetch(`${baseUrl}/__editor-play`, { method: "POST" });
    expect(emptyRes.status).toBe(200);
    const emptySession = await emptyRes.json();
    expect(typeof emptySession.token).toBe("string");
    expect(emptySession.user.role).toBe("admin");
    expect(emptySession.user.onboarded).toBe(true);
    expect(emptySession.user.isImpersonation).toBe(true);

    // 2. When a non-admin player and multiple admins exist, always grabs the first non-banned admin.
    const playerSignup = await fetch(`${baseUrl}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "regular@example.test", password: "Password123!", username: "RegularUser" }),
    });
    expect(playerSignup.status).toBe(200);
    const secondAdminSignup = await fetch(`${baseUrl}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin2@example.test", password: "Password123!", username: "SecondAdmin" }),
    });
    expect(secondAdminSignup.status).toBe(200);
    const secondAdmin = (await secondAdminSignup.json()).user;
    await server.store.setRole(secondAdmin.id, "admin");

    const playRes = await fetch(`${baseUrl}/__editor-play`, { method: "POST" });
    expect(playRes.status).toBe(200);
    const session = await playRes.json();
    expect(session.user.id).toBe(emptySession.user.id);
    expect(session.user.role).toBe("admin");

    // 3. Rejects proxied requests.
    const proxied = await fetch(`${baseUrl}/__editor-play`, {
      method: "POST",
      headers: { "X-Forwarded-For": "203.0.113.10" },
    });
    expect(proxied.status).toBe(403);

    // 4. Socket endpoint forwards editorPlay and spawn coords, and buildJoinUrl strips them on resume.
    const pageUrl = new URL(`${baseUrl}/game.html?regionId=mangrove-bay-2&editorPlay=1&spawnX=10&spawnZ=12&spawnHeading=1.25`);
    const wsUrl = resolveDefaultWsUrl({ location: pageUrl, __GAME_CONFIG__: { apiUrl: baseUrl } });
    expect(new URL(wsUrl).searchParams.get("editorPlay")).toBe("1");
    expect(new URL(wsUrl).searchParams.get("spawnX")).toBe("10");
    expect(new URL(buildJoinUrl(wsUrl, "mangrove-bay-2")).searchParams.has("editorPlay")).toBe(false);

    // 5. Joining a disabled + higher-level region with editorPlay=1 and spawnX/spawnZ succeeds and spawns near target.
    const targetRegion = "mangrove-bay-2";
    const roadPoint = server.roomRegistry.layoutFactory(targetRegion).map.roads.paths[0].points[0];
    const joinUrl = `${baseUrl.replace("http:", "ws:")}/ws?regionId=${targetRegion}&editorPlay=1&spawnX=${roadPoint[0]}&spawnZ=${roadPoint[1]}&spawnHeading=0.5&token=${encodeURIComponent(session.token)}`;
    const joined = await joinWs(joinUrl, targetRegion);
    socket = joined.socket;
    expect(joined.welcome.regionId).toBe(targetRegion);
    const self = joined.welcome.players?.find((p) => p.n === joined.welcome.you) || joined.welcome.self || joined.welcome;
    expect(Math.hypot((self.x ?? 0) - roadPoint[0], (self.z ?? 0) - roadPoint[1])).toBeLessThan(20);
  } finally {
    socket?.close();
    await server.stop();
  }
}, 20000);

test("editor Play endpoint is forbidden in production mode", async () => {
  const server = await createGameServer({
    host: "127.0.0.1",
    port: 0,
    serveStatic: true,
    apiUrl: "",
    databaseUrl: "",
    trustProxy: false,
    devMode: false,
    trafficCount: 0,
  });
  try {
    const res = await fetch(`${server.url}/__editor-play`, { method: "POST" });
    expect(res.status).toBe(403);
  } finally {
    await server.stop();
  }
});
