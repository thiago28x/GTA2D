import { expect, mock, test } from "bun:test";
import { CAPACITOR_ANDROID_ORIGIN, loadConfig } from "../config.js";
import { corsHeaders } from "../http/util.js";
import { createStore } from "../db/store.js";
import { createAuthService } from "../auth/auth-service.js";
import { createAuthRoutes } from "../http/auth-routes.js";
import { createClientErrorRoutes, createClientErrorStore } from "../http/client-error-routes.js";
import { isAllowedStaticPath } from "../http/static-policy.js";
import { requestBundledRegionMap } from "../../shared/region-map-request.js";
import { fetchRegionMap } from "../../shared/island-map-schema.js";
import { formatClientErrorSummary, reportClientError } from "../../shared/client-error-reporter.js";
import { resolve } from "node:path";
import {
  NATIVE_FCM_TOKEN_STORAGE_KEY,
  cleanupNativePushOnLogout,
  consumeNativePendingWaifuNpc,
  getNativePushPlugin,
  getPlatform,
  getPlatformConfig,
  isBundledCapacitorOrigin,
  isCapacitorAndroid,
  isCapacitorIOS,
  isCapacitorNative,
  isFeatureEnabled,
  isInteriorEnterable,
  isMobileApp,
  isPlayBillingPlatform,
  isWebPlatform,
  readStoredNativeFcmToken,
  resolveRemoteAssetUrl,
  writeStoredNativeFcmToken,
} from "../../shared/platform-runtime.js";
import { createWaifuApp } from "../../game3d/waifu-app.js";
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

test("privacy.html is publicly served and POST /auth/delete-account deletes account only with DELETE confirmation", async () => {
  expect(isAllowedStaticPath("/privacy.html")).toBe(true);

  const store = await createStore("");
  const auth = createAuthService({ store, config: { devMode: true } });
  const kicked = [];
  const handle = createAuthRoutes({
    auth,
    kickPlayer: (id, code, reason) => kicked.push({ id, code, reason }),
  });

  const signup = await auth.signup({
    email: "delete-me@example.com",
    password: "Password123!",
    username: "DeleteMePlayer",
  });
  expect(signup.ok).toBe(true);

  const cors = { Vary: "Origin" };
  const badReq = new Request("https://turbovice.online/auth/delete-account", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${signup.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ confirm: "nope" }),
  });
  const badRes = await handle(badReq, new URL(badReq.url), cors, "127.0.0.1");
  expect(badRes.status).toBe(400);
  expect(await auth.authenticate(signup.token)).not.toBeNull();

  const okReq = new Request("https://turbovice.online/auth/delete-account", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${signup.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ confirm: "DELETE" }),
  });
  const okRes = await handle(okReq, new URL(okReq.url), cors, "127.0.0.1");
  expect(okRes.status).toBe(200);
  expect(await auth.authenticate(signup.token)).toBeNull();
  expect(kicked.length).toBe(1);
  expect(kicked[0].code).toBe(4001);
});

