import { verifyGoogleIdToken } from "./providers/google-oidc.js";
import { readJson } from "../http/util.js";
import { hashToken } from "./auth-service.js";

const CHALLENGE = "__Host-tv-admin-challenge";
const SESSION = "__Host-tv-admin";
const CHALLENGE_TTL = 5 * 60;
const DAY = 24 * 60 * 60;
// Browsers cap persistent cookie Max-Age at 400 days (RFC 6265bis).
export const ADMIN_SESSION_TTL_SECONDS = 400 * DAY;
const ADMIN_RENEW_WHEN_UNDER_MS = (ADMIN_SESSION_TTL_SECONDS - DAY) * 1000;
const cookiePattern = /^[a-f0-9]{64}$/;
const headers = { "Cache-Control": "private, no-store" };

function opaque() {
  return (crypto.randomUUID() + crypto.randomUUID()).replaceAll("-", "");
}
function fromCookie(req, name) {
  const value = req.headers.get("cookie")?.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(name + "="))?.slice(name.length + 1);
  return cookiePattern.test(value || "") ? value : null;
}
function setCookie(name, value, maxAge) {
  return name + "=" + value + "; Path=/; Max-Age=" + maxAge + "; HttpOnly; Secure; SameSite=Strict";
}

export function createRemoteAdmin({ googleClientId, adminEmails, store, verify = verifyGoogleIdToken }) {
  const allowlist = new Set(adminEmails);
  const challenges = new Map();
  const send = (status, data, cookies = []) => {
    const responseHeaders = new Headers(headers);
    for (const cookie of cookies) responseHeaders.append("Set-Cookie", cookie);
    return Response.json(data, { status, headers: responseHeaders });
  };
  const sweep = (table) => {
    const now = Date.now();
    for (const [key, entry] of table) if (now >= entry.expiresAt) table.delete(key);
  };
  const sameSite = (req, origin, write = false) => {
    if (["cross-site", "same-site"].includes(req.headers.get("sec-fetch-site"))) return false;
    const supplied = req.headers.get("origin");
    return write ? supplied === origin : !supplied || supplied === origin;
  };
  async function lookup(req, origin, write) {
    if (!googleClientId || !sameSite(req, origin, write)) return null;
    const key = fromCookie(req, SESSION);
    if (!key) return null;
    const digest = await hashToken(key);
    const now = Date.now();
    const session = await store.getVerifiedAdminSession(digest, new Date(now));
    if (!session || session.audience !== googleClientId || !allowlist.has(session.email)) return null;
    return { key, digest, now, session };
  }
  async function getAdmin(req, origin, write = false) {
    const identity = await lookup(req, origin, write);
    if (!identity) return null;
    // A separately verified administrative principal. No player identity is
    // linked, elevated, or trusted based on a game session or database role.
    return { id: "verified-google:" + identity.session.sub, username: "Google admin", role: "admin" };
  }

  async function handle(req, url, origin) {
    const path = url.pathname;
    if (!path.startsWith("/admin/session")) return null;
    if (path === "/admin/session" && req.method === "GET") {
      const identity = await lookup(req, origin, false);
      if (!identity) return send(401, { error: "google_sign_in_required" });
      const { key, digest, now, session } = identity;
      // Renew at most daily, only for a cookie accepted by the current allowlist.
      if (session.expiresAt - now <= ADMIN_RENEW_WHEN_UNDER_MS) {
        const expiresAt = new Date(now + ADMIN_SESSION_TTL_SECONDS * 1000);
        if (!(await store.extendVerifiedAdminSession(digest, new Date(now), expiresAt))) {
          return send(401, { error: "google_sign_in_required" });
        }
        return send(200, { ok: true }, [setCookie(SESSION, key, ADMIN_SESSION_TTL_SECONDS)]);
      }
      return send(200, { ok: true });
    }
    if (!sameSite(req, origin, true)) return send(403, { error: "same_origin_required" });
    if (path === "/admin/session" && req.method === "DELETE") {
      const key = fromCookie(req, SESSION);
      if (key) await store.removeVerifiedAdminSession(await hashToken(key));
      return send(200, { ok: true }, [setCookie(SESSION, "", 0)]);
    }
    if (!googleClientId) return send(503, { error: "google_auth_disabled" });
    if (path === "/admin/session/challenge" && req.method === "POST") {
      sweep(challenges);
      challenges.delete(fromCookie(req, CHALLENGE));
      if (challenges.size >= 1024) return send(429, { error: "try_again" });
      const key = opaque();
      const nonce = opaque();
      challenges.set(key, { nonce, expiresAt: Date.now() + CHALLENGE_TTL * 1000 });
      return send(200, { nonce }, [setCookie(CHALLENGE, key, CHALLENGE_TTL)]);
    }
    if (path === "/admin/session/google" && req.method === "POST") {
      const key = fromCookie(req, CHALLENGE);
      const challenge = challenges.get(key);
      challenges.delete(key);
      const clear = setCookie(CHALLENGE, "", 0);
      if (!challenge || challenge.expiresAt <= Date.now()) return send(401, { error: "challenge_expired" }, [clear]);
      const body = await readJson(req);
      const credential = body.value?.credential;
      if (body.bad || typeof credential !== "string" || credential.length > 8192) {
        return send(400, { error: "invalid_credential" }, [clear]);
      }
      const verified = await verify(credential, googleClientId);
      const email = verified.ok ? verified.email.trim().toLowerCase() : "";
      const domain = email.split("@").at(-1);
      // Google is authoritative for Gmail and for the managed domain in hd.
      // A third-party mailbox used as a Google account is not proof of
      // continued control of that external mailbox.
      const authoritative = domain === "gmail.com" || domain === "googlemail.com" ||
        (domain && verified.hostedDomain?.toLowerCase() === domain);
      if (!verified.ok || verified.emailVerified !== true || verified.nonce !== challenge.nonce ||
          !verified.sub || !authoritative || !allowlist.has(email)) {
        return send(403, { error: "google_admin_not_allowed" }, [clear]);
      }
      const prior = fromCookie(req, SESSION);
      if (prior) await store.removeVerifiedAdminSession(await hashToken(prior));
      const session = opaque();
      await store.createVerifiedAdminSession({
        tokenHash: await hashToken(session), email, sub: verified.sub, audience: googleClientId,
        expiresAt: new Date(Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000),
      });
      return send(200, { ok: true }, [clear, setCookie(SESSION, session, ADMIN_SESSION_TTL_SECONDS)]);
    }
    return send(404, { error: "not_found" });
  }

  return { handle, getAdmin };
}
