import { createStoryWorkshop } from "./services/story-workshop.js";
import { isDirectMapEditorRequest } from "./http/map-save-guard.js";
import { REDBAN_INTRO_LINES, WORKER_LOAD_LINE, LOAD_TOTAL_MS, UNLOAD_MS } from "../shared/dockside-mission.js";
import { DOCKSIDE_WAVES } from "../shared/dockside-chase.js";
import { TRAVIS_SMS } from "../shared/respray-checkout.js";
import { MARTA_RIDE_LINES, TAXI_NOTICE } from "./services/mission-service.js";
import { JAKE_APPROACH_LABEL } from "../shared/missions.js";
import { studioVehicles } from "./services/studio-vehicles.js";
import { addCourierOvertime, materializeWorkshop } from "../shared/story-workshop.js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { REGIONS } from "../shared/regions.js";
import { DOCKSIDE_REGION } from "../shared/dockside-playtest.js";
import { validateIslandMap } from "../shared/island-map-schema.js";
import { withTravisOpeningAssets, TRAVIS_REACTION, REDBAN_HANDOFF_DELAY_MS } from "../shared/travis-opening-layout.js";

const MOUNT = "/__mission-sandbox";
const ENDPOINTS = new Set([
  "/__dockside-playtest", "/__mission-studio/catalog", "/__mission-studio/state",
  "/__mission-studio/control", "/version", "/ws", "/data/island-maps/vice-key-1.json",
]);

export function createLocalMissionStudio({ root, branch, createRuntime, config = {} }) {
  let editor;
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
    mount: MOUNT,
    pathFor(url) {
      const path = url.pathname;
      if (path === "/__mission-editor" || (path === "/game.html" && url.searchParams.get("missionStudio") === "1")) return path;
      if (path.startsWith(MOUNT + "/")) {
        const inner = path.slice(MOUNT.length);
        return ENDPOINTS.has(inner) ? inner : false;
      }
      return null;
    },
    async fetch(path, req, srv) {
      // Only the outer local editor can write story data. The sandbox stays read-only.
      if (path === "/__mission-editor") {
        if (!isDirectMapEditorRequest(req, srv.requestIP(req)?.address)) return new Response("Not Found", { status: 404 });
        try {
          editor ??= createStoryWorkshop(resolve(root, "data/missions/story-workshop.json"));
          const response = await editor.handle(req);
          if (!response.ok) return response;
          const data = await response.json();
          delete data.meta.unplacedAnchors; // No map loaded until playtest.
          data.meta.generated = addCourierOvertime(data.catalog.missions).filter(m => m.overtime);
          data.meta.activeRequires = Object.fromEntries(
            materializeWorkshop(data.catalog, { enabledOnly: true }).map(({ id, requires }) => [id, requires]));
          data.meta.vehicles = studioVehicles([...data.catalog.missions, ...data.meta.generated, ...data.meta.legacy]);
          data.meta.script = {
            intro: REDBAN_INTRO_LINES, loading: WORKER_LOAD_LINE, loadMs: LOAD_TOTAL_MS, unloadMs: UNLOAD_MS,
            waves: DOCKSIDE_WAVES, respray: TRAVIS_SMS,
            approach: JAKE_APPROACH_LABEL, marta: MARTA_RIDE_LINES, taxi: TAXI_NOTICE,
            reaction: TRAVIS_REACTION, delayMs: REDBAN_HANDOFF_DELAY_MS,
          };
          return Response.json(data, { headers: { "Cache-Control": "no-store" } });
        } catch (error) { return Response.json({ error: error.message }, { status: 503 }); }
      }
      try { return await (await getRuntime(path === "/__mission-studio/catalog")).transport.fetch(req, srv, path); }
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