test("platform feature flags disable casinoInterior, externalStore, and webGoogleAuth on android and ios, but keep them on web", () => {
  const webView = { __GAME_CONFIG__: { platform: "web" } };
  const androidView = { __GAME_CONFIG__: { platform: "android" } };
  const iosView = { Capacitor: { isNativePlatform: () => true, getPlatform: () => "ios" } };

  expect(getPlatform(webView)).toBe("web");
  expect(isWebPlatform(webView)).toBe(true);
  expect(isMobileApp(webView)).toBe(false);
  expect(isFeatureEnabled("casinoInterior", webView)).toBe(true);
  expect(isFeatureEnabled("externalStore", webView)).toBe(true);
  expect(isFeatureEnabled("webGoogleAuth", webView)).toBe(true);
  expect(isInteriorEnterable("luckyTideCasino", webView)).toBe(true);
  expect(isInteriorEnterable("diner", webView)).toBe(true);

  expect(getPlatform(androidView)).toBe("android");
  expect(isCapacitorAndroid(androidView)).toBe(true);
  expect(isMobileApp(androidView)).toBe(true);
  expect(isFeatureEnabled("casinoInterior", androidView)).toBe(false);
  expect(isFeatureEnabled("externalStore", androidView)).toBe(false);
  expect(isFeatureEnabled("webGoogleAuth", androidView)).toBe(false);
  expect(isInteriorEnterable("luckyTideCasino", androidView)).toBe(false);
  expect(isInteriorEnterable("diner", androidView)).toBe(true);

  expect(getPlatform(iosView)).toBe("ios");
  expect(isCapacitorIOS(iosView)).toBe(true);
  expect(isMobileApp(iosView)).toBe(true);
  expect(isFeatureEnabled("casinoInterior", iosView)).toBe(false);
  expect(isFeatureEnabled("externalStore", iosView)).toBe(false);
  expect(isFeatureEnabled("webGoogleAuth", iosView)).toBe(false);
  expect(isInteriorEnterable("luckyTideCasino", iosView)).toBe(false);
  expect(isInteriorEnterable("diner", iosView)).toBe(true);

  // Explicit per-build/config feature override takes precedence.
  const overrideAndroid = {
    __GAME_CONFIG__: { platform: "android", features: { casinoInterior: true, externalStore: true } },
  };
  expect(isFeatureEnabled("casinoInterior", overrideAndroid)).toBe(true);
  expect(isInteriorEnterable("luckyTideCasino", overrideAndroid)).toBe(true);
  expect(isFeatureEnabled("externalStore", overrideAndroid)).toBe(true);
});

test("native push runtime helpers resolve PushNotifications plugin, consume pending deep link, and clean up on logout", async () => {
  const store = new Map();
  const unregister = mock(async () => {});
  const fetchMock = mock(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
  const plugin = { unregister };
  let pendingNpc = "companion:kandy";
  const view = {
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => "android",
      Plugins: { PushNotifications: plugin },
    },
    TurboViceNative: {
      consumePendingWaifuNpc: () => {
        const v = pendingNpc;
        pendingNpc = null;
        return v;
      },
    },
    localStorage: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, v),
      removeItem: (k) => store.delete(k),
    },
    fetch: fetchMock,
  };

  expect(getNativePushPlugin(view)).toBe(plugin);
  expect(getNativePushPlugin({})).toBeNull();
  expect(consumeNativePendingWaifuNpc(view)).toBe("companion:kandy");
  expect(consumeNativePendingWaifuNpc(view)).toBeNull();

  writeStoredNativeFcmToken("fcm-token-abc123", view);
  expect(readStoredNativeFcmToken(view)).toBe("fcm-token-abc123");
  expect(store.get(NATIVE_FCM_TOKEN_STORAGE_KEY)).toBe("fcm-token-abc123");

  await cleanupNativePushOnLogout("https://turbovice.online", "jwt-123", view);
  expect(readStoredNativeFcmToken(view)).toBeNull();
  expect(unregister).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, reqInit] = fetchMock.mock.calls[0];
  expect(url).toBe("https://turbovice.online/api/waifus/push/fcm-unsubscribe");
  expect(reqInit.headers.Authorization).toBe("Bearer jwt-123");
  expect(JSON.parse(reqInit.body)).toEqual({ token: "fcm-token-abc123" });
});

