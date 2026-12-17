import { expect, test } from "bun:test";
import { createStore } from "../db/store.js";
import { createGameServer } from "../index.js";

test("a crime-stat save preserves legacy island access without awarding points", async () => {
  const store = createStore();
  const identity = { id: "legacy-profile", username: "Legacy Profile",
    spawn: { x: 0, z: 0, heading: 0 }, vehicleModel: "redHatchback" };
  await store.loadOrCreatePlayer(identity);
  await store.updateUser(identity.id, { level: 13 });
  await store.saveCrimeStats(identity.id, { level: 1, points: 4, counters: { missions: 1 } });
  const saved = await store.loadOrCreatePlayer(identity);
  expect(saved.level).toBe(13);
  expect(saved.crime.points).toBe(4);
  expect(saved.crime.counters.missions).toBe(1);
  await store.saveCrimeStats(identity.id, { level: 14, points: 4123, counters: {} });
  expect((await store.loadOrCreatePlayer(identity)).level).toBe(14);
});

test("normal production boot serves the new map and game assets, not workshop routes", async () => {
  const server = await createGameServer({ host: "127.0.0.1", port: 0, serveStatic: true,
    databaseUrl: "", trafficCount: 0, devMode: false, trustProxy: true });
  const viaProxy = { "X-Forwarded-For": "203.0.113.5", "X-Forwarded-Proto": "https" };
  const get = (path, init = {}) => fetch(server.url + path, { ...init, headers: viaProxy });
  try {
    expect((await get("/health")).status).toBe(200);
    const html = await (await get("/game.html")).text();
    expect(html).toContain('import("/v2/game3d/main.js")');
    expect(html).not.toContain('"storyWorkshop":true');
    for (const path of ["/v2/game3d/main.js", "/v2/shared/island-map-schema.js"]) {
      expect((await get(path)).status).toBe(200);
    }
    const res = await get("/data/island-maps/vice-key-1.json");
    expect(res.status).toBe(200);
    const map = await res.json();
    expect(map.objects.some((o) => o.id === "vk-redban-pier")).toBe(true);
    expect((await get("/__dockside-playtest", { method: "POST" })).status).toBe(404);
    expect((await get("/__story-workshop")).status).not.toBe(200);
    expect((await get("/mission-dashboard.html")).status).toBe(403);
    expect((await get("/v2/admin.html")).status).toBe(403);
  } finally {
    await server.stop();
  }
});
