import { gamePage } from "./mobile-orientation.js";

// Tab-local hint only. The normal auth and server admission checks still run.
export const RESUME_WINDOW_MS = 60_000;
const KEY = "vk_dev_resume_v1";

function enabled() {
  return window.__GAME_CONFIG__?.localDev === true &&
    ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
}

export function prepareDevResume(params, regionId) {
  if (!enabled() || params.has("ws") || params.has("ticket") ||
      params.get("offline") === "1" || params.get("devResume") !== "1") return null;
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY));
    if (saved?.regionId === regionId && Number.isFinite(saved.until) &&
        saved.until - Date.now() <= RESUME_WINDOW_MS && saved.until > Date.now()) return saved;
  } catch { /* storage unavailable */ }
  return { until: 0 };
}

export function rememberDevRegion(userId, regionId, until = Date.now() + RESUME_WINDOW_MS) {
  if (!enabled() || !userId || !regionId) return;
  const page = gamePage();
  const url = new URL(page.location.href);
  if (url.searchParams.has("ws") || url.searchParams.get("offline") === "1") return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ userId, regionId, until }));
    url.searchParams.delete("ticket");
    url.searchParams.delete("roomId");
    url.searchParams.delete("spawnX");
    url.searchParams.delete("spawnZ");
    url.searchParams.delete("spawnHeading");
    url.searchParams.delete("editorPlay");
    url.searchParams.set("regionId", regionId);
    url.searchParams.set("devResume", "1");
    if (url.href !== page.location.href) page.history.replaceState(page.history.state, "", url);
  } catch { /* storage unavailable */ }
}

export function clearDevResume() {
  if (!enabled()) return;
  try { sessionStorage.removeItem(KEY); } catch {}
}