test("waifu-app asks Android notification permission only on settings click, subscribes/unsubscribes FCM, and routes notification taps", async () => {
  const listeners = new Map();
  const storage = new Map();
  let permState = "prompt";
  const requestPermissions = mock(async () => {
    permState = "granted";
    return { receive: "granted" };
  });
  const checkPermissions = mock(async () => ({ receive: permState }));
  const createChannel = mock(async () => {});
  const register = mock(async () => {
    queueMicrotask(() => {
      for (const cb of listeners.get("registration") ?? []) cb({ value: "android-fcm-token-xyz" });
    });
  });
  const unregister = mock(async () => {});
  const plugin = {
    checkPermissions,
    requestPermissions,
    createChannel,
    register,
    unregister,
    addListener: async (event, cb) => {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event).push(cb);
      return { remove: async () => {} };
    },
  };

  const savedGlobals = {
    window: globalThis.window,
    document: globalThis.document,
    fetch: globalThis.fetch,
    localStorage: globalThis.localStorage,
  };
  const apiCalls = [];
  let deviceCount = 0;

  const makeEl = (tag, className = "", text = "") => {
    const node = {
      tagName: tag.toUpperCase(),
      className,
      textContent: text,
      style: {},
      children: [],
      attributes: new Map(),
      append(...items) {
        for (const item of items) if (item) this.children.push(item);
      },
      replaceChildren(...items) {
        this.children = [];
        this.append(...items);
      },
      setAttribute(k, v) {
        this.attributes.set(k, String(v));
      },
      querySelector(sel) {
        const cls = sel.startsWith(".") ? sel.slice(1) : sel;
        for (const child of this.children) {
          if (child?.className?.split(/\s+/).includes(cls)) return child;
          const nested = child?.querySelector?.(sel);
          if (nested) return nested;
        }
        return null;
      },
    };
    return node;
  };

  try {
    globalThis.localStorage = {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, v),
      removeItem: (k) => storage.delete(k),
    };
    globalThis.document = {
      hidden: false,
      activeElement: null,
      createElement: (tag) => makeEl(tag),
      addEventListener: () => {},
    };
    globalThis.window = {
      location: { origin: "https://localhost" },
      localStorage: globalThis.localStorage,
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => "android",
        Plugins: { PushNotifications: plugin },
      },
      addEventListener: () => {},
      confirm: () => true,
    };
    globalThis.fetch = async (url, init = {}) => {
      const path = new URL(url).pathname;
      const body = init.body ? JSON.parse(init.body) : null;
      apiCalls.push({ path, body });
      if (path === "/api/waifus/status") {
        return new Response(
          JSON.stringify({
            enabled: true,
            billingReady: false,
            pushKey: null,
            fcmPushReady: true,
            consent: true,
            paid: true,
            remaining: 0,
            aiReady: true,
            proactive: true,
            mutedAlerts: false,
            deviceCount,
            threads: [{ id: "companion:kandy", name: "Kandy", presetId: "diva_noite", muted: false, unread: false }],
          }),
          { status: 200 },
        );
      }
      if (path === "/api/waifus/push/fcm-subscribe") {
        deviceCount = 1;
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (path === "/api/waifus/push/fcm-unsubscribe") {
        deviceCount = 0;
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const opened = [];
    const rootBody = makeEl("div");
    const app = createWaifuApp({
      apiUrl: "https://turbovice.online",
      getToken: () => "token-android-1",
      onOpenNotification: (npc) => opened.push(npc),
      el: makeEl,
      button: (cls, text) => makeEl("button", cls, text),
    });

    try {
      app.init();
      await Bun.sleep(15);
      // Permission is never prompted cold on launch.
      expect(requestPermissions).not.toHaveBeenCalled();

      app.mount(rootBody, null);
      await Bun.sleep(15);

      // Open Waifu settings pane.
      const findButton = (node, label) => {
        if (node.tagName === "BUTTON" && node.textContent === label) return node;
        for (const child of node.children || []) {
          const hit = findButton(child, label);
          if (hit) return hit;
        }
        return null;
      };
      findButton(rootBody, "Waifu settings").onclick();
      await Bun.sleep(15);
      expect(requestPermissions).not.toHaveBeenCalled();

      const enableBtn = findButton(rootBody, "Enable device notifications");
      expect(enableBtn).toBeTruthy();
      enableBtn.onclick();
      await Bun.sleep(25);

      expect(requestPermissions).toHaveBeenCalledTimes(1);
      expect(createChannel).toHaveBeenCalledTimes(1);
      expect(register).toHaveBeenCalledTimes(1);
      expect(apiCalls.some((c) => c.path === "/api/waifus/push/fcm-subscribe" && c.body?.token === "android-fcm-token-xyz" && c.body?.platform === "android")).toBe(true);
      expect(storage.get(NATIVE_FCM_TOKEN_STORAGE_KEY)).toBe("android-fcm-token-xyz");

      // Disable device notifications.
      const disableBtn = findButton(rootBody, "Turn off device notifications");
      expect(disableBtn).toBeTruthy();
      disableBtn.onclick();
      await Bun.sleep(25);
      expect(apiCalls.some((c) => c.path === "/api/waifus/push/fcm-unsubscribe" && c.body?.token === "android-fcm-token-xyz")).toBe(true);
      expect(unregister).toHaveBeenCalledTimes(1);
      expect(storage.has(NATIVE_FCM_TOKEN_STORAGE_KEY)).toBe(false);

      // Notification tap routes to companion thread.
      for (const cb of listeners.get("pushNotificationActionPerformed") ?? []) {
        cb({ actionId: "tap", notification: { data: { npc: "companion:kandy" } } });
      }
      expect(opened).toEqual(["companion:kandy"]);
    } finally {
      app.dispose();
    }
  } finally {
    globalThis.window = savedGlobals.window;
    globalThis.document = savedGlobals.document;
    globalThis.fetch = savedGlobals.fetch;
    globalThis.localStorage = savedGlobals.localStorage;
  }
});

