// Shared web / Capacitor (Android & iOS) runtime detection and per-platform feature flags.
// Safe to import in browser pages, WebViews, and headless Bun tests.

const VALID_PLATFORMS = new Set(["web", "android", "ios"]);

// Central switchboard for toggling features across web, Android, and iOS builds.
// Any flag can also be overridden per build/version via window.__GAME_CONFIG__.features[flag].
export const PLATFORM_FEATURES = Object.freeze({
  casinoInterior: Object.freeze({ web: true, android: false, ios: false }),
  externalStore: Object.freeze({ web: true, android: false, ios: false }),
  webGoogleAuth: Object.freeze({ web: true, android: false, ios: false }),
});

export function getPlatform(view = globalThis.window) {
  if (!view) return "web";
  try {
    if (view.Capacitor?.isNativePlatform?.()) {
      const nativePlatform = String(view.Capacitor?.getPlatform?.() || "").toLowerCase();
      if (nativePlatform === "android" || nativePlatform === "ios") return nativePlatform;
    }
  } catch {}
  const configured = String(view.__GAME_CONFIG__?.platform || "").toLowerCase();
  return VALID_PLATFORMS.has(configured) ? configured : "web";
}

export function isCapacitorNative(view = globalThis.window) {
  const platform = getPlatform(view);
  if (platform === "android" || platform === "ios") return true;
  try {
    return Boolean(view?.Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

export function isCapacitorAndroid(view = globalThis.window) {
  return getPlatform(view) === "android";
}

export function isCapacitorIOS(view = globalThis.window) {
  return getPlatform(view) === "ios";
}

export function isMobileApp(view = globalThis.window) {
  const platform = getPlatform(view);
  return platform === "android" || platform === "ios";
}

export function isWebPlatform(view = globalThis.window) {
  return getPlatform(view) === "web";
}

export function isPlayBillingPlatform(view = globalThis.window) {
  return isCapacitorAndroid(view);
}

export function isFeatureEnabled(flagName, view = globalThis.window) {
  const overrides = view?.__GAME_CONFIG__?.features;
  if (overrides && typeof overrides[flagName] === "boolean") {
    return overrides[flagName];
  }
  const table = PLATFORM_FEATURES[flagName];
  if (!table) return true;
  const platform = getPlatform(view);
  return table[platform] !== false;
}

export function isInteriorEnterable(interiorType, view = globalThis.window) {
  if (interiorType === "luckyTideCasino") {
    return isFeatureEnabled("casinoInterior", view);
  }
  return true;
}

export function getPlatformConfig(view = globalThis.window) {
  const cfg = view?.__GAME_CONFIG__ || {};
  const isNative = isCapacitorNative(view);
  const platform = getPlatform(view);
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
  if (!isMobileApp(view)) return false;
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
