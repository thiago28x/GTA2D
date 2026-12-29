import { createRateLimiter } from "../realtime/rate-limiter.js";
import { normalizeEmail } from "../auth/auth-service.js";
import { deviceTypeFromUserAgent } from "../db/analytics-store.js";
import { err, json, readJson, bearer, privateHeaders } from "./util.js";

/** Handles /auth/* and /me. Returns a Response, or null when the path isn't ours. */
function withServerAttribution(req, body) {
  const b = body && typeof body === "object" ? body : {};
  const attribution = b.attribution && typeof b.attribution === "object" ? { ...b.attribution } : {};
  attribution.deviceType = attribution.deviceType
    || deviceTypeFromUserAgent(req.headers.get("user-agent") || "");
  const country = req.headers.get("cf-ipcountry") || req.headers.get("x-country-code");
  if (country && country !== "XX") attribution.countryCode = country;
  return { ...b, attribution };
}

export function createAuthRoutes({ auth, kickPlayer, revokeSessionTransports }) {
  const ipLimiter = createRateLimiter({ max: 60, windowMs: 60_000 });
  const acctLimiter = createRateLimiter({ max: 10, windowMs: 60_000 });

  return async function handle(req, url, cors, ip) {
    const p = url.pathname;
    if (p !== "/me" && p !== "/me/setup" && !p.startsWith("/auth/")) return null;

    if (p === "/auth/config" && req.method === "GET") {
      return json({ googleClientId: auth.googleClientId || "" }, 200, cors);
    }

    cors=privateHeaders(cors);
    if (p === "/me" && req.method === "GET") {
      const user = await auth.authenticate(bearer(req));
      if (!user) return err(401, "unauthorized", "Not logged in.", cors);
      return json({ user }, 200, cors);
    }

    if (p === "/me/setup" && req.method === "POST") {
      const user = await auth.authenticate(bearer(req));
      if (!user) return err(401, "unauthorized", "Not logged in.", cors);
      const body = await readJson(req);
      if (body.bad) return err(400, "bad_request", "Invalid JSON body.", cors);
      const res = await auth.completeSetup(user, body.value);
      if (!res.ok) return err(res.status, res.error, res.message, cors);
      return json({ user: res.user, spawn: res.spawn }, 200, cors);
    }

    if (req.method !== "POST") return err(405, "method_not_allowed", "Method not allowed.", cors);

    if (p === "/auth/logout") {
      const token = bearer(req);
      if (token) {
        const digest=await auth.logout(token);
        if(digest)revokeSessionTransports?.(digest);
      }
      return json({ ok: true }, 200, cors);
    }

    if (p === "/auth/delete-account") {
      const token = bearer(req);
      const user = await auth.authenticate(token);
      if (!user) return err(401, "unauthorized", "Not logged in.", cors);
      const body = await readJson(req);
      if (body.bad) return err(400, "bad_request", "Invalid JSON body.", cors);
      if (String(body.value?.confirm || "").trim().toUpperCase() !== "DELETE") {
        return err(400, "confirmation_required", 'Type "DELETE" to confirm permanent account deletion.', cors);
      }
      const res = await auth.deleteAccount(user);
      if (!res.ok) return err(res.status, res.error, res.message, cors);
      kickPlayer?.(user.id, 4001, "account_deleted");
      return json({ ok: true }, 200, cors);
    }

    if (p === "/auth/google") {
      if (!ipLimiter.check(`${p}:${ip}`)) return err(429, "rate_limited", "Too many attempts. Try again soon.", cors);
      const body = await readJson(req);
      if (body.bad) return err(400, "bad_request", "Invalid JSON body.", cors);
      const res = await auth.loginWithGoogle(withServerAttribution(req, body.value || {}));
      if (!res.ok) {
        const out = { error: res.error, message: res.message };
        if (res.reason) out.reason = res.reason;
        return json(out, res.status, cors);
      }
      kickPlayer?.(res.user.id, 4002, "taken_over");
      return json({ token: res.token, user: res.user }, 200, cors);
    }

    if (p !== "/auth/signup" && p !== "/auth/login") return null;
    if (!ipLimiter.check(`${p}:${ip}`)) return err(429, "rate_limited", "Too many attempts. Try again soon.", cors);

    const body = await readJson(req);
    if (body.bad) return err(400, "bad_request", "Invalid JSON body.", cors);
    const b = withServerAttribution(req, body.value);
    if (!acctLimiter.check(`${p}:${ip}:${normalizeEmail(b.email)}`)) {
      return err(429, "rate_limited", "Too many attempts. Try again soon.", cors);
    }

    const res = p === "/auth/signup" ? await auth.signup(b) : await auth.login(b);
    if (!res.ok) {
      const out = { error: res.error, message: res.message };
      if (res.reason) out.reason = res.reason;
      return json(out, res.status, cors);
    }
    // A fresh login takes over any live connection of this account.
    kickPlayer?.(res.user.id, 4002, "taken_over");
    return json({ token: res.token, user: res.user }, 200, cors);
  };
}
