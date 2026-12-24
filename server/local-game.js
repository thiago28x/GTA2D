import { createLocalMissionStudio } from "./local-mission-studio.js";
import { resolve } from "node:path";
import { createGameServer } from "./index.js";
import { REGIONS } from "../shared/regions.js";
import { DOCKSIDE_REGION } from "../shared/dockside-playtest.js";
import { createLocalReload } from "./local-reload.js";
import { createItemsLabRoutes } from "./http/items-lab-routes.js";

const root = resolve(import.meta.dir, "..");
const port = Number(process.argv[2]);
const branch = Bun.spawnSync(["git", "branch", "--show-current"], {
  cwd: root, stderr: "ignore",
}).stdout.toString().trim() || "(detached checkout)";

if (process.argv[3] === "--mission-studio") {
  console.log("Mission Studio is part of bun run dev: http://localhost:5173/missions.html");
  process.exit(0);
}
const storyWorkshop = process.argv[3] === "--mission-workshop";
const wakeUpBroke = storyWorkshop || process.argv[3] === "--wake-up-broke";
const docksidePlaytest = wakeUpBroke || process.argv[3] === "--dockside-playtest";
const extra = process.argv.slice(4);
if (extra.length && (!wakeUpBroke || extra.length !== 2 || extra[0] !== "--map-source" || !extra[1])) {
  throw new Error("Usage: bun server/local-game.js <port> --wake-up-broke|--mission-workshop [--map-source <Vice Key JSON file>]");
}
// Read exactly once, so the server simulation and client render always use
// the same authored map. This preview never writes to the source file.
const readOnlyMap = extra.length ? await Bun.file(resolve(extra[1])).json() : undefined;
const reload = createLocalReload(root);
const missionStudioRouter = docksidePlaytest ? null : createLocalMissionStudio({ root, branch, createRuntime: createGameServer });
const game = await createGameServer({
  // Keep the existing LAN workflow for ordinary local dev, but a story
  // playtest must stay on loopback and can never touch persistent accounts.
  host: docksidePlaytest ? "127.0.0.1" : "0.0.0.0",
  port,
  serveStatic: true,
  apiUrl: "",
  trustProxy: false,
  devMode: true,
  localDev: { checkout: { root, branch }, reload, docksidePlaytest, wakeUpBroke, readOnlyMap, missionStudioRouter,
    // Normal dev serves the map editor alongside gameplay. Avoid running an
    // unseen world while the editor is open; story-only previews keep their
    // existing simulation contract. Any actual join resumes ambient AI.
    pauseEmptySimulation:!docksidePlaytest,
    itemsLabRoutes: docksidePlaytest ? null : createItemsLabRoutes({ root }),
    ...(storyWorkshop ? { storyWorkshopPath: resolve(root, "data/missions/story-workshop.json") } : {}),
  },
  ...(docksidePlaytest ? { databaseUrl: "", googleClientId: "", metaPixelId: "",
    adminEmails: [], enabledRegions: Object.fromEntries(REGIONS.map(({ id }) =>
      [id, id === DOCKSIDE_REGION || (storyWorkshop && id === "mangrove-bay-2")])),
    trafficCount: 0, maxPlayers: 1 } : {}),
});
console.log(`[dev] ${branch} · ${root} · ${game.store.mode}`);
console.log(`[dev] Play at http://localhost:${game.port}/${docksidePlaytest ? "game.html" : "landing.html"}`);

async function stop() {
  process.removeListener("SIGINT", stop);
  process.removeListener("SIGTERM", stop);
  reload.close();
  await game.stop();
  process.exit(0);
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
