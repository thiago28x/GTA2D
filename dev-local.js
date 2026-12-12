import { spawn } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync } from "node:fs";
import { createConnection } from "node:net";
import { dirname, join, resolve } from "node:path";
import { SQL } from "bun";

const root = resolve(import.meta.dir);
const gitDir = Bun.spawnSync(["git", "rev-parse", "--path-format=absolute", "--git-common-dir"], {
  cwd: root, stderr: "ignore",
}).stdout.toString().trim();
const mainCheckout = gitDir ? dirname(gitDir) : root;

function canConnect(port) {
  return new Promise((resolve) => {
    const socket = createConnection({ host: "127.0.0.1", port });
    function finish(connected) {
      socket.destroy();
      resolve(connected);
    }
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
    socket.setTimeout(600, () => finish(false));
  });
}

async function selectPort(requested) {
  if (requested !== undefined && (!/^\d+$/.test(requested) || Number(requested) < 1024 || Number(requested) > 65535)) {
    throw new Error("Usage: bun run dev [port from 1024 to 65535]");
  }
  const preferred = requested === undefined ? 5173 : Number(requested);
  const candidates = requested === undefined
    ? Array.from({ length: 10 }, (_, index) => preferred + index) : [preferred];
  let available = null;
  for (const port of candidates) {
    if (!(await canConnect(port))) {
      available ??= port;
      continue;
    }
    try {
      const response = await fetch(`http://127.0.0.1:${port}/__dev`, { signal: AbortSignal.timeout(600) });
      if (response.ok && (await response.json()).root === root) return { port, running: true };
    } catch {
      // The occupied port can belong to another application.
    }
  }
  if (available === null) {
    const busy = requested === undefined ? "Ports 5173–5182 are occupied." : `Port ${requested} is occupied.`;
    throw new Error(`${busy} Run bun run dev <another port>.`);
  }
  return { port: available, running: false };
}

async function ensureDatabase(databaseUrl, pgPort) {
  if (!databaseUrl) {
    console.log("[dev] DATABASE_URL is empty. Accounts will be stored in memory.");
    return;
  }
  const url = new URL(databaseUrl);
  const embedded = ["localhost", "127.0.0.1"].includes(url.hostname)
    && Number(url.port) === pgPort && url.pathname === "/vicekey"
    && url.username === "vicekey";
  if (!embedded || await canConnect(pgPort)) return;

  const logsDir = join(mainCheckout, "logs");
  mkdirSync(logsDir, { recursive: true });
  const log = join(logsDir, "local-postgres.log");
  const logFile = openSync(log, "a");
  let launchFailed = false;
  try {
    const database = spawn(process.execPath, ["server/dev-db.js"], {
      cwd: mainCheckout,
      env: { ...process.env, PG_PORT: String(pgPort) },
      detached: true,
      windowsHide: true,
      stdio: ["ignore", logFile, logFile],
    });
    database.once("error", () => { launchFailed = true; });
    database.once("exit", () => { launchFailed = true; });
    database.unref();
  } finally {
    closeSync(logFile);
  }
  console.log(`[dev] Starting shared PostgreSQL on port ${pgPort}…`);
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline && !launchFailed) {
    if (await canConnect(pgPort)) {
      const sql = new SQL(databaseUrl, { connectionTimeout: 2 });
      try {
        await sql`SELECT 1`;
        return;
      } catch {
        // The embedded server creates the game database after PostgreSQL starts.
      } finally {
        await sql.close({ timeout: 0 });
      }
    }
    await Bun.sleep(250);
  }
  throw new Error(`PostgreSQL did not become ready. Check ${log} and run bun install in ${mainCheckout} if dependencies are missing.`);
}

try {
  const { port, running } = await selectPort(process.argv[2]);
  if (running) {
    console.log(`[dev] This checkout is already running at http://localhost:${port}/landing.html`);
  } else {
    if (root !== mainCheckout && !existsSync(join(root, ".env")) && existsSync(join(mainCheckout, ".env"))) {
      process.loadEnvFile(join(mainCheckout, ".env"));
    }
    const pgPort = Number(process.env.PG_PORT) || 54329;
    const databaseUrl = process.env.DATABASE_URL?.trim() ?? `postgres://vicekey:vicekey@127.0.0.1:${pgPort}/vicekey`;
    await ensureDatabase(databaseUrl, pgPort);
    const game = Bun.spawn([process.execPath, "--watch", "--no-clear-screen", "server/local-game.js", String(port)], {
      cwd: root,
      env: { ...process.env, DATABASE_URL: databaseUrl },
      stdin: "inherit", stdout: "inherit", stderr: "inherit",
    });
    // The game process also receives terminal Ctrl+C and closes its active connections.
    const onInterrupt = () => {};
    const onTerminate = () => game.kill("SIGTERM");
    process.on("SIGINT", onInterrupt);
    process.on("SIGTERM", onTerminate);
    process.exitCode = await game.exited;
    process.removeListener("SIGINT", onInterrupt);
    process.removeListener("SIGTERM", onTerminate);
  }
} catch (error) {
  console.error(`[dev] ${error.message}`);
  process.exitCode = 1;
}