test("requestBundledRegionMap uses /api/region-map first and falls back to local bundled JSON on CORS/404 failure", async () => {
  const seen = [];
  const remoteMap = { regionId: "vice-key-1", source: "remote" };
  const localMap = { regionId: "vice-key-1", source: "local" };

  const fromRemote = await requestBundledRegionMap("vice-key-1", {
    apiUrl: "https://turbovice.online",
    request: async (url) => {
      seen.push(String(url));
      return { ok: true, json: async () => remoteMap };
    },
  });
  expect(fromRemote).toEqual(remoteMap);
  expect(seen[0]).toBe("https://turbovice.online/api/region-map/vice-key-1");

  const seenFallback = [];
  const fromLocal = await requestBundledRegionMap("vice-key-1", {
    apiUrl: "https://turbovice.online",
    request: async (url) => {
      const href = String(url);
      seenFallback.push(href);
      if (href.startsWith("https://turbovice.online/")) throw new TypeError("CORS blocked");
      return { ok: true, json: async () => localMap };
    },
  });
  expect(fromLocal).toEqual(localMap);
  expect(seenFallback).toHaveLength(2);
  expect(seenFallback[0]).toBe("https://turbovice.online/api/region-map/vice-key-1");
  expect(seenFallback[1].endsWith("/data/island-maps/vice-key-1.json")).toBe(true);

  // If a newer remote map fails validation against an older APK catalog, fetchRegionMap falls back to local bundled map.
  const validLocal = await Bun.file(resolve(import.meta.dir, "../../data/island-maps/vice-key-1.json")).json();
  const recovered = await fetchRegionMap("vice-key-1", {
    request: Promise.resolve({ ...validLocal, objects: [{ id: "future-1", assetType: "house:future_unshipped", x: 0, z: 0 }] }),
    fallbackRequest: async () => validLocal,
    strict: true,
  });
  expect(recovered.regionId).toBe("vice-key-1");
});

