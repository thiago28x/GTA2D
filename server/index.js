import { validatePropertyPlacements } from "../shared/property-map-validation.js";
import { createPropertyRoutes, housingPlaytestFlags } from "./http/property-routes.js";
import { scheduleDailyHeat } from "./db/heat.js";
import { createShopRoutes } from "./http/shop-routes.js";
import { createWaifuRoutes } from "./http/waifu-routes.js";
import baseWorkshop from "../data/missions/story-workshop.json" with { type: "json" };
import { appendFileSync, mkdirSync, writeFileSync } from "fs";
import { extname, resolve, sep } from "path";
import { docksideLocations, DOCKSIDE_REGION } from "../shared/dockside-playtest.js";
import { martaLocations } from "../shared/marta-locations.js";
import { travisOpeningLocations, withTravisOpeningAssets } from "../shared/travis-opening-layout.js";
import { viceKeyLocations } from "../shared/vice-key-locations.js";
import { createStoryWorkshop } from "./services/story-workshop.js";
import { WAKE_DEBT, WAKE_STARTING_CASH, wakeUpBrokeLocations } from "../shared/wake-up-broke.js";
import { loadConfig } from "./config.js";
import { createVersionRoute } from "./http/version-route.js";
import { serveStaticAsset } from "./static-cache.js";
import { handleBuildingModelScale, MODEL_SCALE_ROUTE } from "./building-model-scale-store.js";
import { createStore } from "./db/store.js";
import { createAuthService, hashToken } from "./auth/auth-service.js";
import { createSessionTransports, sweepSessionTransports } from "./realtime/session-transports.js";
import { createRemoteAdmin } from "./auth/remote-admin.js";
import { createAuthRoutes } from "./http/auth-routes.js";
import { createAdminRoutes } from "./http/admin-routes.js";
import { createLobbyRoutes } from "./http/lobby-routes.js";
import { createLeaderboardRoutes } from "./http/leaderboard-routes.js";
import { createFeatureRequestRoutes } from "./http/feature-request-routes.js";
import { createGarageRoutes } from "./http/garage-routes.js";
import { createFriendRoutes } from "./http/friend-routes.js";
import { createPlayerRoutes } from "./http/player-routes.js";
import { createVehicleOwnershipService } from "./services/vehicle-ownership-service.js";
import { createLeaderboardService } from "./services/leaderboard-service.js";
import { bearer, corsHeaders, err } from "./http/util.js";
import { createRateLimiter } from "./realtime/rate-limiter.js";
import { createSystemMonitor } from "./services/system-monitor.js";
import { RoomRegistry } from "./services/room-registry.js";
import { buildIslandStaticLayout } from "../shared/island-layout.js";
import { DEFAULT_REGION_ID, REGIONS_BY_ID, getRegion, isRegionUnlocked } from "../shared/regions.js";
import { validateIslandMap } from "../shared/island-map-schema.js";
import { saveVehiclePerformance, saveVehiclePrice, VEHICLE_PRICE_ROUTE } from "./vehicle-performance-store.js";
import {
  DEFAULT_REGION_STATUS_PATH,
  clearMapCache,
  getRegionMapPath,
  loadRegionMap,
  loadRegionStatus,
  saveRegionStatus,
} from "./world/map-loader.js";
import {
  C2S,
  S2C,
  NET_DEFAULTS,
  PROTOCOL_VERSION,
  WORLD_CHAT_RADIUS,
  decodeMessage,
  encodeMessage,
} from "../shared/protocol.js";

const STORY_ARRIVAL_REGION = "mangrove-bay-2";
const STORY_DEPARTURE_MISSION = "leave_vice_key";
const STORY_DEBT_MISSION = "pay_redban";
const STORY_CROSSING_GUIDANCE = "Settle Redban's debt, finish Leave Vice Key, then use the story crossing.";

const ROOT = resolve(import.meta.dir, "..");
const serverVersion = createVersionRoute(ROOT);
const ROOT_PREFIX = ROOT.endsWith(sep) ? ROOT : ROOT + sep;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
};

const PUBLIC_ROOT_FILES = new Set([
  "game.html",
  "landing.html",
  "lobby.html",
  "payments.html",
  "showroom.html",
  "lobby.js",
  "setup.html",
  "setup.js",
  "admin.html",
  "admin.js",
  "attribution.js",
  "landing-i18n.js",
  "features.html",
  "features.js",
  "models.html",
  "cars.html",
]);

// "/", "/index.html" and "/landing.html" all serve landing.html.
// (The file on disk named index.html is a legacy prototype page and is
// intentionally not served.)
const LANDING_PATHS = new Set(["/", "/index.html", "/landing.html"]);

const PUBLIC_STATIC_DIRS = new Set([
  "assets",
  "buildings3d",
  "cars3d",
  "css",
  "data",
  "game3d",
  "js",
  "npcs3d",
  "shared",
]);

// Detached browser prototype: expose only its runtime files on the local dev server.
const AUTO_SHOP_FILES = new Set([
  "/auto-shop/index.html",
  "/auto-shop/shop.css",
  "/auto-shop/ui.js",
  "/auto-shop/catalog.js",
  "/auto-shop/dyno.js",
  "/auto-shop/garage.js",
  "/auto-shop/el-camino-shop.js",
  "/auto-shop/neon-preview.js",
  "/auto-shop/itasha-ember-vinyl.webp",
  "/auto-shop/tora-tiger-vinyl.webp",
  "/auto-shop/plasma-surge-vinyl.webp",
  "/auto-shop/sakura-wink-vinyl.webp",
  "/auto-shop/teal-diva-vinyl.webp",
  "/auto-shop/ghost-maid-vinyl.webp",
  "/auto-shop/straw-captain-hood.webp",
]);

const MISSION_DASHBOARD_FILES = new Set(["/mission-dashboard.html", "/mission-dashboard.css", "/mission-dashboard.js"]);

// First pt/es/it/en language from Accept-Language (q-value order), or null.
// The landing page cross-checks this against navigator.languages, which
// in-app WebViews often report as en-US regardless of the phone language.
function acceptLanguage(req) {
  const header = req.headers.get("accept-language") || "";
  const parts = header.split(",").map((part) => {
    const [tag, ...params] = part.trim().split(";");
    const q = params.map((x) => x.trim()).find((x) => x.startsWith("q="));
    return { tag: tag.toLowerCase(), q: q ? Number(q.slice(2)) || 0 : 1 };
  }).sort((a, b) => b.q - a.q);
  for (const { tag } of parts) {
    if (tag.startsWith("pt")) return "pt";
    if (tag.startsWith("es")) return "es";
    if (tag.startsWith("it")) return "it";
    if (tag.startsWith("en")) return "en";
  }
  return null;
}

function isLoopbackIp(ip) {
  return ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
}

