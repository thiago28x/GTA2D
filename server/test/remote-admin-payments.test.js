import { test, expect } from "bun:test";
import { createGameServer } from "../index.js";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";

test("verified console reports payments and audits virtual Heat grants, without becoming a player session", async () => {
  const pg = await startDisposablePostgres();
  let game;
  let nonce;
  try {
    const origin = "https://admin-payments-test.example";
    game = await createGameServer({
      host: "127.0.0.1", port: 0, apiUrl: origin, trafficCount: 0, serveStatic: true,
      databaseUrl: pg.databaseUrl, googleClientId: "fixture.apps.googleusercontent.com",
      adminEmails: ["fixture-admin@gmail.com"],
      verifyAdminGoogleToken: async () => ({
        ok: true, sub: "heat-fixture-google", email: "fixture-admin@gmail.com", emailVerified: true, nonce,
      }),
    });
    const req = (p, method = "GET", headers = {}, body) => fetch(game.url+p, {
      method, headers: { "X-Forwarded-For": "203.0.113.2", "Content-Type": "application/json", ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    const cookie = (response, name) => response.headers.getSetCookie().find(v => v.startsWith(name))?.split(";")[0];
    const signup = await req("/auth/signup", "POST", {},
      { email: "player@example.test", username: "GrantFixture", password: "fixtures-only-password" });
    expect(signup.status).toBe(200);
    const { user, token } = await signup.json();
    const challenge = await req("/admin/session/challenge", "POST", { Origin: origin });
    nonce = (await challenge.json()).nonce;
    const loggedIn = await req("/admin/session/google", "POST", {
      Origin: origin, Cookie: cookie(challenge, "__Host-tv-admin-challenge=")
    }, { credential: "isolated-oidc-fixture" });
    expect(loggedIn.status).toBe(200);
    const access = { Origin: origin, Cookie: cookie(loggedIn, "__Host-tv-admin=") };
    const report = "/api/shop/report?page=0&days=30&mode=live";
    expect((await req(report)).status).toBe(401);
    const history = await req(report, "GET", access);
    expect(history.status).toBe(200);
    expect(history.headers.get("Cache-Control")).toContain("no-store");
    const deniedPaths = ["/api/shop/wallet", "/api/shop/payments?page=0"];
    for (const p of deniedPaths) expect((await req(p, "GET", access)).status).toBe(401);
    expect((await req("/api/shop/checkout", "POST", access, { heat: 100, idempotencyKey: "not-a-wallet" })).status).toBe(401);
    const gift = { playerId: user.id, amount: 41, idempotencyKey: "isolated-grant" };
    expect((await req("/api/shop/grant", "POST", { ...access, Origin: "https://other.example" }, gift)).status).toBe(401);
    expect((await req("/api/shop/grant", "POST", { Authorization: "Bearer " + token }, gift)).status).toBe(403);
    const first = await req("/api/shop/grant", "POST", access, gift);
    expect(first.status).toBe(200);
    expect((await first.json()).balance).toBe(51);
    const retry = await req("/api/shop/grant", "POST", access, gift);
    expect(retry.status, await retry.clone().text()).toBe(200);
    expect((await retry.json()).balance).toBe(51);
    const rows = await game.store.sql`SELECT actor_player_id, metadata FROM economy_transactions WHERE reason='admin_grant'`;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actor_player_id: null,
      metadata: { player: user.id, amount: 41, verified_admin: "verified-google:heat-fixture-google" } });
  } finally {
    await game?.stop();
    await pg.stop();
  }
}, 30000);

