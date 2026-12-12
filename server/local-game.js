import { resolve } from "node:path";
import { createGameServer } from "./index.js";
import { createLocalReload } from "./local-reload.js";

const root = resolve(import.meta.dir, "..");
const port = Number(process.argv[2]);
const branch = Bun.spawnSync(["git", "branch", "--show-current"], {
  cwd: root, stderr: "ignore",
}).stdout.toString().trim() || "(detached checkout)";
const reload = createLocalReload(root);

async function stop() {
  process.removeListener("SIGINT", stop);
  process.removeListener("SIGTERM", stop);
  reload.close();
  if (game) await game.stop();
  process.exit(0);
}

let game = await createGameServer({
  host: "0.0.0.0",
  port,
  serveStatic: true,
  apiUrl: "",
  trustProxy: false,
  devMode: true,
  localDev: { checkout: { root, branch }, reload, stop },
});
console.log(`[dev] ${branch} · ${root} · ${game.store.mode}`);
console.log(`[dev] Play at http://localhost:${game.port}/landing.html`);

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
