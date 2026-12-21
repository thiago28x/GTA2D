import { verifyGoogleIdToken } from "./providers/google-oidc.js";
import { readJson } from "../http/util.js";

const CHALLENGE = "__Host-tv-admin-challenge";
const SESSION = "__Host-tv-admin";
const CHALLENGE_TTL = 5 * 60;
const SESSION_TTL = 30 * 60;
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

export function createRemoteAdmin({ googleClientId, adminEmails, verify = verifyGoogleIdToken }) {
  const allowlist = new Set(adminEmails);
  const challenges = new Map();
  const sessions = new Map();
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
  const getAdmin = (req, origin, write = false) => {
    if (!sameSite(req, origin, write)) return null;
    const key = fromCookie(req, SESSION);
    const session = sessions.get(key);
    if (!session || session.expiresAt <= Date.now() || !allowlist.has(session.email)) {
      if (key) sessions.delete(key);
      return null;
    }
    // A separately verified administrative principal. No player identity is
    // linked, elevated, or trusted based on a game session or database role.
    return { id: "verified-google:" + session.sub, username: "Google admin", role: "admin" };
  };

  async function handle(req, url, origin) {
    const path = url.pathname;
    if (!path.startsWith("/admin/session")) return null;
    if (path === "/admin/session" && req.method === "GET") {
      return getAdmin(req, origin) ? send(200, { ok: true }) : send(401, { error: "google_sign_in_required" });
    }
    if (!sameSite(req, origin, true)) return send(403, { error: "same_origin_required" });
    if (path === "/admin/session" && req.method === "DELETE") {
      sessions.delete(fromCookie(req, SESSION));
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
      sweep(sessions);
      sessions.delete(fromCookie(req, SESSION));
      if (sessions.size >= 128) return send(429, { error: "try_again" }, [clear]);
      const session = opaque();
      sessions.set(session, { email, sub: verified.sub, expiresAt: Date.now() + SESSION_TTL * 1000 });
      return send(200, { ok: true }, [clear, setCookie(SESSION, session, SESSION_TTL)]);
    }
    return send(404, { error: "not_found" });
  }

  return { handle, getAdmin };
}
