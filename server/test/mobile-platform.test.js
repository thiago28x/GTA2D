import { expect, mock, test } from "bun:test";
import { CAPACITOR_ANDROID_ORIGIN, loadConfig } from "../config.js";
import { corsHeaders } from "../http/util.js";
import { createStore } from "../db/store.js";
import { createAuthService } from "../auth/auth-service.js";
import { createAuthRoutes } from "../http/auth-routes.js";
import { isAllowedStaticPath } from "../http/static-policy.js";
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
