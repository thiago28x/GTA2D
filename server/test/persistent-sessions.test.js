import { test, expect } from "bun:test";
import { createGameServer } from "../index.js";
import { hashToken, SESSION_TTL_MS } from "../auth/auth-service.js";
import { ADMIN_SESSION_TTL_SECONDS } from "../auth/remote-admin.js";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";

test("verified console and regular game sessions survive restart without renewing impersonation or reviving expired sessions", async () => {
  const pg = await startDisposablePostgres();
  const origin = "https://admin-session-test.example";
  const email = "session-fixture@gmail.com";
  let nonce, app;
  const boot = (overrides = {}) => createGameServer({
    host: "127.0.0.1", port: 0, apiUrl: origin, trafficCount: 0, serveStatic: true,
    databaseUrl: pg.databaseUrl, googleClientId: "session-fixture.apps.googleusercontent.com",
    adminEmails: [email], devMode: false,
    verifyAdminGoogleToken: async () => ({
      ok: true, sub: "session-test-fixture", email, emailVerified: true, nonce,
    }),
    ...overrides,
  });
  const req = (path, method = "GET", headers = {}, body) => fetch(app.url + path, {
    method, headers: { "X-Forwarded-For": "203.0.113.4", "Content-Type": "application/json", ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const cookieName = "__Host-tv-admin=";
  const cookie = (response, name) => response.headers.getSetCookie().find(v => v.startsWith(name))?.split(";")[0];

  try {
    app = await boot();
    const signup = await req("/auth/signup", "POST", {}, {
      email: "normal-player@example.test", username: "SessionPlayer", password: "dev-testing-only-password",
    });
    expect(signup.status).toBe(200);
    const player = await signup.json();
    const gameHeaders = { Authorization: "Bearer " + player.token };
    const gameHash = await hashToken(player.token);
    let [gameSession] = await app.store.sql`SELECT expires_at FROM auth_sessions WHERE token_hash=${gameHash}`;
    expect(new Date(gameSession.expires_at).getTime() - Date.now()).toBeGreaterThan(SESSION_TTL_MS - 86400_000);
    // Simulate an unexpired token from the previous seven-day release.
    await app.store.sql`UPDATE auth_sessions SET expires_at = NOW() + INTERVAL '1 day' WHERE token_hash = ${gameHash}`;

    const challenge = await req("/admin/session/challenge", "POST", { Origin: origin });
    nonce = (await challenge.json()).nonce;
    const signIn = await req("/admin/session/google", "POST", {
      Origin: origin, Cookie: cookie(challenge, "__Host-tv-admin-challenge="),
    }, { credential: "isolated-oidc-fixture" });
    expect(signIn.status).toBe(200);
    const adminCookie = cookie(signIn, cookieName);
    const adminHash = await hashToken(adminCookie.slice(cookieName.length));
    const adminHeaders = { Origin: origin, Cookie: adminCookie };
    expect((await app.store.sql`
      SELECT token_hash, google_email FROM verified_admin_sessions`)).toEqual([{ token_hash: adminHash, google_email: email }]);
    await app.store.sql`
      UPDATE verified_admin_sessions SET expires_at = NOW() + INTERVAL '2 days' WHERE token_hash = ${adminHash}`;

    await app.stop();
    app = await boot();
    expect((await req("/admin/users")).status).toBe(403);
    expect((await req("/admin/users", "GET", gameHeaders)).status).toBe(403);
    expect((await req("/admin/users", "GET", adminHeaders)).status).toBe(200);
    const reopened = await req("/admin/session", "GET", adminHeaders);
    expect(reopened.status).toBe(200);
    expect(cookie(reopened, cookieName)).toBe(adminCookie);
    expect(reopened.headers.getSetCookie()[0]).toContain("Max-Age=" + ADMIN_SESSION_TTL_SECONDS);
    const [renewed] = await app.store.sql`
      SELECT expires_at FROM verified_admin_sessions WHERE token_hash = ${adminHash}`;
    expect(new Date(renewed.expires_at).getTime() - Date.now()).toBeGreaterThan((ADMIN_SESSION_TTL_SECONDS - 86400) * 1000);
    expect((await req("/me", "GET", gameHeaders)).status).toBe(200);
    [gameSession] = await app.store.sql`SELECT expires_at FROM auth_sessions WHERE token_hash = ${gameHash}`;
    expect(new Date(gameSession.expires_at).getTime() - Date.now()).toBeGreaterThan(SESSION_TTL_MS - 86400_000);

    const impersonated = await req("/admin/users/"+player.user.id+"/login-as", "POST", adminHeaders);
    expect(impersonated.status).toBe(200);
    const impersonatedToken = (await impersonated.json()).token;
    const impersonatedHash = await hashToken(impersonatedToken);
    expect((await req("/me", "GET", { Authorization: "Bearer " + impersonatedToken })).status).toBe(200);
    const [impersonation] = await app.store.sql`SELECT expires_at FROM auth_sessions WHERE token_hash = ${impersonatedHash}`;
    expect(new Date(impersonation.expires_at).getTime() - Date.now()).toBeLessThanOrEqual(86400_000);

    await app.stop();
    app = await boot({ adminEmails: [] });
    expect((await req("/admin/users", "GET", adminHeaders)).status).toBe(403);
    expect((await req("/admin/session", "GET", adminHeaders)).status).toBe(401);
    await app.stop();
    app = await boot();
    await app.store.sql`
      UPDATE auth_sessions SET created_at = NOW() - INTERVAL '2 minutes', expires_at = NOW() - INTERVAL '1 minute' WHERE token_hash = ${gameHash}`;
    expect((await req("/me", "GET", gameHeaders)).status).toBe(401);
    const [expiredPlayer] = await app.store.sql`SELECT expires_at FROM auth_sessions WHERE token_hash = ${gameHash}`;
    expect(new Date(expiredPlayer.expires_at).getTime()).toBeLessThan(Date.now());

    expect((await req("/admin/session", "DELETE", { ...adminHeaders, Origin: "https://outside.example" })).status).toBe(403);
    expect((await req("/admin/session", "DELETE", adminHeaders)).headers.getSetCookie()[0]).toContain("Max-Age=0");
    await app.stop();
    app = await boot();
    expect((await req("/admin/session", "GET", adminHeaders)).status).toBe(401);
    expect((await app.store.sql`
      SELECT token_hash FROM verified_admin_sessions WHERE token_hash = ${adminHash}`)).toEqual([]);

    const newChallenge = await req("/admin/session/challenge", "POST", { Origin: origin });
    nonce = (await newChallenge.json()).nonce;
    const newSignIn = await req("/admin/session/google", "POST", {
      Origin: origin, Cookie: cookie(newChallenge, "__Host-tv-admin-challenge="),
    }, { credential: "isolated-oidc-fixture" });
    const expiredCookie = cookie(newSignIn, cookieName);
    const expiredHash = await hashToken(expiredCookie.slice(cookieName.length));
    await app.store.sql`
      UPDATE verified_admin_sessions SET expires_at = NOW() - INTERVAL '1 minute' WHERE token_hash = ${expiredHash}`;
    const expiredAdmin = await req("/admin/session", "GET", { Cookie: expiredCookie });
    expect(expiredAdmin.status).toBe(401);
    expect(expiredAdmin.headers.getSetCookie()).toEqual([]);
  } finally {
    await app?.stop();
    await pg.stop();
  }
}, 30_000);
