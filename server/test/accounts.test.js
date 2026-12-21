import { SQL } from "bun";
import { describe, expect, test } from "bun:test";
import { createGameServer } from "../index.js";
import { isValidMesh } from "../../data/player-meshes.js";
import { isOnLandOrBridge } from "../../shared/island-math.js";

const ADMIN = "boss@test.dev";

// Set TEST_DATABASE_URL to run these against real PostgreSQL (the public schema is wiped!).
async function boot() {
  const url = process.env.TEST_DATABASE_URL || "";
  if (url) {
    const sql = new SQL(url);
    await sql.unsafe("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    await sql.close();
  }
  return createGameServer({ port: 0, databaseUrl: url, adminEmails: [ADMIN] });
}
const post = (srv, path, body, token, headers = {}) =>
  fetch(`${srv.url}${path}`, {
    method: "POST",
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: JSON.stringify(body || {}),
  });
const remoteHeaders = { "X-Forwarded-For": "203.0.113.5" };
const get = (srv, path, token, headers = {}) => fetch(`${srv.url}${path}`, {
  headers: { Authorization: `Bearer ${token}`, ...headers },
});
const patch = (srv, path, body, token) =>
  fetch(`${srv.url}${path}`, { method: "PATCH", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });

function openWs(srv, token) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`${srv.wsUrl}?token=${token}`);
    ws.addEventListener("open", () => resolve({ ok: true, ws }), { once: true });
    ws.addEventListener("error", () => resolve({ ok: false }), { once: true });
    ws.addEventListener("close", () => resolve({ ok: false }), { once: true });
  });
}
const closed = (ws) => new Promise((res) => ws.addEventListener("close", (e) => res(e.code), { once: true }));

