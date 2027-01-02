import { expect, test } from "bun:test";
import { resolve, join } from "node:path";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { validateIslandMap } from "../../shared/island-map-schema.js";
import { writeIslandMapFile } from "../world/map-writer.js";
import { createGameServer } from "../index.js";
import { createLocalMissionStudio } from "../local-mission-studio.js";
import { createItemsLabRoutes } from "../http/items-lab-routes.js";
import { C2S, S2C, PROTOCOL_VERSION } from "../../shared/protocol.js";
import { resolveDefaultWsUrl } from "../../game3d/socket-endpoint.js";

const root = resolve(import.meta.dir, "../..");
const prefix = "/__mission-sandbox";
const base = { host: "127.0.0.1", port: 0, databaseUrl: "", serveStatic: true, trustProxy: false,
  trafficCount: 0, cpuSoftCapPct: 101, cpuHardCapPct: 101, enabledRegions: { "vice-key-1": true },
};

async function joinStudio(url) {
  const socket = new WebSocket(url);
  try {
    const welcome = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Studio socket did not join")), 5000);
      socket.addEventListener("open", () => socket.send(JSON.stringify({ type: C2S.JOIN, protocol: PROTOCOL_VERSION })));
      socket.addEventListener("error", () => { clearTimeout(timer); reject(new Error("Studio socket failed")); }, { once: true });
      socket.addEventListener("message", event => {
        const msg = JSON.parse(event.data);
        if (![S2C.WELCOME, S2C.ERROR].includes(msg.type)) return;
        clearTimeout(timer);
        if (msg.type === S2C.ERROR) reject(new Error(JSON.stringify(msg)));
        else resolve(msg);
      });
    });
    return { socket, welcome };
  } catch (e) { socket.close(); throw e; }
}

test("same dev listener keeps the game, editor, Items Lab and mounted story state separate", async () => {
  let calls = 0, disposable;
  const missionStudioRouter = createLocalMissionStudio({ root, branch: "test", config: base,
    async createRuntime(options) { calls++; return disposable = await createGameServer(options); },
  });
  const server = await createGameServer({
    ...base, devMode: true, localDev: { checkout: { root, branch: "test" },
      reload: { inject: html => html }, missionStudioRouter, itemsLabRoutes: createItemsLabRoutes({ root }) },
  });
  let connection;
  try {
    const req = (path, options) => fetch(server.url + path, options);
    expect((await req("/items.html")).ok).toBe(true);
    expect((await req("/api/items-lab")).ok).toBe(true);
    expect((await req("/map-editor.html")).ok).toBe(true);
    const regular = await (await req("/game.html")).text();
    expect(regular).not.toContain('"missionStudio":true');
    expect(calls).toBe(0);
    expect((await req(prefix + "/__mission-studio/catalog", { headers: { "X-Forwarded-For": "127.0.0.1" } })).status).toBe(404);
    expect(calls).toBe(0);

    const studio = await (await req("/missions.html")).text();
    expect(studio).toContain('"missionStudio":true');
    expect(studio).toContain('"apiUrl":"' + server.url + prefix + '"');
    const editor = await (await req("/__mission-editor")).json();
    expect(editor.catalog.missions.some(m => m.id === "dockside_drop")).toBe(true);
    expect((await req("/__mission-editor", { headers: { Origin: "https://example.org" } })).status).toBe(404);
    expect(calls).toBe(0);
    const hosted = await (await req("/game.html?missionStudio=1")).text();
    expect(hosted).toContain('"docksidePlaytest":true');
    const playable = await (await req(prefix + "/data/island-maps/vice-key-1.json")).json();
    expect(validateIslandMap(playable, "vice-key-1").ok).toBe(true);
    expect(calls).toBe(1);
    expect(disposable.server).toBeNull();
    expect(disposable.store).not.toBe(server.store);
    expect(disposable.store.mode).toBe("memory");
    expect((await req(prefix + "/__save-map/vice-key-1", { method: "PUT" })).status).toBe(404);
    expect((await req(prefix + "/api/shop/checkout", { method: "POST" })).status).toBe(404);
    expect((await req("/__dockside-playtest", { method: "POST" })).status).toBe(404);
    const catalog = await (await req(prefix + "/__mission-studio/catalog")).json();
    expect(catalog.missions.map(m => m.id)).toContain("dockside_drop");
    const profile = await (await req(prefix + "/__dockside-playtest", { method: "POST" })).json();
    const headers = { Authorization: "Bearer " + profile.token, "Content-Type": "application/json" };
    expect((await req("/me", { headers })).status).toBe(401);
    const location = new URL(server.url + "/game.html?missionStudio=1&ws=ws://localhost:9999/ws");
    const ws = resolveDefaultWsUrl({ location, __GAME_CONFIG__: {
      apiUrl: server.url + prefix, missionStudio: true, missionStudioMount: prefix,
    } });
    expect(new URL(ws).pathname).toBe(prefix + "/ws");
    const joined = await joinStudio(ws + "?token=" + profile.token);
    connection = joined.socket;
    expect(joined.welcome.type).toBe(S2C.WELCOME);
    const jump = await req(prefix + "/__mission-studio/control", { method: "POST", headers,
      body: JSON.stringify({ action: "jump", missionId: "dockside_drop", stepId: "delivery" }),
    });
    expect(jump.status).toBe(200);
    expect((await jump.json()).state.run.remainingSec).toBeGreaterThan(45);
    expect(server.room.players.size).toBe(0);
    expect(disposable.room.players.size).toBe(1);
  } finally {
    connection?.close();
    await server.stop();
  }
}, 20000);

