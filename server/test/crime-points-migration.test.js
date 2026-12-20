import { SQL } from "bun";
import { expect, test } from "bun:test";
import { createStore } from "../db/store.js";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";

test("Postgres startup preserves saved Crime Points across restarts", async () => {
  const pg = await startDisposablePostgres();
  const sql = new SQL(pg.databaseUrl);
  async function bootStore() {
    const store = createStore({ databaseUrl: pg.databaseUrl });
    try {
      await store.init();
    } finally {
      await store.close();
    }
  }
  async function points() {
    const rows = await sql`SELECT crime_points FROM players ORDER BY id`;
    return rows.map(({ crime_points }) => Number(crime_points));
  }

  try {
    await bootStore(); // Create the schema in an empty, disposable database.
    await sql`
      INSERT INTO players (id, username, crime_points)
      VALUES ('a', 'Already scaled', 137), ('b', 'Unknown history', 1000), ('c', 'New player', 0)
    `;
    await bootStore();
    expect(await points()).toEqual([137, 1000, 0]);

    await sql`UPDATE players SET crime_points = crime_points + 11 WHERE id = 'a'`;
    await bootStore();
    expect(await points()).toEqual([148, 1000, 0]);
  } finally {
    try {
      await sql.close();
    } finally {
      await pg.stop();
    }
  }
}, 30_000);
