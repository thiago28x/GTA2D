import { expect, test } from "bun:test";
import { createGameServer } from "../index.js";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";

test("admin deletion is limited to direct local development and revokes the account", async () => {
  const local = await createGameServer({ host: "127.0.0.1", port: 0, databaseUrl: "", devMode: true, trustProxy: false,
    localDev: { checkout: { root: process.cwd(), branch: "test" } }, trafficCount: 0 });
  const nonDev = await createGameServer({ host: "127.0.0.1", port: 0, databaseUrl: "", devMode: false, trafficCount: 0 });
  try {
    for (const [game, enabled] of [[local, true], [nonDev, false]]) {
      const signup = await fetch(game.url + "/auth/signup", { method: "POST", body: JSON.stringify({ email: "delete@example.test", password: "password123", username: "DeleteTest" }) });
      const { user, token } = await signup.json();
      const path = game.url + "/admin/users/" + user.id;
      expect((await fetch(path, { method: "DELETE", headers: { "X-Forwarded-For": "203.0.113.5" } })).status).toBe(403);
      expect((await fetch(path, { method: "DELETE", headers: { Origin: "https://attacker.example" } })).status).toBe(403);
      expect((await fetch(path, { method: "DELETE" })).status).toBe(enabled ? 200 : 403);
      expect((await fetch(game.url + "/me", { headers: { Authorization: "Bearer " + token } })).status).toBe(enabled ? 401 : 200);
      if (enabled) expect((await fetch(path, { method: "DELETE" })).status).toBe(404);
    }
  } finally {
    local.stop();
    nonDev.stop();
  }
});

test("local admin deletion removes a PostgreSQL account with owned records and preserves the ledger", async () => {
  const pg = await startDisposablePostgres();
  let game;
  try {
    game = await createGameServer({ host: "127.0.0.1", port: 0, databaseUrl: pg.databaseUrl, devMode: true, trustProxy: false,
      localDev: { checkout: { root: process.cwd(), branch: "test" } }, trafficCount: 0 });
    const signup = await fetch(game.url + "/auth/signup", { method: "POST", body: JSON.stringify({ email: "pgdelete@example.test", password: "password123", username: "PgDelete" }) });
    const { user, token } = await signup.json();
    const sql = game.store.sql;
    const [account] = await sql`INSERT INTO economy_accounts (owner_type, owner_player_id, account_key, balance) VALUES ('player', ${user.id}, 'wallet', 10) RETURNING id`;
    const [transaction] = await sql`INSERT INTO economy_transactions (idempotency_key, actor_player_id, transaction_type, reason) VALUES ('delete-test', ${user.id}, 'test', 'test') RETURNING id`;
    await sql`INSERT INTO economy_entries (transaction_id, account_id, amount) VALUES (${transaction.id}, ${account.id}, 10)`;
    const [vehicle] = await sql`INSERT INTO owned_vehicles (owner_player_id, vehicle_model) VALUES (${user.id}, 'redHatchback') RETURNING id`;
    const [deed] = await sql`INSERT INTO owned_properties (owner_player_id, property_definition_id) VALUES (${user.id}, 'test-house') RETURNING id`;
    await sql`INSERT INTO housing_purchase_receipts (player_id, request_key, property_id, quote_version, deed_id) VALUES (${user.id}, 'home-test', 'test-house', '1', ${deed.id})`;
    await sql`INSERT INTO seasonal_car_receipts (id, player_id, sku, edition, request_key, quote_version, heat_paid, vehicle_id) VALUES (gen_random_uuid(), ${user.id}, 'redHatchback', 'test', 'car-test', '1', 1, ${vehicle.id})`;
    await sql`INSERT INTO seasonal_car_request_keys (player_id, request_key, sku, quote_version) VALUES (${user.id}, 'car-test', 'redHatchback', '1')`;
    const [order] = await sql`INSERT INTO payment_orders (player_id, client_key, heat, cents) VALUES (${user.id}, 'order-test', 1, 1) RETURNING id`;
    await sql`INSERT INTO heat_payment_events (event_id, order_id) VALUES ('event-test', ${order.id})`;
    await sql`INSERT INTO discord_links (player_id, discord_user_id, heat_awarded) VALUES (${user.id}, 'discord-test', 1)`;
    await sql`INSERT INTO item_instances (owner_player_id, item_id) VALUES (${user.id}, 'test-item')`;
    await sql`INSERT INTO player_entitlements (player_id, item_id, source) VALUES (${user.id}, 'test-item', 'test')`;
    const response = await fetch(game.url + "/admin/users/" + user.id, { method: "DELETE" });
    expect(response.status).toBe(200);
    expect((await fetch(game.url + "/me", { headers: { Authorization: "Bearer " + token } })).status).toBe(401);
    expect(await sql`SELECT id FROM players WHERE id = ${user.id}`).toHaveLength(0);
    const [retained] = await sql`SELECT a.owner_type, a.owner_player_id, e.amount FROM economy_accounts a JOIN economy_entries e ON e.account_id = a.id WHERE a.id = ${account.id}`;
    expect(retained.owner_type).toBe("system");
    expect(retained.owner_player_id).toBeNull();
    expect(Number(retained.amount)).toBe(10);
  } finally {
    game?.stop();
    await pg.stop();
  }
}, 120000);
