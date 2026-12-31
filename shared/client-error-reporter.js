// Lightweight client error telemetry for web and Capacitor mobile release builds.
// Kept zero-dependency so page-entry.js stays well within the 32 KB viewport-shell budget.

const MAX_REPORTS_PER_LOAD = 6;
const SENSITIVE_QS = /([?&](?:token|ticket|code|auth|key)=)[^&\s)'"]+/gi;
const BEARER_RE = /Bearer\s+[A-Za-z0-9._~+/-]+=*/gi;

function scrub(raw, maxLen) {
  return String(raw ?? "")
    .replace(SENSITIVE_QS, "$1[redacted]")
    .replace(BEARER_RE, "Bearer [redacted]")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, maxLen);
}

function detectPlatform(view) {
  try {
    if (view?.Capacitor?.isNativePlatform?.()) {
      const p = String(view.Capacitor.getPlatform?.() || "").toLowerCase();
      if (p === "android" || p === "ios") return p;
    }
  } catch {}
  const cfg = String(view?.__GAME_CONFIG__?.platform || "").toLowerCase();
  return cfg === "android" || cfg === "ios" ? cfg : "web";
}

function resolveApiBase(view) {
  const configured = String(view?.__GAME_CONFIG__?.apiUrl || "").trim().replace(/\/+$/, "");
  if (configured) return configured;
  try {
    const loc = view?.location;
    if (loc && loc.port !== "5173" && loc.origin && loc.origin !== "null") return loc.origin;
  } catch {}
  return "";
}

function readLoadingStage(view) {
  try {
    const doc = view?.document;
    const pct = doc?.getElementById?.("loadingPercent")?.textContent?.trim() || "";
    const status = doc?.getElementById?.("loadingStatus")?.textContent?.trim() || "";
    if (pct && status) return `${pct} · ${status}`;
    return pct || status || "";
  } catch {
    return "";
  }
}

export function extractErrorInfo(error) {
  if (error instanceof Error) {
    return {
      name: scrub(error.name || "Error", 80),
      message: scrub(error.message || String(error), 500),
      stack: scrub(error.stack || "", 2000),
    };
  }
  if (error && typeof error === "object") {
    const msg = error.message || error.reason?.message || error.reason || error.error?.message || String(error);
    const stk = error.stack || error.reason?.stack || error.error?.stack || "";
    return {
      name: scrub(error.name || error.reason?.name || "Error", 80),
      message: scrub(msg, 500),
      stack: scrub(stk, 2000),
    };
  }
  return { name: "Error", message: scrub(error || "Unknown error", 500), stack: "" };
}

export function formatClientErrorSummary(error, { stage, reportId, view = globalThis.window } = {}) {
  const info = extractErrorInfo(error);
  const pct = (() => {
    if (stage) return stage;
    try { return view?.document?.getElementById?.("loadingPercent")?.textContent?.trim() || ""; } catch { return ""; }
  })();
  const platform = detectPlatform(view);
  const version = String(view?.__GAME_CONFIG__?.appVersion || view?.__GAME_CONFIG__?.version || "").trim();
  const meta = [platform, version, reportId].filter(Boolean).join(" · ");
  const prefix = pct ? `ERR [${pct}]` : "ERR";
  return `${prefix}: ${info.message || info.name}${meta ? ` (${meta})` : ""}`;
}

function getState(view) {
  if (!view) return { sent: 0, seen: new Set(), installed: false };
  if (!view.__TV_CLIENT_ERR_STATE__) {
    view.__TV_CLIENT_ERR_STATE__ = { sent: 0, seen: new Set(), installed: false };
  }
  return view.__TV_CLIENT_ERR_STATE__;
}

export async function reportClientError(kind, error, extra = {}, view = globalThis.window) {
  if (!view || typeof view.fetch !== "function") return null;
  const state = getState(view);
  const info = extractErrorInfo(error);
  const dedupeKey = `${kind}|${info.name}|${info.message}`;
  if (state.sent >= MAX_REPORTS_PER_LOAD || state.seen.has(dedupeKey)) return null;
  state.seen.add(dedupeKey);
  state.sent += 1;

  const apiBase = resolveApiBase(view);
  if (!apiBase) return null;
  const cfg = view.__GAME_CONFIG__ || {};
  let token = "";
  try { token = view.localStorage?.getItem?.("vk_token") || ""; } catch {}

  const payload = {
    kind: scrub(kind || "runtime", 32),
    name: info.name,
    message: info.message || "Unknown client error",
    stack: info.stack,
    stage: scrub(extra.stage || readLoadingStage(view), 160),
    source: scrub(extra.source || "", 64),
    page: scrub(view.location?.pathname || "", 120),
    origin: scrub(view.location?.origin || "", 120),
    platform: detectPlatform(view),
    appVersion: scrub(cfg.appVersion || cfg.version || "", 32),
    bundleVersion: scrub(cfg.bundleVersion || "", 32),
    online: typeof view.navigator?.onLine === "boolean" ? view.navigator.onLine : null,
    userAgent: scrub(view.navigator?.userAgent || "", 260),
  };

  try {
    const res = await view.fetch(`${apiBase}/api/client-errors`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
      keepalive: true,
      signal: typeof AbortSignal?.timeout === "function" ? AbortSignal.timeout(5000) : undefined,
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return typeof data?.id === "string" ? { id: data.id } : { ok: true };
  } catch {
    return null;
  }
}

export function installClientErrorHandlers({ source = "game", view = globalThis.window } = {}) {
  if (!view || typeof view.addEventListener !== "function") return;
  const state = getState(view);
  if (state.installed) return;
  state.installed = true;

  view.addEventListener("error", (event) => {
    const err = event?.error || new Error(event?.message || "Script error");
    const extra = { source };
    if (event?.filename) {
      const cleanFile = scrub(event.filename, 200);
      extra.stage = readLoadingStage(view) || `${cleanFile}:${event.lineno || 0}`;
    }
    void reportClientError("error", err, extra, view);
  });

  view.addEventListener("unhandledrejection", (event) => {
    void reportClientError("unhandledrejection", event?.reason || "Unhandled promise rejection", { source }, view);
  });
}