function isDirectLocalRequest(req, srv) {
  if (!isLoopbackIp(srv.requestIP(req)?.address)) return false;
  if (["forwarded", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-real-ip", "cf-connecting-ip"]
    .some((header) => req.headers.has(header))) return false;
  if (req.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(req.url).origin;
  } catch {
    return false;
  }
}

function resolveClientIp(req, srv, trustProxy) {
  const direct = srv.requestIP(req)?.address || "unknown";
  if (!trustProxy || !isLoopbackIp(direct)) return direct;
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return direct;
}

function resolvePublicOrigin(req, url, config) {
  if (config.apiUrl) return config.apiUrl;
  if (config.trustProxy) {
    const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const host = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || req.headers.get("host")?.trim();
    if (proto && host) return `${proto}://${host}`;
  }
  return url.origin;
}

function isAllowedStaticPath(relPath) {
  if (!relPath.startsWith("/") || relPath.includes("\\") || relPath.includes("\0")) return false;
  if (relPath === "/docs/npc-island-map.html") return true;
  const parts = relPath.slice(1).split("/");
  if (parts.length === 0 || parts.some((p) => !p || p === "." || p === ".." || p.startsWith("."))) {
    return false;
  }
  if (parts.length === 1) return PUBLIC_ROOT_FILES.has(parts[0]);
  return PUBLIC_STATIC_DIRS.has(parts[0]);
}

// Explicit server-side WebSocket connection lifecycle state machine
const SOCKET_STATE = {
  HANDSHAKING: "handshaking",
  JOINING: "joining",
  ACTIVE: "active",
  ABORTED: "aborted",
  CLOSING: "closing",
  CLOSED: "closed",
};

export async function createGameServer(overrides = {}) {
  const config = { ...loadConfig(), ...overrides };
  const localDev = overrides.localDev;
  const activeVersion = overrides.serverVersion || serverVersion;
  const productionRelease = !localDev && !config.devMode && /^v[1-9][0-9]*$/.test(activeVersion.release || "")
    ? activeVersion.release : null;
  const gameAssetRoot = !localDev && !config.devMode && activeVersion.commit
    ? "/game-ui/" + activeVersion.commit : null;
  const store = overrides.store || createStore({ databaseUrl: config.databaseUrl });
  await store.init();
  const housingFlags = housingPlaytestFlags(config,store,process.env,activeVersion);
  store.housingPlaytest = housingFlags.purchaseEnabled;
  store.housingPremiumPlaytest = housingFlags.premiumEnabled;
  const serverInstanceId = `srv_${crypto.randomUUID()}`;
  await store.touchServerInstance?.(serverInstanceId);
  await store.reclaimStaleServerVehicles?.(15);
  const heartbeatTimer = setInterval(() => {
    void store.touchServerInstance?.(serverInstanceId)?.catch?.(() => {});
  }, 5000);
  heartbeatTimer.unref?.();
  const docksidePlaytest = Boolean(localDev?.docksidePlaytest);
  const wakeUpBroke = docksidePlaytest && localDev.wakeUpBroke === true;
  if (docksidePlaytest && (config.host !== "127.0.0.1" || store.mode !== "memory")) {
    throw new Error("Dockside playtest requires loopback and a clean in-memory store.");
  }

  if (localDev?.storyWorkshopPath && (!wakeUpBroke || !config.devMode || config.trustProxy)) {
    throw new Error("The mission workshop requires the isolated, direct local story playtest.");
  }
  const liveViceKeyStory = !docksidePlaytest && config.liveViceKeyStory;
  const storyWorkshop = localDev?.storyWorkshopPath ? createStoryWorkshop(localDev.storyWorkshopPath) : null;
  const isWorkshopArrival = (regionId) => !!storyWorkshop && regionId === STORY_ARRIVAL_REGION;
  const isStoryProfile = (user) => !!user?.isTest && user.username?.startsWith("Dockside_");
  async function hasWorkshopCrossing(user, req, srv) {
    if (!user || (liveViceKeyStory && isStoryProfile(user)) || (!liveViceKeyStory && (!storyWorkshop || !isStoryProfile(user) || !isDirectLocalRequest(req, srv)))) return false;
    const homeId = room.docksidePlaytest?.workshopAnchors?.OWNED_TRAILER?.buildingId;
    if (!homeId) return false;
    const records = await store.getMissionProgress(user.id);
    const paid = records.some(({ missionId, status, progress }) =>
      missionId === STORY_DEBT_MISSION && status === "succeeded" &&
      progress?.debtCash === WAKE_DEBT && progress.homeId === homeId);
    return paid && records.some(({ missionId, status }) =>
      missionId === STORY_DEPARTURE_MISSION && status === "succeeded");
  }

  async function getArrivalAccess(user) {
    if (!liveViceKeyStory) return undefined;
    if (!user?.onboarded || isStoryProfile(user)) return false;
    if (await hasWorkshopCrossing(user)) return true;
    const enrolled = (await store.getPlayerFlags(user.id, "story:vice-key-v1")).includes("story:vice-key-v1");
    // Do not revoke a legacy account's former level-based access.
    return !enrolled && isRegionUnlocked(STORY_ARRIVAL_REGION, user.level);
  }
  const liveStory = Object.freeze({ snapshot: () => baseWorkshop });
  let reviewMap = null;
  if (localDev?.readOnlyMap !== undefined) {
    if (!wakeUpBroke) throw new Error("Read-only map source is only supported for the local Wake Up Broke review.");
    const result = validateIslandMap(localDev.readOnlyMap, DOCKSIDE_REGION);
    if (!result.ok) throw new Error("Invalid read-only Vice Key map: " + result.errors.join(" "));
    reviewMap = result.map;
  }
  if (wakeUpBroke) reviewMap = withTravisOpeningAssets(reviewMap ?? loadRegionMap(DOCKSIDE_REGION));
  const readMap = (id) => {
    const map = id === DOCKSIDE_REGION && reviewMap ? reviewMap : loadRegionMap(id);
    return liveViceKeyStory && id === DOCKSIDE_REGION ? withTravisOpeningAssets(map) : map;
  };

  const hasLayoutOverride = overrides.colliders !== undefined || overrides.parkedVehicles !== undefined;
  let editorStoryError = null;
  const layoutFactory = (regionId) => {
    const map = readMap(regionId);
    const isDocksideMap = (docksidePlaytest || liveViceKeyStory) && regionId === DOCKSIDE_REGION;
    const layout = hasLayoutOverride
      ? { colliders: overrides.colliders || [], buildingAnchors: overrides.buildingAnchors || [], initialParkedVehicles: overrides.parkedVehicles || [], map }
      : buildIslandStaticLayout({ map });
    if (!isDocksideMap) return layout;
    try {
      const locations = docksideLocations(map);
      const wakeLayout = (wakeUpBroke || liveViceKeyStory) ? wakeUpBrokeLocations(map) : null;
      const travisOpening = wakeLayout ? travisOpeningLocations(map, wakeLayout) : null;
      const storyLayout = {
        ...layout,
        initialParkedVehicles: liveViceKeyStory ? layout.initialParkedVehicles : wakeUpBroke ? [] : [locations.car],
        docksidePlaytest: {
          ...locations, wakeUpBroke: wakeLayout, travisOpening,
          ...(liveViceKeyStory ? { live: true } : {}),
          ...(storyWorkshop || liveViceKeyStory ? { workshop: storyWorkshop ?? liveStory, workshopAnchors: {
            ...martaLocations(map, { allowUnplaced: true }),
            ...viceKeyLocations(map),
          } } : {}),
        },
      };
      editorStoryError = null;
      return storyLayout;
    } catch (error) {
      if (!localDev) throw error;
      editorStoryError = `${map.name}: ${error.message}`;
      return layout;
    }
  };

  const regionStatusPath =
    overrides.regionStatusPath !== undefined
      ? overrides.regionStatusPath
      : overrides.enabledRegions
        ? null
        : DEFAULT_REGION_STATUS_PATH;
  const initialEnabledRegions = overrides.enabledRegions || loadRegionStatus(regionStatusPath);

  const systemMonitor = createSystemMonitor({
    maxRoomsHard: config.maxRooms,
    memoryBudgetMb: config.memoryBudgetMb,
    memorySoftCapMb: config.memorySoftCapMb,
    memoryHardCapMb: config.memoryHardCapMb,
    cpuSoftCapPct: config.cpuSoftCapPct,
    cpuHardCapPct: config.cpuHardCapPct,
    ...(overrides.systemMonitorOptions || {}),
  });

  const sockets = new Map(); // playerId -> { ws, roomId }
  const wsInbound = { messages: 0, bytes: 0 }; // cumulative, for admin load dashboard rates
  const pendingJoins = new Map(); // playerId -> { ws, roomId }
  // Every add/remove for the same account is ordered even when a newer
  // socket supersedes a JOIN whose database reads have not finished.
  const playerLifecycle = new Map(); // playerId -> Promise
  const endingPlaySessions = new Set();
  function finishPlaySession(ws,reason) {
    const started=ws.data.playSession;
    ws.data.playSession=null;
    if(!started)return;
    const end=started.then(result=>{
      if(!result?.sessionId)return;
      return store.endPlaySession({sessionId:result.sessionId,regionId:ws.data.regionId||null,
        endReason:String(reason||"disconnect").slice(0,60)});
    }).catch(error=>console.warn("[analytics] endPlaySession failed:",error.message));
    endingPlaySessions.add(end);
    void end.finally(()=>endingPlaySessions.delete(end));
  }
  let stopping = false;
  function serializePlayerLifecycle(playerId, operation) {
    const previous = playerLifecycle.get(playerId) ?? Promise.resolve();
    const next = previous.catch(() => {}).then(operation);
    playerLifecycle.set(playerId, next);
    const forget = () => {
      if (playerLifecycle.get(playerId) === next) playerLifecycle.delete(playerId);
    };
    next.then(forget, forget);
    return next;
  }
  const lobbySockets = new Map(); // playerId -> ws
  const sessionTransports=createSessionTransports();

  function broadcastLobbyState() {
    if(!lobbySockets.size)return;
    let overview=null;
    const encodedByUnlock=new Map();
    for(const lws of lobbySockets.values()){
      if(lws.data?.state!==SOCKET_STATE.ACTIVE||!lws.data?.user)continue;
      try{
        overview??=roomRegistry.createLobbyOverview();
        const level=Math.max(1,Math.floor(Number(lws.data.user.level)||1));
        const access=lws.data.storyArrivalAccess;
        const key=level+":"+typeof access+":"+String(access);
        let message=encodedByUnlock.get(key);
        if(!message){
          message=encodeMessage({type:"lobby_state",...roomRegistry.getLobbyState(level,access,overview)});
          encodedByUnlock.set(key,message);
        }
        lws.send(message);
      }catch{}
    }
  }

  function getPendingCountForRoom(roomId, excludePlayerId = null) {
    let count = 0;
    for (const [pid, entry] of pendingJoins.entries()) {
      if (entry.roomId === roomId && pid !== excludePlayerId) count += 1;
    }
    return count;
  }

  const roomRegistry = new RoomRegistry({
    store,
    config,
    systemMonitor,
    layoutFactory,
    defaultRoomOptions: {
      trafficCount: overrides.trafficCount,
      serverInstanceId,
    },
    getPendingCountForRoom,
    getPendingCountsForLobby:()=>{
      const counts=new Map();
      for(const entry of pendingJoins.values())counts.set(entry.roomId,(counts.get(entry.roomId)||0)+1);
      return counts;
    },
    enabledRegions: initialEnabledRegions,
    onRegionStatusChange: (_regionId, _enabled, statuses) => {
      if (regionStatusPath) {
        saveRegionStatus(statuses, regionStatusPath);
      }
      broadcastLobbyState();
    },
  });

  const defaultEntry = roomRegistry.createRoom(DEFAULT_REGION_ID, {
    pinned: true,
    roomIdOverride: config.roomId,
  });
  const room = defaultEntry.room;
  // Paid challenges have a separate session-owned escrow fence. Its
  // absence disables paid stakes, never ordinary gameplay or free matches.
  try { await store.openChallengeLease?.(serverInstanceId); }
  catch (error) { console.warn("[challenge escrow] paid stakes unavailable:",error.code??"database session unavailable"); }
  function syncRecoveredChallengeWallets(results) {
    for(const result of results??[])for(const payout of result.payouts??[]){
      const entry=sockets.get(payout.playerId);
      const target=entry&&roomRegistry.getRoom(entry.roomId);
      const actor=target?.players.get(payout.playerId);
      // Do not overwrite a newer in-process wallet mutation with this
      // recovery transaction's earlier absolute balance.
      if(actor&&actor.money===payout.beforeMoney&&Number.isFinite(payout.money))
        target.syncPlayerMoney(payout.playerId,payout.money);
    }
  }
  async function refreshRecoveredChallengeWallets() {
    if(!store.refreshRecoveredChallengeWallets||sockets.size===0)return;
    const observed=new Map();
    for(const [id,entry] of sockets){
      const live=roomRegistry.getRoom(entry.roomId)?.players.get(id);
      if(live)observed.set(id,{entry,actor:live,money:live.money});
    }
    await store.refreshRecoveredChallengeWallets([...observed.keys()],(id,money)=>{
      const seen=observed.get(id);
      const target=seen&&roomRegistry.getRoom(seen.entry.roomId);
      // Preserve newer local results or a replacement connection.
      if(seen&&sockets.get(id)===seen.entry&&target?.players.get(id)===seen.actor&&seen.actor.money===seen.money)
        target.syncPlayerMoney(id,money);
    });
  }
  let challengeRecoveryPending=null;
  function recoverChallenges() {
    if(!store.recoverInterruptedChallenges||stopping||challengeRecoveryPending)return challengeRecoveryPending;
    challengeRecoveryPending=store.recoverInterruptedChallenges()
      .then(syncRecoveredChallengeWallets)
      .then(refreshRecoveredChallengeWallets)
      .catch(error=>console.warn("[challenge escrow] recovery sweep deferred:",error.code??"database error"))
      .finally(()=>{challengeRecoveryPending=null;});
    return challengeRecoveryPending;
  }
  await recoverChallenges();
  const challengeRecoveryTimer=store.recoverInterruptedChallenges?setInterval(recoverChallenges,15000):null;
  challengeRecoveryTimer?.unref?.();
  systemMonitor.setMaxRoomTickProvider(() => roomRegistry.getMaxTickMs());
  systemMonitor.start();
  roomRegistry.start();
  // One overview per broadcast rather than independent timers recomputing
  // all room/queue metrics and JSON for every lobby connection.
  const lobbyBroadcastTimer=setInterval(broadcastLobbyState,3000);
  lobbyBroadcastTimer.unref?.();

  const auth = createAuthService({
    store,
    adminEmails: config.adminEmails,
    devMode: config.devMode,
    googleClientId: config.googleClientId,
    ...(liveViceKeyStory ? { viceKeyStorySpawn: () => wakeUpBrokeLocations(readMap(DOCKSIDE_REGION)).spawn } : {}),
  });

  function notifyLobbyPlayer(playerId, payload) {
    const lws = lobbySockets.get(playerId);
    if (!lws || lws.data?.state !== SOCKET_STATE.ACTIVE) return false;
    try {
      lws.send(encodeMessage(payload));
      return true;
    } catch {
      return false;
    }
  }

  function clearHandshakeTimer(ws) {
    if (ws.data?.handshakeTimer) {
      clearTimeout(ws.data.handshakeTimer);
      ws.data.handshakeTimer = null;
    }
  }

  function scheduleRemovePlayer(playerId, roomId, connectionId = null) {
    const targetRoom = roomId ? roomRegistry.getRoom(roomId) : room;
    const expectedPlayer = targetRoom?.players.get(playerId);
    return serializePlayerLifecycle(playerId, async () => {
      try {
        if (connectionId) {
          await vehicleService.releaseConnection({
            playerId, connectionId, roomId: targetRoom?.roomId || roomId, room: targetRoom,
          });
        }
      } finally {
        if (expectedPlayer && targetRoom?.players.get(playerId) === expectedPlayer) {
          await targetRoom.removePlayer(playerId);
        }
      }
    }).catch(error => console.error("[disconnect] Player cleanup failed", error))
      .finally(() => { if (!stopping) roomRegistry.processQueue(); });
  }

  function closeTransport(ws,code,reason) {
    const id=ws.data?.user?.id;
    if(!id||ws.data.state===SOCKET_STATE.CLOSED)return false;
    const pending=pendingJoins.get(id);
    if(pending?.ws===ws) {
      pendingJoins.delete(id);
      ws.data.state=SOCKET_STATE.ABORTED;
    } else {
      ws.data.state=SOCKET_STATE.CLOSING;
    }
    const active=sockets.get(id);
    if(active?.ws===ws) {
      sockets.delete(id);
      ws.data.playerId=null;
      ws.data.roomId=null;
      ws.data.connectionId=null;
      scheduleRemovePlayer(id,active.roomId,active.connectionId);
    }
    if(lobbySockets.get(id)===ws) {
      lobbySockets.delete(id);
      roomRegistry.cancelQueue(id);
      // Only revoke a ticket for explicit auth/session shutdown, not a
      // normal lobby page close while travelling into the game.
      if(code===4001||code===1001)roomRegistry.revokePlayerTicket(id);
    }
    finishPlaySession(ws,reason);
    sessionTransports.remove(ws);
    clearHandshakeTimer(ws);
    try{ws.close(code,reason);}catch{}
    return true;
  }

  const kickPlayer = (id, code, reason) => {
    const targets=new Set([pendingJoins.get(id)?.ws,sockets.get(id)?.ws].filter(Boolean));
    if(code===4001) { // account ban or all-session revoke, including lobby/upgrades
      for(const ws of sessionTransports.revokePlayer(id))targets.add(ws);
      roomRegistry.cancelQueue(id);
      roomRegistry.revokePlayerTicket(id);
    }
    for(const ws of targets)closeTransport(ws,code,reason);
    if(code===4001&&!stopping)roomRegistry.processQueue();
    return targets.size>0;
  };
  function revokeSessionTransports(hash) {
    for(const ws of sessionTransports.revokeSession(hash))closeTransport(ws,4001,"session_revoked");
    if(!stopping)roomRegistry.processQueue();
  }

  // Cheap token/expiry validation also catches changes made by another
  // server process. Run in bounded batches off the gameplay tick and retain
  // current sockets on transient database failures.
  let sessionSweepBusy=false;
  const sessionSweepTimer=setInterval(async()=>{
    if(stopping||sessionSweepBusy)return;
    sessionSweepBusy=true;
    try {
      await sweepSessionTransports({
        registry:sessionTransports,store,isStopping:()=>stopping,
        close:ws=>closeTransport(ws,4001,"session_revoked"),
      });
    }finally{sessionSweepBusy=false;}
  },60_000);
  sessionSweepTimer.unref?.();

  const online = { has: (id) => sockets.has(id), count: () => sockets.size };
  // Only the direct local launcher exposes this; DEV_MODE alone is not sufficient.
  const allowLocalPlaytestControls = Boolean(localDev && config.devMode && !config.trustProxy && isLoopbackIp(config.host));
  const missionJumps = allowLocalPlaytestControls ? new Map() : null;
  function parseFiniteParam(params, name) {
    const raw = params.get(name);
    if (raw === null || raw.trim() === "") return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  }
  function parseEditorPlaySpawn(params, user) {
    if (!allowLocalPlaytestControls || user?.isImpersonation !== true) return null;
    const x = parseFiniteParam(params, "spawnX");
    const z = parseFiniteParam(params, "spawnZ");
    if (x === null || z === null || Math.abs(x) > 10000 || Math.abs(z) > 10000) return null;
    const heading = parseFiniteParam(params, "spawnHeading");
    return heading === null ? { x, z } : { x, z, heading };
  }
  function missionRoom(id) {
    const connection = sockets.get(id) ?? pendingJoins.get(id);
    return (connection && roomRegistry.getRoom(connection.roomId)) || room;
  }
  function missionChoices(id) {
    const targetRoom = missionRoom(id);
    return {
      regionId: targetRoom.regionId,
      regionName: getRegion(targetRoom.regionId)?.name ?? targetRoom.regionId,
      missions: targetRoom.missions.playtestChoices(),
    };
  }
  const authRoutes = createAuthRoutes({ auth, kickPlayer, revokeSessionTransports });
  const remoteAdmin = createRemoteAdmin({ googleClientId: config.googleClientId, store,
    adminEmails: config.adminEmails, verify: overrides.verifyAdminGoogleToken });
  const adminRoutes = createAdminRoutes({
    auth, store, online, kickPlayer,
    getEconomyInputs: () => ({ map: readMap("vice-key-1"), workshop: storyWorkshop?.snapshot() ?? baseWorkshop,
      housingEnabled: store.housingPlaytest, premiumEnabled: store.housingPremiumPlaytest, hasWallet: !!store.sql }),
    missionPlaytest: missionJumps && {
      choices: missionChoices,
      jump(id, regionId, missionId) {
        const choices = missionChoices(id);
        if (regionId !== choices.regionId || !choices.missions.some((mission) => mission.id === missionId)) {
          return { ok: false, message: "That mission is not available in the player's region. Reopen the picker." };
        }
        const targetRoom = missionRoom(id);
        const player = sockets.has(id) ? targetRoom.players.get(id) : null;
        if (player) {
          const result = targetRoom.jumpMissionForPlaytest(player, missionId);
          if (result.ok) missionJumps.delete(id);
          return result;
        }
        missionJumps.set(id, { regionId, missionId });
        return { ok: true, queued: true };
      },
    },
    getSettings: () => ({
      roomId: room.roomId,
      maxPlayers: room.maxPlayers,
      maxRooms: systemMonitor.getMetrics(roomRegistry.rooms.size).maxRoomsHard,
      db: store.mode,
      vehicles: room.vehicles.vehicles.size,
      colliders: room.colliders.length,
      http: `http://127.0.0.1:${server.port}`,
      ws: `ws://127.0.0.1:${server.port}/ws`,
      players: roomRegistry.getTotalPlayers(),
    }),
    updateSettings: (next) => {
      config.maxPlayers = next.maxPlayers;
      config.maxRooms = next.maxRooms;
      for (const entry of roomRegistry.rooms.values()) entry.room.maxPlayers = next.maxPlayers;
      systemMonitor.setMaxRoomsHard(next.maxRooms);
    },
    getRegions: () => roomRegistry.getRegionListForAdmin(),
    setRegionEnabled: (regionId, enabled) => roomRegistry.setRegionEnabled(regionId, enabled),
  });
  const lobbyRoutes = createLobbyRoutes({ auth, roomRegistry, notifyLobbyPlayer, getArrivalAccess });
  const leaderboardRoutes = createLeaderboardRoutes({
    leaderboard: createLeaderboardService(store),
  });
  const featureRequestRoutes = createFeatureRequestRoutes({
    auth, store,
    verifyModerator: (req, user, {isLocalRequest,publicOrigin}) =>
      !user.isImpersonation && (isLocalRequest && config.devMode ||
        remoteAdmin.getAdmin(req, publicOrigin, true)),
  });
  const vehicleService = createVehicleOwnershipService({
    store,
    loadRegionMap: readMap,
    serverInstanceId,
    getRooms: () => Array.from(roomRegistry.rooms.values(), entry => entry.room),
    getLiveSession: (playerId) => {
      const entry = sockets.get(playerId);
      if (!entry || entry.ws?.data?.state !== SOCKET_STATE.ACTIVE) return null;
      const liveRoom = entry.roomId ? roomRegistry.getRoom(entry.roomId) : null;
      if (!liveRoom) return null;
      return {
        ws: entry.ws,
        roomId: entry.roomId,
        connectionId: entry.connectionId,
        room: liveRoom,
      };
    },
  });
  const shopRoutes = createShopRoutes({auth,store,readMap,seasonalClock:overrides.seasonalClock});
  const waifuRoutes = createWaifuRoutes({auth,store,
    isInGame: id => sockets.get(id)?.ws?.data?.state===SOCKET_STATE.ACTIVE,
  });
  const garageRoutes = createGarageRoutes({ auth, vehicleService, store });
  const propertyRoutes = createPropertyRoutes({ auth, store, readMap, async syncMoney(playerId) {
    const roomId=sockets.get(playerId)?.roomId;
    const room=roomId && roomRegistry.getRoom(roomId);
    const player=room?.players.get(playerId);
    if (!player) return;
    // Read the current balance, not the response from an old receipt. Hold
    // a short shared row lock while publishing so two concurrent debits
    // cannot leave the earlier balance as the last room update.
    if(!store.sql) {
      const current=store.sessionHousing?.read(playerId).money;
      if(Number.isFinite(current))room.syncPlayerMoney(playerId,current);
      return;
    }
    await store.sql.begin(async tx => {
      const [now]=await tx`SELECT money FROM players WHERE id=${playerId} FOR SHARE`;
      if (now && room.players.get(playerId)===player) room.syncPlayerMoney(playerId,Number(now.money));
    });
  } });
  const getPresence = (playerId) => {
    const entry = sockets.get(playerId);
    if (entry?.roomId) {
      const roomEntry = roomRegistry.getRoomEntry(entry.roomId);
      return {
        online: true,
        inGame: true,
        roomId: entry.roomId,
        regionId: roomEntry?.regionId ?? null,
      };
    }
    if (lobbySockets.has(playerId)) return { online: true, inGame: false, roomId: null, regionId: null };
    return { online: false, inGame: false, roomId: null, regionId: null };
  };
  const friendRoutes = createFriendRoutes({
    auth, store, roomRegistry, getPresence, getArrivalAccess, notifyLobbyPlayer,
  });
  const playerRoutes = createPlayerRoutes({ auth, store, getPresence });
  const wsMsgLimit = 120; // messages per second per socket
  const chatLimiter = createRateLimiter({ max: 2, windowMs: 1000 }); // 2 chat messages/sec per player
  const startedAt = Date.now();

  function sendWsErrorAndClose(ws, code, message, closeCode = 1013) {
    ws.data.state = SOCKET_STATE.CLOSING;
    try {
      ws.send(encodeMessage({ type: S2C.ERROR, code, message }));
    } catch {}
    try {
      ws.close(closeCode, code);
    } catch {}
  }

  const server = Bun.serve({
    hostname: config.host,
    port: config.port,
    async fetch(req, srv) {
      const url = new URL(req.url);
      const cors = corsHeaders(req, config);
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

      if (url.pathname === "/__story-workshop") {
        if (!storyWorkshop || !isDirectLocalRequest(req, srv)) return new Response("Not Found", { status: 404 });
        const layout = room.docksidePlaytest;
        const available = {
          MARINA: layout?.MARINA, BAIT_SHOP: layout?.BAIT_SHOP,
          ...layout?.workshopAnchors,
          JAKE_BLUE_STILT: layout?.wakeUpBroke?.signatureCar,
          TRAVIS_TRAILER: layout?.wakeUpBroke?.returnCar,
          PAY_N_SPRAY: layout?.travisOpening?.PAY_N_SPRAY,
          TRAVIS_HANDOFF: layout?.travisOpening?.TRAVIS_HANDOFF,
        };
        const needed = new Set(storyWorkshop.snapshot().missions.flatMap(({ steps, reward }) => [
          ...(reward?.debtCash ? ["OWNED_TRAILER"] : []),
          ...steps.flatMap((step) => [step.anchor, ...(step.options ?? []).flatMap(({ route }) => route?.anchor ?? [])]),
        ]));
        return storyWorkshop.handle(req, [...needed].filter((anchor) => !available[anchor]));
      }

      if (url.pathname === "/__dockside-playtest") {
        if (!docksidePlaytest || !isDirectLocalRequest(req, srv)) return new Response("Not Found", { status: 404 });
        if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
        if (editorStoryError) return new Response(editorStoryError, { status: 503 });
        const token = bearer(req);
        const existing = token ? await auth.authenticate(token) : null;
        if (isStoryProfile(existing)) {
          const crossingRegionId = await hasWorkshopCrossing(existing, req, srv) ? STORY_ARRIVAL_REGION : null;
          return Response.json({ token, user: existing, wakeUpBroke,
            ...(storyWorkshop ? { crossingRegionId } : {}),
          }, { headers: { "Cache-Control": "no-store" } });
        }
        const id = crypto.randomUUID();
        const account = await auth.signup({
          email: "dockside-" + id + "@test.local",
          username: "Dockside_" + id.slice(0, 8),
          password: crypto.randomUUID(),
        });
        if (!account.ok) return new Response("Could not create test profile", { status: 503 });
        const setup = await store.completeSetup(account.user.id, {
          playerMesh: account.user.playerMesh,
          spawn: wakeUpBroke
            ? wakeUpBrokeLocations(readMap(DOCKSIDE_REGION)).spawn
            : docksideLocations(readMap(DOCKSIDE_REGION)).spawn,
          ...(wakeUpBroke ? { startingMoney: WAKE_STARTING_CASH } : {}),
        });
        if (!setup.ok) return new Response("Could not set up test profile", { status: 503 });
        return Response.json({ token: account.token, user: setup.user, wakeUpBroke,
          ...(storyWorkshop ? { crossingRegionId: null } : {}),
        }, { headers: { "Cache-Control": "no-store" } });
      }

      if (localDev && req.method === "POST" && url.pathname === "/__editor-errors" && isDirectLocalRequest(req, srv)) {
        try {
          const body = await req.json();
          const time = typeof body?.time === "string" ? body.time : new Date().toISOString();
          const message = String(body?.message ?? "").slice(0, 1000);
          const source = String(body?.source ?? "").slice(0, 400);
          const stack = String(body?.stack ?? "").slice(0, 4000);
          if (message) {
            const logsDir = resolve(ROOT, "logs");
            mkdirSync(logsDir, { recursive: true });
            const lines = [`[${time}] ${message}${source ? ` (${source})` : ""}`];
            if (stack) lines.push(stack);
            appendFileSync(resolve(logsDir, "editor-errors.log"), lines.join("\n") + "\n\n", "utf8");
          }
          return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
        } catch {
          return new Response(null, { status: 400 });
        }
      }

      if (localDev && req.method === "GET") {
        if (url.pathname === "/__dev") return Response.json(localDev.checkout);
        if (url.pathname === "/__editor-errors" && isDirectLocalRequest(req, srv)) {
          return Response.json(editorStoryError ? [editorStoryError] : [], { headers: { "Cache-Control": "no-store" } });
        }
        if (url.pathname === "/__reload") {
          srv.timeout(req, 0);
          return localDev.reload.subscribe(req.signal);
        }
      }

      if (reviewMap && url.pathname === "/data/island-maps/vice-key-1.json" &&
          (req.method === "GET" || req.method === "HEAD")) {
        const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
        return req.method === "HEAD" ? new Response(null, { headers }) : Response.json(reviewMap, { headers });
      }

      if (url.pathname === MODEL_SCALE_ROUTE) {
        if (!localDev || !config.devMode || config.trustProxy || docksidePlaytest || reviewMap ||
            !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
            !isDirectLocalRequest(req, srv)) return err(403, "forbidden", "Direct local editor only.", cors);
        return handleBuildingModelScale(req, localDev.modelScalePath || resolve(ROOT, "buildings3d", "model-scales-data.js"));
      }

      if (req.method === "PUT" && url.pathname.startsWith("/__save-map/")) {
        if (reviewMap) return err(403, "read_only_map", "This preview cannot save map files. Save in your original editor, then start a new preview.", cors);
        const directIp = srv.requestIP(req)?.address || "";
        const isLocal = isLoopbackIp(directIp) && !req.headers.get("x-forwarded-for") && !req.headers.get("cf-connecting-ip");
        if (!isLocal) return err(403, "forbidden", "Local loopback only.", cors);
        const regionId = decodeURIComponent(url.pathname.slice("/__save-map/".length)).trim();
        if (!REGIONS_BY_ID[regionId]) {
          return err(400, "invalid_region", `Unknown regionId '${regionId}'.`, cors);
        }
        let rawBody;
        try {
          rawBody = await req.json();
        } catch {
          return err(400, "bad_request", "Invalid JSON body.", cors);
        }
        const check = validateIslandMap(rawBody, regionId);
        if (!check.ok) {
          return Response.json({ ok: false, errors: check.errors }, { status: 400, headers: cors });
        }
        const deedErrors = validatePropertyPlacements(check.map, {previousMap:loadRegionMap(regionId)});
        if (deedErrors.length) return Response.json({ok:false,errors:deedErrors}, {status:400,headers:cors});
        const targetPath = getRegionMapPath(regionId);
        try {
          mkdirSync(resolve(ROOT, "data", "island-maps"), { recursive: true });
          writeFileSync(targetPath, JSON.stringify(check.map, null, 2) + "\n", "utf8");
        } catch (error) {
          if (!localDev) throw error;
          return err(500, "map_write_failed", error.message, cors);
        }
        clearMapCache(regionId);
        roomRegistry.refreshEmptyRoomsForRegion(regionId);
        return Response.json(
          { ok: true, regionId, path: `data/island-maps/${regionId}.json` },
          { headers: cors }
        );
      }

      if (req.method === "PUT" && url.pathname === VEHICLE_PRICE_ROUTE) {
        if (!localDev || !config.devMode || config.trustProxy || !isDirectLocalRequest(req,srv)) {
          return err(403,"forbidden","Direct local editor only.",cors);
        }
        let rawBody;
        try { rawBody=await req.json(); }
        catch { return err(400,"bad_request","Invalid JSON body.",cors); }
        try {
          const result=await saveVehiclePrice(localDev.vehicleCatalogPath || resolve(ROOT,"shared","vehicle-catalog.js"),rawBody);
          return Response.json(result,{status:result.ok?200:400,headers:cors});
        } catch(error) { return err(500,"vehicle_catalog_write_failed",error.message,cors); }
      }

      if (req.method === "PUT" && url.pathname === "/__save-vehicle-performance") {
        if (!isDirectLocalRequest(req, srv)) {
          return err(403, "forbidden", "Local loopback only.", cors);
        }
        let rawBody;
        try {
          rawBody = await req.json();
        } catch {
          return err(400, "bad_request", "Invalid JSON body.", cors);
        }
        const catalogPath = localDev?.vehicleCatalogPath || resolve(ROOT, "shared", "vehicle-catalog.js");
        try {
          const result = await saveVehiclePerformance(catalogPath, rawBody);
          if (!result.ok) {
            return err(400, "invalid_vehicle_performance", result.error, cors);
          }
          return Response.json(result, { headers: cors });
        } catch (error) {
          if (!localDev) throw error;
          return err(500, "vehicle_catalog_write_failed", error.message, cors);
        }
      }

      if (url.pathname === "/version") return activeVersion(req.method, cors);

      if (url.pathname === "/health") {
        const defaultStats = room.getStats();
        const totalPlayers = roomRegistry.getTotalPlayers();
        const detailed = isDirectLocalRequest(req, srv) ||
          Boolean(await remoteAdmin.getAdmin(req, resolvePublicOrigin(req, url, config)).catch(() => null));
        if (detailed) cors["Cache-Control"] = "private, no-store";
        if (!detailed) {
          return Response.json({ ok: true, players: totalPlayers }, { headers: cors });
        }
        const mem = process.memoryUsage();
        return Response.json(
          {
            ok: true,
            dbMode: store.mode,
            uptimeSec: Math.round((Date.now() - startedAt) / 1000),
            memoryMb: Number((mem.rss / (1024 * 1024)).toFixed(1)),
            ...defaultStats,
            players: totalPlayers,
            defaultRoomPlayers: defaultStats.players,
            totalPlayers,
            queueLength: roomRegistry.queue.length,
            connections: {
              inGame: sockets.size,
              lobby: lobbySockets.size,
              pendingJoins: pendingJoins.size,
            },
            wsInbound: { ...wsInbound },
            vps: systemMonitor.getMetrics(roomRegistry.rooms.size),
            rooms: roomRegistry.getAllRoomStats(),
          },
          { headers: cors }
        );
      }

      try {
        // The isolated workshop crossing is an in-game story handoff, not a
        // generic level-gated lobby route. Never issue a lobby ticket for it.
        if (storyWorkshop && url.pathname === "/lobby/join" && req.method === "POST") {
          const request = await req.clone().json().catch(() => null);
          if (isWorkshopArrival(typeof request?.regionId === "string" ? request.regionId.trim() : null)) {
            const user = await auth.authenticate(bearer(req));
            if (!user) return err(401, "unauthorized", "Not logged in.", cors);
            return err(403, "STORY_CROSSING_ONLY", STORY_CROSSING_GUIDANCE, cors);
          }
        }
        const ip = resolveClientIp(req, srv, config.trustProxy);
        const publicOrigin = resolvePublicOrigin(req, url, config);
        const isLocalRequest = isDirectLocalRequest(req, srv);
        const needsAdmin = (url.pathname.startsWith("/admin/") && !url.pathname.startsWith("/admin/session")) ||
          url.pathname === "/api/shop/report" || url.pathname === "/api/shop/grant";
        const verifiedAdmin = !isLocalRequest && needsAdmin
          ? await remoteAdmin.getAdmin(req, publicOrigin, req.method !== "GET") : null;
        if (url.pathname.startsWith("/api/waifus/")) {
          srv.timeout(req,30);
          return await waifuRoutes.handle(req,url,cors);
        }
        const res =
          (await remoteAdmin.handle(req, url, publicOrigin)) ||
          (await authRoutes(req, url, cors, ip)) ||
          (await adminRoutes(req, url, cors, isLocalRequest, verifiedAdmin)) ||
          (await lobbyRoutes(req, url, cors)) ||
          (await leaderboardRoutes(req, url, cors)) ||
          (await featureRequestRoutes(req, url, cors, {isLocalRequest,publicOrigin})) ||
          (await shopRoutes(req, url, cors, isLocalRequest, verifiedAdmin)) ||
          (await propertyRoutes(req, url, cors)) ||
          (await garageRoutes(req, url, cors)) ||
          (await friendRoutes(req, url, cors)) ||
          (await playerRoutes(req, url, cors));
        if (res) return res;
      } catch (e) {
        console.error("[http] error", e);
        return err(500, "server_error", "Internal error.", cors);
      }

      if (url.pathname === "/ws/lobby") {
        if (stopping) return new Response("Server shutting down", { status: 503 });
        const authStartedAt=Date.now(), token=url.searchParams.get("token");
        const user = await auth.authenticate(token);
        if (!user) return new Response("Unauthorized", { status: 401, headers: cors });
        const sessionHash=await hashToken(token);
        const upgraded = srv.upgrade(req, {
          data: {
            kind: "lobby",
            sessionHash, authStartedAt,
            state: SOCKET_STATE.ACTIVE,
            user,
            storyArrivalAccess: await getArrivalAccess(user),
            win: { t: 0, n: 0 },
          },
        });
        if (upgraded) return undefined;
        return new Response("WebSocket upgrade failed", { status: 400 });
      }

      if (url.pathname === "/ws") {
        if (stopping) return new Response("Server shutting down", { status: 503 });
        const authStartedAt=Date.now(), token=url.searchParams.get("token");
        const user = await auth.authenticate(token);
        if (!user) return new Response("Unauthorized", { status: 401, headers: cors });
        const sessionHash=await hashToken(token);
        // Returning sessions can enter the game without a new login.
        if (!user.isImpersonation) scheduleDailyHeat(store.sql,user.id,sessionHash);
        // Resolve before upgrading; JOIN keeps its synchronous admission path.
        const workshopCrossing = storyWorkshop ? await hasWorkshopCrossing(user, req, srv) : false;
        const storyArrivalAccess = await getArrivalAccess(user);
        const upgraded = srv.upgrade(req, {
          data: {
            kind: "game",
            sessionHash, authStartedAt,
            state: SOCKET_STATE.HANDSHAKING,
            playerId: null,
            roomId: null,
            user,
            ticket: url.searchParams.get("ticket") || "",
            requestedRoomId: url.searchParams.get("roomId") || "",
            requestedRegionId: url.searchParams.get("regionId") || "",
            editorPlaySpawn: parseEditorPlaySpawn(url.searchParams, user),
            workshopCrossing,
            storyArrivalAccess,
            handshakeTimer: null,
            win: { t: 0, n: 0 },
          },
        });
        if (upgraded) return undefined;
        return new Response("WebSocket upgrade failed", { status: 400 });
      }

      if (config.serveStatic) {
        let relPath;
        try {
          const decodedPath = decodeURIComponent(url.pathname);
          relPath = LANDING_PATHS.has(decodedPath) ? "/landing.html" : decodedPath;
          if (relPath === "/auto-shop/") relPath = "/auto-shop/index.html";
        } catch {
          return new Response("Bad Request", { status: 400 });
        }
        // Bind game HTML and its relative import graph to the same running release.
        if (relPath.startsWith("/game-ui/")) {
          if (!gameAssetRoot || !relPath.startsWith(gameAssetRoot + "/")) {
            return new Response("Not Found", { status: 404 });
          }
          if (req.method !== "GET" && req.method !== "HEAD") {
            return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
          }
          relPath = relPath.slice(gameAssetRoot.length);
          const dir = relPath.split("/")[1];
          if (!PUBLIC_STATIC_DIRS.has(dir) && dir !== "customs") {
            return new Response("Forbidden", { status: 403 });
          }
        }
        // Keep older versioned clients on the regular static allowlist.
        if (/^\/v[234]\//.test(relPath)) relPath = relPath.slice(3);
        // The admin shell uses a release-specific path so browser and CDN
        // caches cannot reuse JavaScript from a previous running release.
        if (relPath.startsWith("/admin-ui/")) {
          if (!activeVersion.commit || relPath !== "/admin-ui/" + activeVersion.commit + "/admin.js") {
            return new Response("Not Found", { status: 404 });
          }
          relPath = "/admin.js";
        }
        // The remote shell contains no operational data and does not enable
        // the local admin API. Only its static GET/HEAD files are public.
        if ((relPath === "/admin.html" || relPath === "/admin.js") && req.method !== "GET" && req.method !== "HEAD") {
          return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
        }
        const customs = relPath.startsWith("/customs/");
        if (customs) relPath = relPath.replace("/customs/", "/auto-shop/");
        const localAutoShop = (customs || localDev) && AUTO_SHOP_FILES.has(relPath) &&
          (customs || isDirectLocalRequest(req, srv)) &&
          (req.method === "GET" || req.method === "HEAD");
        const localMissionDashboard = storyWorkshop && MISSION_DASHBOARD_FILES.has(relPath)
          && isDirectLocalRequest(req, srv) && (req.method === "GET" || req.method === "HEAD");
        const holidayReview = (config.devMode || localDev) && relPath === "/holiday2026.html" && ["GET","HEAD"].includes(req.method);
        if (!holidayReview && !localAutoShop && !localMissionDashboard && !isAllowedStaticPath(relPath) && !(localDev && relPath === "/map-editor.html")) {
          return new Response("Forbidden", { status: 403 });
        }
        const filePath = resolve(ROOT, "." + relPath);
        if (!filePath.startsWith(ROOT_PREFIX)) {
          return new Response("Forbidden", { status: 403 });
        }
        const file = Bun.file(filePath);
        const ext = extname(filePath).toLowerCase();
        const contentType = MIME[ext] || "application/octet-stream";
        if (localAutoShop || localMissionDashboard || ext !== ".html") return serveStaticAsset(req, file, contentType);
        if (await file.exists()) {
            let html = await file.text();
            if (relPath === "/admin.html" && activeVersion.commit) {
              html = html.replace('src="admin.js"', 'src="/admin-ui/' + activeVersion.commit + '/admin.js"');
            }
            if (relPath === "/game.html" && gameAssetRoot) {
              // Both the unversioned source and old release templates resolve
              // every game import through this release prefix, not a fixed /v4/.
              html = html.replace(/(["'])(?:\/v4\/|\.\/)?(game3d|shared|css)\//g,
                (_, quote, dir) => quote + gameAssetRoot + "/" + dir + "/");
              html = html.replace('"/auto-shop/": "/customs/"',
                `"/auto-shop/": "/customs/", "${gameAssetRoot}/auto-shop/": "${gameAssetRoot}/customs/"`);
            }
            const gameConfig = {
              version: config.gameVersion,
              devMode: config.devMode,
              apiUrl: resolvePublicOrigin(req, url, config),
              lang: acceptLanguage(req),
              ...(productionRelease ? { release: productionRelease } : {}),
              ...(relPath === "/admin.html" ? { localAdmin: isDirectLocalRequest(req, srv) } : {}),
              ...(config.googleClientId ? { googleClientId: config.googleClientId } : {}),
              ...(config.metaPixelId ? { metaPixelId: config.metaPixelId } : {}),
              ...(localDev ? { localDev: true, branch: localDev.checkout.branch } : {}),
              ...(reviewMap && !liveViceKeyStory ? { readOnlyMap: true } : {}),
              ...(liveViceKeyStory && !editorStoryError ? { liveViceKeyStory: true, storyArrivalRegion: STORY_ARRIVAL_REGION } : {}),
              ...(storyWorkshop && isDirectLocalRequest(req, srv)
                ? { storyWorkshop: true, storyArrivalRegion: STORY_ARRIVAL_REGION, wakeCopy: storyWorkshop.snapshot().wake.copy } : {}),
              ...(docksidePlaytest && !editorStoryError && isDirectLocalRequest(req, srv) ? { docksidePlaytest: true, wakeUpBroke } : {}),
            };
            const serialized = JSON.stringify(gameConfig).replace(/</g, "\\u003c");
            const configScript = `<script>window.__GAME_CONFIG__ = ${serialized};</script>\n`;
            const injected = html.includes("</head>")
              ? html.replace("</head>", `${configScript}</head>`)
              : configScript + html;
            return new Response(localDev ? localDev.reload.inject(injected, relPath) : injected, {
              headers: {
                "Content-Type": contentType,
                "Cache-Control": "no-store, must-revalidate",
                ...(relPath === "/admin.html" ? {
                  "Content-Security-Policy": "frame-ancestors 'none'",
                  "X-Frame-Options": "DENY",
                } : {}),
              },
            });
        }
      }

      return new Response("Not Found", { status: 404 });
    },
    websocket: {
      maxPayloadLength: 8192,
      open(ws) {
        if (stopping) { try { ws.close(1001, "shutdown"); } catch {} return; }
        if(!sessionTransports.register(ws)) {
          ws.data.state=SOCKET_STATE.CLOSING;
          try{ws.close(4001,"session_revoked");}catch{}
          return;
        }
        if (ws.data.kind === "lobby") {
          const user = ws.data.user;
          const prevLobby = lobbySockets.get(user.id);
          if (prevLobby && prevLobby !== ws) {
            prevLobby.data.state = SOCKET_STATE.CLOSING;
            try { prevLobby.close(4002, "taken_over"); } catch {}
          }
          lobbySockets.set(user.id, ws);
          roomRegistry.attachQueueNotifier(user.id, (p) => notifyLobbyPlayer(user.id, p));
          try {
            ws.send(encodeMessage({ type: "lobby_state", ...roomRegistry.getLobbyState(user.level, ws.data.storyArrivalAccess) }));
          } catch {}
          return;
        }

        ws.data.handshakeTimer = setTimeout(() => {
          if (ws.data.state === SOCKET_STATE.HANDSHAKING) {
            ws.data.state = SOCKET_STATE.CLOSING;
            try { ws.close(4008, "handshake_timeout"); } catch {}
          }
        }, NET_DEFAULTS.HANDSHAKE_TIMEOUT_MS);
      },
      async message(ws, raw) {
        wsInbound.messages += 1;
        wsInbound.bytes += typeof raw === "string" ? raw.length : (raw?.byteLength ?? raw?.length ?? 0);
        if (ws.data.state === SOCKET_STATE.CLOSING || ws.data.state === SOCKET_STATE.CLOSED || ws.data.state === SOCKET_STATE.ABORTED) {
          return;
        }
        const now = Date.now();
        const w = ws.data.win;
        if (now - w.t >= 1000) {
          w.t = now;
          w.n = 0;
        }
        if (++w.n > wsMsgLimit) {
          if (w.n > wsMsgLimit * 4) ws.close(1008, "rate_limited");
          return;
        }
        const msg = decodeMessage(raw);
        if (!msg) return;

        if (ws.data.kind === "lobby") {
          const user = ws.data.user;
          if (msg.type === "lobby_join") {
            if ((msg.regionId!=null&&typeof msg.regionId!=="string")||
                (msg.roomId!=null&&typeof msg.roomId!=="string")){
              ws.send(encodeMessage({type:S2C.ERROR,code:"bad_request",message:"Invalid JSON body."}));
              return;
            }
            if (isWorkshopArrival(msg.regionId?.trim()??"")) {
              ws.send(encodeMessage({ type: S2C.ERROR, code: "STORY_CROSSING_ONLY", message: STORY_CROSSING_GUIDANCE }));
              return;
            }
            const res = roomRegistry.requestJoin({
              playerId: user.id,
              username: user.username,
              level: user.level,
              storyArrivalAccess: ws.data.storyArrivalAccess,
              regionId:msg.regionId?.trim()||DEFAULT_REGION_ID,
              preferredRoomId:msg.roomId?.trim()||null,
              notifyFn: (payload) => notifyLobbyPlayer(user.id, payload),
            });
            if (!res.ok) {
              ws.send(
                encodeMessage({
                  type: S2C.ERROR,
                  code: res.code,
                  message: res.message,
                  requiredLevel: res.requiredLevel,
                })
              );
              return;
            }
            if (res.status === "admitted") {
              ws.send(
                encodeMessage({
                  type: "lobby_admitted",
                  ticket: res.ticket,
                  roomId: res.roomId,
                  regionId: res.regionId,
                  expiresInMs: res.expiresInMs,
                })
              );
            } else {
              ws.send(encodeMessage({ type: "lobby_queue_update", ...res }));
            }
          } else if (msg.type === "lobby_leave_queue") {
            const canceled=roomRegistry.cancelLobbyRequest(user.id);
            ws.send(encodeMessage({type:"lobby_queue_left",...canceled}));
          } else if (msg.type === "lobby_refresh") {
            ws.send(encodeMessage({ type: "lobby_state", ...roomRegistry.getLobbyState(user.level, ws.data.storyArrivalAccess) }));
          } else if (msg.type === C2S.PING) {
            ws.send(encodeMessage({ type: S2C.PONG, t: msg.t, serverTime: Date.now() }));
          }
          return;
        }

        if (msg.type === C2S.JOIN) {
          // Only valid from HANDSHAKING — prevents concurrent duplicate JOIN races
          if (ws.data.state !== SOCKET_STATE.HANDSHAKING) return;
          if (stopping) {
            sendWsErrorAndClose(ws, "SERVER_BUSY", "Server shutting down.", 1013);
            return;
          }
          if (msg.protocol !== undefined &&
              ((typeof msg.protocol !== "number" && typeof msg.protocol !== "string") || Number(msg.protocol) !== PROTOCOL_VERSION)) {
            ws.data.state = SOCKET_STATE.CLOSING;
            ws.send(encodeMessage({
              type: S2C.ERROR,
              code: "PROTOCOL_MISMATCH",
              message: `Expected protocol v${PROTOCOL_VERSION}.`,
              ...(productionRelease ? { serverRelease: productionRelease } : {}),
            }));
            ws.close(1008, "protocol_mismatch");
            return;
          }

          if ((msg.regionId != null && typeof msg.regionId !== "string") ||
              (msg.roomId != null && typeof msg.roomId !== "string")) {
            sendWsErrorAndClose(ws, "bad_request", "Invalid JSON body.", 1008);
            return;
          }

          clearHandshakeTimer(ws);
          const user = ws.data.user;
          let targetRoom = null;

          if (ws.data.ticket) {
            const consumed = roomRegistry.consumeTicket(ws.data.ticket, user.id);
            if (!consumed.ok) {
              sendWsErrorAndClose(ws, consumed.code, consumed.message, 4009);
              return;
            }
            ws.data.spawnNearPlayerId = consumed.spawnNearPlayerId ?? null;
            targetRoom = roomRegistry.getRoom(consumed.roomId);
            if (!targetRoom) {
              sendWsErrorAndClose(ws, "INVALID_TICKET", "Target room is no longer active.", 4009);
              return;
            }
            if ((isWorkshopArrival(targetRoom.regionId) && !ws.data.workshopCrossing) ||
                (liveViceKeyStory && targetRoom.regionId === STORY_ARRIVAL_REGION && !ws.data.storyArrivalAccess)) {
              sendWsErrorAndClose(ws, "LEVEL_LOCKED", STORY_CROSSING_GUIDANCE, 4003);
              return;
            }
          } else {
            const targetRegionId = (msg.regionId || ws.data.requestedRegionId || DEFAULT_REGION_ID).trim() || DEFAULT_REGION_ID;
            const preferredRoomId = (msg.roomId || ws.data.requestedRoomId || "").trim() || null;
            const region = getRegion(targetRegionId);
            if (!region) {
              sendWsErrorAndClose(ws, "UNKNOWN_REGION", `Unknown region '${targetRegionId}'.`, 4003);
              return;
            }
            if (!roomRegistry.isRegionEnabled(targetRegionId)) {
              sendWsErrorAndClose(ws, "REGION_DISABLED", `${region.name} is currently disabled.`, 4003);
              return;
            }
            const storyArrival = isWorkshopArrival(targetRegionId) || (liveViceKeyStory && targetRegionId === STORY_ARRIVAL_REGION);
            if (storyArrival ? !(liveViceKeyStory ? ws.data.storyArrivalAccess : ws.data.workshopCrossing) : !isRegionUnlocked(targetRegionId, user.level)) {
              sendWsErrorAndClose(ws, "LEVEL_LOCKED",
                storyArrival ? STORY_CROSSING_GUIDANCE : `${region.name} unlocks at Level ${region.minLevel}.`, 4003);
              return;
            }
            const admit = systemMonitor.canAdmitPlayer();
            if (!admit.ok) {
              sendWsErrorAndClose(ws, "SERVER_BUSY", admit.reason || "Server is currently busy.", 1013);
              return;
            }
            if (roomRegistry.hasQueuedPlayersForRegion(targetRegionId)) {
              sendWsErrorAndClose(ws, "ROOM_FULL", "Players are queued for this island. Please join from the lobby.", 1013);
              return;
            }

            if (preferredRoomId) {
              const pref = roomRegistry.getRoomEntry(preferredRoomId);
              if (!pref || pref.regionId !== targetRegionId) {
                sendWsErrorAndClose(ws, "ROOM_FULL", "Requested room is unavailable.", 1013);
                return;
              }
              if (!roomRegistry.hasRoomCapacity(preferredRoomId, { excludePlayerId: user.id })) {
                sendWsErrorAndClose(ws, "ROOM_FULL", `Room is full (${pref.room.maxPlayers}/${pref.room.maxPlayers}).`, 1013);
                return;
              }
              targetRoom = pref.room;
            } else {
              const alloc = roomRegistry.tryAllocateRoom(targetRegionId, null, { excludePlayerId: user.id });
              if (!alloc.ok) {
                const code = alloc.code === "SERVER_BUSY" ? "SERVER_BUSY" : "ROOM_FULL";
                sendWsErrorAndClose(ws, code, alloc.reason || "No room capacity available.", 1013);
                return;
              }
              targetRoom = alloc.roomEntry.room;
            }
          }

          const targetRoomId = targetRoom.roomId;
          const alreadyOccupyingInRoom =
            sockets.get(user.id)?.roomId === targetRoomId ||
            pendingJoins.get(user.id)?.roomId === targetRoomId;

          // Note: ticket was already consumed above, so check physical + pending count
          if (!alreadyOccupyingInRoom && targetRoom.players.size + getPendingCountForRoom(targetRoomId, user.id) >= targetRoom.maxPlayers) {
            sendWsErrorAndClose(ws, "ROOM_FULL", `Room is full (${targetRoom.maxPlayers}/${targetRoom.maxPlayers}).`, 1013);
            return;
          }

          // Synchronously take over any previous active or pending socket for this account
          kickPlayer(user.id, 4002, "taken_over");

          // Transition synchronously BEFORE any await
          const connectionId = `conn_${crypto.randomUUID()}`;
          ws.data.state = SOCKET_STATE.JOINING;
          ws.data.roomId = targetRoomId;
          ws.data.connectionId = connectionId;
          pendingJoins.set(user.id, { ws, roomId: targetRoomId, connectionId });

          const ownsJoin = () => !stopping && ws.data.state === SOCKET_STATE.JOINING &&
            pendingJoins.get(user.id)?.ws === ws;
          await serializePlayerLifecycle(user.id, async () => {
            // Wait for all earlier joins AND disconnect checkpoints; only
            // the newest live reservation may install a player.
            if (!ownsJoin()) return;
            const jump = missionJumps?.get(user.id);
            let res;
            try {
              res = await targetRoom.addPlayer({
                id: user.id,
                username: user.username,
                profile: user,
                playtestMissionId: jump?.regionId === targetRoom.regionId ? jump.missionId : undefined,
                spawnNearPlayerId: ws.data.spawnNearPlayerId ?? null,
                spawnOverride: ws.data.editorPlaySpawn ?? null,
                stillJoining: ownsJoin,
                sendFn: (payload) => ws.send(payload),
                closeFn: (code, reason) => ws.close(code, reason),
              });
              // A superseded JOIN may have completed after its socket closed.
              // Remove EXACTLY its insertion while still holding this account's
              // lifecycle; the successor cannot start or load stale saves yet.
              if (!ownsJoin()) {
                if (res.ok && targetRoom.players.get(user.id) === res.player) {
                  await targetRoom.removePlayer(user.id);
                }
                return;
              }
              if (!res.ok) {
                sendWsErrorAndClose(ws,res.code,res.message,res.code==="INVALID_TICKET"?4009:1013);
                return;
              }
              if (res.playtestMissionStarted && missionJumps?.get(user.id) === jump) missionJumps.delete(user.id);
              ws.data.state = SOCKET_STATE.ACTIVE;
              ws.data.playerId = res.player.id;
              ws.data.regionId = targetRoom.regionId;
              sockets.set(res.player.id, { ws, roomId: targetRoomId, connectionId });
              // Do not gate the first playable frame on analytics writes.
              ws.data.playSession = store.startPlaySession({
                playerId: user.id,
                regionId: targetRoom.regionId,
                isImpersonation: !!user.isImpersonation,
              }).catch((e) => {
                console.warn("[analytics] startPlaySession failed:", e.message);
                return null;
              });
              ws.send(encodeMessage(
                productionRelease ? { ...res.welcomePayload, serverRelease: productionRelease } : res.welcomePayload
              ));
              // Replay recent global chat history (not gated on the first frame).
              store.listChatMessages(50)
                .then((messages) => {
                  if (ws.data.state === SOCKET_STATE.ACTIVE && messages.length > 0) {
                    ws.send(encodeMessage({ type: S2C.CHAT_HISTORY, messages }));
                  }
                })
                .catch((e) => console.warn("[chat] history failed:", e.message));
            } catch (error) {
              console.error("[join] Player load failed", error);
              if (res?.ok && targetRoom.players.get(user.id) === res.player) {
                sockets.delete(user.id);
                await targetRoom.removePlayer(user.id).catch(e => console.error("[join] Player cleanup failed", e));
              }
              if (ownsJoin() || ws.data.state === SOCKET_STATE.ACTIVE) {
                sendWsErrorAndClose(ws, "SERVER_BUSY", "Could not load player. Try again.", 1013);
              }
            } finally {
              if (pendingJoins.get(user.id)?.ws === ws) pendingJoins.delete(user.id);
              if (!stopping) roomRegistry.processQueue();
            }
          });
          return;
        }

        if (ws.data.state !== SOCKET_STATE.ACTIVE || !ws.data.playerId) return;
        const playerId = ws.data.playerId;
        const targetRoom = roomRegistry.getRoom(ws.data.roomId);
        if (sockets.get(playerId)?.ws !== ws || !targetRoom?.players.has(playerId)) return;

        if (msg.type === C2S.INPUT) {
          targetRoom.enqueueInput(playerId, msg);
        } else if (msg.type === C2S.ATTACK) {
          targetRoom.handleAttack(playerId, msg);
        } else if (msg.type === C2S.VEHICLE_ENTER) {
          targetRoom.handleVehicleEnter(playerId, msg.vehicleId);
        } else if (msg.type === C2S.VEHICLE_EXIT) {
          targetRoom.handleVehicleExit(playerId);
        } else if (msg.type === C2S.DEV_SPAWN_CAR) {
          if (config.devMode) targetRoom.handleDevSpawnCar(playerId);
        } else if (msg.type === C2S.FOAM_REPAIR) {
          void targetRoom.handleRespray(playerId, "repair", msg);
        } else if (msg.type === C2S.RESPRAY_QUOTE || msg.type === C2S.RESPRAY_CONFIRM) {
          void targetRoom.handleRespray(playerId, msg.type === C2S.RESPRAY_QUOTE ? "quote" : "confirm", msg);
        } else if (msg.type === C2S.MISSION_ACTION) {
          targetRoom.handleMissionAction(playerId, msg);
        } else if (msg.type === C2S.NPC_ACTION) {
          targetRoom.handleNpcAction(playerId, msg);
        } else if (msg.type === C2S.INTERIOR_ENTER) {
          targetRoom.handleInteriorEnter(playerId, msg.doorId);
        } else if (msg.type === C2S.INTERIOR_MOVE) {
          targetRoom.handleInteriorMove(playerId, msg);
        } else if (msg.type === C2S.INTERIOR_EXIT) {
          targetRoom.handleInteriorExit(playerId, msg.visitId);
        } else if (msg.type === C2S.INTERIOR_TRANSACT) {
          targetRoom.handleInteriorTransact(playerId, msg);
        } else if (msg.type === C2S.PICKUP_CLAIM) {
          targetRoom.handlePickupClaim(playerId, msg.pickupId);
        } else if (msg.type === C2S.SHOP_BUY) {
          void targetRoom.handleShopBuy(playerId, msg);
        } else if (msg.type === C2S.PLAYER_ACTION) {
          void targetRoom.interactions?.handleAction(playerId, msg);
        } else if (msg.type === C2S.PING) {
          ws.send(encodeMessage({ type: S2C.PONG, t: msg.t, serverTime: Date.now() }));
        } else if (msg.type === C2S.CHAT) {
          if (typeof msg.text !== "string" || !chatLimiter.check(playerId)) return;
          const text = msg.text
            .replace(/[\r\n\t]+/g, " ")
            .trim()
            .slice(0, 140);
          if (!text) return;
          const sender = targetRoom.players.get(playerId);
          const chatRoomId = ws.data.roomId;
          const sentOutside = Boolean(sender && !sender.interior && !sender.pendingRespawn);
          const username = sender?.username || ws.data.user?.username || "Player";
          // Global chat: one channel for every room and island, persisted
          // so history survives reconnects/travel/restarts. A DB hiccup
          // must not eat the message — broadcast with a fallback id/time.
          let message;
          try {
            message = await store.appendChatMessage({ playerId, username, text });
          } catch (e) {
            console.warn("[chat] persist failed:", e.message);
            message = { id: crypto.randomUUID(), fromId: playerId, username, text, time: Date.now() };
          }
          const payload = encodeMessage({ type: S2C.CHAT, ...message });
          // Only eligible nearby recipients get a transient model reference.
          // Do not persist it, include it in history, or send it across rooms.
          const canAnchor = sentOutside && sockets.get(playerId)?.ws === ws &&
            ws.data.roomId === chatRoomId && targetRoom.players.get(playerId) === sender &&
            !sender.interior && !sender.pendingRespawn;
          const nearbyPayload = canAnchor
            ? encodeMessage({ type:S2C.CHAT, ...message, speakerNetId:sender.netId })
            : null;
          for (const [id,entry] of sockets) {
            const listener = nearbyPayload && id !== playerId && entry.roomId === chatRoomId
              ? targetRoom.players.get(id) : null;
            const nearby = listener && !listener.interior && !listener.pendingRespawn &&
              Math.hypot(sender.x-listener.x,sender.z-listener.z) <= WORLD_CHAT_RADIUS;
            try { entry.ws.send(nearby ? nearbyPayload : payload); } catch {}
          }
        }
      },
      async close(ws, code, reason) {
        sessionTransports.remove(ws);
        if (ws.data?.kind === "lobby") {
                ws.data.state = SOCKET_STATE.CLOSED;
          const uid = ws.data?.user?.id;
          if (uid && lobbySockets.get(uid) === ws) {
            lobbySockets.delete(uid);
            roomRegistry.detachQueueNotifier(uid);
          }
          return;
        }

        clearHandshakeTimer(ws);
        const prevState = ws.data?.state;
        const playerId = ws.data?.playerId;
        const roomId = ws.data?.roomId;
        const userId = ws.data?.user?.id;

        if (prevState === SOCKET_STATE.JOINING) {
          ws.data.state = SOCKET_STATE.ABORTED;
          if (userId && pendingJoins.get(userId)?.ws === ws) {
            pendingJoins.delete(userId);
            roomRegistry.processQueue();
          }
          return;
        }

        ws.data.state = SOCKET_STATE.CLOSED;
        finishPlaySession(ws,reason||code);
        if (playerId) {
          const closingConnectionId = ws.data.connectionId;
          ws.data.playerId = null;
          ws.data.roomId = null;
          ws.data.connectionId = null;
          if (sockets.get(playerId)?.ws === ws) {
            sockets.delete(playerId);
            await scheduleRemovePlayer(playerId, roomId, closingConnectionId);
          }
        }
      },
    },
  });

  const port = server.port;
  return {
    server,
    room,
    roomRegistry,
    systemMonitor,
    store,
    vehicleService,
    serverInstanceId,
    port,
    url: `http://127.0.0.1:${port}`,
    wsUrl: `ws://127.0.0.1:${port}/ws`,
    lobbyWsUrl: `ws://127.0.0.1:${port}/ws/lobby`,
    async stop() {
      if (stopping) return;
      stopping = true;
      waifuRoutes.stop();
      // Server shutdown is not a player forfeiting a match. Freeze/refund
      // unresolved challenges before transport cleanup marks actors gone.
      const challengeShutdown=Promise.allSettled([...roomRegistry.rooms.values()]
        .map(entry=>entry.room.interactions?.stop()));
      clearInterval(heartbeatTimer);
      clearInterval(sessionSweepTimer);
      clearInterval(challengeRecoveryTimer);
      clearInterval(lobbyBroadcastTimer);
      for (const lws of lobbySockets.values()) {
        try { lws.close(1001, "shutdown"); } catch {}
      }
      lobbySockets.clear();
      // Explicitly schedule each player's final save instead of relying on
      // the timing of the WebSocket close callback after clearing sockets.
      for (const ws of sessionTransports.all()) closeTransport(ws,1001,"shutdown");
      for (const id of new Set([...sockets.keys(), ...pendingJoins.keys()])) {
        kickPlayer(id, 1001, "shutdown");
      }
      while (playerLifecycle.size) {
        await Promise.allSettled([...playerLifecycle.values()]);
      }
      await Promise.allSettled([...endingPlaySessions]);
      await challengeShutdown;
      systemMonitor.stop();
      await roomRegistry.stop();
      await challengeRecoveryPending;
      await store.refundOwnedChallengeEscrows?.(serverInstanceId)?.catch?.(()=>{});
      await store.unregisterServerInstance?.(serverInstanceId)?.catch?.(() => {});
      server.stop(true);
      await store.close();
    },
  };
}

if (import.meta.main) {
  const srv = await createGameServer();
  console.log(
    `[vice-key-mmo] Room=${srv.room.roomId} Cap=${srv.room.maxPlayers} MaxRooms=${srv.systemMonitor.getMetrics(1).maxRoomsHard} DB=${srv.store.mode} Vehicles=${srv.room.vehicles.vehicles.size} Colliders=${srv.room.colliders.length} HTTP=${srv.url} WS=${srv.wsUrl}`
  );

  const shutdown = async () => {
    console.log("\n[vice-key-mmo] Shutting down gracefully...");
    await srv.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