test("GET /api/region-map/:id serves CORS JSON and POST /api/client-errors scrubs secrets and stores telemetry", async () => {
  const logged = [];
  const errorStore = createClientErrorStore({ maxEntries: 5, logger: (line) => logged.push(line) });
  const handle = createClientErrorRoutes({
    auth: { authenticate: async (tok) => (tok === "valid-jwt" ? { id: "p-1", username: "Tester" } : null) },
    errorStore,
    mapsDir: resolve(import.meta.dir, "../../data/island-maps"),
  });
  const cfg = loadConfig({ CORS_ORIGINS: "https://turbovice.online" });

  const mapReq = new Request("https://turbovice.online/api/region-map/vice-key-1", {
    headers: { origin: CAPACITOR_ANDROID_ORIGIN },
  });
  const mapRes = await handle(mapReq, new URL(mapReq.url), corsHeaders(mapReq, cfg), "127.0.0.1");
  expect(mapRes.status).toBe(200);
  expect(mapRes.headers.get("Access-Control-Allow-Origin")).toBe(CAPACITOR_ANDROID_ORIGIN);
  const mapBody = await mapRes.json();
  expect(mapBody.regionId).toBe("vice-key-1");

  const badMapReq = new Request("https://turbovice.online/api/region-map/not-a-region");
  const badMapRes = await handle(badMapReq, new URL(badMapReq.url), corsHeaders(badMapReq, cfg), "127.0.0.1");
  expect(badMapRes.status).toBe(404);

  const errReq = new Request("https://turbovice.online/api/client-errors", {
    method: "POST",
    headers: {
      origin: CAPACITOR_ANDROID_ORIGIN,
      authorization: "Bearer valid-jwt",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      kind: "boot",
      platform: "android",
      appVersion: "1.0.2",
      stage: "38% · Loading Vice Keys...",
      message: "Failed fetching https://turbovice.online/ws?token=supersecret123&ticket=abc",
      stack: "Error: Authorization Bearer secret.jwt.token",
    }),
  });
  const errRes = await handle(errReq, new URL(errReq.url), corsHeaders(errReq, cfg), "127.0.0.1");
  expect(errRes.status).toBe(200);
  expect(errRes.headers.get("Access-Control-Allow-Origin")).toBe(CAPACITOR_ANDROID_ORIGIN);
  const receipt = await errRes.json();
  expect(receipt.ok).toBe(true);
  expect(receipt.id).toMatch(/^CE-[A-F0-9]{6}$/);

  const summary = errorStore.summary();
  expect(summary.total).toBe(1);
  expect(summary.byPlatform.android).toBe(1);
  expect(summary.errors[0].username).toBe("Tester");
  expect(summary.errors[0].message).not.toContain("supersecret123");
  expect(summary.errors[0].message).not.toContain("ticket=abc");
  expect(summary.errors[0].stack).not.toContain("secret.jwt.token");
  expect(logged).toHaveLength(1);

  const sentBodies = [];
  const mockView = {
    location: { origin: "https://localhost", pathname: "/game.html" },
    navigator: { onLine: true, userAgent: "AndroidWebView/120" },
    Capacitor: { isNativePlatform: () => true, getPlatform: () => "android" },
    __GAME_CONFIG__: { platform: "android", apiUrl: "https://turbovice.online", appVersion: "1.0.2" },
    document: {
      getElementById: (id) => (id === "loadingPercent" ? { textContent: "38%" } : null),
    },
    fetch: async (_url, init) => {
      sentBodies.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ ok: true, id: "CE-ABCDEF" }), { status: 200 });
    },
  };
  const boom = new Error("Could not load authored map for vice-key-1.");
  const first = await reportClientError("boot", boom, { source: "game-boot" }, mockView);
  const duplicate = await reportClientError("boot", boom, { source: "game-boot" }, mockView);
  expect(first).toEqual({ id: "CE-ABCDEF" });
  expect(duplicate).toBeNull();
  expect(sentBodies).toHaveLength(1);
  expect(formatClientErrorSummary(boom, { reportId: first.id, view: mockView })).toBe(
    "ERR [38%]: Could not load authored map for vice-key-1. (android · 1.0.2 · CE-ABCDEF)",
  );
});