describe("accounts & auth", () => {
  test("signup autofills profile, login, /me, logout", async () => {
    const srv = await boot();
    try {
      const r = await post(srv, "/auth/signup", { email: "Alice@Test.dev", password: "password123" });
      expect(r.status).toBe(200);
      const { token, user } = await r.json();
      expect(user.level).toBe(1);
      expect(user.username.length).toBeGreaterThanOrEqual(3);
      expect(isValidMesh(user.playerMesh)).toBe(true);
      expect(user.avatar).toContain("/assets/avatars/");
      expect(user.role).toBe("player");
      expect(user.onboarded).toBe(false);

      expect((await post(srv, "/me/setup", { playerMesh: "not_a_mesh" }, token)).status).toBe(400);
      // Storyline cast are NPC-only, never a selectable player look.
      expect((await post(srv, "/me/setup", { playerMesh: "luana_caminos" }, token)).status).toBe(400);
      // Cast-impersonating usernames are reserved.
      expect((await post(srv, "/me/setup", { playerMesh: "beach_surfer", username: "Luana_Carrera" }, token)).status).toBe(400);
      const setupRes = await post(srv, "/me/setup", { playerMesh: "beach_surfer", username: "Alice_Setup" }, token);
      expect(setupRes.status).toBe(200);
      const setupBody = await setupRes.json();
      expect(setupBody.user.onboarded).toBe(true);
      expect(setupBody.user.playerMesh).toBe("beach_surfer");
      expect(setupBody.user.username).toBe("Alice_Setup");
      expect(isOnLandOrBridge(setupBody.spawn.x, setupBody.spawn.z, 2.0, srv.room.map)).toBe(true);

      const appearanceRes = await post(srv, "/me/setup", {
        playerMesh: "jason_coastal", username: "Alice_Setup",
      }, token);
      expect(appearanceRes.status).toBe(200);
      const appearanceBody = await appearanceRes.json();
      expect(appearanceBody.user.onboarded).toBe(true);
      expect(appearanceBody.user.playerMesh).toBe("jason_coastal");
      expect(appearanceBody.spawn).toBeNull();

      expect((await post(srv, "/auth/signup", { email: "alice@test.dev", password: "password123" })).status).toBe(400);
      expect((await post(srv, "/auth/signup", { email: "x@test.dev", password: "short" })).status).toBe(400);

      const bad = await post(srv, "/auth/login", { email: "alice@test.dev", password: "wrongpass1" });
      expect(bad.status).toBe(401);
      const ghost = await post(srv, "/auth/login", { email: "nobody@test.dev", password: "wrongpass1" });
      expect((await ghost.json()).error).toBe("invalid_credentials");

      const login = await (await post(srv, "/auth/login", { email: "alice@test.dev", password: "password123" })).json();
      const me = await (await get(srv, "/me", login.token)).json();
      expect(me.user.email).toBe("Alice@Test.dev");
      expect(me.user.passwordHash).toBeUndefined();

      await post(srv, "/auth/logout", {}, login.token);
      expect((await get(srv, "/me", login.token)).status).toBe(401);
      expect((await get(srv, "/me", token)).status).toBe(200); // other session unaffected
      expect((await get(srv, "/me", "garbage")).status).toBe(401);
    } finally {
      await srv.stop();
    }
  });

  test("ws requires a valid token; only one live socket per account", async () => {
    const srv = await boot();
    try {
      expect((await openWs(srv, "nope")).ok).toBe(false);
      const a = await (await post(srv, "/auth/signup", { email: "w@test.dev", password: "password123" })).json();
      const c1 = await openWs(srv, a.token);
      expect(c1.ok).toBe(true);
      c1.ws.send(JSON.stringify({ type: "join" }));
      await new Promise((r) => setTimeout(r, 100));
      expect(srv.room.players.size).toBe(1);

      const closedP = closed(c1.ws);
      const c2 = await openWs(srv, a.token);
      c2.ws.send(JSON.stringify({ type: "join" }));
      expect(await closedP).toBe(4002);
      await new Promise((r) => setTimeout(r, 100));
      expect(srv.room.players.size).toBe(1);
      c2.ws.close();
    } finally {
      await srv.stop();
    }
  });

  test("localhost admin access, edit, ban kicks socket and blocks login", async () => {
    const srv = await boot();
    try {
      const admin = await (await post(srv, "/auth/signup", { email: ADMIN, password: "password123" })).json();
      expect(admin.user.role).toBe("admin");
      const u = await (await post(srv, "/auth/signup", { email: "u@test.dev", password: "password123" })).json();

      expect((await get(srv, "/admin/users", u.token)).status).toBe(200);
      expect((await get(srv, "/admin/users", "bad")).status).toBe(200);
      expect((await get(srv, "/admin/users", admin.token, remoteHeaders)).status).toBe(403);

      const list = await (await get(srv, "/admin/users?q=u@test", admin.token)).json();
      expect(list.total).toBe(1);

      const ok = await patch(srv, `/admin/users/${u.user.id}`, { level: 7, username: "Renamed_1" }, admin.token);
      expect((await ok.json()).user.level).toBe(7);
      expect((await patch(srv, `/admin/users/${u.user.id}`, { level: 0 }, admin.token)).status).toBe(400);
      expect((await patch(srv, `/admin/users/${u.user.id}`, { playerMesh: "nope" }, admin.token)).status).toBe(400);
      expect((await patch(srv, `/admin/users/${admin.user.id}`, { username: "Renamed_1" }, admin.token)).status).toBe(409);

      // Login-as mints a working session for the target user.
      expect((await post(srv, `/admin/users/${admin.user.id}/login-as`, {}, u.token, remoteHeaders)).status).toBe(403);
      const asRes = await post(srv, `/admin/users/${u.user.id}/login-as`, {}, admin.token);
      expect(asRes.status).toBe(200);
      const as = await asRes.json();
      expect(as.user.id).toBe(u.user.id);
      expect(as.token).not.toBe(u.token);
      expect((await (await get(srv, "/me", as.token)).json()).user.id).toBe(u.user.id);
      expect((await get(srv, "/admin/users", as.token)).status).toBe(200); // localhost access ignores account role
      expect((await get(srv, "/admin/users", as.token, remoteHeaders)).status).toBe(403);
      expect((await get(srv, "/admin/users", admin.token)).status).toBe(200); // admin session untouched

      // Create a random Test_ account that shows up in search.
      expect((await post(srv, "/admin/users/test-user", {}, u.token, remoteHeaders)).status).toBe(403);
      const testRes = await post(srv, "/admin/users/test-user", {}, admin.token);
      expect(testRes.status).toBe(200);
      const testUser = (await testRes.json()).user;
      expect(testUser.username).toStartWith("Test_");
      expect(testUser.email).toEndWith("@test.local");
      expect(testUser.role).toBe("player");
      const found = await (await get(srv, `/admin/users?q=${testUser.username}`, admin.token)).json();
      expect(found.total).toBe(1);
      expect(found.users[0].id).toBe(testUser.id);

      const c = await openWs(srv, u.token);
      c.ws.send(JSON.stringify({ type: "join" }));
      await new Promise((r) => setTimeout(r, 100));
      const closedP = closed(c.ws);
      expect((await post(srv, `/admin/users/${u.user.id}/ban`, { reason: "cheating" }, admin.token)).status).toBe(200);
      expect(await closedP).toBe(4001);

      const login = await post(srv, "/auth/login", { email: "u@test.dev", password: "password123" });
      expect(login.status).toBe(403);
      expect((await login.json()).reason).toBe("cheating");
      expect((await get(srv, "/me", u.token)).status).toBe(401);
      expect((await post(srv, `/admin/users/${u.user.id}/login-as`, {}, admin.token)).status).toBe(403); // banned

      await post(srv, `/admin/users/${u.user.id}/unban`, {}, admin.token);
      expect((await post(srv, "/auth/login", { email: "u@test.dev", password: "password123" })).status).toBe(200);
      expect((await post(srv, `/admin/users/${admin.user.id}/ban`, {}, admin.token)).status).toBe(400);
    } finally {
      await srv.stop();
    }
  });

  test("google oauth signup, login, and verified email linking", async () => {
    const { createStore } = await import("../db/store.js");
    const { createAuthService } = await import("../auth/auth-service.js");
    const store = createStore();

    const disabled = createAuthService({ store, googleClientId: "" });
    const offRes = await disabled.loginWithGoogle({ credential: "tok" });
    expect(offRes.ok).toBe(false);
    expect(offRes.status).toBe(503);

    const auth = createAuthService({
      store,
      googleClientId: "test-client-id",
      verifyGoogleToken: async (cred) => {
        if (cred === "bad") return { ok: false, error: "invalid_google_token", message: "Bad token" };
        if (cred === "unverified") {
          return { ok: true, sub: "sub-unv", email: "existing@test.dev", emailVerified: false };
        }
        if (cred === "link") {
          return { ok: true, sub: "sub-link", email: "existing@test.dev", emailVerified: true };
        }
        return {
          ok: true,
          sub: "sub-new",
          email: "guser@test.dev",
          emailVerified: true,
          picture: "https://example.com/pic.png",
        };
      },
    });

    const badRes = await auth.loginWithGoogle({ credential: "bad" });
    expect(badRes.ok).toBe(false);
    expect(badRes.status).toBe(401);

    const created = await auth.loginWithGoogle({ credential: "new", username: "GoogleDriver" });
    expect(created.ok).toBe(true);
    expect(created.user.username).toBe("GoogleDriver");
    expect(created.user.avatar).toBe("https://example.com/pic.png");

    const again = await auth.loginWithGoogle({ credential: "new" });
    expect(again.ok).toBe(true);
    expect(again.user.id).toBe(created.user.id);

    const pwUser = await auth.signup({ email: "existing@test.dev", password: "password123", username: "Existing1" });
    expect(pwUser.ok).toBe(true);

    const unvRes = await auth.loginWithGoogle({ credential: "unverified" });
    expect(unvRes.ok).toBe(false);
    expect(unvRes.status).toBe(409);

    const linked = await auth.loginWithGoogle({ credential: "link" });
    expect(linked.ok).toBe(true);
    expect(linked.user.id).toBe(pwUser.user.id);
  });
});
