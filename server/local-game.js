import { resolve } from "node:path";
import { createGameServer } from "./index.js";
import { REGIONS } from "../shared/regions.js";
import { DOCKSIDE_REGION } from "../shared/dockside-playtest.js";
import { createLocalReload } from "./local-reload.js";

const root = resolve(import.meta.dir, "..");
const port = Number(process.argv[2]);
const branch = Bun.spawnSync(["git", "branch", "--show-current"], {
  cwd: root, stderr: "ignore",
}).stdout.toString().trim() || "(detached checkout)";
const reload = createLocalReload(root);
const wakeUpBroke = process.argv[3] === "--wake-up-broke";
const docksidePlaytest = wakeUpBroke || process.argv[3] === "--dockside-playtest";
const game = await createGameServer({
  host: "127.0.0.1",
  port,
  serveStatic: true,
  apiUrl: "",
  trustProxy: false,
  devMode: true,
  localDev: { checkout: { root, branch }, reload, docksidePlaytest, wakeUpBroke },
  ...(docksidePlaytest ? { databaseUrl: "", googleClientId: "", metaPixelId: "",
    adminEmails: [], enabledRegions: Object.fromEntries(REGIONS.map(({ id }) => [id, id === DOCKSIDE_REGION])),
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
