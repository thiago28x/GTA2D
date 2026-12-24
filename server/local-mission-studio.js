import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { REGIONS } from "../shared/regions.js";
import { DOCKSIDE_REGION } from "../shared/dockside-playtest.js";
import { validateIslandMap } from "../shared/island-map-schema.js";
import { withTravisOpeningAssets } from "../shared/travis-opening-layout.js";

const MOUNT = "/__mission-sandbox";
const ENDPOINTS = new Set([
  "/__dockside-playtest", "/__mission-studio/catalog", "/__mission-studio/state",
  "/__mission-studio/control", "/version", "/ws", "/data/island-maps/vice-key-1.json",
]);

export function createLocalMissionStudio({ root, branch, createRuntime, config = {} }) {
  let snapshot = null, pending = null, closed = false;

  function getRuntime(refresh) {
    if (closed) throw new Error("Studio is shutting down.");
    if (pending) return pending;
    if (snapshot && !refresh) return snapshot.runtime;
    pending = Promise.resolve().then(async () => {
      // Read and close. A JSON import would register this authored file with
      // Bun's Windows watcher and stop the editor's atomic replace.
      const bytes = readFileSync(resolve(root, "data/island-maps/vice-key-1.json"), "utf8");
      if (snapshot?.bytes === bytes) return snapshot.runtime;
      const map = JSON.parse(bytes);
      // Do not initialize a second runtime's timers for a broken authoring file.
      const check = validateIslandMap(map, DOCKSIDE_REGION);
      if (!check.ok) throw new Error(check.errors.join(" "));
      withTravisOpeningAssets(check.map);
      const runtime = await createRuntime({
        ...config, host: "127.0.0.1", devMode: true, trustProxy: false, serveStatic: true,
        databaseUrl: "", apiUrl: "", googleClientId: "", metaPixelId: "", adminEmails: [],
        enabledRegions: Object.fromEntries(REGIONS.map(({ id }) => [id, id === DOCKSIDE_REGION])),
        maxPlayers: 1, maxRooms: 2, trafficCount: 6, detachedLocalStudio: true,
        localDev: { checkout: { root, branch }, reload: { inject: html => html },
          docksidePlaytest: true, wakeUpBroke: true, missionStudio: true, missionStudioMount: MOUNT,
          pauseEmptySimulation: true, readOnlyMap: map,
          storyWorkshopPath: resolve(root, "data/missions/story-workshop.json"),
        },
      });
      const previous = snapshot;
      snapshot = { bytes, runtime };
      await previous?.runtime.stop();
      return runtime;
    }).finally(() => { pending = null; });
    return pending;
  }

  return {
    pathFor(url) {
      const path = url.pathname;
      if (path === "/missions.html" || (path === "/game.html" && url.searchParams.get("missionStudio") === "1")) return path;
      if (path.startsWith(MOUNT + "/")) {
        const inner = path.slice(MOUNT.length);
        return ENDPOINTS.has(inner) ? inner : false;
      }
      return null;
    },
    async fetch(path, req, srv) {
      try { return await (await getRuntime(path === "/missions.html")).transport.fetch(req, srv, path); }
      catch (error) {
        return new Response("Mission Studio could not load the current Vice Key map: " + error.message, {
          status: 503, headers: { "Cache-Control": "no-store" },
        });
      }
    },
    async stop() {
      closed = true;
      await pending?.catch(() => {});
      await snapshot?.runtime.stop();
    },
  };
}
