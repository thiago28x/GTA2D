import { canWearPlayerLook } from "../../shared/player-look.js";
import { scheduleDailyHeat } from "../db/heat.js";
import { PLAYER_MESH_IDS, DEFAULT_AVATARS, isValidMesh } from "../../data/player-meshes.js";
import { getRandomRoadsideSpawn } from "../../shared/island-math.js";
import { verifyGoogleIdToken } from "./providers/google-oidc.js";
import { cleanAttribution } from "../db/analytics-store.js";
import { isReservedUsername } from "../../shared/reserved-usernames.js";

const DAY_MS = 24 * 3600 * 1000;
export const SESSION_TTL_MS = 10 * 365 * DAY_MS;
const SESSION_RENEW_WHEN_UNDER_MS = SESSION_TTL_MS - DAY_MS;
const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;

export const normalizeEmail = (e) => typeof e === "string" ? e.trim().toLowerCase() : "";
export const validUsername = (u) => typeof u === "string" && USERNAME_RE.test(u);

export async function hashToken(token) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Buffer.from(buf).toString("hex");
}

function newToken() {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
}

function pickFor(id, list) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}

export function createAuthService({
  store,
  adminEmails = [],
  devMode = true,
  googleClientId = "",
  verifyGoogleToken = verifyGoogleIdToken,
  viceKeyStorySpawn = null,
}) {
  const admins = new Set(adminEmails.map(normalizeEmail));

  async function issueSession(user, ttlMs = SESSION_TTL_MS, opts = {}) {
    const token = newToken();
    const tokenHash = await hashToken(token);
    await store.createSession({
      playerId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + ttlMs),
      isImpersonation: !!opts.isImpersonation,
      impersonatedBy: opts.impersonatedBy ?? null,
    });
    if (!opts.isImpersonation) scheduleDailyHeat(store.sql, user.id, tokenHash);
    return token;
  }

  function derivedUsername(email) {
    const base = email.split("@")[0].replace(/[^A-Za-z0-9_]/g, "").slice(0, 14) || "driver";
    return base.length >= 3 ? base : base + "_" + Math.floor(Math.random() * 900 + 100);
  }

  return {
    googleClientId,
    async signup({ email, password, username, attribution }) {
      const emailNorm = normalizeEmail(email);
      if (!EMAIL_RE.test(emailNorm)) return { ok: false, status: 400, error: "invalid_email", message: "Invalid email." };
      if (typeof password !== "string" || password.length < 8 || password.length > 128) {
        return { ok: false, status: 400, error: "invalid_password", message: "Password must be 8-128 characters." };
      }
      const wantsName = username !== undefined && username !== null && username !== "";
      if (wantsName && !validUsername(username)) {
        return { ok: false, status: 400, error: "invalid_username", message: "Username: 3-20 letters, numbers or _." };
      }
      if (wantsName && isReservedUsername(username)) {
        return { ok: false, status: 400, error: "reserved_username", message: "That name belongs to a story character. Pick another username." };
      }

      const passwordHash = await Bun.password.hash(password, { algorithm: "argon2id" });
      const id = crypto.randomUUID();
      // Password sign-up does not verify ownership of the asserted mailbox.
      // Preserve the direct-local developer fixture behavior, not live role grants.
      const role = devMode && admins.has(emailNorm) ? "admin" : "player";
      let base = wantsName ? username : derivedUsername(emailNorm);
      if (!wantsName && isReservedUsername(base)) base = "driver";

      let res;
      for (let attempt = 0; attempt < 6; attempt++) {
        const name = attempt === 0 ? base : `${base.slice(0, 15)}_${Math.floor(Math.random() * 9000 + 1000)}`;
        const isTest = emailNorm.endsWith("@test.local");
        res = await store.createAccount({
          id,
          email: String(email).trim(),
          emailNorm,
          passwordHash,
          username: name,
          level: 1,
          avatar: pickFor(id, DEFAULT_AVATARS),
          playerMesh: pickFor(id + "m", PLAYER_MESH_IDS),
          role,
          isTest,
          signupMethod: isTest ? "test" : "email",
          attribution: cleanAttribution(attribution),
        });
        if (res.ok || res.error !== "USERNAME_TAKEN" || wantsName) break;
      }
      if (!res.ok) {
        if (res.error === "USERNAME_TAKEN") return { ok: false, status: 409, error: "username_taken", message: "Username already taken." };
        return { ok: false, status: 400, error: "signup_failed", message: "Could not create account with these details." };
      }
      if (devMode) console.log(`[auth] (dev) email verification skipped for ${emailNorm}`);
      await store.touchLogin(id);
      return { ok: true, token: await issueSession(res.user), user: res.user };
    },

    async login({ email, password }) {
      const generic = { ok: false, status: 401, error: "invalid_credentials", message: "Invalid email or password." };
      const emailNorm = normalizeEmail(email);
      if (!emailNorm || typeof password !== "string" || password.length > 128) return generic;
      const cred = await store.getCredentialsByEmail(emailNorm);
      // Always run a verify to keep timing similar for unknown emails.
      const hash = cred?.passwordHash || DUMMY_HASH;
      const good = await Bun.password.verify(password, hash).catch(() => false);
      if (!cred || !good) return generic;
      let user = cred.user;
      if (devMode && admins.has(emailNorm) && user.role !== "admin") {
        await store.setRole(user.id, "admin");
        user = { ...user, role: "admin" };
      }
      if (user.banned) {
        return { ok: false, status: 403, error: "banned", message: "Account banned.", reason: user.banReason };
      }
      await store.touchLogin(user.id);
      return { ok: true, token: await issueSession(user), user };
    },

    async loginWithGoogle({ credential, username, attribution }) {
      if (!googleClientId) {
        return { ok: false, status: 503, error: "google_auth_disabled", message: "Google sign-in is not configured." };
      }
      const verified = await verifyGoogleToken(credential, googleClientId);
      if (!verified.ok) {
        return { ok: false, status: 401, error: verified.error, message: verified.message };
      }

      const emailNorm = normalizeEmail(verified.email);
      const domain = emailNorm.split("@").at(-1);
      const authoritativeAdmin = admins.has(emailNorm) && verified.emailVerified === true &&
        (domain === "gmail.com" || domain === "googlemail.com" || verified.hostedDomain?.toLowerCase() === domain);
      let user = await store.findAccountByIdentity("google", verified.sub);

      if (!user) {
        const existing = await store.findAccountByEmail(emailNorm);
        if (existing) {
          if (!verified.emailVerified) {
            return {
              ok: false,
              status: 409,
              error: "email_not_verified",
              message: "Google email must be verified to link this account.",
            };
          }
          const linked = await store.linkIdentity({
            playerId: existing.id,
            provider: "google",
            providerSubject: verified.sub,
            providerEmail: verified.email,
            providerEmailVerified: verified.emailVerified,
          });
          // A concurrent first OAuth login may have linked this subject
          // elsewhere; never issue a session for an identity not actually bound.
          user = linked.ok ? existing : await store.findAccountByIdentity("google", verified.sub);
          if (!user) return {ok:false,status:409,error:"signup_failed",message:"Could not create Google account."};
        }
      }

      if (user) {
        if (authoritativeAdmin && user.role !== "admin") {
          await store.setRole(user.id, "admin");
          user = { ...user, role: "admin" };
        }
        if (user.banned) {
          return { ok: false, status: 403, error: "banned", message: "Account banned.", reason: user.banReason };
        }
        await store.touchLogin(user.id);
        return { ok: true, token: await issueSession(user), user };
      }

      const wantsName = username !== undefined && username !== null && username !== "";
      if (wantsName && !validUsername(username)) {
        return { ok: false, status: 400, error: "invalid_username", message: "Username: 3-20 letters, numbers or _." };
      }
      if (wantsName && isReservedUsername(username)) {
        return { ok: false, status: 400, error: "reserved_username", message: "That name belongs to a story character. Pick another username." };
      }

      const id = crypto.randomUUID();
      const role = authoritativeAdmin ? "admin" : "player";
      let base = wantsName ? username : derivedUsername(emailNorm);
      if (!wantsName && isReservedUsername(base)) base = "driver";

      let res;
      for (let attempt = 0; attempt < 6; attempt++) {
        const name = attempt === 0 ? base : `${base.slice(0, 15)}_${Math.floor(Math.random() * 9000 + 1000)}`;
        res = await store.createOAuthAccount({
          id,
          email: verified.email,
          emailNorm,
          username: name,
          level: 1,
          avatar: verified.picture || pickFor(id, DEFAULT_AVATARS),
          playerMesh: pickFor(id + "m", PLAYER_MESH_IDS),
          role,
          provider: "google",
          providerSubject: verified.sub,
          providerEmailVerified: verified.emailVerified,
          signupMethod: "google",
          attribution: cleanAttribution(attribution),
        });
        if (res.ok || res.error !== "USERNAME_TAKEN" || wantsName) break;
      }
      if (!res.ok) {
        if (res.error === "USERNAME_TAKEN") {
          return { ok: false, status: 409, error: "username_taken", message: "Username already taken." };
        }
        return { ok: false, status: 400, error: "signup_failed", message: "Could not create Google account." };
      }
      await store.touchLogin(id);
      return { ok: true, token: await issueSession(res.user), user: res.user };
    },

    /** Admin-only: mint a short-lived session as another user (support/debugging). */
    async loginAs(admin, target) {
      if (admin?.role !== "admin") {
        return { ok: false, status: 403, error: "forbidden", message: "Admin only." };
      }
      if (target.banned) {
        return { ok: false, status: 403, error: "banned", message: "Account banned.", reason: target.banReason };
      }
      console.log(`[admin] ${admin.username} (${admin.id}) logged in as ${target.username} (${target.id})`);
      // No touchLogin: lastLoginAt should keep showing the user's own last login.
      const token = await issueSession(target, 24 * 3600 * 1000, {
        isImpersonation: true, impersonatedBy: admin.id,
      });
      return { ok: true, token, user: { ...target, isImpersonation: true } };
    },

    /** Admin-only: create a throwaway test account with random credentials. */
    async createTestUser(admin) {
      if (admin?.role !== "admin") {
        return { ok: false, status: 403, error: "forbidden", message: "Admin only." };
      }
      for (let attempt = 0; attempt < 5; attempt++) {
        const suffix = Date.now().toString(36) +
          Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => (b % 36).toString(36)).join("");
        const id = crypto.randomUUID();
        const email = `test_${suffix}@test.local`;
        const res = await store.createAccount({
          id,
          email,
          emailNorm: email,
          passwordHash: await Bun.password.hash(`Test!${suffix}x9`, { algorithm: "argon2id" }),
          username: `Test_${suffix.slice(-10)}`,
          level: 1,
          avatar: pickFor(id, DEFAULT_AVATARS),
          playerMesh: pickFor(id + "m", PLAYER_MESH_IDS),
          role: "player",
          isTest: true,
          signupMethod: "test",
        });
        if (res.ok) {
          console.log(`[admin] ${admin.username} (${admin.id}) created test user ${res.user.username} (${id})`);
          return { ok: true, user: res.user };
        }
        if (res.error !== "USERNAME_TAKEN" && res.error !== "EMAIL_TAKEN") break;
      }
      return { ok: false, status: 500, error: "create_failed", message: "Could not create test user." };
    },

    async logout(token) {
      if(typeof token!=="string"||token.length<20||token.length>100)return null;
      const digest=await hashToken(token);
      return await store.revokeSession(digest)?digest:null;
    },

    /** Returns the user for a valid, non-banned session token, else null. */
    async authenticate(token) {
      if (typeof token !== "string" || token.length < 20 || token.length > 100) return null;
      const now = Date.now();
      const user = await store.getSessionUser(await hashToken(token), {
        renewBefore: new Date(now + SESSION_RENEW_WHEN_UNDER_MS),
        expiresAt: new Date(now + SESSION_TTL_MS),
      });
      if (!user || user.banned) return null;
      return user;
    },

    async completeSetup(user, { playerMesh, username }) {
      if (!isValidMesh(playerMesh) || !await canWearPlayerLook(store,user.id,playerMesh)) {
        return { ok: false, status: 400, error: "invalid_mesh", message: "Invalid character selection." };
      }
      const wantsName = username != null && (typeof username !== "string" || username.trim() !== "");
      const cleanName = wantsName && typeof username === "string" ? username.trim() : undefined;
      if (wantsName && !validUsername(cleanName)) {
        return { ok: false, status: 400, error: "invalid_username", message: "Username: 3-20 letters, numbers or _." };
      }
      if (wantsName && isReservedUsername(cleanName)) {
        return { ok: false, status: 400, error: "reserved_username", message: "That name belongs to a story character. Pick another username." };
      }
      const spawn = user.onboarded ? null : viceKeyStorySpawn?.() ?? getRandomRoadsideSpawn();
      if (!user.onboarded && viceKeyStorySpawn) await store.setPlayerFlag(user.id, "story:vice-key-v1");
      const res = await store.completeSetup(user.id, { playerMesh, username: cleanName, spawn });
      if (!res.ok) {
        if (res.error === "USERNAME_TAKEN") {
          return { ok: false, status: 409, error: "username_taken", message: "Username already taken." };
        }
        return { ok: false, status: 404, error: "not_found", message: "User not found." };
      }
      if (!user.onboarded) {
        await store.recordAnalyticsEvent?.({
          playerId: user.id, eventName: "setup_completed",
          isTest: user.isTest, isImpersonation: user.isImpersonation,
        }).catch((e) => console.warn("[analytics] setup_completed failed:", e.message));
      }
      return { ok: true, user: res.user, spawn };
    },

    async deleteAccount(user) {
      if (!user?.id) return { ok: false, status: 401, error: "unauthorized", message: "Not logged in." };
      if (user.isImpersonation) {
        return { ok: false, status: 403, error: "forbidden", message: "Cannot delete an impersonated account." };
      }
      const deleted = await store.deleteAccount(user.id);
      if (!deleted) {
        return { ok: false, status: 404, error: "not_found", message: "Account not found." };
      }
      return { ok: true };
    },
  };
}

const DUMMY_HASH = await Bun.password.hash("dummy-password-for-timing", { algorithm: "argon2id" });
