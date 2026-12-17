// Auth gate: runs before the game modules are imported. Redirects to landing if not logged in.
const KEY = "vk_token";
const cfg = window.__GAME_CONFIG__ || {};
export const API_URL =
  cfg.apiUrl ||
  (typeof location !== "undefined" && location.port !== "5173" && location.origin !== "null"
    ? location.origin
    : "http://localhost:3001");

export function getToken() {
  try { return localStorage.getItem(KEY) || ""; } catch { return ""; }
}

export function redirectToLanding(message, clearToken = false) {
  try {
    if (clearToken) localStorage.removeItem(KEY);
    if (message) sessionStorage.setItem("vk_msg", message);
  } catch {}
  location.replace("landing.html");
}

/** Resolves {token, user} for a valid session; otherwise redirects and never resolves. */
export async function requireAuth({ allowNotOnboarded = false, retryUntil = 0 } = {}) {
  const token = getToken();
  if (!token) return redirectToLanding("Please log in to play."), new Promise(() => {});
  for (;;) {
    try {
      const remainingMs = retryUntil - Date.now();
      if (retryUntil && remainingMs <= 0) break;
      const res = await fetch(`${API_URL}/me`, {
        headers: { Authorization: `Bearer ${token}` },
        ...(remainingMs > 0 ? { signal: AbortSignal.timeout(Math.min(2000, remainingMs)) } : {}),
      });
      if (res.ok) {
        const body = await res.json();
        if (body?.user) {
          if (!allowNotOnboarded && !body.user.onboarded) {
            location.replace("setup.html");
            return new Promise(() => {});
          }
          return { token, user: body.user };
        }
      }
      if (res.status === 401 || res.status === 403) {
        return redirectToLanding("Session expired. Please log in again.", true), new Promise(() => {});
      }
    } catch {}
    const remainingMs = retryUntil - Date.now();
    if (remainingMs <= 0) break;
    await new Promise((resolve) => setTimeout(resolve, Math.min(300, remainingMs)));
  }
  if (retryUntil) {
    location.replace("lobby.html");
    return new Promise(() => {});
  }
  return redirectToLanding("Cannot reach the game server.", false), new Promise(() => {});
}