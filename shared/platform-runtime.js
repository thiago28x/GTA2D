// Shared web / Capacitor Android runtime detection and platform helpers.
// Safe to import in browser pages, WebViews, and headless Bun tests.

export function isCapacitorNative(view = globalThis.window) {
  if (!view) return false;
  try {
    if (view.Capacitor?.isNativePlatform?.()) return true;
  } catch {}
  return view.__GAME_CONFIG__?.platform === "android";
}

export function isCapacitorAndroid(view = globalThis.window) {
  if (!view) return false;
  try {
    if (view.Capacitor?.isNativePlatform?.()) {
      return view.Capacitor?.getPlatform?.() === "android";
    }
  } catch {}
  return view.__GAME_CONFIG__?.platform === "android";
}

export function isPlayBillingPlatform(view = globalThis.window) {
  return isCapacitorAndroid(view);
}

export function getPlatformConfig(view = globalThis.window) {
  const cfg = view?.__GAME_CONFIG__ || {};
  const isNative = isCapacitorNative(view);
  const platform = isCapacitorAndroid(view) ? "android" : "web";
  const apiBaseUrl = String(cfg.apiUrl || "").trim().replace(/\/+$/, "");
  let wsBaseUrl = "";
  if (apiBaseUrl) {
    try {
      const u = new URL(apiBaseUrl);
      if (u.protocol === "http:" || u.protocol === "https:") {
        u.protocol = u.protocol === "https:" ? "wss:" : "ws:";
        u.pathname = "";
        u.search = "";
        u.hash = "";
        wsBaseUrl = u.toString().replace(/\/+$/, "");
      }
    } catch {}
  }
  return {
    platform,
    isNative,
    apiBaseUrl,
    wsBaseUrl,
    appVersion: String(cfg.appVersion || cfg.version || "0.1.0"),
    bundleVersion: String(cfg.bundleVersion || cfg.release || ""),
  };
}

export function isBundledCapacitorOrigin(view = globalThis.window) {
  if (!isCapacitorAndroid(view)) return false;
  const origin = view?.location?.origin || "";
  return origin === "https://localhost" || origin === "http://localhost" || origin === "capacitor://localhost";
}

export function resolveRemoteAssetUrl(relativePath, view = globalThis.window) {
  const clean = String(relativePath || "").replace(/^\/+/, "");
  if (!isBundledCapacitorOrigin(view)) return clean;
  const { apiBaseUrl } = getPlatformConfig(view);
  return apiBaseUrl ? `${apiBaseUrl}/${clean}` : clean;
}

export function setNativeGameMode(inGame, view = globalThis.window) {
  try {
    view?.TurboViceNative?.setGameMode?.(Boolean(inGame));
    return true;
  } catch {
    return false;
  }
}

export function openExternalUrl(url, view = globalThis.window) {
  const href = String(url || "").trim();
  if (!href) return false;
  try {
    if (view?.TurboViceNative?.openExternalUrl) {
      view.TurboViceNative.openExternalUrl(href);
      return true;
    }
  } catch {}
  try {
    view?.open?.(href, "_blank", "noopener,noreferrer");
    return true;
  } catch {
    return false;
  }
}