test("production cannot mount either local tool, even on a loopback test listener", async () => {
  const server = await createGameServer({ ...base, devMode: false });
  try {
    for (const path of ["/items.html", "/missions.html", "/api/items-lab", prefix + "/__mission-studio/catalog"]) {
      expect((await fetch(server.url + path)).ok).toBe(false);
    }
    expect((await fetch(server.url + "/game.html?missionStudio=1")).headers.get("content-type")).toContain("text/html");
  } finally { await server.stop(); }
}, 10000);

test("refresh picks up atomically saved map bytes while an older Studio snapshot exists", async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "vice-studio-source-"));
  const dataDir = join(tempRoot, "data");
  const storyDir = join(dataDir, "missions");
  const storyFile = join(storyDir, "story-workshop.json");
  mkdirSync(storyDir, { recursive: true });
  copyFileSync(join(root, "data/missions/story-workshop.json"), storyFile);
  const mapsDir = join(dataDir, "island-maps");
  const mapFile = join(mapsDir, "vice-key-1.json");
  mkdirSync(mapsDir, { recursive: true });
  let closed = 0;
  const router = createLocalMissionStudio({ root: tempRoot, branch: "test",
    createRuntime: async ({ localDev }) => ({
      stop: async () => { closed++; },
      transport: { fetch: () => Response.json({ name: localDev.readOnlyMap.name }) },
    }),
  });
  try {
    // The authoring surface works even before the playable map exists.
    const edit = (body) => router.fetch("/__mission-editor", new Request("http://localhost/__mission-editor",
      body ? { method: "PUT", headers: { "Content-Type": "application/json" }, body } : {}),
      { requestIP: () => ({ address: "127.0.0.1" }) });
    const { revision, catalog } = await (await edit()).json();
    catalog.missions.find(m => m.id === "dockside_drop").docksideDialogue = { intro: "Studio test" };
    const body = JSON.stringify({ revision, catalog });
    expect((await edit(body)).ok).toBe(true);
    expect(JSON.parse(readFileSync(storyFile, "utf8"))).toEqual(catalog);
    expect((await edit(body)).status).toBe(409);
    const map = JSON.parse(readFileSync(join(root, "data/island-maps/vice-key-1.json"), "utf8"));
    writeIslandMapFile(mapFile, { ...map, name: "First Studio copy" });
    expect(await (await router.fetch("/__mission-studio/catalog")).json()).toEqual({ name: "First Studio copy" });
    // This is a disposable copy, never the real authored map.
    writeIslandMapFile(mapFile, { ...map, name: "Second Studio copy" });
    expect(await (await router.fetch("/game.html")).json()).toEqual({ name: "First Studio copy" });
    expect(await (await router.fetch("/__mission-studio/catalog")).json()).toEqual({ name: "Second Studio copy" });
    expect(closed).toBe(1);
  } finally {
    await router.stop();
    unlinkSync(storyFile); rmdirSync(storyDir);
    unlinkSync(mapFile);
    rmdirSync(mapsDir); rmdirSync(dataDir); rmdirSync(tempRoot);
  }
});
