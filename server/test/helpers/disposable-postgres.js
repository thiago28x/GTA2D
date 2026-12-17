import EmbeddedPostgres from "embedded-postgres";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { platform } from "node:process";

export function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = addr && typeof addr === "object" ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

export async function startDisposablePostgres() {
  const dir = await mkdtemp(join(tmpdir(), "gta2d-pg-"));
  const port = await getFreePort();
  const dbName = "vicekey_test";
  const messages = [];
  const pg = new EmbeddedPostgres({
    databaseDir: dir,
    user: "vicekey_test",
    password: "vicekey_test_pw",
    port,
    persistent: false,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    // Bind only on loopback; do not try to create OS-wide UNIX socket files.
    postgresFlags: ["-c", "listen_addresses=127.0.0.1",
      ...(platform === "win32" ? [] : ["-c", "unix_socket_directories="])],
    onLog: (message) => messages.push(String(message)),
    onError: (message) => messages.push(String(message)),
  });

  let started = false;
  try {
    await pg.initialise();
    await pg.start();
    started = true;
    await pg.createDatabase(dbName);
  } catch (cause) {
    if (started) await pg.stop().catch(() => {});
    await rm(dir, { recursive: true, force: true }).catch(() => {});
    throw new Error(`Disposable Postgres could not start: ${messages.slice(-12).join("\n")}`, { cause });
  }
  const databaseUrl = `postgres://vicekey_test:vicekey_test_pw@127.0.0.1:${port}/${dbName}`;

  return {
    databaseUrl,
    port,
    dir,
    async stop() {
      try {
        await pg.stop();
      } finally {
        await rm(dir, { recursive: true, force: true }).catch(() => {});
      }
    },
  };
}
