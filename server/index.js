import { dispatchActiveRoomAction } from "./realtime/active-room-actions.js";
import { gameplayProfile } from "../shared/gameplay-profile.js";
import { validatePropertyPlacements } from "../shared/property-map-validation.js";
import { createPropertyRoutes, housingPlaytestFlags } from "./http/property-routes.js";
import { scheduleDailyHeat } from "./db/heat.js";
import { createShopRoutes } from "./http/shop-routes.js";
import { createDiscordRoutes } from "./http/discord-routes.js";
import { createWaifuRoutes } from "./http/waifu-routes.js";
import baseWorkshop from "../data/missions/story-workshop.json" with { type: "json" };
import { appendFileSync, mkdirSync } from "fs";
import { isDirectMapEditorRequest, mapSaveRegion } from "./http/map-save-guard.js";
import { writeIslandMapFile } from "./world/map-writer.js";
import { readMapAuthoringSource, mapAuthoringRevisionConflict } from "./http/map-authoring-revision.js";
import { resolve } from "path";
import { docksideLocations, DOCKSIDE_REGION } from "../shared/dockside-playtest.js";
import { martaLocations } from "../shared/marta-locations.js";
import { travisOpeningLocations, withTravisOpeningAssets } from "../shared/travis-opening-layout.js";
import { viceKeyLocations } from "../shared/vice-key-locations.js";
import { createStoryWorkshop } from "./services/story-workshop.js";
import { missionStudioCatalog, missionStudioControl, missionStudioState } from "./services/mission-studio.js";
import { stepStudioCatchRoom } from "./services/catch-day-studio.js";
import { WAKE_DEBT, WAKE_STARTING_CASH, wakeUpBrokeLocations } from "../shared/wake-up-broke.js";
import { loadConfig } from "./config.js";
import { createVersionRoute } from "./http/version-route.js";
import { createStaticRoutes } from "./http/static-routes.js";
import { prepareGameBundle } from "./game-bundle.js";
import { loadReleaseAssetIndex } from "./http/release-assets.js";
import { handleBuildingModelScale, MODEL_SCALE_ROUTE } from "./building-model-scale-store.js";
import { INTERIOR_FURNITURE_ROUTE, INTERIOR_FURNITURE_SOURCE } from "../shared/interior-furniture-layout.js";
import { EXTERIOR_FURNITURE_ROUTE, EXTERIOR_FURNITURE_SOURCE } from "../shared/exterior-furniture-constants.js";
import { createStore } from "./db/store.js";
import { createAuthService, hashToken } from "./auth/auth-service.js";
import { createSessionTransports, sweepSessionTransports } from "./realtime/session-transports.js";
import { createRemoteAdmin } from "./auth/remote-admin.js";
import { createAuthRoutes } from "./http/auth-routes.js";
import { createTranslationCatalog } from "./translation-catalog.js";
import { createTranslationStore } from "./translation-store.js";
import { createTranslationRoutes } from "./http/translation-routes.js";
import { createAdminRoutes } from "./http/admin-routes.js";
import { createLobbyRoutes } from "./http/lobby-routes.js";
import { createLeaderboardRoutes } from "./http/leaderboard-routes.js";
import { createFeatureRequestRoutes } from "./http/feature-request-routes.js";
import { createGarageRoutes } from "./http/garage-routes.js";
import { createFriendRoutes } from "./http/friend-routes.js";
import { createPlayerRoutes } from "./http/player-routes.js";
import { createClientErrorRoutes, createClientErrorStore } from "./http/client-error-routes.js";
import { createEmailRoutes } from "./http/email-routes.js";
import { createVehicleOwnershipService } from "./services/vehicle-ownership-service.js";
import { createLeaderboardService } from "./services/leaderboard-service.js";
import { bearer, corsHeaders, err } from "./http/util.js";
import { createChatSafety } from "./realtime/chat-safety.js";
import { createRateLimiter } from "./realtime/rate-limiter.js";
import { createSystemMonitor } from "./services/system-monitor.js";
import { RoomRegistry } from "./services/room-registry.js";
import { buildIslandStaticLayout } from "../shared/island-layout.js";
import { registerStaticColliders } from "../shared/static-collider-index.js";
import { registerStaticPierCollisionMap } from "../shared/island-math.js";
import { registerStaticCoastline } from "../shared/coastline-index.js";
import { DEFAULT_REGION_ID, getRegion, isRegionUnlocked } from "../shared/regions.js";
import { createDefaultIslandMap, validateIslandMap } from "../shared/island-map-schema.js";
import { isVehicleAuthoringRequest, handleVehicleAuthoringRequest } from "./http/vehicle-authoring-routes.js";
import {
  DEFAULT_REGION_STATUS_PATH,
  clearMapCache,
  createRegionMapLoader,
  getRegionMapPath,
  inspectRegionMap,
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
  const missionStudio = localDev?.missionStudio === true;
  const detachedLocalStudio = overrides.detachedLocalStudio === true;
  if (detachedLocalStudio && !missionStudio) throw new Error("Only a local Mission Studio runtime can share the dev listener.");
  if (missionStudio && (!localDev.storyWorkshopPath || !localDev.docksidePlaytest || !localDev.wakeUpBroke ||
      !config.devMode || config.host !== "127.0.0.1" || config.trustProxy || config.databaseUrl ||
      (overrides.store && overrides.store.mode !== "memory"))) {
    throw new Error("Mission Studio requires the direct local memory-only story launcher.");
  }
  const activeVersion = overrides.serverVersion || serverVersion;
  const productionRelease = !localDev && !config.devMode && /^v[1-9][0-9]*$/.test(activeVersion.release || "")
    ? activeVersion.release : null;
  const gameAssetRoot = !localDev && !config.devMode && activeVersion.commit
    ? "/game-ui/" + activeVersion.commit : null;
  const releaseAssets = config.serveStatic && productionRelease && config.releaseAssetsDirectory
    ? loadReleaseAssetIndex(config.releaseAssetsDirectory, activeVersion) : null;
  // Build current and retained bundles from the same immutable source roots
  // as their HTML and lazy assets. Missing/legacy staged graphs stay native.
  const gameBundles = new Map();
  if (config.serveStatic && gameAssetRoot && config.gameBundle !== false) {
    for (const [commit, root] of releaseAssets?.roots ?? [[activeVersion.commit, ROOT]]) {
      if (!await Bun.file(resolve(root, "game3d/main.js")).exists()) continue;
      try { gameBundles.set(commit, await prepareGameBundle(root)); }
      catch (error) { console.warn("Game bundle unavailable; serving source modules.", String(error)); }
    }
  }
  // A sealed release must serve and simulate the same committed map. Local
  // editor/legacy mode instead follows its mutable canonical source.
  const mapSource = overrides.mapSource ?? (releaseAssets
    ? createRegionMapLoader({ mapsDir: resolve(releaseAssets.current, "data", "island-maps") })
    : { load: loadRegionMap, inspect: inspectRegionMap, path: getRegionMapPath, clear: clearMapCache });
  // Do not register a production server or begin its heartbeat with an
  // unavailable default world. Only local editor mode can start to repair it.
  if (!localDev) mapSource.load(DEFAULT_REGION_ID, { strict: true });
  const store = overrides.store || createStore({ databaseUrl: config.databaseUrl });
  await store.init();
  const translations = config.serveStatic && !missionStudio
    ? await createTranslationRoutes(createTranslationCatalog(ROOT), createTranslationStore({
      sql: store.sql,
      path: overrides.translationFile ?? resolve(ROOT, ".translation-overrides.local.json"),
    }))
    : null;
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
    const homeId = currentDefaultRoom().docksidePlaytest?.workshopAnchors?.OWNED_TRAILER?.buildingId;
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
  const editorMapErrors = new Map();
  let editorStoryError = null;
  let reviewMap = null;
  if (localDev?.readOnlyMap !== undefined) {
    if (!wakeUpBroke) throw new Error("Read-only map source is only supported for the local Wake Up Broke review.");
    const result = validateIslandMap(localDev.readOnlyMap, DOCKSIDE_REGION);
    if (!result.ok) throw new Error("Invalid read-only Vice Key map: " + result.errors.join(" "));
    reviewMap = result.map;
  }
  if (wakeUpBroke) {
    try { reviewMap = withTravisOpeningAssets(reviewMap ?? mapSource.load(DOCKSIDE_REGION,{strict:true})); }
    catch (error) {
      if (!localDev || localDev.readOnlyMap !== undefined) throw error;
      // A regular local editor can still repair a bad canonical source.
      editorStoryError = error.message;
    }
  }
  // The opening decoration is a pure view of the validated map. Reuse
  // that immutable result for other rooms on the exact same authored
  // revision, or its fresh object identity forces every layout cache cold.
  const openingMaps=new WeakMap();
  const readMap = (id) => {
    if (id === DOCKSIDE_REGION && reviewMap) return reviewMap;
    const map = mapSource.load(id,{strict:true});
    if(!(wakeUpBroke||liveViceKeyStory)||id!==DOCKSIDE_REGION)return map;
    let opening=openingMaps.get(map);
    if(!opening){opening=withTravisOpeningAssets(map);openingMaps.set(map,opening);}
    return opening;
  };
  const getRegionMapStatus = id => {
    if (id === DOCKSIDE_REGION && reviewMap) return {ok:true, revision:"read-only-review"};
    const state = mapSource.inspect(id);
    if (state.ok) {
      editorMapErrors.delete(id);
      return {ok:true, revision:state.revision};
    }
    if (localDev) editorMapErrors.set(id,state.error.message);
    return {ok:false, revision:state.revision, reason:"This island's map is unavailable. Please try again later."};
  };

  const hasLayoutOverride = overrides.colliders !== undefined || overrides.parkedVehicles !== undefined;
  const canonicalLayouts=new WeakMap();
  function canonicalLayout(map){
    let layout=canonicalLayouts.get(map);
    if(layout)return layout;
    registerStaticCoastline(map.terrain,{preserveExisting:true});
    registerStaticPierCollisionMap(map);
    layout={...buildIslandStaticLayout({map}),reuseAmbientGeometry:true};
    // These are immutable placements, not live vehicles, doors, or NPCs.
    // All mutable room state is constructed from them by RoomRegistry.
    registerStaticColliders(layout.colliders);
    canonicalLayouts.set(map,layout);
    return layout;
  }
  const layoutFactory = (regionId, {pinned = false} = {}) => {
    let map;
    try { map = readMap(regionId); }
    catch (error) {
      if (!localDev || !pinned) throw error;
      if (error.code === "MAP_UNAVAILABLE") editorMapErrors.set(regionId,error.message);
      else editorStoryError = `${getRegion(regionId)?.name ?? regionId}: ${error.message}`;
      // Rescue only: keep the HTTP editor alive, with an explicitly
      // unjoinable empty room. No player enters this surrogate world.
      return { map: mapSource.load(regionId) ?? createDefaultIslandMap(regionId), colliders: [], buildingAnchors: [],
        initialParkedVehicles: [], mapError: error.message };
    }
    const isDocksideMap = (docksidePlaytest || liveViceKeyStory) && regionId === DOCKSIDE_REGION;
    const layout = hasLayoutOverride
      ? { colliders: overrides.colliders || [], buildingAnchors: overrides.buildingAnchors || [], initialParkedVehicles: overrides.parkedVehicles || [], map }
      : canonicalLayout(map);
    // Injected fixtures may be mutable and remain uncached/unregistered.
    // A validated file edit supplies a fresh immutable map object.
    if (!isDocksideMap) return layout;
    try {
      const locations = docksideLocations(map);
      const wakeLayout = (wakeUpBroke || liveViceKeyStory) ? wakeUpBrokeLocations(map) : null;
      const travisOpening = wakeLayout ? travisOpeningLocations(map, wakeLayout) : null;
      const storyLayout = {
        ...layout,
        initialParkedVehicles: liveViceKeyStory || missionStudio ? layout.initialParkedVehicles : wakeUpBroke ? [] : [locations.car],
        docksidePlaytest: {
          ...locations, wakeUpBroke: wakeLayout, travisOpening,
          ...(liveViceKeyStory ? { live: true } : {}),
          ...(missionStudio ? { studio: true, studioStep: stepStudioCatchRoom } : {}),
          ...(storyWorkshop || liveViceKeyStory ? { workshop: storyWorkshop ?? liveStory, workshopAnchors: {
            ...martaLocations(map, { allowUnplaced: true, layout }),
            ...viceKeyLocations(map, layout),
          } } : {}),
        },
      };
      editorStoryError = null;
      return storyLayout;
    } catch (error) {
      if (!localDev) throw error;
      editorStoryError = `${map.name}: ${error.message}`;
      return { ...layout, mapError: error.message };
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
    getRegionMapStatus,
    defaultRoomOptions: {
      trafficCount: overrides.trafficCount,
      serverInstanceId,
      pauseEmptySimulation:localDev?.pauseEmptySimulation===true && config.devMode && !config.trustProxy && !docksidePlaytest,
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
  const currentDefaultRoom = () => roomRegistry.getRoom(config.roomId) ?? room;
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

  function hasLobbyConnection(playerId) {
    return lobbySockets.get(playerId)?.data?.state === SOCKET_STATE.ACTIVE;
  }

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
  const allowLocalPlaytestControls = Boolean(localDev && config.devMode && !config.trustProxy);
  const allowMissionReset = (req, srv, url) => allowLocalPlaytestControls &&
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && isDirectLocalRequest(req, srv);
  const missionJumps = allowLocalPlaytestControls ? new Map() : null;
  function parseFiniteParam(params, name) {
    const raw = params.get(name);
    if (raw === null || raw.trim() === "") return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  }
  function parseEditorPlaySpawn(params, user, isLocal = false) {
    if (!allowLocalPlaytestControls || !isLocal) return null;
    if (user?.isImpersonation !== true && user?.role !== "admin") return null;
    const x = parseFiniteParam(params, "spawnX");
    const z = parseFiniteParam(params, "spawnZ");
    if (x === null || z === null || Math.abs(x) > 10000 || Math.abs(z) > 10000) return null;
    const heading = parseFiniteParam(params, "spawnHeading");
    return heading === null ? { x, z } : { x, z, heading };
  }
  async function resolveEditorPlaySession() {
    const localAdmin = { id: "localhost", username: "localhost", role: "admin" };
    let target = null;
    if (store.sql) {
      const rows = await store.sql`
        SELECT p.id FROM players p
        WHERE NOT p.banned
          AND (EXISTS (SELECT 1 FROM auth_credentials c WHERE c.player_id = p.id)
            OR EXISTS (SELECT 1 FROM auth_identities i WHERE i.player_id = p.id))
        ORDER BY (p.role = 'admin') DESC, p.onboarded DESC, p.created_at ASC, p.id ASC
        LIMIT 1
      `;
      if (rows.length) target = await store.getUserById(rows[0].id);
    } else {
      let offset = 0;
      let fallback = null;
      while (!target) {
        const { users, total } = await store.listUsers({ limit: 200, offset, sort: "signup-asc" });
        if (!users.length) break;
        for (const u of users) {
          if (u.banned) continue;
          if (u.role === "admin") {
            if (u.onboarded) { target = u; break; }
            if (!fallback || fallback.role !== "admin") fallback = u;
          } else if (!fallback) {
            fallback = u;
          }
        }
        offset += users.length;
        if (offset >= total) break;
      }
      target = target || fallback;
    }
    if (!target) {
      const created = await auth.createTestUser(localAdmin);
      if (!created.ok) return null;
      await store.setRole(created.user.id, "admin");
      target = await store.getUserById(created.user.id);
    }
    if (target && !target.onboarded) {
      await store.completeSetup(target.id, { playerMesh: target.playerMesh });
      target = await store.getUserById(target.id);
    }
    if (!target) return null;
    const res = await auth.loginAs(localAdmin, target);
    return res.ok ? { token: res.token, user: res.user } : null;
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
  const clientErrorStore = createClientErrorStore({
    logFile: overrides.clientErrorLogFile !== undefined ? overrides.clientErrorLogFile : resolve(ROOT, "logs", "client-errors.jsonl"),
  });
  const adminRoutes = createAdminRoutes({
    auth, store, online, kickPlayer,
    getClientErrors: (opts) => clientErrorStore.summary(opts),
    allowLocalUserDeletion: Boolean(localDev && config.devMode && !config.trustProxy && process.env.NODE_ENV !== "production"),
    removeChatMessage(id) {
      for (const {ws} of sockets.values()) {
        if (ws.data.chatSeen?.delete(id)) {
          try { ws.send(encodeMessage({type:S2C.CHAT_CONTROL, removed:id})); } catch {}
        }
      }
    },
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
      roomId: currentDefaultRoom().roomId,
      maxPlayers: currentDefaultRoom().maxPlayers,
      maxRooms: systemMonitor.getMetrics(roomRegistry.rooms.size).maxRoomsHard,
      db: store.mode,
      vehicles: currentDefaultRoom().vehicles.vehicles.size,
      colliders: currentDefaultRoom().colliders.length,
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
  // Give gameplay routes the same player identity as the game client.
  // Account management, payments and audit handlers retain session metadata.
  const gameAuth = { authenticate: async token => gameplayProfile(await auth.authenticate(token)) };
  const lobbyRoutes = createLobbyRoutes({ auth: gameAuth, roomRegistry, notifyLobbyPlayer, getArrivalAccess, hasLobbyConnection });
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
  const discordRoutes = createDiscordRoutes({auth,store});
  const waifuRoutes = createWaifuRoutes({auth,store,
    isInGame: id => sockets.get(id)?.ws?.data?.state===SOCKET_STATE.ACTIVE,
  });
  const garageRoutes = createGarageRoutes({ auth: gameAuth, vehicleService, store });
  const propertyRoutes = createPropertyRoutes({ auth, store, readMap, async syncMoney(playerId,property) {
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
    } else await store.sql.begin(async tx => {
      const [now]=await tx`SELECT money FROM players WHERE id=${playerId} FOR SHARE`;
      if (now && room.players.get(playerId)===player) room.syncPlayerMoney(playerId,Number(now.money));
    });
    const visit=player.interior;
    if(room.players.get(playerId)===player && visit?.doorId===property.doorId && visit.propertyAccess!=="owner"){
      await room.configurePropertyVisit(player,property,visit);
    }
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
    auth: gameAuth, store, roomRegistry, getPresence, getArrivalAccess, notifyLobbyPlayer, hasLobbyConnection,
  });
  const playerRoutes = createPlayerRoutes({ auth, store, getPresence });
  const clientErrorRoutes = createClientErrorRoutes({
    auth,
    errorStore: clientErrorStore,
    mapsDir: resolve(ROOT, "data/island-maps"),
    reviewMap,
  });
  const emailRoutes = createEmailRoutes({ store });
  const wsMsgLimit = 120; // messages per second per socket
  const chatSafety = createChatSafety(store, sockets);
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

  const serveStatic = config.serveStatic ? createStaticRoutes({
    root: ROOT, config, activeVersion, productionRelease, gameAssetRoot, localDev,
    storyWorkshop, reviewMap, liveViceKeyStory, docksidePlaytest, wakeUpBroke,
    getStoryError: () => editorStoryError, storyArrivalRegion: STORY_ARRIVAL_REGION,
    isDirectLocalRequest, resolvePublicOrigin, releaseAssets, gameBundles, missionStudio, allowLocalPlaytestControls, allowMissionReset,
    translationSnapshot: translations?.snapshot,
  }) : null;

  const transport = {
    async fetch(req, srv, mountedPath) {
      const url = new URL(req.url);
      if (detachedLocalStudio) url.pathname = mountedPath;
      if (allowLocalPlaytestControls && localDev.missionStudioRouter) {
        const studioPath = localDev.missionStudioRouter.pathFor(url);
        if (studioPath !== null) {
          if (!studioPath || !isDirectLocalRequest(req, srv)
              || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
            return new Response("Not Found", { status: 404 });
          }
          return localDev.missionStudioRouter.fetch(studioPath, req, srv);
        }
      }
      const cors = corsHeaders(req, config);
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

      if (allowLocalPlaytestControls && localDev.itemsLabRoutes) {
        const lab = await localDev.itemsLabRoutes(req, url, isDirectLocalRequest(req, srv));
        if (lab) return lab;
      }

      if (url.pathname.startsWith("/__mission-studio/")) {
        if (!missionStudio || !isDirectLocalRequest(req, srv) ||
            !["localhost", "127.0.0.1"].includes(url.hostname)) return new Response("Not Found", { status: 404 });
        const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
        if (!room.docksidePlaytest) return json({ code: "world_unavailable" }, 503);
        if (url.pathname === "/__mission-studio/catalog" && req.method === "GET") return json(missionStudioCatalog(room));
        const state = url.pathname === "/__mission-studio/state" && req.method === "GET";
        const control = url.pathname === "/__mission-studio/control" && req.method === "POST";
        if (!state && !control) return json({ code: "bad_request" }, 404);
        const token = bearer(req);
        const user = token ? await auth.authenticate(token) : null;
        if (!isStoryProfile(user)) return json({ code: "not_ready" }, 401);
        const joined = missionRoom(user.id);
        const player = joined.players.get(user.id);
        if (!player || !joined.docksidePlaytest?.studio || !sockets.has(user.id)) return json({ code: "not_ready" }, 409);
        if (state) return json(missionStudioState(joined, player));
        if (req.headers.get("content-type")?.split(";")[0] !== "application/json") return json({ code: "bad_request" }, 415);
        if (Number(req.headers.get("content-length")) > 8192) return json({ code: "bad_request" }, 413);
        let command;
        try {
          const raw = await req.text();
          if (raw.length > 8192) return json({ code: "bad_request" }, 413);
          command = JSON.parse(raw);
        } catch { return json({ code: "bad_request" }, 400); }
        const result = missionStudioControl(joined, player, command);
        return json(result.ok ? { ...result, state: missionStudioState(joined, player) } : result, result.ok ? 200 : 409);
      }

      // This launcher can play the real map but must never author source files
      // or start a paid provider flow.
      if (missionStudio && (/^\/(?:__save-|__story-workshop|api\/(?:waifus|shop)(?:\/|$)|admin(?:\/|$))/.test(url.pathname) ||
          url.pathname === MODEL_SCALE_ROUTE || isVehicleAuthoringRequest(req,url.pathname))) {
        return new Response("Not Found", { status: 404 });
      }

      if (url.pathname === "/__story-workshop") {
        if (!storyWorkshop || !config.devMode || config.trustProxy || !isDirectMapEditorRequest(req,srv.requestIP(req)?.address)) return new Response("Not Found", { status: 404 });
        const layout=currentDefaultRoom().docksidePlaytest;
        const available = {
          MARINA:layout?.MARINA,BAIT_SHOP:layout?.BAIT_SHOP,
          REDBAN_MEET:layout?.REDBAN_MEET,MARINA_VAN:layout?.MARINA_VAN,MARINA_LOAD:layout?.MARINA_LOAD,
          ...layout?.workshopAnchors,
          JAKE_BLUE_STILT: layout?.wakeUpBroke?.signatureCar,
          TRAVIS_TRAILER: layout?.wakeUpBroke?.returnCar,
          PAY_N_SPRAY: layout?.travisOpening?.PAY_N_SPRAY,
          TRAVIS_HANDOFF: layout?.travisOpening?.TRAVIS_HANDOFF,
        };
        // Report every unavailable authoring anchor, not only the ones
        // referenced by the previous cached catalog. New draft selections
        // must be able to expose missing pins before the next save.
        return storyWorkshop.handle(req,available);
      }

      if (url.pathname === "/__dockside-playtest") {
        if (!docksidePlaytest || !isDirectLocalRequest(req, srv)) return new Response("Not Found", { status: 404 });
        if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
        const mapError = editorMapErrors.get(DOCKSIDE_REGION);
        if (editorStoryError || mapError) return new Response(editorStoryError || mapError, { status: 503 });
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
          return Response.json([...editorMapErrors.values(), ...(editorStoryError ? [editorStoryError] : [])], { headers: { "Cache-Control": "no-store" } });
        }
        if (url.pathname === "/__reload") {
          // Stop old EventSource tabs from re-opening an HTTP stream. The new
          // watcher uses a separate same-origin, loopback-only socket.
          if (!isDirectLocalRequest(req, srv) || req.headers.get("upgrade")?.toLowerCase() !== "websocket") {
            return new Response("Not Found", { status: 404 });
          }
          if (stopping) return new Response("Server shutting down", { status: 503 });
          if (srv.upgrade(req, { data: { kind: "dev-reload" } })) return undefined;
          return new Response("WebSocket upgrade failed", { status: 400 });
        }
      }

      // The local launcher can replace a stale instance of this same checkout.
      if (localDev?.stop && req.method === "POST" && url.pathname === "/__stop") {
        if (!isDirectLocalRequest(req, srv)) return err(403, "forbidden", "Local loopback only.", cors);
        queueMicrotask(() => { void localDev.stop(); });
        return Response.json({ ok: true });
      }

      if (reviewMap && url.pathname === "/data/island-maps/vice-key-1.json" &&
          (req.method === "GET" || req.method === "HEAD")) {
        const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
        return req.method === "HEAD" ? new Response(null, { headers }) : Response.json(reviewMap, { headers });
      }

      if (url.pathname === "/__editor-play") {
        if (!allowLocalPlaytestControls || docksidePlaytest || reviewMap ||
            !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
            !isDirectLocalRequest(req, srv)) {
          return err(403, "forbidden", "Direct local editor only.", cors);
        }
        if (req.method !== "POST") return err(405, "method_not_allowed", "Method not allowed.", cors);
        const session = await resolveEditorPlaySession();
        if (!session) return err(500, "editor_play_unavailable", "Could not start local editor play session.", cors);
        return Response.json(session, {
          status: 200,
          headers: { ...cors, "Cache-Control": "private, no-store" },
        });
      }

      if (url.pathname === MODEL_SCALE_ROUTE) {
        if (!localDev || !config.devMode || config.trustProxy || docksidePlaytest || reviewMap ||
            !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
            !isDirectLocalRequest(req, srv)) return err(403, "forbidden", "Direct local editor only.", cors);
        return handleBuildingModelScale(req, localDev.modelScalePath || resolve(ROOT, "buildings3d", "model-scales-data.js"));
      }

      if (url.pathname === INTERIOR_FURNITURE_ROUTE) {
        if (!localDev || !config.devMode || config.trustProxy || docksidePlaytest || reviewMap ||
            !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
            !isDirectLocalRequest(req, srv)) return err(403, "forbidden", "Direct local editor only.", cors);
        const {handleInteriorFurniture}=await import("./interior-furniture-store.js");
        return handleInteriorFurniture(req,resolve(ROOT,INTERIOR_FURNITURE_SOURCE));
      }

      if (url.pathname === EXTERIOR_FURNITURE_ROUTE) {
        if (!localDev || !config.devMode || config.trustProxy || docksidePlaytest || reviewMap ||
            !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
            !isDirectLocalRequest(req, srv)) return err(403, "forbidden", "Direct local editor only.", cors);
        const { handleExteriorFurniture } = await import("./exterior-furniture-store.js");
        return handleExteriorFurniture(req, resolve(ROOT, EXTERIOR_FURNITURE_SOURCE));
      }

      if ((req.method === "PUT" || req.method === "GET") && url.pathname.startsWith("/__save-map/")) {
        if (reviewMap) return err(403, "read_only_map", "This preview cannot save map files. Save in your original editor, then start a new preview.", cors);
        if (!localDev || !config.devMode || config.trustProxy || !isDirectMapEditorRequest(req, srv.requestIP(req)?.address)) {
          return err(403, "forbidden", "Direct local editor only.", cors);
        }
        const regionId = mapSaveRegion(url.pathname);
        if (!regionId) return err(400, "invalid_region", "Unknown regionId.", cors);
        if (req.method === "GET") return readMapAuthoringSource(mapSource.inspect(regionId), cors);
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
        // Do not permit deed removal based on a surrogate default after a
        // corrupt source. With no last-good version, protect all known lots.
        const previousSource=mapSource.inspect(regionId);
        const conflict = mapAuthoringRevisionConflict(req, previousSource, cors);
        if (conflict) return conflict;
        const deedErrors = validatePropertyPlacements(check.map, {previousMap:previousSource.lastGood});
        if (deedErrors.length) return Response.json({ok:false,errors:deedErrors}, {status:400,headers:cors});
        const targetPath = mapSource.path(regionId);
        let revision;
        try {
          revision = writeIslandMapFile(targetPath, check.map);
        } catch (error) {
          if (!localDev) throw error;
          return err(500, "map_write_failed", error.message, cors);
        }
        mapSource.clear(regionId);
        // Healthy local map autosaves should not synchronously rebuild the
        // empty pinned gameplay simulation on each edit. All lobby/direct
        // admissions already refresh and fence stale map revisions. Keep
        // immediate rebuild for rescue/invalid-source recovery.
        roomRegistry.refreshEmptyRoomsForRegion(regionId,{deferHealthyPinned:previousSource.ok});
        return Response.json(
          { ok: true, regionId, revision, path: `data/island-maps/${regionId}.json` },
          { headers: cors }
        );
      }

      if (isVehicleAuthoringRequest(req,url.pathname)) {
        return handleVehicleAuthoringRequest(req,{
          enabled:Boolean(localDev && config.devMode && !config.trustProxy),
          remoteAddress:srv.requestIP(req)?.address,
          catalogPath:localDev?.vehicleCatalogPath || resolve(ROOT,"shared","vehicle-catalog.js"),
          trafficPath:localDev?.trafficPopulationPath || resolve(ROOT,"shared","vehicle-traffic-overrides-data.js"),
          headers:cors,
        });
      }

      if (url.pathname === "/version") return activeVersion(req.method, cors);

      if (url.pathname === "/health") {
        const defaultStats = currentDefaultRoom().getStats();
        const mapAvailable = getRegionMapStatus(DEFAULT_REGION_ID).ok && !roomRegistry.getRoomEntry(config.roomId)?.mapError;
        const totalPlayers = roomRegistry.getTotalPlayers();
        const detailed = isDirectLocalRequest(req, srv) ||
          Boolean(await remoteAdmin.getAdmin(req, resolvePublicOrigin(req, url, config)).catch(() => null));
        if (detailed) cors["Cache-Control"] = "private, no-store";
        if (!detailed) {
          return Response.json({ ok: mapAvailable, players: totalPlayers }, { status: mapAvailable ? 200 : 503, headers: cors });
        }
        const mem = process.memoryUsage();
        return Response.json(
          {
            ok: mapAvailable,
            mapAvailable,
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
          { status: mapAvailable ? 200 : 503, headers: cors }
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
          (await translations?.handle(req, url, { local: isLocalRequest, admin: verifiedAdmin, origin: isLocalRequest ? url.origin : publicOrigin })) ||
          (await adminRoutes(req, url, cors, isLocalRequest, verifiedAdmin)) ||
          (await lobbyRoutes(req, url, cors)) ||
          (await leaderboardRoutes(req, url, cors)) ||
          (await featureRequestRoutes(req, url, cors, {isLocalRequest,publicOrigin})) ||
          (await shopRoutes(req, url, cors, isLocalRequest, verifiedAdmin)) ||
          (await discordRoutes(req, url, cors)) ||
          (await propertyRoutes(req, url, cors)) ||
          (await garageRoutes(req, url, cors)) ||
          (await friendRoutes(req, url, cors)) ||
          (await emailRoutes(req, url, cors)) ||
          (await clientErrorRoutes(req, url, cors, ip)) ||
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
            ...(detachedLocalStudio ? { mountedHandlers: transport.websocket } : {}),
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
        const isLocalWs = isDirectLocalRequest(req, srv);
        const editorPlay = Boolean(
          allowLocalPlaytestControls && isLocalWs &&
          url.searchParams.get("editorPlay") === "1" &&
          (user?.isImpersonation === true || user?.role === "admin")
        );
        const workshopCrossing = storyWorkshop ? await hasWorkshopCrossing(user, req, srv) : false;
        const storyArrivalAccess = await getArrivalAccess(user);
        const upgraded = srv.upgrade(req, {
          data: {
            kind: "game",
            ...(detachedLocalStudio ? { mountedHandlers: transport.websocket } : {}),
            sessionHash, authStartedAt,
            state: SOCKET_STATE.HANDSHAKING,
            playerId: null,
            roomId: null,
            user,
            ticket: url.searchParams.get("ticket") || "",
            requestedRoomId: url.searchParams.get("roomId") || "",
            requestedRegionId: url.searchParams.get("regionId") || "",
            editorPlay,
            allowMissionReset: allowMissionReset(req, srv, url),
            editorPlaySpawn: parseEditorPlaySpawn(url.searchParams, user, isLocalWs),
            workshopCrossing,
            storyArrivalAccess,
            handshakeTimer: null,
            win: { t: 0, n: 0 },
          },
        });
        if (upgraded) return undefined;
        return new Response("WebSocket upgrade failed", { status: 400 });
      }

      if (serveStatic) return serveStatic(req, url, srv);

      return new Response("Not Found", { status: 404 });
    },
    websocket: {
      maxPayloadLength: 8192,
      open(ws) {
        if (stopping) { try { ws.close(1001, "shutdown"); } catch {} return; }
        if (ws.data.kind === "dev-reload") { localDev.reload.connect(ws); return; }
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
        if (ws.data.kind === "dev-reload") return;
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
              queueAttached: hasLobbyConnection(user.id),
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
            if (!ws.data.editorPlay && !roomRegistry.isRegionEnabled(targetRegionId)) {
              sendWsErrorAndClose(ws, "REGION_DISABLED", `${region.name} is currently disabled.`, 4003);
              return;
            }
            const storyArrival = isWorkshopArrival(targetRegionId) || (liveViceKeyStory && targetRegionId === STORY_ARRIVAL_REGION);
            if (!ws.data.editorPlay && (storyArrival ? !(liveViceKeyStory ? ws.data.storyArrivalAccess : ws.data.workshopCrossing) : !isRegionUnlocked(targetRegionId, user.level))) {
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
              roomRegistry.refreshEmptyRoomsForRegion(targetRegionId);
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
                const code = ["SERVER_BUSY", "MAP_UNAVAILABLE"].includes(alloc.code) ? alloc.code : "ROOM_FULL";
                sendWsErrorAndClose(ws, code, alloc.reason || "No room capacity available.", 1013);
                return;
              }
              targetRoom = alloc.roomEntry.room;
            }
          }

          const targetRoomId = targetRoom.roomId;
          if (!roomRegistry.canJoinRoomMap(roomRegistry.getRoomEntry(targetRoomId))) {
            sendWsErrorAndClose(ws, "MAP_UNAVAILABLE", "This room uses an older map. Please rejoin from the lobby.", 1013);
            return;
          }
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
                nearbyVehicleWelcome: msg.nearbyVehicleWelcome === true,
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
              chatSafety.queue(ws, () => chatSafety.history(ws));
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

        if (msg.type === C2S.MISSION_ACTION && msg.action === "phone_reset") {
          if (ws.data.allowMissionReset) targetRoom.resetMissionForPlaytest(playerId, msg);
          return;
        }
        if (msg.type === C2S.DEV_WORLD_TIME) {
          if (ws.data.allowMissionReset) roomRegistry.setWorldTime(msg.worldTime);
          return;
        }
        if (dispatchActiveRoomAction(targetRoom, playerId, msg, config.devMode)) return;
        if (msg.type === C2S.PING) {
          ws.send(encodeMessage({ type: S2C.PONG, t: msg.t, serverTime: Date.now() }));
        } else if (msg.type === C2S.CHAT_CONTROL) {
          return chatSafety.control(ws, msg);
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
          return chatSafety.queue(ws, () => chatSafety.publish(ws, text, username, msg.friendsOnly, message => {
            const payload = encodeMessage({ type: S2C.CHAT, ...message });
            // Only eligible nearby recipients get a transient model reference.
            // Do not persist it, include it in history, or send it across rooms.
            const canAnchor = sentOutside && sockets.get(playerId)?.ws === ws &&
              ws.data.roomId === chatRoomId && targetRoom.players.get(playerId) === sender &&
              !sender.interior && !sender.pendingRespawn;
            const nearbyPayload = canAnchor
              ? encodeMessage({ type:S2C.CHAT, ...message, speakerNetId:sender.netId })
              : null;
            return (id, entry) => {
              const listener = nearbyPayload && id !== playerId && entry.roomId === chatRoomId
                ? targetRoom.players.get(id) : null;
              const nearby = listener && !listener.interior && !listener.pendingRespawn &&
                Math.hypot(sender.x-listener.x,sender.z-listener.z) <= WORLD_CHAT_RADIUS;
              entry.ws.send(nearby ? nearbyPayload : payload);
            };
          }));
        }
      },
      async close(ws, code, reason) {
        if (ws.data.kind === "dev-reload") { localDev.reload.disconnect(ws); return; }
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
            // A friend-join can originate while playing, then navigate to
            // lobby. Preserve the queue place for normal reconnect grace,
            // never detach a lobby socket that already owns that queue.
            if (!hasLobbyConnection(playerId)) roomRegistry.detachQueueNotifier(playerId);
            await scheduleRemovePlayer(playerId, roomId, closingConnectionId);
          }
        }
      },
    },
  };

  // The local studio owns its own room, sockets, and memory store, but the
  // normal dev listener transports both. Its handler is assigned by the
  // server at upgrade time, never by the client or a cookie.
  const dispatch = (method, ws, ...args) => (ws.data.mountedHandlers ?? transport.websocket)[method](ws, ...args);
  const server = detachedLocalStudio ? null : Bun.serve({
    hostname: config.host,
    port: config.port,
    fetch: transport.fetch,
    websocket: {
      maxPayloadLength: transport.websocket.maxPayloadLength,
      open: ws => dispatch("open", ws),
      message: (ws, raw) => dispatch("message", ws, raw),
      close: (ws, code, reason) => dispatch("close", ws, code, reason),
    },
  });
  const port = server?.port;
  return {
    server,
    ...(detachedLocalStudio ? { transport } : {}),
    get room() { return currentDefaultRoom(); },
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
      await localDev?.missionStudioRouter?.stop();
      server?.stop(true);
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
