import { randomBytes } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { bearer, err, json, readTextBounded } from "./util.js";
import { createRateLimiter } from "../realtime/rate-limiter.js";
import { REGIONS_BY_ID } from "../../shared/regions.js";

const VALID_KINDS = new Set(["boot", "error", "unhandledrejection", "webglcontextlost", "runtime"]);
const VALID_PLATFORMS = new Set(["web", "android", "ios"]);
const SENSITIVE_QS = /([?&](?:token|ticket|code|auth|key)=)[^&\s)'"]+/gi;
const BEARER_RE = /Bearer\s+[A-Za-z0-9._~+/-]+=*/gi;

function cleanText(raw, maxLen) {
  return String(raw ?? "")
    .replace(SENSITIVE_QS, "$1[redacted]")
    .replace(BEARER_RE, "Bearer [redacted]")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function createClientErrorStore({ maxEntries = 200, logFile = null, logger = console.warn } = {}) {
  const entries = [];
  let total = 0;
  const byPlatform = { web: 0, android: 0, ios: 0 };
  const byKind = {};

  function record(raw, meta = {}) {
    const message = cleanText(raw?.message, 500);
    if (!message) return null;
    const kind = VALID_KINDS.has(raw?.kind) ? raw.kind : "runtime";
    const platform = VALID_PLATFORMS.has(raw?.platform) ? raw.platform : "web";
    const entry = {
      id: `CE-${randomBytes(3).toString("hex").toUpperCase()}`,
      at: new Date().toISOString(),
      kind,
      name: cleanText(raw?.name || "Error", 80),
      message,
      stack: cleanText(raw?.stack || "", 2000),
      stage: cleanText(raw?.stage || "", 160),
      source: cleanText(raw?.source || "", 64),
      page: cleanText(raw?.page || "", 120),
      origin: cleanText(raw?.origin || "", 120),
      platform,
      appVersion: cleanText(raw?.appVersion || "", 32),
      bundleVersion: cleanText(raw?.bundleVersion || "", 32),
      online: typeof raw?.online === "boolean" ? raw.online : null,
      userAgent: cleanText(raw?.userAgent || meta.userAgent || "", 260),
      playerId: meta.playerId ?? null,
      username: meta.username ?? null,
    };
    total += 1;
    byPlatform[platform] = (byPlatform[platform] || 0) + 1;
    byKind[kind] = (byKind[kind] || 0) + 1;
    entries.unshift(entry);
    if (entries.length > maxEntries) entries.length = maxEntries;

    if (typeof logger === "function") {
      const who = entry.username || entry.playerId || "anon";
      const ver = [entry.platform, entry.appVersion, entry.bundleVersion].filter(Boolean).join("/");
      logger(
        `[client-error] ${entry.id} [${ver}] (${entry.kind}) ${entry.stage ? `[${entry.stage}] ` : ""}${who}: ${entry.message}`,
      );
    }
    if (logFile) {
      try {
        mkdirSync(dirname(logFile), { recursive: true });
        appendFileSync(logFile, JSON.stringify(entry) + "\n", "utf8");
      } catch { /* Never fail request on disk log issues. */ }
    }
    return entry;
  }

  function summary({ limit = 100 } = {}) {
    const cap = Math.max(1, Math.min(maxEntries, Number(limit) || 100));
    return {
      total,
      stored: entries.length,
      byPlatform: { ...byPlatform },
      byKind: { ...byKind },
      errors: entries.slice(0, cap),
    };
  }

  return { record, summary };
}

export function createClientErrorRoutes({ auth, errorStore, mapsDir, reviewMap = null }) {
  const limiter = createRateLimiter({ max: 20, windowMs: 60000 });

  return async function handle(req, url, cors, ip = "unknown") {
    // GET /api/region-map/:regionId — CORS-enabled island map delivery for bundled mobile APKs.
    const mapMatch = url.pathname.match(/^\/api\/region-map\/([a-z0-9-]+)$/);
    if (mapMatch) {
      if (req.method !== "GET" && req.method !== "HEAD") {
        return err(405, "method_not_allowed", "Method not allowed.", cors);
      }
      const regionId = mapMatch[1];
      if (!Object.hasOwn(REGIONS_BY_ID, regionId)) {
        return err(404, "region_not_found", "Unknown region.", cors);
      }
      const headers = {
        ...cors,
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-cache",
      };
      if (reviewMap && regionId === "vice-key-1") {
        return req.method === "HEAD" ? new Response(null, { status: 200, headers }) : Response.json(reviewMap, { headers });
      }
      const file = Bun.file(resolve(mapsDir, `${regionId}.json`));
      if (!(await file.exists())) {
        return err(404, "map_not_found", "Region map not found.", cors);
      }
      return req.method === "HEAD"
        ? new Response(null, { status: 200, headers })
        : new Response(file, { status: 200, headers });
    }

    // POST /api/client-errors — accepts boot/runtime crash telemetry from web & mobile builds.
    if (url.pathname !== "/api/client-errors") return null;
    const headers = { ...cors, "Cache-Control": "private, no-store" };
    if (req.method !== "POST") return err(405, "method_not_allowed", "Method not allowed.", headers);
    if (!limiter.check(ip || "unknown")) return err(429, "rate_limited", "Too many error reports.", headers);

    const { text, bad } = await readTextBounded(req, 8192);
    if (bad || !text) return err(400, "bad_request", "Invalid error report payload.", headers);
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return err(400, "bad_request", "Invalid JSON body.", headers);
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return err(400, "bad_request", "Invalid JSON body.", headers);
    }

    const token = bearer(req);
    const user = token ? await auth?.authenticate?.(token).catch(() => null) : null;
    const saved = errorStore.record(body, {
      playerId: user?.id ?? null,
      username: user?.username ?? null,
      userAgent: req.headers.get("user-agent") || "",
    });
    if (!saved) return err(400, "bad_request", "Missing error message.", headers);
    return json({ ok: true, id: saved.id }, 200, headers);
  };
}
