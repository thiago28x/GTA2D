// Local dev PostgreSQL (no install, no admin rights). Data lives in ./.pgdata (gitignored).
// Run: bun run db   (keep it running), then set DATABASE_URL in .env.
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "fs";

const PORT = Number(process.env.PG_PORT) || 54329;
const dir = ".pgdata";
const pg = new EmbeddedPostgres({
  databaseDir: dir,
  user: "vicekey",
  password: "vicekey",
  port: PORT,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});

if (!existsSync(`${dir}/PG_VERSION`)) await pg.initialise();
await pg.start();
try {
  await pg.createDatabase("vicekey");
} catch {
  /* already exists */
}
console.log(`[db] PostgreSQL ready: postgres://vicekey:vicekey@localhost:${PORT}/vicekey`);

const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);
