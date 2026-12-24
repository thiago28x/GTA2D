import { test, expect } from "bun:test";
import { createGameServer } from "../index.js";
import { ADMIN_SESSION_TTL_SECONDS } from "../auth/remote-admin.js";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("remote console requires a verified Google challenge and only opens scoped admin operations", async () => {
  let providerReply;
  const clientId = "isolated-google-admin-test.apps.googleusercontent.com";
  const email = "approved.admin@gmail.com";
  const scratch = mkdtempSync(join(tmpdir(), "turbo-admin-islands-"));
  const regionStatusPath = join(scratch, "islands.json");
  const island = "/admin/regions/mangrove-bay-2";
  const game = await createGameServer({
    host: "127.0.0.1", port: 0, apiUrl: "https://admin-test.example", serveStatic: true,
    trafficCount: 0, devMode: false, databaseUrl: "", adminEmails: [email], googleClientId: clientId,
    regionStatusPath,
    verifyAdminGoogleToken: async (credential, audience) => {
      expect(audience).toBe(clientId);
      expect(credential).toBe("local-fake-oidc");
      return providerReply;
    },
  });
  const origin = "https://admin-test.example";
  const req = (p, method = "GET", headers = {}, body) => fetch(game.url + p, {
    method, headers: { "X-Forwarded-For": "203.0.113.2", "Content-Type": "application/json", ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const cookie = (r, name) => r.headers.getSetCookie().find((s) => s.startsWith(name))?.split(";")[0];
  const challenge = async () => {
    const r = await req("/admin/session/challenge", "POST", { Origin: origin });
    expect(r.status).toBe(200);
    return [cookie(r, "__Host-tv-admin-challenge="), (await r.json()).nonce];
  };
  const signIn = ck => req("/admin/session/google", "POST", { Cookie: ck, Origin: origin }, { credential: "local-fake-oidc" });
  try {
    const page = await req("/admin.html");
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('"localAdmin":false');
    const signup = async (email, username) => {
      const r = await req("/auth/signup", "POST", {}, { email, username, password: "isolated-test-password" });
      expect(r.status).toBe(200);
      return r.json();
    };
    const adminRoleByPassword = await signup(email, "AdminFixture");
    // An unverified live password signup no longer gains a role from email.
    // Model an existing/manual admin account to retain impersonation coverage.
    expect(adminRoleByPassword.user.role).toBe("player");
    await game.store.setRole(adminRoleByPassword.user.id,"admin");
    const player = await signup("ordinary@example.test", "PlayerFixture");
    for (const token of [adminRoleByPassword.token, player.token]) {
      expect((await req("/admin/users", "GET", { Authorization: "Bearer " + token })).status).toBe(403);
      expect((await req("/admin/session", "GET", { Authorization: "Bearer " + token })).status).toBe(401);
      expect((await req(island, "PATCH", { Authorization: "Bearer " + token, Origin: origin }, { enabled: false })).status).toBe(403);
    }
    expect((await req("/admin/session/challenge", "POST", { Origin: "https://other.example" })).status).toBe(403);
    let [ck, nonce] = await challenge();
    providerReply = { ok: true, sub: "isolated-google-admin-subject", email, emailVerified: false, nonce };
    expect((await signIn(ck)).status).toBe(403);
    [ck, nonce] = await challenge();
    providerReply = { ok: true, sub: "isolated-google-admin-subject", email: "outside@gmail.com", emailVerified: true, nonce };
    expect((await signIn(ck)).status).toBe(403);
    [ck, nonce] = await challenge();
    providerReply = { ok: true, sub: "isolated-google-admin-subject", email, emailVerified: true, nonce: "wrong" };
    expect((await signIn(ck)).status).toBe(403);
    [ck, nonce] = await challenge();
    providerReply.nonce = nonce;
    providerReply.email = email;
    const authenticated = await signIn(ck);
    expect(authenticated.status).toBe(200);
    const sessionCookie = authenticated.headers.getSetCookie().find(s => s.startsWith("__Host-tv-admin="));
    expect(sessionCookie).toContain("HttpOnly; Secure; SameSite=Strict");
    expect(sessionCookie).toContain("Max-Age=" + ADMIN_SESSION_TTL_SECONDS);
    expect((await signIn(ck)).status).toBe(401);
    const remote = { Cookie: sessionCookie.split(";")[0], Origin: origin };
    for (const path of ["/admin/users", "/admin/settings", "/admin/analytics", "/admin/regions", "/admin/session"]) {
      const r = await req(path, "GET", remote);
      expect(r.status).toBe(200);
      expect(r.headers.get("cache-control")).toBe("private, no-store");
    }
    expect((await req(island, "PATCH", { Cookie: remote.Cookie }, { enabled: false })).status).toBe(403);
    expect((await req(island, "PATCH", { ...remote, Origin: "https://other.example" }, { enabled: false })).status).toBe(403);
    expect((await req(island, "PATCH", remote, { enabled: "false" })).status).toBe(400);
    const disabled = await req(island, "PATCH", remote, { enabled: false });
    expect(disabled.status).toBe(200);
    expect((await disabled.json()).region.enabled).toBe(false);
    expect(JSON.parse(readFileSync(regionStatusPath, "utf8"))["mangrove-bay-2"]).toBe(false);
    const reenabled = await req(island, "PATCH", remote, { enabled: true });
    expect(reenabled.status).toBe(200);
    expect((await reenabled.json()).region.enabled).toBe(true);
    expect(JSON.parse(readFileSync(regionStatusPath, "utf8"))["mangrove-bay-2"]).toBe(true);
    const health = await (await req("/health", "GET", remote)).json();
    expect(health.rooms).toBeArray();
    const id = player.user.id;
    const testUser = await req("/admin/users/test-user", "POST", remote, {});
    expect(testUser.status).toBe(200);
    expect((await testUser.json()).user.isTest).toBe(true);
    const edit = await req("/admin/users/"+id, "PATCH", remote, { username: "UpdatedDriver", level: 2, money: 200 });
    expect(edit.status).toBe(200);
    expect((await edit.json()).user).toMatchObject({ username: "UpdatedDriver", level: 2, money: 200 });
    expect((await req("/admin/settings", "PATCH", remote, { maxPlayers: 32, maxRooms: 4 })).status).toBe(200);
    expect((await (await req("/admin/settings", "GET", remote)).json()).maxPlayers).toBe(32);
    expect((await req("/admin/settings", "PATCH", { Cookie: remote.Cookie }, { maxPlayers: 64, maxRooms: 4 })).status).toBe(403);
    const impersonation = await req("/admin/users/"+id+"/login-as", "POST", remote, {});
    expect(impersonation.status).toBe(200);
    const { token: playerToken } = await impersonation.json();
    const playerSession = { Authorization: "Bearer " + playerToken };
    expect((await (await req("/me", "GET", playerSession)).json()).user.isImpersonation).toBe(true);
    expect((await req("/admin/users", "GET", playerSession)).status).toBe(403);
    expect((await req("/admin/users/"+adminRoleByPassword.user.id+"/login-as", "POST", remote, {})).status).toBe(403);
    expect((await req("/admin/users/"+id+"/playtest-mission", "GET", remote)).status).toBe(403);
    expect((await req("/admin/users/"+id+"/ban", "POST", { Cookie: remote.Cookie }, {})).status).toBe(403);
    expect((await req("/admin/users/"+id+"/ban", "POST", remote, { reason: "isolated test" })).status).toBe(200);
    expect((await req("/admin/users/"+id+"/unban", "POST", remote, {})).status).toBe(200);
    expect((await req("/admin/users/"+id+"/kick", "POST", remote, {})).status).toBe(200);
    expect((await req("/admin/users/"+id+"/logout", "POST", remote, {})).status).toBe(200);
    expect((await req("/admin/session", "DELETE", remote)).status).toBe(200);
    expect((await req("/admin/users", "GET", remote)).status).toBe(403);
  } finally {
    await game.stop();
    rmSync(scratch, { recursive: true, force: true });
  }
});

