import { expect, mock, test } from "bun:test";
import { CAPACITOR_ANDROID_ORIGIN, loadConfig } from "../config.js";
import { corsHeaders } from "../http/util.js";
import {
  getPlatformConfig,
  isBundledCapacitorOrigin,
  isCapacitorAndroid,
  isCapacitorNative,
  isPlayBillingPlatform,
  resolveRemoteAssetUrl,
} from "../../shared/platform-runtime.js";
import { mountLandscapeGame, setupLoadingFullscreen } from "../../game3d/mobile-orientation.js";

test("loadConfig includes Capacitor Android origin by default and allows opt-out", () => {
  const defaultCfg = loadConfig({});
  expect(defaultCfg.corsOrigins).toContain(CAPACITOR_ANDROID_ORIGIN);

  const prodCfg = loadConfig({ CORS_ORIGINS: "https://turbovice.online,https://www.turbovice.online" });
  expect(prodCfg.corsOrigins).toContain("https://turbovice.online");
  expect(prodCfg.corsOrigins).toContain(CAPACITOR_ANDROID_ORIGIN);

  const optOutCfg = loadConfig({
    CORS_ORIGINS: "https://turbovice.online",
    ALLOW_CAPACITOR_ORIGIN: "false",
  });
  expect(optOutCfg.corsOrigins).not.toContain(CAPACITOR_ANDROID_ORIGIN);
});

test("corsHeaders accepts https://localhost Capacitor Android origin", () => {
  const cfg = loadConfig({ CORS_ORIGINS: "https://turbovice.online" });
  const req = new Request("https://turbovice.online/me", {
    headers: { origin: CAPACITOR_ANDROID_ORIGIN },
  });
  const headers = corsHeaders(req, cfg);
  expect(headers["Access-Control-Allow-Origin"]).toBe(CAPACITOR_ANDROID_ORIGIN);
  expect(headers["Access-Control-Allow-Headers"]).toContain("Authorization");
});

test("platform runtime detects web vs Capacitor Android and resolves remote asset URLs", () => {
  const webView = {
    location: { origin: "https://turbovice.online" },
    __GAME_CONFIG__: { version: "0.1.0", apiUrl: "https://turbovice.online" },
  };
  expect(isCapacitorNative(webView)).toBe(false);
  expect(isCapacitorAndroid(webView)).toBe(false);
  expect(isPlayBillingPlatform(webView)).toBe(false);
  expect(isBundledCapacitorOrigin(webView)).toBe(false);
  expect(resolveRemoteAssetUrl("assets/music/day/track.mp3", webView)).toBe("assets/music/day/track.mp3");

  const androidView = {
    Capacitor: { isNativePlatform: () => true, getPlatform: () => "android" },
    location: { origin: "https://localhost" },
    __GAME_CONFIG__: {
      platform: "android",
      apiUrl: "https://turbovice.online",
      appVersion: "1.0.0",
      bundleVersion: "v34",
    },
  };
  expect(isCapacitorNative(androidView)).toBe(true);
  expect(isCapacitorAndroid(androidView)).toBe(true);
  expect(isPlayBillingPlatform(androidView)).toBe(true);
  expect(isBundledCapacitorOrigin(androidView)).toBe(true);
  expect(getPlatformConfig(androidView)).toEqual({
    platform: "android",
    isNative: true,
    apiBaseUrl: "https://turbovice.online",
    wsBaseUrl: "wss://turbovice.online",
    appVersion: "1.0.0",
    bundleVersion: "v34",
  });
  expect(resolveRemoteAssetUrl("/assets/music/day/track.mp3", androidView)).toBe(
    "https://turbovice.online/assets/music/day/track.mp3",
  );
});

test("Capacitor Android skips rotated iframe shell and fullscreen button, and enables native game mode", () => {
  const setGameMode = mock();
  const view = {
    Capacitor: { isNativePlatform: () => true, getPlatform: () => "android" },
    TurboViceNative: { setGameMode },
    navigator: { maxTouchPoints: 5 },
    matchMedia: (query) => ({ matches: query === "(pointer: coarse)" }),
    document: { body: { replaceChildren: mock() } },
  };
  expect(mountLandscapeGame(view)).toBe(false);
  expect(setGameMode).toHaveBeenCalledWith(true);
  expect(view.document.body.replaceChildren).not.toHaveBeenCalled();

  const button = { hidden: true };
  setupLoadingFullscreen(button, "Retry", view);
  expect(button.hidden).toBe(true);
});
