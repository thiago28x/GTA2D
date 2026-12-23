import { gameText as t, GAME_LANGUAGE, setGameLanguage, translateGameMarkup } from "./game-ui-locale.js";
import { InteriorMenu, interiorFeedback } from "./interior-menu.js";
import { canTalk, interactionAt, residentColliders } from "../shared/interior-life.js";
import { withTravisOpeningAssets } from "../shared/travis-opening-layout.js";
import { HarborAfterDark } from "./harbor-after-dark.js";
import { RUST_HARBOR_ID } from "../shared/rust-harbor.js";
import * as THREE from "three";
import { configureWakeText, TRAVIS_CAR_MISSION, WAKE_CAR_ID, WAKE_CAR_PAINT, WAKE_UP_BROKE, wakeUpBrokeLocations, wakeText } from "../shared/wake-up-broke.js";
import { buildIslandTerrain } from "./island.js";
import {
  distanceToPolygonEdges2D,
  getBridgeExtent,
  getMainRoadZ,
  hasTerrainGrade,
  isPointInPolygon2D,
  surfaceHeight,
} from "../shared/island-math.js";
import { DEFAULT_REGION_ID, getRegion } from "../shared/regions.js";
import { fetchRegionMap } from "../shared/island-map-schema.js";
import { districtAt, ZONE_BY_ID } from "../shared/island-zones.js";
import { getRoadLayout } from "../shared/road-furniture.js";
import { createFerrisAnimation } from "../buildings3d/ferris-wheel.js";
import { setAnimatedPools } from "../buildings3d/pool-props.js";
import { batchStaticCity } from "./static-batches.js";
import { CameraCollision } from "./camera-collision.js";
import { batchFoliageInstances, batchSeededFoliage } from "./foliage-instances.js";
import { populateIslandWorld } from "./world.js";
import { WorldVehiclesManager } from "./world-vehicles.js";
import { NET_DEFAULTS, PLAYER_MODE, VEHICLE_STATE } from "../shared/protocol.js";
import { isWaterCapableVehicle } from "../shared/seaplane-physics.js";
import { VEHICLE_SPECS, formatVehiclePrice } from "../shared/vehicle-catalog.js";
import { UserPlayer } from "./player.js";
import { resolveLookConfig } from "../shared/player-look.js";
import { NPC_PRESETS_BY_ID } from "../npcs3d/presets.js";
import { PixelGameRenderer } from "./renderer.js";
import { DrawDistanceManager } from "./culling.js";
import {
  GRAPHICS_SETTINGS_KEY, SHADOW_MODE_SETTINGS_KEY, PIXEL_SCALE_SETTINGS_KEY, GraphicsQualityManager,
  loadGraphicsSettings, loadPixelScale, normalizePixelScale, recommendedGraphics, normalizeShadowMode, resolveShadowMode,
} from "./graphics-quality.js";
import { ContactShadows } from "./contact-shadows.js";
import { NetClient, NET_STATE } from "./net.js";
import { mountVersionBanner } from "./version-banner.js";
import { MissionHUD } from "./mission-ui.js";
import { soloPropertyClient } from "../shared/session-housing.js";
import { propertyClient } from "./property-market.js";
import { createDocksidePhone } from "./dockside-phone.js";
import { createCharacterInteraction } from "./character-interaction.js";
import { createTravisCarCinematics } from "./travis-car-cinematics.js";
import { updateNamedNpcRoutines } from "./named-npc-routine.js";
import { atFoam, foamLocations, FOAM_PRICE } from "../shared/sudden-foam.js";
import { isRoadMissionCar } from "../shared/missions.js";
import { resprayGarage } from "../shared/pay-n-spray-location.js";
import { initResprayShowroomLink } from "./respray-showroom-link.js";
import { createPayNSpray, isAtPayNSpray } from "./pay-n-spray.js";
import { mountResprayStage } from "./respray-stage.js";
import { hdCarsEnabled, setHdCarsEnabled } from "./car-detail-setting.js";
import { isEditingMenuField, routeMenuKey } from "./menu-keys.js";
import { createMissionChoiceUI } from "./mission-choice-ui.js";
import {
  DOCKSIDE_MISSION, DOCKSIDE_NPC, DOCKSIDE_REGION, DOCKSIDE_CAR_ID, DOCKSIDE_CAR_COLOR, docksideLocations,
} from "../shared/dockside-playtest.js";
import { NpcUI, findMeshPortraitBuilt } from "./npc-ui.js";
import { namedNpcs } from "../shared/npc-registry.js";
import { CrimeUI, loadLeaderboard } from "./crime-ui.js";
import { DocksideCarMarker, DocksideLoader, MissionMarker } from "./mission-world.js";
import { createWakeIntro } from "./wake-intro-scene.js";
import { listProperties } from "../shared/property-catalog.js";
import { DoorMarkers, InteriorWorld } from "./interior-world.js";
import { isBarInterior } from "./make-it-rain.js";
import { MakeItRainHUD } from "./make-it-rain-hud.js";
import { PickupWorld } from "./pickup-world.js";
import { deriveCollectibles, derivePickups, POLICE_SIDEARM_DROP } from "../shared/pickups.js";
import { getPierDefs } from "../shared/island-math.js";
import { buildIslandStaticLayout } from "../shared/island-layout.js";
import {
  INTERIOR_ENTER_RADIUS,
  INTERIOR_TYPES,
  interiorRoom,
  isHomeInterior,
  matchesInteriorDoorHeight,
  deriveDoors,
  interiorColliders,
} from "../shared/interiors.js";
import { drawWaypointPin, isDrivingTravisCar, MissionNav, resolveNavigationObjective } from "./mission-nav.js";
import { COMPANION_EVENT, COMPANION_PICKUP, companionCarProblem } from "../shared/companions.js";
import {COMPANION_LOCATE_EVENT} from "../shared/companion-locator.js";
import {COMPANION_LOCATE_COPY} from "./npc-ui-copy.js";
import { createCompanionUi, companionText } from "./companion-ui.js";
import { activeCompanionEmote, companionEmote } from "./companion-emotes.js";
import {highFiveFrame} from "./paired-social-pose.js";
import {HIGH_FIVE_DURATION} from "../shared/paired-social.js";
import { RouteChevron } from "./route-chevron.js";
import { TurnMarkers } from "./turn-markers.js";
import { WalkingTrail } from "./walking-trail.js";
import { padHeight } from "./ground-pads.js";
import { IslandMap } from "./island-map.js";
import { createMissionRunner } from "../shared/missions.js";
import { createChat } from "./chat.js";
import { createFriendsPanel } from "./friends.js";
import { createPlayerInteractionsUI, statRows } from "./player-interactions.js";
import { createNpcChat } from "./npc-chat.js";
import { createWorldSpeech, NPC_SPEECH_PRIMARY_RADIUS } from "./world-speech.js";
import { createShopMenu } from "./shop-menu.js";
import { shopForAnchor } from "../shared/items-catalog.js";
import { createNpcPortraits } from "./npc-portraits.js";
import { buildNpc } from "../npcs3d/builders.js";
import { npcLabelForPreset, pickNpcLine } from "../shared/npc-lines.js";
import { RemotePlayersManager } from "./remote-players.js";
import { createNameTag, updateNameTags } from "./nametag.js";
import { API_URL, getToken, redirectToLanding } from "./auth.js";
import { createGarageUI } from "./garage-ui.js";
import { createCollectorGarageUI } from "./collector-garage-ui.js";
import { extractCustomsFromMap, extractDealershipsFromMap, extractGaragesFromMap } from "../shared/vehicle-ownership.js";
import { clearDevResume, rememberDevRegion } from "./dev-resume.js";
import { DayNightController } from "./day-night.js";
import { SkyWeatherSystem } from "./sky.js";
// Road traffic & parked cars are server-authoritative via WorldVehiclesManager
import { PoliceView } from "./police-view.js";
import { getCameraRelativeMoveDir } from "../shared/player-physics.js";
import { sampleTouchStick, touchDriveInput } from "./touch-joystick.js";
import { gamePage, hasTouchControls } from "./mobile-orientation.js";
import { responderTarget } from "../shared/combat.js";
import { NpcManager } from "../shared/npc-manager.js";
import { NpcRenderer } from "./npc-renderer.js";
import { NPC_TRAFFIC_VOICE_EVENT } from "../shared/npc-traffic-voice.js";
import { NIGHT_WORKER_LINE_EVENT, NIGHT_WORKER_LINE_RADIUS } from "../shared/night-workers.js";
import { hasHighNpcVoice, playNpcVoice } from "./npc-traffic-voice.js";
import { installUiClickSounds, playUiClick } from "./ui-sfx.js";
import { createWaterfrontActivity } from "./waterfront-activity.js";
import {
  WEAPONS,
  WEAPONS_BY_ID,
  createLoadout,
  STARTER_WEAPONS,
  grantWeapon,
  selectWeapon,
  getAmmo,
  getWeaponBloom,
  chooseArcadeAim,
  fireWeapon,
  reloadWeapon,
  isDriveByWeapon,
  isMeleeWeapon,
  resolveExplosion,
} from "../shared/weapons.js";
import { WeaponWheelUI, WEAPON_ICONS } from "./weapon-wheel.js";
import { ShootingFxManager } from "./shooting-fx.js";
import { SkidmarkManager } from "./skidmarks.js";
import { FoamWashVfx } from "./foam-wash-vfx.js";
import { DamageVfxManager } from "./vfx-damage.js";
import { NightLighting } from "./night-lights.js";
import { isNpcDrivenVehicle, isPlayerDrivenVehicle, isTwoWheeler, resolveVehiclePairCollision, vehicleSteer, vehicleThrottle } from "../shared/vehicle-physics.js";
import {
  applyDirectDamage,
  applyImpactDamage,
  createDamageState,
  stepDamageAndExplosions,
} from "../shared/vehicle-damage.js";
import { setLoadProgress, nextFrame, showLoadError } from "./loading.js";
import { localizeViceKeyMissionState, viceKeyText } from "./vice-key-mission-i18n.js";

const canvas = document.getElementById("gameCanvas");
const debuggerOverlay = document.getElementById("debugger");
const minimapCanvas = document.getElementById("minimap");
const mmCtx = minimapCanvas.getContext("2d");

const gameConfig = window.__GAME_CONFIG__ || { version: "0.1.0", devMode: false };
const isLocalhost = ["localhost", "127.0.0.1", "[::1]", "::1"].includes(location.hostname);
const isDevShortcutEnabled = isLocalhost && (window.__GAME_CONFIG__ ? Boolean(gameConfig.devMode) : true);
// Suppress the browser menu over the live HUD without changing RMB gameplay input.
if (!isLocalhost && !gameConfig.devMode && !gameConfig.localDev) {
  document.addEventListener("contextmenu", event => event.preventDefault());
}
if (gameConfig.storyWorkshop) configureWakeText(gameConfig.wakeCopy);

const branchCell = document.getElementById("branchCell");
const branchOut = document.getElementById("branchOut");
if (gameConfig.branch && branchCell && branchOut) {
  branchOut.textContent = gameConfig.branch;
  branchCell.hidden = false;
}

const btnThirdPerson = document.getElementById("btnThirdPerson");
const btnFollow = document.getElementById("btnFollow");
const btnOverview = document.getElementById("btnOverview");
const gameVersionOut = document.getElementById("gameVersionOut");

if (gameVersionOut) gameVersionOut.textContent = `v${gameConfig.version}`;
const versionBanner = mountVersionBanner(document.getElementById("versionBanner"), {
  initialRelease: gameConfig.release ?? null,
  onReload: () => gamePage().location.reload(),
});

const serverVersionEl = document.getElementById("server-version");
if (serverVersionEl) {
  fetch(`${API_URL}/version`, { cache: "no-store", signal: AbortSignal.timeout(5000) })
    .then(response => {
      if (!response.ok) throw new Error("Version unavailable");
      return response.json();
    })
    .then(info => {
      if (!/^[a-f0-9]{40}$/.test(info.commit || "")) throw new Error("Commit unknown");
      if (!/^v[1-9][0-9]*$/.test(info.release || "")) throw new Error("Release unknown");
      serverVersionEl.textContent = `v.${info.release.slice(1)}`;
      serverVersionEl.title = `Running commit: ${info.commit}`
        + (typeof info.startedAt === "string" ? ` | Started: ${info.startedAt}` : "");
      serverVersionEl.dataset.known = "true";
    })
    .catch(() => { serverVersionEl.remove(); });
}
const speedOut = document.getElementById("speedOut");
const speedUnit = document.getElementById("speedUnit");
const statsOut = document.getElementById("statsOut");
const netStatus = document.getElementById("netStatus");
const worldClock = document.getElementById("worldClock");
const worldTimeSelect = document.getElementById("worldTimeSelect");
const controlsHint = document.getElementById("controlsHint");
const mapNameOut = document.getElementById("map-name");
const interactPrompt = document.getElementById("interactPrompt");
const mobileControls = document.getElementById("mobileControls");
const mobileStick = document.getElementById("mobileStick");
const mobileStickKnob = document.getElementById("mobileStickKnob");
const mobileFireButton = document.getElementById("mobileFire");
const mobileActionButton = document.getElementById("mobileAction");
const mobileAscendButton = document.getElementById("mobileAscend");
const mobileBrakeButton = document.getElementById("mobileBrake");
const mobileHornButton = document.getElementById("mobileHorn");
const mobileGyroButton = document.getElementById("mobileGyro");
const mobileGyroCalibrateButton = document.getElementById("mobileGyroCalibrate");
const isTouchDevice = hasTouchControls();
const fpsCounterEl = document.getElementById("fpscounter");
const movementStats = document.getElementById("movementStats");
const btnMovementStats = document.getElementById("btnMovementStats");
let measureMovement = false;
let correctionCount = 0;
let peakCorrection = 0;
const settingsOverlay = document.getElementById("settingsOverlay");
const settingsTabs = [...document.querySelectorAll(".settings-tab")];
const settingsPanels = [...document.querySelectorAll(".settings-panel")];
const peopleList = document.getElementById("peopleList");
const peoplePanel = document.getElementById("peoplePanel");
const weaponNameEl = document.getElementById("weaponName");
const weaponAmmoEl = document.getElementById("weaponAmmo");
const weaponReloadBarEl = document.getElementById("weaponReloadBar");
const weaponReloadFillEl = document.getElementById("weaponReloadFill");
const weaponSlotsEl = document.getElementById("weaponSlots");
const weaponStatusEl = document.getElementById("weaponStatus");
const minimapHudEl = document.getElementById("minimapHud");
const weaponHudEl = document.getElementById("weaponHud");
const vehicleHudEl = document.getElementById("vehicleHud");
const vehicleHudNameEl = document.getElementById("vehicleHudName");
const vehicleHudStageEl = document.getElementById("vehicleHudStage");
const vehicleHpFillEl = document.getElementById("vehicleHpFill");
const districtHudEl = document.getElementById("districtHud");
const districtHudNameEl = document.getElementById("districtHudName");
const cameraSettingsInputs = {
  followSpeed: document.getElementById("cameraSpeed"),
  drivingViewHeight: document.getElementById("drivingCameraPosition"),
  drivingTilt: document.getElementById("drivingCameraTilt"),
  walkingViewHeight: document.getElementById("walkingCameraPosition"),
  walkingTilt: document.getElementById("walkingCameraTilt"),
};
const cameraSettingsOutputs = {
  followSpeed: document.getElementById("cameraSpeedValue"),
  drivingViewHeight: document.getElementById("drivingCameraPositionValue"),
  drivingTilt: document.getElementById("drivingCameraTiltValue"),
  walkingViewHeight: document.getElementById("walkingCameraPositionValue"),
  walkingTilt: document.getElementById("walkingCameraTiltValue"),
};
const drawDistanceInput = document.getElementById("drawDistance");
const drawDistanceOutput = document.getElementById("drawDistanceValue");
const autoDrawDistance = document.getElementById("autoDrawDistance");
const shadowModeInput = document.getElementById("shadowMode");
const pixelScaleInput = document.getElementById("pixelScale");
const pixelScaleOutput = document.getElementById("pixelScaleValue");
const graphicsQualityInput = document.getElementById("graphicsQuality");
const autoGraphicsQuality = document.getElementById("autoGraphicsQuality");
const graphicsFrameTarget = document.getElementById("graphicsFrameTarget");
const hudToggleInputs = {
  minimap: document.getElementById("hudToggleMinimap"),
  vehicle: document.getElementById("hudToggleVehicle"),
  weapons: document.getElementById("hudToggleWeapons"),
};

if (isTouchDevice) {
  document.body.classList.add("touch-device");
  mobileControls.hidden = false;
  document.getElementById("mobileCameraSettings").hidden = false;
}

// The loading cover is only lifted once the player has been placed at their
// final position (restored from the server) and that state has been rendered.
let resolveGameReady = null;
export const gameReady = new Promise((resolve) => { resolveGameReady = resolve; });
let spawnSettledAt = 0;
let renderedAfterSpawn = false;
let spawnWatchdog = null;

function tryResolveGameReady() {
  if (!spawnSettledAt || !renderedAfterSpawn || !resolveGameReady) return;
  const resolve = resolveGameReady;
  resolveGameReady = null;
  resolve();
}

function markSpawnSettled(source = "offline") {
  if (spawnSettledAt) return;
  spawnSettledAt = performance.now();
  if (spawnWatchdog !== null) {
    clearTimeout(spawnWatchdog);
    spawnWatchdog = null;
  }
  setLoadProgress(94, source === "server" ? "Restoring your position..." : "Entering the city...");
  tryResolveGameReady();
}

// Initialize 3D Pixel-Art Game Renderer
setLoadProgress(30, "Starting renderer...");
await nextFrame();
const suggestedGraphics = recommendedGraphics(isTouchDevice, navigator.deviceMemory);
const conservativeGraphicsDefaults = suggestedGraphics.id === "performance";
const graphicsDefaults = { limit: suggestedGraphics.id, auto: true, target: conservativeGraphicsDefaults ? 30 : 60 };
let savedGraphics = graphicsDefaults;
try { savedGraphics = loadGraphicsSettings(localStorage, graphicsDefaults); } catch { /* storage may be blocked */ }
const graphicsQuality = new GraphicsQualityManager(savedGraphics.limit, savedGraphics.auto, savedGraphics.target);
let pixelScale = 2;
try { pixelScale = loadPixelScale(localStorage); } catch { /* storage may be blocked */ }
let shadowMode = "auto";
try { shadowMode = normalizeShadowMode(localStorage.getItem(SHADOW_MODE_SETTINGS_KEY)); } catch { /* storage may be blocked */ }
let activeShadowMode = resolveShadowMode(shadowMode, graphicsQuality.profile);
const renderer = new PixelGameRenderer(canvas, { ...graphicsQuality.profile, shadows: activeShadowMode === "sun" }, pixelScale);
let contactShadows = null;
const DEFAULT_CAMERA_SETTINGS = { followSpeed: 2.2, drivingViewHeight: 10.5, walkingViewHeight: 6.2, drivingTilt: 18, walkingTilt: 21, mobileAutoFollow: true };
let cameraSettings = DEFAULT_CAMERA_SETTINGS;
try {
  cameraSettings = { ...DEFAULT_CAMERA_SETTINGS, ...JSON.parse(localStorage.getItem("viceKeyCameraSettingsV2") || "{}") };
} catch {
  cameraSettings = { ...DEFAULT_CAMERA_SETTINGS };
}
renderer.setCameraSettings(cameraSettings);
const mobileAutoFollowInput = document.getElementById("mobileAutoFollow");
if (mobileAutoFollowInput) {
  mobileAutoFollowInput.checked = cameraSettings.mobileAutoFollow !== false;
  mobileAutoFollowInput.addEventListener("change", () => {
    cameraSettings.mobileAutoFollow = mobileAutoFollowInput.checked;
    renderer.setCameraSettings(cameraSettings);
    localStorage.setItem("viceKeyCameraSettingsV2", JSON.stringify(cameraSettings));
  });
}
for (const [key, control] of Object.entries(cameraSettingsInputs)) {
  control.value = cameraSettings[key];
  cameraSettingsOutputs[key].value = key === "followSpeed"
    ? `${Number(cameraSettings[key]).toFixed(1)}x`
    : key === "drivingTilt" || key === "walkingTilt"
      ? `${Number(cameraSettings[key]).toFixed(0)}°`
      : `${Number(cameraSettings[key]).toFixed(1)} m`;
  control.addEventListener("input", () => {
    cameraSettings[key] = Number(control.value);
    cameraSettingsOutputs[key].value = key === "followSpeed"
      ? `${cameraSettings[key].toFixed(1)}x`
      : key === "drivingTilt" || key === "walkingTilt"
        ? `${cameraSettings[key].toFixed(0)}°`
        : `${cameraSettings[key].toFixed(1)} m`;
    renderer.setCameraSettings(cameraSettings);
    localStorage.setItem("viceKeyCameraSettingsV2", JSON.stringify(cameraSettings));
  });
}

let savedDrawDistance = null;
let savedAutoDistance = null;
try {
  savedDrawDistance = localStorage.getItem("viceKeyDrawDistanceV1");
  savedAutoDistance = localStorage.getItem("viceKeyAutoDrawDistanceV1");
} catch { /* keep default */ }
const drawDistance = new DrawDistanceManager(savedDrawDistance ?? (conservativeGraphicsDefaults ? 1 : 2));
drawDistanceInput.value = String(drawDistance.limit.id);
// The saved setting stays the ceiling. Automatic changes are session-only.
autoDrawDistance.checked = savedAutoDistance !== "false";
function applyDrawDistance(preset) {
  renderer.setDrawDistance(preset);
  const { limit } = drawDistance;
  const auto = autoDrawDistance.checked;
  document.getElementById("drawDistanceLabel").textContent = t(auto ? "Draw distance limit" : "Draw distance");
  drawDistanceOutput.value = `${t(limit.label)} (${limit.buildingDist} m)`;
  document.getElementById("autoDistanceStatus").textContent = t(auto ? `(now ${preset.buildingDist} m)` : "");
}
applyDrawDistance(drawDistance.preset);
function saveDrawDistance() {
  applyDrawDistance(drawDistance.setLevel(drawDistanceInput.value, { transition: true }));
  try {
    localStorage.setItem("viceKeyDrawDistanceV1", drawDistanceInput.value);
    localStorage.setItem("viceKeyAutoDrawDistanceV1", String(autoDrawDistance.checked));
  } catch { /* keep session settings */ }
}
drawDistanceInput.addEventListener("input", saveDrawDistance);
autoDrawDistance.addEventListener("change", saveDrawDistance);

function updatePixelScaleDisplay(scale) {
  pixelScaleInput.value = String(scale);
  pixelScaleOutput.value = `${scale} px`;
  pixelScaleInput.setAttribute("aria-valuetext", `${scale} ${scale === 1 ? "pixel" : "pixels"}`);
}
updatePixelScaleDisplay(pixelScale);
pixelScaleInput.addEventListener("input", () => {
  const scale = normalizePixelScale(pixelScaleInput.value);
  renderer.setPixelScale(scale);
  updatePixelScaleDisplay(scale);
  try { localStorage.setItem(PIXEL_SCALE_SETTINGS_KEY, String(scale)); }
  catch { /* keep session setting */ }
});

graphicsQualityInput.value = graphicsQuality.limit.id;
autoGraphicsQuality.checked = graphicsQuality.auto;
graphicsFrameTarget.value = String(graphicsQuality.target);
function updateFrameTargetAvailability() {
  graphicsFrameTarget.disabled = !autoGraphicsQuality.checked && !autoDrawDistance.checked;
}
updateFrameTargetAvailability();
autoDrawDistance.addEventListener("change", updateFrameTargetAvailability);
function applyGraphicsQuality() {
  const { profile, limit, auto } = graphicsQuality;
  activeShadowMode = resolveShadowMode(shadowMode, profile);
  renderer.setGraphicsQuality({ ...profile, shadows: activeShadowMode === "sun" });
  setAnimatedPools(profile.animatedPools);
  if (activeShadowMode === "contact") contactShadows ??= new ContactShadows(renderer.scene);
  else contactShadows?.hide();
  document.getElementById("shadowModeValue").value = shadowMode === "auto"
    ? t(activeShadowMode === "sun" ? "Currently sun shadows" : "Currently off") : "";
  document.getElementById("graphicsQualityLabel").textContent = t(auto ? "Graphics quality limit" : "Graphics quality");
  document.getElementById("graphicsQualityValue").value = profile.id === limit.id ? "" : t(`Currently ${t(profile.label)}`);
  document.getElementById("graphicsQualityHint").textContent = t(profile.description);
}
applyGraphicsQuality();
const hdCarsToggle = document.getElementById("hdCarsToggle");
if (hdCarsToggle) {
  hdCarsToggle.checked = hdCarsEnabled();
  hdCarsToggle.addEventListener("change", () => setHdCarsEnabled(hdCarsToggle.checked));
}
shadowModeInput.value = shadowMode;
shadowModeInput.addEventListener("change", () => {
  shadowMode = normalizeShadowMode(shadowModeInput.value);
  applyGraphicsQuality();
  try { localStorage.setItem(SHADOW_MODE_SETTINGS_KEY, shadowMode); } catch { /* keep session setting */ }
});
function saveGraphicsQuality() {
  graphicsQuality.setSettings(graphicsQualityInput.value, autoGraphicsQuality.checked, graphicsFrameTarget.value);
  updateFrameTargetAvailability();
  applyGraphicsQuality();
  try {
    localStorage.setItem(GRAPHICS_SETTINGS_KEY, JSON.stringify({
      limit: graphicsQuality.limit.id,
      auto: graphicsQuality.auto,
      target: graphicsQuality.target,
    }));
  } catch { /* keep session settings */ }
}
graphicsQualityInput.addEventListener("change", saveGraphicsQuality);
autoGraphicsQuality.addEventListener("change", saveGraphicsQuality);
graphicsFrameTarget.addEventListener("change", () => {
  saveGraphicsQuality();
  // New target, new evaluation window: avoid carrying old FPS evidence over.
  applyDrawDistance(drawDistance.setLevel(drawDistanceInput.value, { transition: true }));
});
// HUD visibility toggles (Settings menu). Car info off still flashes for
// 10s when entering a car — see updateVehicleHud.
let interiorState = null;
const hudSettings = { minimap: true, vehicle: true, weapons: true };
try {
  Object.assign(hudSettings, JSON.parse(localStorage.getItem("viceKeyHudSettingsV1") || "{}"));
} catch { /* keep defaults */ }
function applyHudSettings() {
  if (minimapHudEl) minimapHudEl.style.display = hudSettings.minimap && !interiorState ? "" : "none";
  if (weaponHudEl) weaponHudEl.style.display = hudSettings.weapons && !interiorState ? "" : "none";
  for (const [key, input] of Object.entries(hudToggleInputs)) {
    if (input) input.checked = Boolean(hudSettings[key]);
  }
}
applyHudSettings();

// Language picker: switches the whole game in place, no page refresh.
// setGameLanguage updates future text + saved choice and notifies panels
// that render their own copy; translateGameMarkup re-translates what is
// already on screen (from remembered source text / reverse lookup).
const languageSelect = document.getElementById("languageSelect");
if (languageSelect) {
  languageSelect.value = GAME_LANGUAGE;
  languageSelect.addEventListener("change", () => {
    setGameLanguage(languageSelect.value);
    languageSelect.value = GAME_LANGUAGE;
    translateGameMarkup(document.body);
    applyDrawDistance(drawDistance.preset);
    applyGraphicsQuality();
    npcUi.updateContacts(npcUi.contacts);
    updatePeoplePanel();
    if (!document.getElementById("friendsPanel").hidden) friendsPanel.refresh();
    if (!document.getElementById("leaderboardPanel").hidden) loadLeaderboard(authUser?.username);
  });
}
for (const [key, input] of Object.entries(hudToggleInputs)) {
  if (!input) continue;
  input.addEventListener("change", () => {
    hudSettings[key] = input.checked;
    applyHudSettings();
    try { localStorage.setItem("viceKeyHudSettingsV1", JSON.stringify(hudSettings)); } catch { /* ignore */ }
  });
}
const skyWeather = new SkyWeatherSystem(renderer.scene);
const dayNight = new DayNightController({
  scene: renderer.scene,
  sunLight: renderer.sunLight,
  ambientLight: renderer.hemiLight,
  renderer,
  skyWeather,
});

// Build Coastal Island Terrain, Roads, Bridges & Piers for active region
const urlParams = new URLSearchParams(location.search);
const requestedRegionId = urlParams.get("regionId");
const inLocalStoryPlaytest = gameConfig.docksidePlaytest === true && urlParams.get("offline") !== "1";
const activeRegion = getRegion(window.__GAME_ACTIVE_REGION_ID__ ?? (inLocalStoryPlaytest ? DOCKSIDE_REGION : requestedRegionId))
  || getRegion(DEFAULT_REGION_ID);
const activeRegionId = activeRegion.id;
const inLiveViceKeyStory = gameConfig.liveViceKeyStory === true && activeRegionId === DOCKSIDE_REGION && urlParams.get("offline") !== "1";
const inDocksidePlaytest = (inLocalStoryPlaytest || inLiveViceKeyStory) && activeRegionId === DOCKSIDE_REGION;
const inWakeUpBroke = inDocksidePlaytest && (gameConfig.wakeUpBroke === true || inLiveViceKeyStory);

setLoadProgress(38, `Loading ${activeRegion.name}...`);
const baseRegionMap = await (window.__GAME_MAP_LOADING__ || fetchRegionMap(activeRegionId));
const regionMap = inLiveViceKeyStory ? withTravisOpeningAssets(baseRegionMap) : baseRegionMap;
const washes = foamLocations(regionMap);
const garageLocation = resprayGarage(regionMap);
const authoredCustoms = extractCustomsFromMap(regionMap);
const authoredGarages = extractGaragesFromMap(regionMap);
// Never put private garage prompts on every home. Rights are checked again by
// the server on each action, and active rights survive a disabled storefront.
let accessibleGarages = authoredGarages.filter(g => !g.propertyId);
const propertyDoors = new Map(listProperties(regionMap,activeRegionId).map(p=>[p.id,p.doorId]));
let ownedPropertyIds = new Set(), doorMarkers = null;
function applyOwnedProperties(ids) {
  ownedPropertyIds=new Set(ids);
  accessibleGarages=authoredGarages.filter(g=>!g.propertyId || ownedPropertyIds.has(g.propertyId));
  doorMarkers?.setOwnedDoors(new Set([...ownedPropertyIds].map(id=>propertyDoors.get(id)).filter(Boolean)));
}
let housingAccessRequest = 0;
async function refreshHomeGarageAccess() {
  const request = ++housingAccessRequest;
  if(urlParams.get("offline")==="1") {
    const owned=new Set(net.soloRoom?.store.sessionHousing.deeds("solo").map(d=>d.propertyId) || []);
    applyOwnedProperties(owned);
    return;
  }
  const token = window.__AUTH__?.token || getToken();
  if (!token ||
      !authoredGarages.some(g => g.propertyId)) return;
  try {
    const res = await fetch(API_URL+"/api/garages/home-access", { cache:"no-store", headers:{ Authorization:"Bearer "+token } });
    if (!res.ok) return;
    const { propertyIds } = await res.json();
    if (request !== housingAccessRequest || !Array.isArray(propertyIds)) return;
    applyOwnedProperties(new Set(propertyIds));
  } catch { /* Reconnect, tab focus, or the next purchase retries the same read. */ }
}
const authoredDealerships = extractDealershipsFromMap(regionMap);
const wakeLayout = inWakeUpBroke ? wakeUpBrokeLocations(regionMap) : null;
delete window.__GAME_MAP_LOADING__;
const isRustHarbor = activeRegionId === RUST_HARBOR_ID;
if (isRustHarbor) {
  dayNight.scenePalette = "harbor";
  renderer.setHarborLook(true);
}
if ((isRustHarbor || regionMap.terrain.authoredOnly) && regionMap.terrain.polygon?.length) {
  renderer.setOverviewOutline(regionMap.terrain.polygon);
}
const mapName = regionMap.name || activeRegion.name;
if (mapNameOut) mapNameOut.textContent = mapName;
const settingsTitleEl = document.getElementById("settingsTitle");
if (settingsTitleEl) settingsTitleEl.textContent = mapName;

setLoadProgress(42, `Building ${activeRegion.name}...`);
await nextFrame();
const island = buildIslandTerrain(regionMap);
island.water.setCoastalHazeMask(true);
renderer.scene.add(island.group);
drawDistance.addMany(island.cullables);
dayNight.setWaterSystem(island.water);

// Populate Island with Procedural 3D Buildings & Trees (plus authored map edits)
// Parked cars + road traffic come from the authoritative server VehicleRegistry.
setLoadProgress(56, "Populating the city...");
await nextFrame();
// Independent switches exist only for the local solo benchmark.
const localCityDiagnostics = isLocalhost && urlParams.get("debug") === "1" && urlParams.get("offline") === "1";
const cityEnabled = key => !localCityDiagnostics || urlParams.get(key) !== "0";
const world = populateIslandWorld(island.poleColliders, {
  spawnLocalParkedCars: false,
  map: regionMap,
  cityDetail: { trim: cityEnabled("cityLod"), tinyShadows: cityEnabled("citySmallShadows") },
});
renderer.cameraCollision = new CameraCollision(world);
let isletWorldGroup = null;
const mapIslets = regionMap.terrain?.islets ?? [];
if (mapIslets.length) {
  const isOnAnyIslet = (x, z) =>
    mapIslets.some(([outer]) => isPointInPolygon2D(x, z, outer) || distanceToPolygonEdges2D(x, z, outer) < 12);
  isletWorldGroup = new THREE.Group();
  isletWorldGroup.name = "IsletObjects";
  const toMove = [];
  for (const child of world.group.children) {
    if (isOnAnyIslet(child.position.x, child.position.z)) toMove.push(child);
  }
  for (const child of toMove) isletWorldGroup.add(child);
  renderer.scene.add(isletWorldGroup);
}
const disposeCityRenderBatches = batchStaticCity(island, world, {
  optimizeViceKey: activeRegionId === DOCKSIDE_REGION,
  cityMaterialBatching: cityEnabled("cityMaterialBatching"),
});
const foliageBatches = [];
const treeSources = world.cullables.filter(entry => entry.tier === "tree" && entry.obj.parent === world.group)
  .map(entry => ({ entry, obj: entry.obj }));
if (cityEnabled("cityFoliageInstances")) {
  // Shared whole-model palms keep a single copy of their detailed geometry.
  // Instancing individual low-poly parts before merging cost extra draw calls.
  foliageBatches.push(batchFoliageInstances(world.group,
    treeSources.filter(({ obj }) => obj.userData.palmVariant), { cellSize: 24 }));
}
if (cityEnabled("cityFoliageMerge")) {
  foliageBatches.push(batchSeededFoliage(world.group, treeSources));
}
window.addEventListener("pagehide", event => {
  if (!event.persisted) {
    for (const foliage of foliageBatches) foliage.dispose();
    disposeCityRenderBatches();
    contactShadows?.dispose();
  }
});
renderer.scene.add(world.group);
const animateFerrisWheels = createFerrisAnimation(world.group);
drawDistance.addMany(world.cullables);
const harborAfterDark=isRustHarbor?new HarborAfterDark(renderer.scene,world.group):null;

const worldVehicles = new WorldVehiclesManager(renderer.scene, regionMap);
let lastUsedVehicle = null;

setLoadProgress(70, "Spawning your character...");
await nextFrame();
const authUser = window.__AUTH__?.user || null;
window.addEventListener("focus", refreshHomeGarageAccess);
window.addEventListener("vice-housing-changed", refreshHomeGarageAccess);
let profileMoney = authUser?.money ?? 0;
let currentLookValue = authUser?.playerMesh || null;
const player = new UserPlayer({
  npcConfig: resolveLookConfig(currentLookValue, NPC_PRESETS_BY_ID) || currentLookValue,
  map: regionMap,
  onEject: (vehicle, variant) => {
    if (variant !== "explosion" || !isTwoWheeler(vehicle)) return;
    sfxNpcVoice({ cue: "riderLaunch", npcId: authUser?.id ?? "solo-rider",
      presetId: player.npcConfig?.id, body: player.npcConfig?.body });
  },
});
function applyServerLook(value) {
  if (!value || value === currentLookValue) return;
  currentLookValue = value;
  player._setAppearance(resolveLookConfig(value, NPC_PRESETS_BY_ID) || value);
}
if (authUser?.username) {
  player.group.add(createNameTag(authUser.username, { y: 1.75 }));
}
renderer.scene.add(player.group);
player.setPosition(-6, getMainRoadZ(-6, regionMap) + 2.2, Math.PI * 0.5);
renderer.target.set(player.x, 0.6, player.z);
renderer.desiredTarget.set(player.x, 0.6, player.z);

const remotePlayers = new RemotePlayersManager(renderer.scene, regionMap);

// Floating +$/-$ over the cash HUD. Every award/deduct path (missions,
// pickups, shops, fines, transfers, garage, property, companion, ...) ends
// by assigning profileMoney and calling updateProfilePanel(), so detecting
// the delta here covers all of them without touching each call site.
let lastHudMoney = null; // null until first paint: initial load never animates
let moneyFxSilentUntil = 0; // welcome/login sync sets this; no fake delta
let lastMoneyFx = null; // { el, amount, at } for merging rapid same-sign hits
function spawnMoneyFx(delta) {
  const layer = document.getElementById("hudMoneyFx");
  if (!layer || !delta) return;
  const now = performance.now();
  // Rapid same-sign changes (spree cash, fare ticks) merge into one number
  // and restart its animation instead of stacking unreadably.
  if (lastMoneyFx?.el.isConnected && Math.sign(lastMoneyFx.amount) === Math.sign(delta)
      && now - lastMoneyFx.at < 500) {
    lastMoneyFx.amount += delta;
    lastMoneyFx.at = now;
    const el = lastMoneyFx.el;
    el.textContent = `${lastMoneyFx.amount > 0 ? "+" : "-"}$${new Intl.NumberFormat("en-US").format(Math.abs(lastMoneyFx.amount))}`;
    el.classList.remove("is-gain", "is-loss");
    void el.offsetWidth; // restart the CSS animation
    el.classList.add(lastMoneyFx.amount > 0 ? "is-gain" : "is-loss");
    clearTimeout(lastMoneyFx.timer);
    lastMoneyFx.timer = setTimeout(lastMoneyFx.done, 1700);
    return;
  }
  while (layer.children.length >= 4) layer.firstElementChild.remove();
  const el = document.createElement("div");
  el.className = `hud-money-fx ${delta > 0 ? "is-gain" : "is-loss"}`;
  el.style.setProperty("--fx-slot", layer.children.length);
  el.textContent = `${delta > 0 ? "+" : "-"}$${new Intl.NumberFormat("en-US").format(Math.abs(delta))}`;
  layer.append(el);
  const done = () => { el.remove(); if (lastMoneyFx?.el === el) lastMoneyFx = null; };
  lastMoneyFx = { el, amount: delta, at: now, done, timer: setTimeout(done, 1700) };
  el.addEventListener("animationend", done, { once: true });
}
function updateProfilePanel() {
  const username = authUser?.username || "Driver";
  document.getElementById("profileUsername").textContent = username;
  document.getElementById("profileLevel").textContent = String(authUser?.level ?? 1);
  // A malformed response missing money must not zero the HUD (or fake a
  // lose-everything floater): keep painting the last known balance.
  const money = Number.isFinite(Number(profileMoney)) && profileMoney !== null
    ? Number(profileMoney) : (lastHudMoney ?? 0);
  const formattedMoney = `$${new Intl.NumberFormat("en-US").format(money)}`;
  document.getElementById("profileMoney").textContent = formattedMoney;
  const hudMoneyEl = document.getElementById("hudMoney");
  if (hudMoneyEl) hudMoneyEl.textContent = formattedMoney;
  if (lastHudMoney !== null && money !== lastHudMoney
      && performance.now() >= moneyFxSilentUntil) {
    spawnMoneyFx(money - lastHudMoney);
  }
  lastHudMoney = money;
}
updateProfilePanel();

let heatFetchInFlight = false;
async function refreshHeatBalance() {
  const el = document.getElementById("profileHeat");
  const token = window.__AUTH__?.token || getToken();
  if (!el || !token || !authUser?.id || heatFetchInFlight) return;
  heatFetchInFlight = true;
  try {
    const res = await fetch(`${API_URL}/api/shop/wallet`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return;
    const data = await res.json();
    const balance = Number(data?.balance);
    if (Number.isFinite(balance)) {
      el.textContent = new Intl.NumberFormat("en-US").format(balance);
    }
  } catch {} finally {
    heatFetchInFlight = false;
  }
}

const friendsPanel = createFriendsPanel({ apiUrl: API_URL, getToken });

async function refreshLifetimeStats() {
  const wrap = document.getElementById("profileLifetimeStats");
  if (!wrap || !authUser?.id) return;
  try {
    const res = await fetch(`${API_URL}/players/${encodeURIComponent(authUser.id)}/profile`, {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    if (!res.ok) return;
    const profile = await res.json();
    wrap.replaceChildren(...statRows(profile.stats).map(([label, value]) => {
      const cell = document.createElement("div");
      cell.className = "profile-stat";
      const l = document.createElement("span");
      l.textContent = t(label);
      const v = document.createElement("strong");
      v.textContent = String(value);
      cell.append(l, v);
      return cell;
    }));
  } catch {}
}
let interactionsUI = null;
let peopleDetailOpen = false;

function updatePeoplePanel() {
  if (settingsOverlay.hidden || peoplePanel.hidden || peopleDetailOpen) return;
  peopleList.replaceChildren();
  const players = [...remotePlayers.players.values()];
  if (!players.length) {
    const empty = document.createElement("div");
    empty.className = "people-empty";
    empty.textContent = t("No other players online.");
    peopleList.append(empty);
    return;
  }

  for (const player of players) {
    const card = document.createElement("div");
    card.className = "person-card";
    const identity = document.createElement("div");
    const username = document.createElement("strong");
    username.textContent = player.username || "Player";
    const level = document.createElement("span");
    level.textContent = t(`Level ${player.level ?? 1}`) + (player.title ? ` · ${t(player.title)}` : "");
    identity.append(username, level);

    const status = document.createElement("span");
    status.textContent = t(player.mode === PLAYER_MODE.IN_VEHICLE ? "In vehicle" : "In city");
    card.append(identity, status);
    if (player.id && !friendsPanel.knownIds().has(player.id)) {
      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "friend-btn is-primary";
      addBtn.textContent = t("+ Friend");
      addBtn.addEventListener("click", async (event) => {
        event.stopPropagation();
        addBtn.disabled = true;
        try {
          const res = await friendsPanel.addFriend(player.id);
          addBtn.textContent = t(res.status === "accepted" ? "Friends ✓" : "Request sent");
        } catch {
          addBtn.textContent = t("Try again");
          addBtn.disabled = false;
        }
      });
      card.append(addBtn);
    }
    card.classList.add("is-tappable");
    card.title = "Tap for profile, cash, race and duel";
    card.addEventListener("click", () => {
      if (!interactionsUI || !player.id) return;
      peopleDetailOpen = true;
      interactionsUI.openDetail(peopleList, player, () => {
        peopleDetailOpen = false;
        updatePeoplePanel();
      });
    });
    peopleList.append(card);
  }
}

// Skidmarks & Vehicle Damage / Explosion VFX
const skidmarks = new SkidmarkManager(renderer.scene, regionMap);
const foamWash = new FoamWashVfx(renderer.scene);
const damageVfx = new DamageVfxManager(renderer.scene);
let explosionShakeTimer = 0;
let explosionShakeMag = 0;

// Drivers are assigned once the first vehicle snapshots arrive.
setLoadProgress(80, "Waking the locals...");
await nextFrame();
const npcManager = new NpcManager({
  // Only seated traffic riders live locally. The room owns pedestrians.
  pois: [],
  colliders: world.colliders,
  drivableVehicles: worldVehicles.list,
  map: regionMap,
  onRiderLaunch: (npc, vehicle, x, z) => {
    if (!isTwoWheeler(vehicle)) return;
    sfxNpcVoice({ cue: "riderLaunch", npcId: npc.id, presetId: npc.presetId },
      Math.hypot(player.x - x, player.z - z));
  },
});
const policeView = new PoliceView(renderer.scene, regionMap);
let respawns = 0;
const captureScreen = document.getElementById("captureScreen");
const captureSound = new Audio(new URL("../assets/music/sfx/erro.mp3", import.meta.url).href);
const missionMessageSound = new Audio(new URL("../assets/music/sfx/applepay.mp3", import.meta.url).href);
missionMessageSound.preload = "auto";
let captureUntil = 0;
let waitingForSpawn = false;

// Draw the two titles on a low-resolution grid for crisp, stepped edges.
const titleGlyphs = {
  W: "M0 0H11V14H13V0H24V14H26V0H37L33 29H21L19 21L17 29H4Z",
  A: "M0 29V2L2 0H20L22 2V29H12V19H10V29ZM10 8V12H12V8Z",
  S: "M22 9H12V7H10V11H20L22 13V27L20 29H2L0 27V20H10V22H12V18H2L0 16V2L2 0H20L22 2Z",
  T: "M0 0H23V10H16V22H18V12H23V27L21 29H7L5 27V10H0Z",
  E: "M0 0H18V8H10V11H16V19H10V21H18V29H0Z",
  D: "M0 0H20L22 2V27L20 29H0ZM10 8V21H12V8Z",
  B: "M0 0H20L22 2V12L20 14L22 16V27L20 29H0ZM10 7V11H13V7ZM10 18V22H13V18Z",
  U: "M0 0H10V21H12V0H22V27L20 29H2L0 27Z",
};

function showCapture(outcome) {
  const title = captureScreen.querySelector("canvas");
  const ctx = title.getContext("2d");
  const glyphs = [...outcome].map(letter => new Path2D(titleGlyphs[letter]));
  title.width = outcome === "WASTED" ? 153 : 138;
  title.height = 34;
  ctx.translate(2, 2);
  ctx.lineJoin = "round";
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = "#1b080e";
  ctx.fillStyle = "#ac292b";
  glyphs.forEach((glyph, i) => {
    ctx.stroke(glyph);
    ctx.fill(glyph, "evenodd");
    const letter = outcome[i];
    ctx.translate(({ W: 38, T: 24, E: 19 })[letter] ?? 23, 0);
  });
  const translatedOutcome = t(outcome);
  if (GAME_LANGUAGE !== "en" && translatedOutcome !== outcome) {
    title.width = Math.max(138, translatedOutcome.length * 19 + 6);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "900 26px system-ui, sans-serif";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#1b080e";
    ctx.fillStyle = "#ac292b";
    ctx.strokeText(translatedOutcome, title.width / 2, title.height / 2);
    ctx.fillText(translatedOutcome, title.width / 2, title.height / 2);
  }
  captureScreen.setAttribute("aria-label", translatedOutcome);
  captureScreen.hidden = false;
  canvas.classList.add("frozen");
  canvas.style.setProperty("--capture-duration", NET_DEFAULTS.RESPAWN_DELAY_SECONDS + "s");
  captureUntil = performance.now() + NET_DEFAULTS.RESPAWN_DELAY_SECONDS * 1000;
  for (const track of musicPlayers) track.muted = true;
  captureSound.volume = sfxVolume;
  captureSound.currentTime = 0;
  captureSound.play().catch(() => {});
}

function hideCapture() {
  if (captureUntil) {
    for (const track of musicPlayers) track.muted = false;
  }
  captureScreen.hidden = true;
  canvas.classList.remove("frozen");
  captureUntil = 0;
  waitingForSpawn = false;
}
let confirmedKills = 0;
const npcRenderer = new NpcRenderer(renderer.scene, regionMap, {
  onWaterImpact(npc) {
    if (interiorState || pendingInteriorDoor) return;
    const distance = Math.hypot(npc.x - player.x, npc.z - player.z);
    damageVfx.triggerWaterSplash(npc.x, npc.z, .85, .58);
    if (distance < 22) {
      sfxNoise({ dur: .24, vol: .095 * (1 - distance / 22) ** 2,
        filterType: "bandpass", freq: 1080, freqEnd: 320, q: .8 });
    }
    sfxNpcVoice({ cue: "overboard", npcId: npc.id, presetId: npc.presetId }, distance);
  },
});
const waterfrontActivity = createWaterfrontActivity(activeRegionId, regionMap, world.colliders);
npcRenderer.sync(npcManager.npcs);

// Warm sodium street lamps + car headlights / brake lights at night.
const nightLights = new NightLighting(renderer.scene, regionMap, island.cullables);
world.colliders.push(...nightLights.colliders);

let initialWelcomeDone = false;
let pendingVehicleActionUntil = 0;
let expectedVehicleMode = null;
let missionState = null;
// Social invitations are free-roam distractions, never mission dialogue.
function missionBlocksSocialMessages(state = missionState) {
  return state?.run?.status === "active" || state?.run?.status === "reward_pending";
}
const missionMarker = new MissionMarker(renderer.scene,
  inDocksidePlaytest ? (x, z) => surfaceHeight(x, z, regionMap) : null);
const raceMarker = new MissionMarker(renderer.scene, null);
const companionMarker = new MissionMarker(renderer.scene,(x,z)=>surfaceHeight(x,z,regionMap));
const companionSpotRing = new THREE.Mesh(new THREE.RingGeometry(.53,.60,26),
  new THREE.MeshBasicMaterial({color:0xed69b4,transparent:true,opacity:.83,side:THREE.DoubleSide,depthWrite:false}));
companionSpotRing.rotation.x=-Math.PI/2;
companionSpotRing.visible=false;
renderer.scene.add(companionSpotRing);
let raceFinish = null;
const docksideCarMarker = inDocksidePlaytest ? new DocksideCarMarker(renderer.scene) : null;
const docksideLoader = activeRegionId === DOCKSIDE_REGION
  ? new DocksideLoader(renderer.scene, (x, z) => surfaceHeight(x, z, regionMap)) : null;
const crimeUi = new CrimeUI();

// Interiors + pickups derive from the same anchors the server uses, so
// editor move/delete updates doors/spawns identically on both peers.
const staticLayout = buildIslandStaticLayout({ map: regionMap });
const buildingAnchors = staticLayout.buildingAnchors || [];
const interiorDoors = deriveDoors(buildingAnchors);
doorMarkers = new DoorMarkers(renderer.scene, interiorDoors,(x,z)=>surfaceHeight(x,z,regionMap) || 0);
applyOwnedProperties(ownedPropertyIds);
const worldPickups = derivePickups(buildingAnchors);
const pickupWorld = new PickupWorld(renderer.scene, worldPickups, regionMap);
const worldCollectibles = deriveCollectibles(buildingAnchors, getPierDefs(regionMap));
const collectedFlamingos = new Set();
function updateFlamingoHud() {
  const el = document.getElementById("hudFlamingos");
  if (!el) return;
  el.hidden = worldCollectibles.length === 0;
  el.textContent = `🦩 ${worldCollectibles.filter(({ id }) => collectedFlamingos.has(id)).length}/${worldCollectibles.length}`;
}
pickupWorld.addCollectibles(worldCollectibles, collectedFlamingos);
updateFlamingoHud();
const pickupToast = document.createElement("div");
pickupToast.style.cssText =
  "position:fixed;left:50%;bottom:18%;transform:translateX(-50%);background:rgba(18,22,34,0.85);color:#ffd166;font:700 16px system-ui,sans-serif;padding:8px 16px;border-radius:6px;border:1px solid rgba(255,209,102,0.5);opacity:0;transition:opacity 180ms ease;pointer-events:none;z-index:55";
document.body.appendChild(pickupToast);
let pickupToastTimer = 0;
function showPickupToast(text) {
  pickupToast.textContent = t(text);
  pickupToast.style.opacity = "1";
  clearTimeout(pickupToastTimer);
  pickupToastTimer = setTimeout(() => { pickupToast.style.opacity = "0"; }, 1800);
}
function updateArmorHud(armor) {
  const fill = document.getElementById("hudArmorFill");
  if (fill && Number.isFinite(armor)) fill.style.width = `${Math.max(0, Math.min(100, armor))}%`;
}
const interiorWorld = new InteriorWorld(renderer.scene);
const rainHud = new MakeItRainHUD();
const shopMenu = new InteriorMenu(
  (action, actorId, extra) => net.sendInteriorTransact(action,crypto.randomUUID(),actorId,extra),
  {
    getLook: () => currentLookValue,
    // Live barber preview on the real player mesh; null reverts to the
    // saved look. currentLookValue only changes on server confirmation.
    previewLook: (value) => {
      const look = value || currentLookValue;
      if (look) player._setAppearance(resolveLookConfig(look, NPC_PRESETS_BY_ID) || look);
    },
  },
);
let pendingInteriorDoor = null;
let pendingInteriorExit = false;
const interiorFade = document.createElement("div");
interiorFade.style.cssText =
  "position:fixed;inset:0;background:#0b0e16;opacity:0;pointer-events:none;transition:opacity 200ms ease;z-index:60";
document.body.appendChild(interiorFade);
function fadeInterior(midpoint) {
  interiorFade.style.opacity = "1";
  setTimeout(() => {
    midpoint();
    interiorFade.style.opacity = "0";
  }, 210);
}
function setOutdoorVisible(visible) {
  island.group.visible = visible;
  world.group.visible = visible;
  worldVehicles.group.visible = visible;
  remotePlayers.group.visible = visible;
  npcRenderer.group.visible = visible;
  doorMarkers.setVisible(visible);
  pickupWorld.setVisible(visible);
  missionMarker.group.visible = visible && Boolean(missionState?.run?.objective)
    && !["talk", "take_car"].includes(missionState.run.objective.kind);
  if (nightLights?.group) nightLights.group.visible = visible;
  if (skyWeather?.group) skyWeather.group.visible = visible;
}
function enterInteriorLocal(msg) {
  worldSpeech.clear();
  pendingStreetTalk = null;
  const visit = {
    type:msg.interiorType, doorId:msg.doorId, label:msg.label, visitId:msg.visitId,
    money:msg.money, law:{hp:msg.hp}, armor:msg.armor, loadout,
  };
  interiorState = visit;
  companionUi.closePartyMenu();
  applyHudSettings();
  net.beginVisit(msg.visitId);
  weaponWheel.close();
  pointerAim.fireHeld = false;
  reloadState = null;
  player.setReloadProgress(0);
  updateWeaponHud();
  pendingInteriorDoor = null;
  fadeInterior(() => {
    if (interiorState !== visit) return;
    setOutdoorVisible(false);
    const door = interiorDoors.find(d => d.doorId === msg.doorId);
    const placement = door?.type === "grocery"
      ? regionMap?.objects?.find(obj => obj.id === door.buildingId) : null;
    interiorWorld.show(msg.interiorType, msg.cast, {
      id: door?.buildingId, seed: placement?.randomBuildingSeed ?? placement?.seed,
    });
    visit.cast = interiorWorld.people.cast;
    for(const patch of visit.companionActors??[])syncInteriorCompanionActor(patch);
    visit.companionActors=null;
    if(visit.dateScene)interiorWorld.people.setDateScene(visit.dateScene);
    visit.obstacles = [...interiorColliders(visit.type), ...residentColliders(visit.cast)];
    player.interiorMode = true;
    player.setHolstered(true);
    const { spawn } = interiorRoom(msg.interiorType);
    player.setPosition(spawn.x, spawn.z, spawn.heading);
    renderer.interiorCamera = true;
    renderer.azimuth = 0; // behind player, looking toward the counter (-Z)
    renderer.elevation = 0.78;
    renderer.target.set(player.x, 1.1, player.z);
    renderer.desiredTarget.copy(renderer.target);
    updateControlsHud();
  });
}
function exitInteriorLocal(msg) {
  worldSpeech.clear();
  companionUi.closePartyMenu();
  npcChat.hide();
  rainHud.hide();
  npcUi.hideDialogue();
  shopMenu.close();
  net.beginVisit(null);
  interiorState = null;
  applyHudSettings();
  pendingInteriorExit = false;
  fadeInterior(() => {
    interiorWorld.hide();
    player.interiorMode = false;
    player.setHolstered(false);
    setOutdoorVisible(true);
    player.setPosition(msg.x, msg.z, msg.heading, msg.elevY);
    renderer.interiorCamera = false;
    renderer.target.set(player.x, player.y + 0.6, player.z);
    renderer.desiredTarget.copy(renderer.target);
    updateControlsHud();
  });
}
function nearestDoor() {
  if (player.isInVehicle || player.isSwimming || interiorState) return null;
  let best = null;
  let bestDist = INTERIOR_ENTER_RADIUS;
  for (const door of interiorDoors) {
    const d = Math.hypot(player.x - door.x, player.z - door.z);
    if (d < bestDist && d < (door.enterRadius ?? INTERIOR_ENTER_RADIUS) && matchesInteriorDoorHeight(door,player.elevY)) {
      best = door;
      bestDist = d;
    }
  }
  return best ? { door: best, dist: bestDist } : null;
}
function atInteriorExit() {
  if(!interiorState?.cast)return false;
  const exit=interiorRoom(interiorState.type).exit;
  return Math.hypot(player.x-exit.x,player.z-exit.z)<=exit.radius;
}
function interiorPrompt() {
  if (!interiorState?.cast || shopMenu.open) return null;
  const prompt = interactionAt(interiorState.type, interiorState.cast, player);
  if (!prompt) {
    if (isBarInterior(interiorState.type) && !npcUi.conversation) {
      return { kind: "rain", text: isTouchDevice ? "Make it rain!" : "E · Make it rain!" };
    }
    return null;
  }
  if(prompt.actor?.companion) {
    const text=companionText("open_companion_menu");
    return {...prompt,kind:"companion",text:isTouchDevice?text:"E · "+text};
  }
  const active = npcUi.conversation;
  if (active && prompt.actor === active.card) {
    const label = active.remaining?.length ? "Next" : "Close";
    return {...prompt,text:isTouchDevice ? label : "E · " + label};
  }
  const label = prompt.kind === "exit" ? "Leave" : prompt.kind === "talk"
    ? "Talk to " + prompt.actor.name : "Shop with " + prompt.actor.name;
  return { ...prompt, text:isTouchDevice ? label : "E · " + label };
}

function toggleInteriorInteraction(preferCloserVehicle = false) {
  if (sfxDialogueAdvance()) return true;
  if (interiorState) {
    const prompt = interiorPrompt();
    if (!prompt) return true;
    if (prompt.kind === "exit" && !pendingInteriorExit) {
      pendingInteriorExit = true;
      if (!net.sendInteriorExit()) pendingInteriorExit = false;
    } else if (prompt.kind === "companion") {
      if(!characterMenu.openNearby())companionUi.contextualTalk();
    } else if (prompt.kind === "talk") {
      net.sendInteriorTransact("talk",crypto.randomUUID(),prompt.actor.id);
    } else if (prompt.kind === "counter") {
      npcUi.hideDialogue();
      interiorWorld.people.respond(prompt.actor.id,player);
      shopMenu.show(interiorState.type,prompt.actor,interiorState);
    } else if (prompt.kind === "rain") {
      net.sendInteriorTransact("make_it_rain", crypto.randomUUID(), null);
    }
    return true;
  }
  const near = nearestDoor();
  if (!near) return false;
  const vehicle = preferCloserVehicle && player.findNearbyVehicle(getAllEnterableVehicles());
  const vehicleDist = vehicle ? Math.hypot(player.x - vehicle.x, player.z - vehicle.z) : Infinity;
  if (vehicle && vehicleDist < near.dist) return false; // vehicle is closer
  pendingInteriorDoor = near.door;
  if (!net.sendInteriorEnter(near.door.doorId)) pendingInteriorDoor = null;
  return true;
}
const missionNav = new MissionNav();
const routeChevron = new RouteChevron();
const turnMarkers = new TurnMarkers(renderer.scene, (x, z) => surfaceHeight(x, z, regionMap));
const walkingTrail = new WalkingTrail(renderer.scene, (x, z) =>
  Math.max(surfaceHeight(x, z, regionMap), padHeight(regionMap, x, z)));
const missionHud = new MissionHUD({
  list: document.getElementById("missionList"),
  banner: document.getElementById("missionHud"),
  current: document.getElementById("currentMission"),
  shortcut: document.getElementById("missionShortcut"),
  onAction(action, missionId) {
    if (net.sendMissionAction(action, missionId) && action === "start") setSettingsOpen(false);
  },
});

const missionChoiceUI = inDocksidePlaytest && (gameConfig.storyWorkshop || inLiveViceKeyStory) ? createMissionChoiceUI({
  send: ({ missionId, stepId, optionId }) => net.sendMissionAction("choose", missionId, { stepId, optionId }),
}) : null;

let playerCompanionEmote=null,pairedCompanionEmote=null;
function tickPairedCompanion(now) {
  const pair=pairedCompanionEmote;
  if(!pair)return;
  const elapsed=now/1000-pair.at;
  if(elapsed>=HIGH_FIVE_DURATION || pair.visitId!==(interiorState?.visitId??null) ||
    companionUi.activeMember?.npcId!==pair.npcId || player.isInVehicle || player.isEnteringVehicle ||
    player.isSwimming || player.isJumping || player.eject || player.speed>.36 || player.weaponMesh?.group.visible ||
    missionBlocksSocialMessages() || pendingInteriorExit || pendingInteriorDoor ||
    shopMenu.open || docksidePhone.isOpen || !settingsOverlay.hidden || islandMap.open || renderer.mode==="overview"){
    pairedCompanionEmote=null;return;
  }
  const indoor=interiorState?.cast && interiorWorld.people?.actors.find(entry=>entry.actor.id===pair.actorId);
  const partner=interiorState ? indoor : npcRenderer.entries.get("town_"+pair.npcId);
  if(!partner?.built?.group?.parent){
    if(elapsed>.17)pairedCompanionEmote=null;
    return;
  }
  if(partner.actor?.seat || partner.partyMoving || partner.seated || partner.fall ||
    !partner.built.group.visible || !highFiveFrame(player.npc,player.group,partner.built,partner.built.group,elapsed))
    pairedCompanionEmote=null;
}
function syncInteriorCompanionActor({actor,removedActor,visitId}){
  const visit=interiorState;
  if(!visit || visitId && visitId!==visit.visitId)return;
  if(!visit.cast){
    const patches=visit.companionActors??=[];
    if(patches.length>=8)patches.shift();
    patches.push({actor,removedActor,visitId});return;
  }
  const people=interiorWorld.people;
  if(!people)return;
  if(actor){
    const i=visit.cast.findIndex(a=>a.id===actor.id);
    if(i!==-1)visit.cast[i]=actor;
    else visit.cast.push(actor);
    people.syncCompanion(actor);
  }
  if(removedActor){
    const i=visit.cast.findIndex(a=>a.id===removedActor);
    if(i!==-1)visit.cast.splice(i,1);
    people.removeCompanion(removedActor);
  }
}
const companionUi = createCompanionUi({
  send: (sub,npcId,extras)=>{
    if(extras?.visitId)net.flushInteriorInput();
    return net.sendNpcAction("companion",npcId,{sub,...extras});
  },
  getContext: ()=>{
    const canUse=net.isOnline && !missionBlocksSocialMessages() && settingsOverlay.hidden && !islandMap.open && !paintGarage?.active &&
      (!interiorState || Boolean(interiorState.cast)) && !shopMenu.open && !pendingInteriorExit &&
      !wakeIntro?.playing && !npcUi.storyOpen && !waitingForSpawn && !docksidePhone.isOpen && !weaponWheel.isOpen;
    const car=player.isInVehicle && player.vehicle;
    let candidate = null;
    if (canUse && !interiorState && car) {
      let priority = Infinity, nearest = Infinity;
      let carProblem;
      for (const n of policeView.people) {
        if (n.dead || !n.companionId || (n.pose !== "beckon" && n.pose !== "reject")) continue;
        const dist = Math.hypot(n.x-car.x,n.z-car.z);
        if (dist > COMPANION_PICKUP.radius) continue;
        carProblem ??= companionCarProblem(car,regionMap) ?? false;
        let problem = null;
        if (n.companionBusy) problem = "unavailable";
        else if (carProblem) problem = carProblem;
        else if (Math.abs(car.speed) > COMPANION_PICKUP.maxPickupSpeed) problem = "pull_over";
        const rank = problem ? 1 : 0;
        if (rank < priority || (rank === priority && dist < nearest)) {
          candidate = {id:n.id, wireId:n.wireId, companionId:n.companionId, name:n.companionName, problem};
          priority = rank;
          nearest = dist;
        }
      }
    }
    return {canUse,position:player,interior:interiorState,candidate,touch:isTouchDevice};
  },
  getPortrait(member){
    const actor=interiorWorld.people?.actors.find(e=>e.actor.npcId===member.id);
    const built=actor?.built ?? npcRenderer.entries.get("town_"+member.npcId)?.built;
    if(built)return renderNpcPortrait(built);
    if(!member.presetId)return null;
    const bust=buildNpc(member.presetId);
    try {return renderNpcPortrait(bust);} finally {bust.dispose();}
  },
  onPartyStarted(){worldSpeech.clearNpc();},
  onPose(pose){
    if(pose.visitId===interiorState?.visitId)interiorWorld.people?.moveCompanion(pose);
  },
  onEmote(emote){
    if(document.hidden || (emote.visitId??null)!==(interiorState?.visitId??null) || missionBlocksSocialMessages())return;
    if(emote.pair==="high_five"){
      playerCompanionEmote=null;
      if(!player.weaponMesh?.group.visible)pairedCompanionEmote={...emote,visitId:emote.visitId??null,at:performance.now()/1000};
      return;
    }
    pairedCompanionEmote=null;
    const delay=emote.player?.length ? .42 : .04;
    if(emote.player)playerCompanionEmote={clip:companionEmote(emote.player,performance.now()/1000),visitId:emote.visitId??null};
    if(interiorState)interiorWorld.people?.playCompanionEmote(emote.actorId,emote.partner,delay);
    else npcRenderer.playCompanionEmote(emote.npcId,emote.partner,delay);
  },
  onScene(scene){
    if(!interiorState || (scene && scene.visitId!==interiorState.visitId))return;
    interiorState.dateScene=scene;
    if(scene?.stage==="activity" || scene?.stage==="serving")playerCompanionEmote=null;
    if(interiorState.cast)interiorWorld.people?.setDateScene(scene);
  },
  showLine(msg,text){
    if (missionBlocksSocialMessages() || !settingsOverlay.hidden || islandMap.open || paintGarage?.active || document.hidden) return;
    const actor=interiorState?.cast?.find(a=>a.npcId===msg.contact);
    if(actor) interiorWorld.people?.respond(actor.id,player);
    if(msg.emote?.pair==="high_five" && player.weaponMesh?.group.visible)text=companionText("high_five_hands_free");
    const voice=companionVoiceCue(msg.cue);
    const boardingVisible=msg.stage==="boarding" && !interiorState;
    if(boardingVisible || (!player.isInVehicle && (actor || !interiorState))){
      const primary=["party_chat","warm","neutral","awkward"].includes(msg.cue) || msg.cue?.startsWith("discover_");
      if(primary)docksidePhone.closeForDialogue();
      worldSpeech.companion({id:msg.messageId,npcId:msg.npcId,actorId:actor?.id,visitId:msg.visitId,
        name:msg.name,presetId:msg.presetId,text,voice},{primary});
      return;
    }
    let stop;
    if(npcChat.showLine({id:"town_"+msg.npcId,presetId:msg.presetId,name:msg.name},
      text,3400,false,()=>stop?.(),()=>npcChat.hide()) && canPlayNpcVoice()){
      stop=playNpcVoice(audioCtx,sfxMaster,{cue:voice,npcId:msg.contact,presetId:msg.presetId},0,{handle:true});
      if(!stop)stop=null;
    }
  },
  onActor:syncInteriorCompanionActor,
  onCash(money){profileMoney=money;updateProfilePanel();},
  onCarRefusal(npcId,problem){
    if (missionBlocksSocialMessages() || interiorState || pendingInteriorDoor ||
      !settingsOverlay.hidden || islandMap.open || paintGarage?.active || document.hidden) return;
    worldSpeech.npc({npcId,kind:"reject",reason:problem?.replace(/^reject_/, ""),text:companionText(problem)},
      NIGHT_WORKER_LINE_RADIUS,{overheadOnly:true});
  },
  onResult(msg){
    if (missionBlocksSocialMessages()) return;
    const bumps=msg.delta ? [msg.delta.affection>0 ? companionText("affection")+" +"+msg.delta.affection : "",
      msg.delta.trust>0 ? companionText("trust")+" +"+msg.delta.trust : ""].filter(Boolean).join(" · ") : "";
    const feedback=[companionText(msg.problem ?? msg.reason),bumps].filter(Boolean).join(" · ");
    if(feedback)showPickupToast(feedback);
  },
});
let wakeContacts = [],pendingCompanionLocate=null;
function findCompanionOnMap(contactId){
  const requestId=crypto.randomUUID();
  pendingCompanionLocate={contactId,requestId};
  npcUi.showLocateFeedback(contactId,COMPANION_LOCATE_COPY.pending);
  let sent=false;
  try {sent=net.sendNpcAction("companion_find",contactId,{requestId});}catch{}
  if(!sent){
    pendingCompanionLocate=null;
    npcUi.showLocateFeedback(contactId,COMPANION_LOCATE_COPY.offline);
    return;
  }
  setTimeout(()=>{
    if(requestId!==pendingCompanionLocate?.requestId)return;
    pendingCompanionLocate=null;
    npcUi.showLocateFeedback(contactId,COMPANION_LOCATE_COPY.offline);
  },2800);
}
function receiveCompanionLocate(msg){
  const pending=pendingCompanionLocate;
  if(!pending || msg.requestId!==pending.requestId || msg.contactId!==pending.contactId)return;
  pendingCompanionLocate=null;
  const contact=npcUi.contacts.find(c=>c.id===msg.contactId && c.companion);
  const reason=missionBlocksSocialMessages()?"mission":msg.reason;
  if(reason==="sighting" && contact && Number.isFinite(msg.point?.x) && Number.isFinite(msg.point?.z)){
    mapWaypoint={x:msg.point.x,z:msg.point.z,name:contact.name};
    npcUi.showLocateFeedback(contact.id);
    setSettingsOpen(false);
    showPickupToast(t(COMPANION_LOCATE_COPY.sighting)+" · "+contact.name);
    return;
  }
  npcUi.showLocateFeedback(msg.contactId,
    Object.hasOwn(COMPANION_LOCATE_COPY,reason)?COMPANION_LOCATE_COPY[reason]:COMPANION_LOCATE_COPY.unavailable);
}
const npcUi = new NpcUI({
  contactsList: document.getElementById("contactsList"),
  onStoryClosed: () => syncDocksidePhone(missionState),
  canText: () => docksidePhone.waifusEnabled,
  findOnMap:findCompanionOnMap,
  openText: id => {setSettingsOpen(false);docksidePhone.openWaifus(id);},
  language: () => document.documentElement.lang,
  // Starting a conversation closes the phone panel: dialogue and phone
  // never share the screen (Thiago, 2026-12-22).
  onDialogueOpen: () => docksidePhone.closeForDialogue(),
});
function homePurchased({money,heat,deed}) {
  if(deed?.propertyId)applyOwnedProperties([...ownedPropertyIds,deed.propertyId]);
  if(Number.isFinite(money)){profileMoney=money;updateProfilePanel();}
  const value=document.getElementById("profileHeat");
  if(value && Number.isFinite(heat))value.textContent=heat.toLocaleString("en-US");
  window.dispatchEvent(new Event("vice-housing-changed"));
}
function homeWaypoint(p) {
  if(p.regionId!==activeRegionId)return;
  mapWaypoint={x:p.x,z:p.z,name:p.name};
  docksidePhone.close();
}
const docksidePhone = createDocksidePhone({
  waifuOptions: authUser && !authUser.isImpersonation && urlParams.get("offline") !== "1" && !inLocalStoryPlaytest ? {
    apiUrl:API_URL,getToken:()=>window.__AUTH__?.token || getToken(),
    onAvailability:()=>npcUi.updateContacts(npcUi.contacts),
    canAlert:()=>!missionBlocksSocialMessages() && !wakeIntro?.playing && !missionState?.travisScene &&
      !npcUi.dialogueOpen && !npcChat.focused && !worldSpeech.talking && !interiorState && !islandMap.open,
    getPortrait:presetId=>{
      if (!presetId) return null;
      const built=buildNpc(presetId);
      try {return renderNpcPortrait(built);} finally {built.dispose();}
    },
  } : null,
  propertyService: urlParams.get("offline") === "1"
    ? soloPropertyClient({map:regionMap,regionId:activeRegionId,getRoom:()=>net.soloRoom,onPurchase:homePurchased,onWaypoint:homeWaypoint})
    : propertyClient({apiUrl:API_URL,getToken:()=>window.__AUTH__?.token || getToken(),regionId:activeRegionId,onPurchase:homePurchased,onWaypoint:homeWaypoint}),
  onNewMessage: () => {
    // Silent while an NPC dialogue is open; the offer pops after it closes.
    if (sfxVolume <= 0 || npcUi.dialogueOpen) return;
    missionMessageSound.volume = sfxVolume;
    missionMessageSound.currentTime = 0;
    missionMessageSound.play().catch(() => {});
  },
  action: (offerId) => net.sendMissionAction("accept_offer", offerId),
  missionAction: (action, missionId) => net.sendMissionAction(action, missionId),
  canUse: () => settingsOverlay.hidden && !wakeIntro?.playing && !npcUi.storyOpen && !npcUi.dialogueOpen && !missionState?.travisScene && !paintGarage?.active,
  canAccept: () => !player.isInVehicle,
  profileId: authUser?.id,
  beforeReplay: inLocalStoryPlaytest ? async () => {
    net.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 350));
  } : null,
});
// Only mission-placed named NPCs get a world body: the Wake Up Broke cast
// at their story positions, or Redban at the dockside meet point. A
// registry card alone never spawns a standing body, that piled all 32
// named NPCs onto shared street anchors. Bodies reuse NpcRenderer;
// nameplates attach once per NPC.
const namedNpcBodies = namedNpcs()
  .map((card) => {
    const pos = wakeLayout ? wakeLayout.positions[card.id]
      : inDocksidePlaytest && card.id === DOCKSIDE_NPC ? docksideLocations(regionMap).meet : null;
    return pos && {
      id: `named_${card.id}`, npcId: card.id, name: card.name, tier: card.tier,
      presetId: card.bodyPreset, x: pos.x, z: pos.z,
      heading: Math.atan2(-pos.x, -pos.z), pose: "idle", animPhase: 0,
    };
  })
  .filter(Boolean);
const namedNpcTags = new Map();
let lastIntroAck = -Infinity;
const wakeIntro = wakeLayout ? createWakeIntro({
  renderer, layout: wakeLayout, map: regionMap, actors: namedNpcBodies, playerGroup: player.group, profileId: authUser?.id,
  ground: (x, z) => surfaceHeight(x, z, regionMap),
  impactSfx: () => sfxTone({ type: "triangle", f0: 95, f1: 35, dur: .18, vol: .13 }),
  clearInput: clearGameplayInput,
}) : null;
const travisCinematics = inWakeUpBroke ? createTravisCarCinematics({
  renderer,
  getVehicle: (id) => worldVehicles.get(id),
  getTravis: () => namedNpcBodies.find((body) => body.npcId === "travis-philips"),
  ground: (x, z) => surfaceHeight(x, z, regionMap),
  clearInput: clearGameplayInput,
}) : null;

function syncNamedNpcs(now, dt = 0) {
  // Hide a named body while that NPC is the active mission passenger, so
  // Marta never stands at her trailer and rides in your cab at once.
  const passengerId = missionState?.run?.objective?.passenger?.npcId;
  const hidesTravis = travisCinematics?.hidesTravis || missionState?.travisScene?.phase?.startsWith("travis_");
  const bodies = namedNpcBodies.filter((b) => b.npcId !== passengerId && (!hidesTravis || b.npcId !== "travis-philips") &&
    (!wakeIntro?.playing || !["luana-caminos", "travis-philips"].includes(b.npcId)));
  updateNamedNpcRoutines(bodies, dt, {
    regionMap,
    pauseAll: Boolean(wakeIntro?.playing || interiorState || npcUi?.storyOpen),
  });
  for (const body of bodies) body.animPhase = now / 1000;
  const scenery = (interiorState || wakeIntro?.playing || travisCinematics?.hidesTravis)
    ? [] : waterfrontActivity(player.x, player.z, now);
  npcRenderer.sync([...npcManager.npcs, ...policeView.people, ...bodies, ...scenery], worldVehicles.list);
  for (const body of bodies) {
    if (namedNpcTags.has(body.id)) continue;
    const entry = npcRenderer.entries.get(body.id);
    if (!entry) continue;
    const tag = createNameTag(body.name, {
      y: 2.05, color: body.tier === 2 ? "#ffd166" : "#a7f3ea", maxDist: 16,
    });
    entry.built.group.add(tag);
    namedNpcTags.set(body.id, tag);
  }
}
function nearestNamedNpc(maxDist = 4) {
  if (player.isInVehicle) return null;
  let best = null;
  const targetId = inWakeUpBroke ? missionState?.run?.objective?.npcId : null;
  for (const body of namedNpcBodies) {
    if (targetId && body.npcId !== targetId) continue;
    const dist = Math.hypot(player.x - body.x, player.z - body.z);
    if (dist <= maxDist && (!best || dist < best.dist)) best = { ...body, dist };
  }
  return best;
}
const renderNpcPortrait = createNpcPortraits(renderer.renderer);
// One portrait lookup for street and interior NPCs alike, so dialogue
// inside shops/interiors gets the mesh face instead of initials.
const getMeshPortrait = (id) => renderNpcPortrait(findMeshPortraitBuilt(id, {
  streetEntries: npcRenderer.entries,
  interiorActors: interiorWorld.people?.actors,
}));
const npcChat = createNpcChat({ getMeshPortrait });
function companionVoiceCue(cue) {
  if(["warm","finish_diner","finish_bar","finish_browse","first_ride","dance",
      "date_toast","party_joke","party_flirt","social_wave"].includes(cue))return "companionWarm";
  return ["awkward","bump","decline","unsafe"].includes(cue)?"companionDry":"companion";
}
const worldSpeech = createWorldSpeech({
  npcChat, translate:t,
  resolveSpeaker(kind, message) {
    if(kind==="companion" && message.actorId){
      if(message.visitId!==interiorState?.visitId)return null;
      const entry=interiorWorld.people?.actors.find(a=>a.actor.id===message.actorId && a.actor.companion);
      const root=entry?.built.group;
      return root?.parent ? {root,height:entry.actor.seat?1.47:1.97} : null;
    }
    if (kind==="npc" || kind==="companion") {
      const entry = npcRenderer.entries.get(message.speakerId);
      const root = entry?.built.group;
      return root?.parent && !entry.fall && !entry.seated ? { root, height:2.06 } : null;
    }
    const entry = remotePlayers.players.get(message.speakerNetId);
    return entry?.root.parent && entry.id === message.fromId
      ? { root:entry.root, height:(entry.tag?.position.y ?? 1.75)+.37 } : null;
  },
  onNpcVoice(message, distance) {
    sfxNpcVoice({cue:message.voice??(message.kind==="reject"?"near":message.kind==="next"?"companion":"greet"),
      npcId:message.npcId, presetId:message.presetId },distance);
  },
});
const standMenu = createShopMenu({
  onBuy: (anchorId, itemId) => net.sendShopBuy(anchorId, itemId, crypto.randomUUID()),
});
function nearestShop(maxDist = 4.6) {
  if (player.isInVehicle || player.isSwimming || interiorState) return null;
  let best = null;
  for (const anchor of buildingAnchors) {
    const shop = shopForAnchor(anchor);
    if (!shop) continue;
    const dist = Math.hypot(player.x - anchor.x, player.z - anchor.z)
      - Math.max(anchor.radiusX || 0, anchor.radiusZ || 0);
    if (dist <= maxDist && (!best || dist < best.dist)) best = { anchor, shop, dist };
  }
  return best;
}
function openNearestShop() {
  const near = nearestShop();
  if (!near) return false;
  standMenu.openShop(near.anchor, near.shop, profileMoney);
  return true;
}
const interactNpcWorldPos = new THREE.Vector3();
const interactProj = new THREE.Vector3();
const interactPlayerProj = new THREE.Vector3();

function isFemaleNpcPreset(presetId) {
  const preset = NPC_PRESETS_BY_ID[presetId];
  return Boolean(preset && (preset.body === "woman" || preset.body === "glam" || preset.id === "beach_aunt"));
}

function isSidePromptNpc(npc) {
  if (!npc) return false;
  if (isFemaleNpcPreset(npc.presetId)) return true;
  if (NPC_PRESETS_BY_ID[npc.presetId]?.storyline) return true;
  if (npc.tier === 2) return true;
  if (npc.npcId && missionState?.run?.objective?.npcId === npc.npcId) return true;
  return false;
}

function getInteriorActorWorldPos(actor) {
  const entry = interiorWorld?.people?.actors?.find((a) => a.actor === actor);
  if (entry?.built?.group) {
    entry.built.group.getWorldPosition(interactNpcWorldPos);
    interactNpcWorldPos.y += 1.05;
    return interactNpcWorldPos;
  }
  interactNpcWorldPos.set(actor.x, (actor.seat || 0.04) + 1.05, actor.z);
  return interactNpcWorldPos;
}

function getOutdoorNpcWorldPos(npc) {
  const entry = npcRenderer.entries.get(npc.id);
  if (entry?.built?.group) {
    entry.built.group.getWorldPosition(interactNpcWorldPos);
    interactNpcWorldPos.y += 1.05;
    return interactNpcWorldPos;
  }
  interactNpcWorldPos.set(npc.x, surfaceHeight(npc.x, npc.z, regionMap) + 1.05, npc.z);
  return interactNpcWorldPos;
}

function renderInteractPrompt(el, text) {
  if (el.dataset.promptText === text) return;
  el.dataset.promptText = text;
  el.replaceChildren();
  const segments = text.split(" • ");
  segments.forEach((seg, idx) => {
    if (idx > 0) {
      const sep = document.createElement("span");
      sep.className = "interact-prompt-sep";
      sep.textContent = "•";
      el.append(sep);
    }
    const match = seg.match(/^(Press\s+)?([EF])(\s*[·:]\s*|\s+to\s+)(.+)$/);
    if (match) {
      const [, prefix, key, connector, rest] = match;
      if (prefix) el.append(document.createTextNode(t(prefix.trim()) + " "));
      const kbd = document.createElement("kbd");
      kbd.textContent = key;
      el.append(kbd);
      const label = document.createElement("span");
      label.textContent = t(connector.includes("to") ? `to ${rest}` : rest);
      el.append(label);
    } else {
      const span = document.createElement("span");
      span.textContent = t(seg);
      el.append(span);
    }
  });
}

function positionInteractPromptBesideNpc(worldPos) {
  const cam = renderer.camera;
  if (!cam || !worldPos) return false;
  interactProj.copy(worldPos).project(cam);
  if (interactProj.z < -1 || interactProj.z > 1) return false;

  const w = window.innerWidth;
  const h = window.innerHeight;
  const sx = (interactProj.x * 0.5 + 0.5) * w;
  const sy = (-interactProj.y * 0.5 + 0.5) * h;

  let placeLeft = true;
  if (player?.group) {
    player.group.getWorldPosition(interactPlayerProj);
    interactPlayerProj.y += 1.0;
    interactPlayerProj.project(cam);
    const px = (interactPlayerProj.x * 0.5 + 0.5) * w;
    placeLeft = px >= sx;
  }

  const promptW = interactPrompt.offsetWidth || 170;
  const promptH = interactPrompt.offsetHeight || 44;
  const gap = 52;
  const margin = 12;

  let left = placeLeft ? sx - gap - promptW : sx + gap;
  if (left < margin) left = sx + gap;
  else if (left + promptW > w - margin) left = sx - gap - promptW;
  left = Math.max(margin, Math.min(w - promptW - margin, left));

  let top = sy - promptH * 0.5;
  top = Math.max(56, Math.min(h - promptH - 16, top));

  interactPrompt.classList.add("interact-prompt--floating");
  interactPrompt.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
  return true;
}

/** Nearest ambient pedestrian (dating-system basis: anyone is talkable). */
function nearestAmbientNpc(maxDist = NPC_SPEECH_PRIMARY_RADIUS) {
  if (player.isInVehicle || interiorState) return null;
  let best = null;
  for (const npc of [...npcManager.npcs, ...policeView.people]) {
    if (!npc.presetId || npc.dead || npc.inVehicle || npc.dispatched) continue;
    const dist = Math.hypot(player.x - npc.x, player.z - npc.z);
    if (dist <= maxDist && (!best || dist < best.dist)) best = { ...npc, dist };
  }
  return best;
}

const BEACH_GIRL_PRESETS = new Set(["bikini_coral", "bikini_turquesa", "bikini_vermelho", "bikini_lilas"]);

let lastStreetNpcId = null, lastStreetLine = null;
let pendingStreetTalk = null;
const isStreetTalkPending = () => Boolean(pendingStreetTalk && pendingStreetTalk.until > performance.now());
function closeStreetTalk() {
  if (isStreetTalkPending()) pendingStreetTalk.cancelled = true;
  worldSpeech.dismiss();
}

function talkToAmbientNpc() {
  const npc = nearestAmbientNpc();
  if (!npc) return false;
  const live = npcManager.npcs.find((n) => n.id === npc.id);
  if (live && live.routineId === "beach" && BEACH_GIRL_PRESETS.has(live.presetId) && live.routineState) {
    live.routineState.talkTimer = 2.8;
    live.routineState.talkTarget = { x: player.x, z: player.z };
  }
  const line = pickNpcLine(npc.presetId,lastStreetNpcId === npc.id ? lastStreetLine : null);
  lastStreetNpcId = npc.id;
  lastStreetLine = line;
  return worldSpeech.talk(npc,line);
}

function talkToNearestNpc() {
  const npc = nearestNamedNpc();
  if (!npc) return talkToAmbientNpc();
  if (inDocksidePlaytest && npc.npcId === DOCKSIDE_NPC
      && (!inWakeUpBroke || missionState?.wakeUpBroke?.completed)) {
    // During the mission the conversation is proximity-driven; pressing
    // talk must never activate the phone over Redban (Thiago, 2026-12-22).
    // Before the mission starts, talking to him opens the phone offer.
    if (missionState?.run?.status !== "active" && !npcUi.dialogueOpen) docksidePhone.show();
    return true;
  }
  if (isStreetTalkPending()) return true;
  const requested = pendingStreetTalk = { npcId:npc.npcId, until:performance.now()+2000, cancelled:false };
  const sent = net.sendNpcAction("talk",npc.npcId);
  if (!sent && pendingStreetTalk === requested) pendingStreetTalk = null;
  return sent;
}
function openContacts() {
  if (inWakeUpBroke && !missionState?.wakeUpBroke?.completed && !wakeContacts.some(c=>c.companion && c.met)) return;
  net.sendNpcAction("contacts");
  setSettingsOpen(true);
  const tab = document.getElementById("contactsTab");
  if (tab) activateSettingsTab(tab);
}
document.getElementById("contactsButton")?.addEventListener("click", openContacts);

function syncDocksidePhone(state) {
  if (!docksidePhone) return;
  // Keep Bob’s conversation visible; the courier text arrives after the
  // dialogue is closed or has finished showing, never over the speaker.
  const holdOffer = inWakeUpBroke && npcUi.storyOpen && state?.offer;
  docksidePhone.update(holdOffer ? { ...state, offer: null } : state);
}

function setWakeContacts(contacts) {
  wakeContacts = contacts;
  const companions=contacts.filter(c=>c.companion && c.met);
  const storyUnlocked=!inWakeUpBroke || !!missionState?.wakeUpBroke?.completed;
  npcUi.updateContacts(storyUnlocked ? contacts : companions);
  docksidePhone.setCompanionContacts(companions);
  if(inWakeUpBroke){
    const button=document.getElementById("contactsButton");
    if(button)button.disabled=!storyUnlocked && !companions.length;
  }
}

const storyCrossing = inDocksidePlaytest && (gameConfig.storyWorkshop || inLiveViceKeyStory) && gameConfig.storyArrivalRegion
  ? document.getElementById("storyCrossing") : null;
storyCrossing?.addEventListener("click", () => {
  if (storyCrossing.hidden || !net.isOnline) return;
  const destination = new URL("./game.html", location.href);
  destination.searchParams.set("regionId", gameConfig.storyArrivalRegion);
  gamePage().location.assign(destination.href);
});

function applyMissionState(state, notify = false) {
  state = localizeViceKeyMissionState(state);
  if (state?.playtestJump && state.playtestJump !== missionState?.playtestJump) {
    wakeIntro?.cancel();
    if (npcUi.storyOpen) npcUi.hideDialogue();
    docksidePhone?.resetPlaytest();
    missionMarker.update(null);
    docksideLoader?.update(null);
  }
  const currentId = state?.run?.missionId;
  if (notify && state?.run?.status === "succeeded" && window.TurboAttribution) {
    window.TurboAttribution.trackMetaOnce("vk_meta_activated", "Activated", {}, true);
  }
  const paid = notify && currentId && state.run.status === "succeeded"
    && missionState?.run?.status === "reward_pending";
  const rideLine = state?.storyReaction;
  if (!travisCinematics && (rideLine?.id?.startsWith("marta:") || rideLine?.id?.startsWith("dockside:")) &&
      rideLine.id !== missionState?.storyReaction?.id) {
    npcUi.showRideLine(rideLine, () => getMeshPortrait(
      namedNpcBodies.find(body => body.npcId === rideLine.speaker?.npcId)?.id ?? rideLine.speaker?.npcId));
  }
  if (notify && state?.chapter?.trailer?.id && state.chapter.trailer.id !== missionState?.chapter?.trailer?.id)
    void refreshHomeGarageAccess();
  const enteringMission = missionBlocksSocialMessages(state) && !missionBlocksSocialMessages();
  missionState = state;
  if (enteringMission) {
    worldSpeech.clearNpc();
    if (npcChat.focused) npcChat.hide();
    companionUi.update();
  }
  if (storyCrossing) storyCrossing.hidden = state?.chapter?.debtDue !== 0 ||
    !state?.catalog?.some((mission) => mission.id === "leave_vice_key" && mission.completed === true);
  missionHud.update(state, { paid });
  syncDocksidePhone(state);
  if (state?.respraySms) docksidePhone?.receiveText(state.respraySms);
  if (state?.taxiSms) docksidePhone?.receiveText(state.taxiSms);
  if (inWakeUpBroke) setWakeContacts(wakeContacts);
  missionMarker.update(state?.run);
  docksideLoader?.update(state?.run);
  if (Number.isFinite(state?.money) && state.money !== profileMoney) {
    profileMoney = state.money;
    updateProfilePanel();
  }
}

let playtestJoinRetries = 0;
const net = new NetClient({
  token: window.__AUTH__?.token || "",
  localDev: gameConfig.localDev === true,
  initialResume: window.__DEV_RESUME__,
  onAuthClosed(code) {
    clearDevResume();
    if (inLocalStoryPlaytest) {
      showLoadError(code === 4002 ? "This playtest is open in another tab." : "Refresh to reconnect the local playtest.");
      return;
    }
    redirectToLanding(
      code === 4002 ? "You logged in from another place." : "Session ended or account banned. Please log in again.",
      code === 4001
    );
  },
  onLobbyRedirect(_code, message) {
    clearDevResume();
    if (inLocalStoryPlaytest) {
      // The old disposable session can still be leaving when Replay
      // requests a room. A local test has no regular lobby/login.
      if (playtestJoinRetries++ < 5) {
        setTimeout(() => {
          if (!net.isOnline) { net.disconnect(); net.connect(); }
        }, 350 * playtestJoinRetries);
      } else {
        showLoadError(message || "Could not rejoin the local playtest. Refresh to try again.");
      }
      return;
    }
    try {
      if (message) sessionStorage.setItem("vk_lobby_msg", message);
    } catch {}
    gamePage().location.replace("lobby.html");
  },
  onStatusChange({ status, detail, rttMs, playerCount, netState }) {
    if (status !== "online") {
      worldSpeech.clear();
      pendingStreetTalk = null;
    }
    if (!inLocalStoryPlaytest && netState === NET_STATE.RECONNECT_WAIT && net.resumeUntil) {
      rememberDevRegion(authUser?.id, net.resumeRegionId, net.resumeUntil);
    }
    // No server means there is no saved checkpoint to restore: the default
    // spawn is already the final one, so loading can complete.
    if (status === "offline") {
      hideCapture();
      policeView.sync({ units: [], people: [], stars: 0, hp: 100 }, () => {});
      markSpawnSettled("offline");
      if (missionState) applyMissionState(null);
    }
    if (!netStatus) return;
    netStatus.className = `net-badge ${status}`;
    if (status === "online") {
      const rtt = rttMs !== null ? ` • ${rttMs}ms` : "";
      netStatus.textContent = t(`Online (${playerCount})`) + rtt;
    } else if (status === "connecting") {
      netStatus.textContent = t("Connecting...");
    } else {
      remotePlayers.clear();
      updatePeoplePanel();
      netStatus.textContent = t(detail ? `Offline (${detail})` : "Offline (Solo)");
    }
  },
  onPlayerMeta(msg) {
    remotePlayers.applyMetaList(msg.players);
    updatePeoplePanel();
  },
  onPlayerEvent(msg) {
    if (msg.event === COMPANION_EVENT) { companionUi.receive(msg); return; }
    if (msg.event===COMPANION_LOCATE_EVENT){receiveCompanionLocate(msg);return;}
    if (msg.event === NPC_TRAFFIC_VOICE_EVENT) {
      if (!interiorState && !pendingInteriorDoor) {
        sfxNpcVoice(msg, Math.hypot(msg.x - player.x, msg.z - player.z));
      }
      return;
    }
    if (msg.event === NIGHT_WORKER_LINE_EVENT) {
      if (!missionBlocksSocialMessages() && !companionUi.hasParty && !interiorState && !pendingInteriorDoor) {
        worldSpeech.npc(msg,NIGHT_WORKER_LINE_RADIUS,{overheadOnly:msg.kind==="reject"});
      }
      return;
    }
    if (Number.isFinite(msg.money)) { profileMoney = msg.money; updateProfilePanel(); }
    interactionsUI?.onEvent(msg);
  },
  onShopResult(msg) {
    if (Number.isFinite(msg.money)) { profileMoney = msg.money; updateProfilePanel(); }
    standMenu.onResult(msg, profileMoney);
  },
  onVehicleMeta(msg) {
    worldVehicles.applyMetaList(msg.vehicles);
    updateStatsHud();
  },
  onChat(msg) {
    if (chat.addMessage(msg) !== false && msg.speakerNetId != null && msg.fromId !== net.playerId &&
      !interiorState && !pendingInteriorDoor) worldSpeech.player(msg);
  },
  onChatHistory(messages) {
    chat.addHistory(messages);
  },
  onMissionState(msg) {
    applyMissionState(msg, true);
  },
  onNpcState(msg) {
    setWakeContacts(msg.contacts ?? []);
    if(msg.companionSaved)docksidePhone.refreshWaifuContacts();
    if (msg.talk) {
      const { talk } = msg;
      if (pendingStreetTalk?.npcId === talk.npcId) {
        const cancelled = pendingStreetTalk.cancelled;
        pendingStreetTalk = null;
        if (cancelled && !talk.story) return;
      }
      if (!talk.ok) return;
      const modelId = namedNpcBodies.find(body => body.npcId === talk.npcId)?.id;
      if (!talk.story && modelId && !interiorState && !pendingInteriorDoor) {
        worldSpeech.talk({ ...talk.card, id:modelId, npcId:talk.npcId },talk.line,talk.remaining);
      } else {
        if (talk.story) worldSpeech.clearNpc();
        npcUi.showTalk(talk, () => getMeshPortrait(modelId ?? talk.npcId));
        sfxNpcVoice({ cue: "greet", npcId: talk.npcId, presetId: talk.card?.bodyPreset });
      }
    }
  },
  onInteriorState(msg) {
    if (Number.isFinite(msg.money)) {
      profileMoney = msg.money;
      updateProfilePanel();
    }
    if (msg.inside && !interiorState) enterInteriorLocal(msg);
    else if (!msg.inside && interiorState) exitInteriorLocal(msg);
    else {
      pendingInteriorDoor = null;
      pendingInteriorExit = false;
    }
    if (msg.inside && msg.visitId === interiorState?.visitId && msg.property &&
        interiorState.property?.access !== msg.property.access) {
      interiorState.property = msg.property;
      const prefix = t(msg.property.access === "owner" ? "Your home" : "Open house tour");
      showPickupToast(prefix + " · " + msg.property.name);
    }
  },
  onResprayResult(msg) {
    if (msg.phase === "repair") {
      if (msg.ok) {
        if (Number.isFinite(msg.money)) { profileMoney = msg.money; updateProfilePanel(); }
        showPickupToast("Sudden Foam wash started");
      } else if (msg.error !== "CHECKOUT_PENDING") {
        showPickupToast(msg.error === "INSUFFICIENT_FUNDS" ? "Not enough cash" :
          msg.error === "INTACT" ? "Car already at full health" : "Stop at Sudden Foam to repair");
      }
      return;
    }
    paintGarage?.receive(msg);
  },
  onPickupResult(msg) {
    if (Number.isFinite(msg.money)) {
      profileMoney = msg.money;
      updateProfilePanel();
    }
    if (Number.isFinite(msg.hp)) {
      const fill = document.getElementById("hudHpFill");
      if (fill) fill.style.width = `${Math.max(0, Math.min(100, msg.hp))}%`;
    }
    updateArmorHud(msg.armor);
    if (!msg.ok) {
      if (msg.code === "PICKUP_DAILY_LIMIT") showPickupToast("Street cash limit reached. Try a job instead.");
      if (msg.respawnAt) pickupWorld.markTaken(msg.pickupId, msg.respawnAt);
      return;
    }
    if (msg.respawnAt) pickupWorld.markTaken(msg.pickupId, msg.respawnAt);
    const labels = {
      [POLICE_SIDEARM_DROP.type]: msg.grantedWeapon ? "9mm Pistol picked up" : `+${msg.amount} 9mm rounds`,
      weapon: msg.grantedWeapon ? "9mm Pistol picked up" : `+${msg.amount} 9mm rounds`,
      health: `+${msg.amount} Health`,
      armor: `+${msg.amount} Armor`,
      ammo: `+${msg.amount} ${String(msg.weaponId || "").toUpperCase()} ammo`,
      money: `+$${msg.amount}`,
      flamingo: `Golden Flamingo +$${msg.amount}`,
    };
    showPickupToast(labels[msg.pickupType] || "Pickup");
    sfxTone({ type: "triangle", f0: 880, f1: 1320, dur: 0.14, vol: 0.05 });
    if (msg.pickupType === "flamingo") {
      pickupWorld.markCollected(msg.pickupId);
      collectedFlamingos.add(msg.pickupId);
      updateFlamingoHud();
    }
    if (msg.pickupType === POLICE_SIDEARM_DROP.type) {
      pickupWorld.markCollected(msg.pickupId);
    }
    if (msg.pickupType === POLICE_SIDEARM_DROP.type || msg.pickupType === "weapon") {
      if (msg.grantedWeapon) {
        grantWeapon(loadout, msg.weaponId);
        if (loadout.weapons[msg.weaponId] && Number.isFinite(msg.mag)) {
          loadout.weapons[msg.weaponId].mag = msg.mag;
        }
      }
    }
    if ((msg.pickupType === "ammo" || msg.pickupType === "weapon" || msg.pickupType === POLICE_SIDEARM_DROP.type) &&
        msg.weaponId && loadout.weapons[msg.weaponId]) {
      if (Number.isFinite(msg.reserve)) loadout.weapons[msg.weaponId].reserve = msg.reserve;
      updateWeaponHud();
    }
  },
  onPickupTaken(msg) {
    pickupWorld.markTaken(msg.pickupId, msg.respawnAt);
  },
  onInteriorResult(msg) {
    if (!interiorState || msg.visitId !== interiorState.visitId) return;
    pendingInteriorExit = false;
    if (msg.position) {
      net.beginVisit(msg.visitId);
      player.setPosition(msg.position.x,msg.position.z,msg.position.heading);
      shopMenu.close();
    }
    interiorState.money = msg.money;
    interiorState.law.hp = msg.hp;
    interiorState.armor = msg.armor;
    if (msg.weaponId) {
      grantWeapon(loadout,msg.weaponId);
      updateWeaponHud();
    }
    if (msg.actorId) interiorWorld.people?.respond(msg.actorId,player);
    if (Number.isFinite(msg.money)) {
      profileMoney = msg.money;
      updateProfilePanel();
    }
    if (Number.isFinite(msg.hp)) {
      const fill = document.getElementById("hudHpFill");
      if (fill) fill.style.width = `${Math.max(0, Math.min(100, msg.hp))}%`;
    }
    if (Number.isFinite(msg.armor)) updateArmorHud(msg.armor);
    if (msg.reserves) {
      for (const [weaponId, reserve] of Object.entries(msg.reserves)) {
        if (loadout.weapons[weaponId]) loadout.weapons[weaponId].reserve = reserve;
      }
      updateWeaponHud();
    }
    applyServerLook(msg.playerMesh);
    if (msg.action === "make_it_rain") {
      if (msg.ok) {
        if (!msg.idempotentReplay) {
          const mult = msg.multiplier ?? 1;
          const intensity = mult >= 10 ? 2.0 : mult >= 5 ? 1.6 : mult >= 2 ? 1.25 : 1.0;
          const crowd = interiorWorld.makeItRain(player, mult);
          if (crowd) {
            sfxRainCheer(crowd);
            player.makeItRain(mult >= 5 ? 1.65 : 1.45, intensity);
            rainHud.showHit(msg);
            if (mult >= 10) {
              sfxTone({ type: "triangle", f0: 523, f1: 1046, dur: 0.14, vol: 0.05 });
              setTimeout(() => sfxTone({ type: "triangle", f0: 784, f1: 1568, dur: 0.16, vol: 0.045 }), 65);
            } else if (mult >= 5) {
              sfxTone({ type: "triangle", f0: 660, f1: 1320, dur: 0.12, vol: 0.05 });
            } else if (mult >= 2) {
              sfxTone({ type: "triangle", f0: 780, f1: 1240, dur: 0.1, vol: 0.045 });
            } else {
              sfxTone({ type: "triangle", f0: 980, f1: 1480, dur: 0.08, vol: 0.04 });
            }
          }
        }
      } else if (msg.code === "INSUFFICIENT_FUNDS") {
        rainHud.showBroke(msg.cost ?? 5);
        showPickupToast(`Not enough cash ($${msg.cost ?? 5})`);
      }
      return;
    }
    if (msg.ok && msg.action !== "talk") {
      sfxTone({ type:"triangle", f0:660, f1:990, dur:.12, vol:.05 });
    }
    if (msg.ok && msg.action === "talk") {
      const actor = interiorState.cast?.find(a => a.id === msg.actorId);
      if (actor && canTalk(interiorState.type,actor,player) && !shopMenu.open) {
        npcUi.showTalk({ok:true,card:actor,line:msg.line,remaining:msg.remaining,venue:interiorState.label},
          () => getMeshPortrait(actor.id));
        sfxNpcVoice({ cue: "greet", npcId: actor.id, presetId: actor.presetId },
          Math.hypot(actor.x - player.x, actor.z - player.z));
      }
    } else if (shopMenu.open && msg.action !== "talk") shopMenu.receive(msg);
    else showPickupToast(interiorFeedback(msg));
  },
  onWelcome(msg) {
    worldSpeech.clear();
    pendingStreetTalk = null;
    // Login/reconnect balance sync is not a gain or loss: seed the HUD
    // silently (covers msg.money, mission-state money, first snapshot).
    moneyFxSilentUntil = performance.now() + 1500;
    void refreshHomeGarageAccess();
    docksidePhone.refreshProperties();
    versionBanner.observe(msg.serverRelease);
    companionUi.reset();
    worldVehicles.motionClock.reset(msg.tickRate);
    pickupWorld.syncPoliceDrops([]);
    shopMenu.close();
    net.beginVisit(null);
    Object.assign(loadout,createLoadout({owned:msg.ownedWeapons ?? STARTER_WEAPONS}));
    weaponWheel.selected = loadout.selected;
    player.setEquippedWeapon(loadout.selected);
    reloadState = null;
    updateWeaponHud();
    if (inLocalStoryPlaytest) playtestJoinRetries = 0;
    else rememberDevRegion(authUser?.id, msg.regionId);
    if (interiorState) {
      interiorState = null;
      applyHudSettings();
      interiorWorld.hide();
      player.interiorMode = false;
      player.setHolstered(false);
      setOutdoorVisible(true);
      renderer.interiorCamera = false;
    }
    pendingInteriorDoor = null;
    pendingInteriorExit = false;
    respawns = 0;
    hideCapture();
    confirmedKills = 0;
    if (Number.isFinite(msg.money)) {
      profileMoney = msg.money;
      updateProfilePanel();
    }
    applyMissionState(msg.missions ?? null);
    if (msg.npcs) setWakeContacts(msg.npcs.contacts ?? []);
    if (msg.crime) crimeUi.update(msg.crime);
    if (Array.isArray(msg.collectibles)) {
      collectedFlamingos.clear();
      for (const id of msg.collectibles) {
        collectedFlamingos.add(id);
        pickupWorld.markCollected(id);
      }
      updateFlamingoHud();
    }
    updateArmorHud(msg.self?.armor);
    const firstWelcome = !initialWelcomeDone;
    if (msg.worldClock) {
      dayNight.syncServerClock(msg.worldClock);
    }
    if (msg.vehicles) {
      worldVehicles.clear();
      lastUsedVehicle = null;
      worldVehicles.applyMetaList(msg.vehicles);
    }
    applyServerLook(msg.playerMesh);
    if (msg.self) {
      // Reconnect starts a new authoritative session, including when a
      // previous connection dropped while we were driving.
      pendingVehicleActionUntil = 0;
      expectedVehicleMode = null;
      player.setPosition(msg.self.x, msg.self.z, msg.self.heading);
      updateControlsHud();
      if (!initialWelcomeDone) {
        initialWelcomeDone = true;
        renderer.target.set(player.x, 0.6, player.z);
        renderer.desiredTarget.set(player.x, 0.6, player.z);
      }
    }
    if (firstWelcome) markSpawnSettled("server");
    updateStatsHud();
  },
  onServerVersion(msg) {
    versionBanner.observe(msg.serverRelease);
  },
  onProtocolMismatch(msg) {
    versionBanner.show(msg.serverRelease);
  },
  onSnapshot(msg, pendingInputs) {
    const receivedAt = performance.now();
    // Private interior: street snapshots must not reconcile the local room.
    if (interiorState || pendingInteriorDoor) return;
    if (msg.police) {
      if (msg.police.sidearmDrops) pickupWorld.syncPoliceDrops(msg.police.sidearmDrops);
      if (waitingForSpawn && !msg.police.respawning) {
        player.setPosition(msg.self.x, msg.self.z, msg.self.heading);
      }
      waitingForSpawn = !!msg.police.respawning;
      if (msg.police.kills > confirmedKills) {
        confirmedKills = msg.police.kills;
        shootingFx.triggerHitMarker(true);
        sfxHitNpc(true);
      }
      policeView.sync(msg.police, (u) => {
        shootingFx.spawnShot({ x:u.x, y:1.25, z:u.z }, { ...u.aim, y:1 }, u.hit, {
          tracerColor:"#ff8661", shake:u.hit && u.owner===net.netId ? 0.4 : 0,
        });
        if (Math.hypot(u.x-player.x,u.z-player.z)<30) playWeaponSound("pistol");
      });
      if (respawns !== msg.police.respawns) {
        respawns = msg.police.respawns;
        if (["BUSTED", "WASTED"].includes(msg.police.outcome)) showCapture(msg.police.outcome);
        pendingVehicleActionUntil = 0;
        expectedVehicleMode = null;
        pointerAim.fireHeld = false;
        player.setPosition(msg.self.x, msg.self.z, msg.self.heading);
        sfxHornStop();
        sfxEngineStop();
        updateControlsHud();
        updateWeaponHud();
      }
    }
    if (msg.crime) {
      crimeUi.update(msg.crime);
    }
    if (Number.isFinite(msg.self?.money) && profileMoney!==msg.self.money) {
      profileMoney = msg.self.money;
      updateProfilePanel();
    }
    worldVehicles.updateInterest(msg.vehicles, msg.removedVehicles);
    if (msg.vehicles) {
      for (const sv of msg.vehicles) {
        const id = sv.n ?? sv.netId;
        if (sv.honk) {
          if (!trafficHonkActive.has(id)) {
            const dist = Math.hypot((sv.x ?? 0) - player.x, (sv.z ?? 0) - player.z);
            if (dist < 38) sfxTrafficHonkStart(id, dist);
            else trafficHonkActive.set(id, null);
          }
        } else if (trafficHonkActive.has(id)) {
          sfxTrafficHonkStop(id);
        }
      }
    }
    if (lastUsedVehicle && !worldVehicles.get(lastUsedVehicle.netId)) lastUsedVehicle = null;
    const tracked = measureMovement ? player.vehicle ?? player : null;
    const oldX = tracked?.x;
    const oldZ = tracked?.z;
    if (msg.self) {
      const inGrace = performance.now() < pendingVehicleActionUntil;
      if (
        inGrace &&
        ((msg.self.mode === expectedVehicleMode && msg.self.vehicleId === player.vehicle?.netId) ||
          (expectedVehicleMode !== PLAYER_MODE.IN_VEHICLE &&
            msg.self.mode !== PLAYER_MODE.IN_VEHICLE))
      ) {
        pendingVehicleActionUntil = 0;
        expectedVehicleMode = null;
      }
      // The F-key approach advances in simulation time, which can lag wall
      // time on low FPS devices. Ignore foot snapshots until entry actually
      // sends its request, then let the normal acknowledgement window expire.
      const entryAnimating = player.isEnteringVehicle && expectedVehicleMode === PLAYER_MODE.IN_VEHICLE;
      const allowModeSync = !entryAnimating && performance.now() >= pendingVehicleActionUntil;

      if (msg.self.mode === PLAYER_MODE.IN_VEHICLE && msg.self.vehicleId) {
        if (allowModeSync) {
          const targetVeh = worldVehicles.get(msg.self.vehicleId);
          if (targetVeh && (!player.isInVehicle || player.vehicle !== targetVeh)) {
            if (player.isInVehicle) player.exitVehicle(world.colliders, worldVehicles.list);
            player.enterVehicle(targetVeh);
            lastUsedVehicle = targetVeh;
            updateControlsHud();
          }
        }
      } else if (msg.self.mode === PLAYER_MODE.ON_FOOT || msg.self.mode === PLAYER_MODE.SWIMMING) {
        if (allowModeSync && player.isInVehicle) {
          player.exitVehicle(world.colliders, worldVehicles.list);
          sfxHornStop();
          sfxEngineStop();
          updateControlsHud();
        }
        if (!player.isInVehicle) {
          player.reconcileOnFoot(msg.self, pendingInputs, world.colliders, worldVehicles.list);
        }
      }
    }
    // A pre-entry snapshot must not pull the predicted car back to its parked position.
    const drivenNetId = player.isInVehicle && msg.self?.vehicleId === player.vehicle.netId
      ? player.vehicle.netId : 0;
    worldVehicles.applySnapshot(msg.vehicles, drivenNetId, pendingInputs, world.colliders, regionMap, (v) => {
      damageVfx.triggerWaterSplash(v.x, v.z, Math.max(1.0, Math.min(1.6, Math.abs(v.speed || 0) / 10)));
      playVehicleSound("splash", Math.max(0.8, Math.min(1.4, Math.abs(v.speed || 0) / 12)));
    }, msg.tick, receivedAt);
    npcManager.syncDrivers(player.vehicle?.id);
    if (tracked && tracked === (player.vehicle ?? player)) {
      // Measure only the displacement applied by reconciliation, excluding
      // normal movement and deliberate changes of vehicle.
      const delta = Math.hypot(tracked.x - oldX, tracked.z - oldZ);
      if (delta > 0) correctionCount++;
      peakCorrection = Math.max(peakCorrection, delta);
    }
    remotePlayers.applySnapshot(msg.players);
    updatePeoplePanel();
  },
});

interactionsUI = createPlayerInteractionsUI({
  apiUrl: API_URL,
  getToken,
  sendAction: (payload) => net.sendPlayerAction(payload),
  friendsPanel,
  closeMenu: () => setSettingsOpen(false),
  onRaceChange(finish) {
    raceFinish = finish;
    raceMarker.update(finish
      ? { objective: { x: finish.x, z: finish.z, radius: 7, kind: "race" }, stepIndex: 1 }
      : null);
  },
});

const chat = createChat({ net });
// Safety net: never leave the player staring at the loading bar forever, but
// keep waiting while the websocket handshake itself is still in flight.
function armSpawnWatchdog() {
  spawnWatchdog = setTimeout(() => {
    if (net.state === NET_STATE.CONNECTING || net.state === NET_STATE.AWAITING_WELCOME) {
      armSpawnWatchdog();
      return;
    }
    markSpawnSettled("offline");
  }, 6000);
}
function updateStatsHud() {
  const vehCount = worldVehicles.metadata.size;
  statsOut.textContent = `${world.buildingCount} Bldgs • ${vehCount} Vehicles • ${npcManager.npcs.length + policeView.people.length} NPCs`;
}
updateStatsHud();

// Input state
const input = {
  up: false,
  down: false,
  left: false,
  right: false,
  brake: false,
  sprint: false,
  horn: false,
};
let touchStickSprinting = false;
let touchStick = null;
let touchHelicopterAscending = false;

function clearGameplayInput() {
  if (isTouchDevice) clearTouchMovement();
  for (const key of Object.keys(input)) input[key] = false;
}

function getServiceVehicle() {
  const car = player.isInVehicle ? player.vehicle : null;
  if (!car || !car.netId || !net.isOnline || interiorState || !settingsOverlay.hidden ||
      wakeIntro?.playing || missionState?.travisScene || car.engineLocked || car.damage?.exploded ||
      isWaterCapableVehicle(car.spec) || car.spec?.category === "aircraft") return null;
  return car;
}
function getFoamVehicle() {
  const car = getServiceVehicle();
  return car && isRoadMissionCar(car.carId) && Math.abs(car.speed) <= 2.5 && atFoam(car, washes) ? car : null;
}
function requestFoamRepair(car) {
  if (car.washLeft) return;
  const body = car.deformation?.getState();
  const damaged = car.damage.hp < car.damage.maxHp ||
    !!(body && (body.hoodStatus !== "intact" || body.looseDoors || body.detachedDoors));
  net.sendFoamRepair(car.netId, damaged);
}
function getGarageVehicle() {
  const car = getServiceVehicle();
  return isAtPayNSpray(car, garageLocation) ? car : null;
}
const paintGarage = garageLocation ? createPayNSpray({
  mountStage: mountResprayStage,
  getVehicle: getGarageVehicle,
  getMoney: () => profileMoney,
  sendQuote: () => net.sendResprayQuote(),
  sendConfirm: (quoteId, color) => net.sendResprayConfirm(quoteId, color),
  notify: showPickupToast,
  onOpened: () => {
    clearGameplayInput();
    pointerAim.fireHeld = false;
    sfxHornStop();
  },
  onClosed: () => canvas.focus({ preventScroll: true }),
  onReceipt: (receipt) => {
    if (Number.isFinite(receipt.money)) {
      profileMoney = receipt.money;
      updateProfilePanel();
    }
    if (receipt.sms) docksidePhone?.receiveText(receipt.sms);
    if (!receipt.story) showPickupToast("Paint job complete");
  },
}) : null;

let collectorGarageUI=null;
const garageUI = createGarageUI({
  getMoney: () => profileMoney,
  apiUrl: API_URL,
  getAuthToken: ()=>window.__AUTH__?.token || getToken(),
  localApi: urlParams.get("offline")==="1" ? (path,options)=>net.soloRoom.localGarageApi(path,options) : null,
  getRegionId: () => activeRegionId,
  onMoneyChanged: (money) => {
    if (!Number.isFinite(money)) return;
    profileMoney = money;
    updateProfilePanel();
  },
  onOpened: () => {
    clearGameplayInput();
    pointerAim.fireHeld = false;
    sfxHornStop();
  },
  onClosed: () => canvas.focus({ preventScroll: true }),
});

function nearestAuthoredVehicleSpot() {
  if (!net.isOnline || interiorState || !settingsOverlay.hidden || garageUI.isOpen() || paintGarage?.active || wakeIntro?.playing) {
    return null;
  }
  if (player.isInVehicle && Math.abs(player.vehicle?.speed || 0) > 2.5) return null;
  let best = null;
  for (const spot of urlParams.get("offline")==="1" ? [] : authoredCustoms) {
    const dist = Math.hypot(player.x-spot.x,player.z-spot.z);
    if (dist <= spot.radius && (!best || dist < best.dist)) best = {mode:"customs",spot,dist};
  }
  for (const d of authoredDealerships) {
    const dist = Math.hypot(player.x - d.x, player.z - d.z);
    if (dist <= d.radius && (!best || dist < best.dist)) {
      best = { mode: "dealership", spot: d, dist };
    }
  }
  for (const g of accessibleGarages) {
    const radius = g.propertyId && !player.isInVehicle ? Math.min(3.5, g.radius) : g.radius;
    const dist = Math.hypot(player.x - g.x, player.z - g.z);
    if (dist <= radius && (!best || dist < best.dist)) {
      best = { mode: "garage", spot: g, dist };
    }
  }
  return best;
}

function openAuthoredVehicleSpot() {
  const hit = nearestAuthoredVehicleSpot();
  if (!hit) return false;
  garageUI.open({
    mode: hit.mode, locationId: hit.spot.id,
    drivenVehicleId: player.isInVehicle ? (player.vehicle?.ownedVehicleId ?? null) : undefined,
  });
  return true;
}

const mobileOwnershipButton = isTouchDevice ? document.createElement("button") : null;
if (mobileOwnershipButton) {
  mobileOwnershipButton.type = "button";
  mobileOwnershipButton.className = "mobile-control-button";
  mobileOwnershipButton.id = "mobileOwnership";
  mobileOwnershipButton.hidden = true;
  mobileOwnershipButton.addEventListener("click", () => openAuthoredVehicleSpot());
  mobileActionButton.after(mobileOwnershipButton);
}

const mobilePaintButton = isTouchDevice && (paintGarage || washes.length) ? document.createElement("button") : null;
if (mobilePaintButton) {
  mobilePaintButton.type = "button";
  mobilePaintButton.className = "mobile-control-button";
  mobilePaintButton.textContent = t("PAINT");
  mobilePaintButton.setAttribute("aria-label", t("Open Pay ’n Spray"));
  mobilePaintButton.hidden = true;
  mobileActionButton.after(mobilePaintButton);
  mobilePaintButton.addEventListener("click", () => {
    const car = getFoamVehicle();
    if (car) requestFoamRepair(car);
    else if (getGarageVehicle()) paintGarage.open();
  });
}

function setSettingsOpen(open) {
  settingsOverlay.hidden = !open;
  sfxTone({ type: "triangle", f0: open ? 520 : 760, f1: open ? 780 : 520, dur: 0.07, vol: 0.03 });
  if (open) {
    updatePeoplePanel();
    const activeTab = settingsTabs.find((tab) => tab.getAttribute("aria-selected") === "true");
    if (activeTab?.getAttribute("aria-controls") === "profilePanel") {
      void refreshHeatBalance();
      void collectorGarageUI?.refresh();
    }
    if (isTouchDevice) clearTouchMovement();
    input.up = input.down = input.left = input.right = input.brake = input.sprint = false;
    activeTab?.focus();
  } else {
    canvas.focus({ preventScroll: true });
  }
}

document.getElementById("closeSettings").addEventListener("click", () => setSettingsOpen(false));
document.getElementById("dismissSettings").addEventListener("click", () => setSettingsOpen(false));
settingsOverlay.addEventListener("click", (event) => {
  if (event.target === settingsOverlay) setSettingsOpen(false);
});

function activateSettingsTab(tab, focus = false) {
  for (const item of settingsTabs) {
    const selected = item === tab;
    item.setAttribute("aria-selected", String(selected));
    item.tabIndex = selected ? 0 : -1;
  }
  for (const panel of settingsPanels) {
    panel.hidden = panel.id !== tab.getAttribute("aria-controls");
  }
  updatePeoplePanel();
  if (tab.getAttribute("aria-controls") === "friendsPanel") {
    friendsPanel.refresh();
  }
  if (tab.getAttribute("aria-controls") === "profilePanel") {
    void refreshLifetimeStats();
    void refreshHeatBalance();
    void collectorGarageUI?.refresh();
  }
  if (tab.getAttribute("aria-controls") === "leaderboardPanel") {
    loadLeaderboard(authUser?.username);
  }
  if (focus) tab.focus();
}

const missionsTab = document.getElementById("missionsTab");
missionsTab.textContent = viceKeyText("Missions");
document.getElementById("missionsHeading").textContent = missionsTab.textContent;

function openCurrentMission() {
  if (wakeIntro?.playing || npcUi.storyOpen || missionState?.travisScene || paintGarage?.active) return;
  setSettingsOpen(true);
  activateSettingsTab(missionsTab, true);
  settingsOverlay.querySelector(".settings-content").scrollTop = 0;
}

document.getElementById("missionShortcut").addEventListener("click", openCurrentMission);

for (const tab of settingsTabs) {
  tab.addEventListener("click", () => activateSettingsTab(tab));
  tab.addEventListener("keydown", (event) => {
    const currentIndex = settingsTabs.indexOf(tab);
    let nextIndex = currentIndex;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % settingsTabs.length;
    else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + settingsTabs.length) % settingsTabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = settingsTabs.length - 1;
    else return;
    event.preventDefault();
    sfxUiClick("tab");
    activateSettingsTab(settingsTabs[nextIndex], true);
  });
}

const IDLE_VEHICLE_INPUT = {
  up: false,
  down: false,
  left: false,
  right: false,
  brake: true,
};

const FOOT_CONTROLS_HINT =
  "WASD: Move • Space: Jump • LMB: Shoot • R: Reload • Tab / Q / 1-0: Weapons • F: Enter vehicle • E: Interact / Talk • P: Contacts • C: Chat • RMB Drag: Orbit";
const DRIVEBY_CONTROLS_HINT =
  "WASD / Arrows: Drive • LMB: Drive-By Shoot • R: Reload • Tab / Q / 1-0: Weapons • Space: Brake • F: Exit";
const TANK_CONTROLS_HINT =
  "WASD / Arrows: Drive • Mouse: Aim Turret • LMB: Fire Cannon • Space: Brake • F: Exit Tank";
const VEHICLE_CONTROLS_HINT =
  "WASD / Arrows: Drive • Space: Brake • H: Horn • F: Exit Car • M: Map View • C: Chat • RMB Drag: Orbit";
const SEAPLANE_CONTROLS_HINT =
  "W / Up: Accelerate & Take Off • S / Down: Slow & Land on Water • A / D: Steer • F: Exit • M: Map View";
const HELICOPTER_CONTROLS_HINT =
  "Shift: Ascend • Space: Descend / Land • W / S: Pitch • A / D: Yaw • F: Exit • M: Map View";

function updateControlsHud() {
  const inTank = player.isInVehicle && player.vehicle?.carId === "tank";
  const canShootInVeh = player.isDriveByVehicle || inTank;
  const isSeaplane = player.isInVehicle && player.vehicle?.carId === "seaplane";
  const isHelicopter = player.isInVehicle && player.vehicle?.carId === "helicopter";
  if (controlsHint) {
    controlsHint.textContent = t(interiorState
      ? (isBarInterior(interiorState.type)
        ? "WASD: Move • E: Talk / Shop / Leave • E / Q: Make it rain ($5) • RMB Drag: Orbit"
        : isHomeInterior(interiorState.type)
          ? "WASD: Explore • E: Leave at the door • RMB Drag: Orbit"
          : "WASD: Move • E: Talk / Shop / Leave • RMB Drag: Orbit")
      : !player.isInVehicle
      ? FOOT_CONTROLS_HINT
      : isHelicopter
        ? HELICOPTER_CONTROLS_HINT
        : isSeaplane
          ? SEAPLANE_CONTROLS_HINT
          : inTank
            ? TANK_CONTROLS_HINT
            : canShootInVeh
              ? DRIVEBY_CONTROLS_HINT
              : VEHICLE_CONTROLS_HINT);
  }
  if (isTouchDevice) {
    const inVehicle = player.isInVehicle;
    mobileActionButton.textContent = t(inVehicle ? "EXIT" : "ENTER");
    mobileActionButton.setAttribute("aria-label", t(inVehicle ? "Exit vehicle" : "Enter nearby vehicle"));
    mobileFireButton.hidden = !!interiorState || (inVehicle && !canShootInVeh);
    mobileAscendButton.hidden = !isHelicopter;
    if (!isHelicopter) touchHelicopterAscending = false;
    if (inVehicle) {
      touchStickSprinting = false;
      mobileStick.classList.remove("is-sprinting");
    }
    mobileBrakeButton.hidden = !!interiorState;
    const spaceLabel = t(!inVehicle ? "JUMP" : isHelicopter ? "DOWN" : "BRAKE");
    mobileBrakeButton.textContent = spaceLabel;
    mobileBrakeButton.setAttribute("aria-label", spaceLabel);
    mobileHornButton.hidden = !inVehicle;
  }
}

function getAllEnterableVehicles() {
  return worldVehicles.list.filter(
    (v) =>
      v &&
      !v.damage?.exploded &&
      !v.sinking &&
      !v.storyUnavailable &&
      v.netState !== VEHICLE_STATE.SINKING &&
      (!v.driverNetId || v.driverNetId === net.netId)
  );
}

function getAllSimulatedVehicles() {
  return worldVehicles.list;
}

// Car-info flash tracking: entering a (different) car restarts the clock.
let vehicleHudVehicle = null;
let vehicleHudEnteredAt = 0;
const VEHICLE_HUD_FLASH_MS = 10_000;

function updateVehicleHud(vehicle) {
  if (!vehicleHudEl) return;
  if (!vehicle || !vehicle.damage) {
    vehicleHudEl.hidden = true;
    vehicleHudVehicle = null;
    return;
  }
  if (vehicleHudVehicle !== vehicle) {
    vehicleHudVehicle = vehicle;
    vehicleHudEnteredAt = performance.now();
  }
  const d = vehicle.damage;
  // Toggle off = show briefly on enter, then hide. A burning car always
  // shows, whatever the toggle says — the player has to bail.
  const flashExpired = performance.now() - vehicleHudEnteredAt >= VEHICLE_HUD_FLASH_MS;
  vehicleHudEl.hidden = !hudSettings.vehicle && flashExpired && d.stage !== "burning";
  const pct = Math.max(0, Math.min(100, Math.round((d.hp / Math.max(1, d.maxHp)) * 100)));
  if (vehicleHudNameEl) {
    const price = getVehiclePriceLabel(vehicle);
    vehicleHudNameEl.textContent = price
      ? `${getVehicleDisplayName(vehicle)} · ${price}`
      : getVehicleDisplayName(vehicle);
  }
  if (vehicleHpFillEl) {
    vehicleHpFillEl.style.width = `${pct}%`;
    if (d.stage === "burning" || d.stage === "wrecked") {
      vehicleHpFillEl.style.background = "repeating-linear-gradient(-45deg, #e83a2a 0 9px, #ff7a1a 9px 18px)";
    } else if (d.stage === "heavy_smoke") {
      vehicleHpFillEl.style.background = "repeating-linear-gradient(-45deg, #ff7a1a 0 9px, #ffc61a 9px 18px)";
    } else if (d.stage === "smoke") {
      vehicleHpFillEl.style.background = "repeating-linear-gradient(-45deg, #ffc61a 0 9px, #ffe08a 9px 18px)";
    } else {
      vehicleHpFillEl.style.background = "repeating-linear-gradient(-45deg, #8ee63a 0 9px, #63c41f 9px 18px)";
    }
  }
  if (vehicleHudStageEl) {
    vehicleHudStageEl.className = "vehicle-hud-stage";
    if (d.stage === "burning") {
      vehicleHudStageEl.classList.add("danger");
      vehicleHudStageEl.textContent = t("ON FIRE! F TO BAIL");
    } else if (d.stage === "heavy_smoke") {
      vehicleHudStageEl.classList.add("danger");
      vehicleHudStageEl.textContent = t(`DMG ${pct}%`);
    } else if (d.stage === "smoke") {
      vehicleHudStageEl.classList.add("warn");
      vehicleHudStageEl.textContent = t(`DMG ${pct}%`);
    } else {
      vehicleHudStageEl.textContent = t(`DMG ${pct}%`);
    }
  }
}

let currentDistrictId;
let hasSampledDistrict = false;
let districtHudHideAt = 0;
const DISTRICT_HUD_DURATION_MS = 5_000;

function updateDistrictHud(x, z, now) {
  if (!districtHudEl) return;

  if (!interiorState) {
    const nextDistrictId = districtAt(regionMap.zones, x, z);
    if (!hasSampledDistrict) {
      currentDistrictId = nextDistrictId;
      hasSampledDistrict = true;
    } else if (nextDistrictId !== currentDistrictId) {
      currentDistrictId = nextDistrictId;
      const district = nextDistrictId ? ZONE_BY_ID[nextDistrictId] : null;
      if (district && districtHudNameEl) {
        districtHudNameEl.textContent = t(district.label);
        districtHudHideAt = now + DISTRICT_HUD_DURATION_MS;
      } else {
        districtHudHideAt = 0;
      }
    }
  }

  districtHudEl.hidden = Boolean(interiorState) || !districtHudHideAt || now >= districtHudHideAt;
}

function getVehicleCatalogSpec(vehicle) {
  const id = vehicle?.carId || vehicle?.modelId || vehicle?.spec?.id;
  return (id && VEHICLE_SPECS[id]) || null;
}

function getVehicleDisplayName(vehicle) {
  if (!vehicle) return "vehicle";
  // Catalog first: parked-car map data can carry a stale name snapshot.
  return getVehicleCatalogSpec(vehicle)?.name || vehicle.name || "vehicle";
}

// Prompt-length name: brand only ("Fjord Exploder" -> "Fjord"). Screen
// space is precious, especially on mobile — full name + price show in
// the car-info HUD once you're in.
function getVehicleShortName(vehicle) {
  return getVehicleDisplayName(vehicle).split(" ")[0];
}

function getVehiclePriceLabel(vehicle) {
  return formatVehiclePrice(getVehicleCatalogSpec(vehicle)?.price);
}

function toggleVehicleInteraction() {
  if (player.isInVehicle && player.vehicle?.washLeft) return;
  if (captureUntil) return;
  if (player.isInVehicle) {
    const wasEntering = player.isEnteringVehicle;
    lastUsedVehicle = player.vehicle;
    player.exitVehicle(world.colliders, worldVehicles.list);
    pendingVehicleActionUntil = performance.now() + 350;
    expectedVehicleMode = player.isSwimming ? PLAYER_MODE.SWIMMING : PLAYER_MODE.ON_FOOT;
    net.sendVehicleExit();
    sfxHornStop();
    sfxEngineStop();
    if (!wasEntering) sfxDoor(false);
  } else {
    const nearby = player.findNearbyVehicle(getAllEnterableVehicles());
    if (!nearby) return;
    const wasTraffic = nearby.netState === VEHICLE_STATE.TRAFFIC;
    const isWatercraft = isWaterCapableVehicle(nearby.spec);
    const isOpenTwoWheel =
      nearby.carId === "bicycle" ||
      nearby.carId === "bmxBike" ||
      nearby.carId === "scooter" ||
      nearby.carId === "harleyCruiser" ||
      nearby.carId === "dirtBike" ||
      nearby.carId === "sportBike" ||
      nearby.carId === "quadBike";
    lastUsedVehicle = nearby;
    pendingVehicleActionUntil = performance.now() + 1500;
    expectedVehicleMode = PLAYER_MODE.IN_VEHICLE;
    net.sendVehicleEnter(nearby.netId);
    player.enterVehicle(nearby, {
      animate: true,
      onComplete: () => {
        if (!player.isInVehicle || player.vehicle !== nearby) return;
        if (!isWatercraft && !isOpenTwoWheel) sfxDoor(true);
        if (wasTraffic && nearby.spec?.category !== "watercraft") sfxAlarmChirp();
        if (!nearby.engineLocked) sfxEngineStart(getEngineProfile(nearby).kind);
        updateControlsHud();
        updateWeaponHud();
      },
    });
  }
  updateControlsHud();
}

updateControlsHud();

// Weapons, loadout, radial wheel & shooting FX
const loadout = createLoadout({ owned:STARTER_WEAPONS });
player.setEquippedWeapon(loadout.selected);
const shootingFx = new ShootingFxManager(renderer.scene);
const _muzzleVec = new THREE.Vector3();

let reloadState = null; // { weaponId, elapsed, duration }
const pointerAim = {
  clientX: window.innerWidth * 0.5,
  clientY: window.innerHeight * 0.5,
  hasPointer: false,
  fireHeld: false,
};

let audioCtx = null;
// =====================================================================
// SFX — procedural WebAudio for vehicles, actions, and UI.
// Engine / wind / road / tire loops follow the driven vehicle; the rest
// are one-shots (doors, horn, crashes, footsteps, UI, hits...).
// Everything routes through one master gain controlled by the
// "SFX volume" slider injected into the settings modal below.
// =====================================================================
const MUSIC_TRACKS = {
  saltyParrot: {
    id: "salty-parrot-neon-tropicana",
    title: "Neon Tropicana",
    src: new URL("../assets/music/interior/saltyparrot/NeonTropicana.m4a", import.meta.url).href,
  },
  rustyAnchor: {
    id: "rusty-anchor",
    title: "Rusty Anchor",
    src: new URL("../assets/music/interior/rusty-anchor/Rusty Anchor.m4a", import.meta.url).href,
  },
  morning: [{
    id: "morning",
    title: "Miami Sunrise Loop",
    src: new URL("../assets/music/morning/Miami Sunrise Loop.mp3", import.meta.url).href,
  }],
  day: [
    {
      id: "day",
      title: "Palm & Pastel",
      src: new URL("../assets/music/day/Palm & Pastel.mp3", import.meta.url).href,
    },
    {
      id: "day-neon-coastline-cruise",
      title: "Neon Coastline Cruise",
      src: new URL("../assets/music/day/day-Neon Coastline Cruise.m4a", import.meta.url).href,
    },
  ],
  night: [
    {
      id: "night",
      title: "Midnight Coastal Drive",
      src: new URL("../assets/music/night/Midnight Coastal Drive.mp3", import.meta.url).href,
    },
    {
      id: "night-foggy-boulevard",
      title: "Foggy Boulevard",
      src: new URL("../assets/music/night/night-Foggy Boulevard.m4a", import.meta.url).href,
    },
    {
      id: "night-midnight-highway",
      title: "Midnight Highway",
      src: new URL("../assets/music/night/Midnight Highway.m4a", import.meta.url).href,
    },
    {
      id: "night-blade-driver",
      title: "Blade Driver",
      src: new URL("../assets/music/night/night-blade-driver.m4a", import.meta.url).href,
    },
  ],
};
const musicTrackIndexes = { morning: 0, day: 0, night: 0 };
const visitedMusicPeriods = new Set();
let lastMusicPeriod = null;
const musicPlayers = [new Audio(), new Audio()];
for (const player of musicPlayers) {
  player.loop = true;
  player.preload = "none";
  player.volume = 0;
}
const MUSIC_CROSSFADE_MS = 3000;
let musicVolume = 0.35;
let musicEnabled = true;
let musicUnlocked = false;
let activeMusicPlayer = null;
let selectedMusicTrack = null;
let musicFade = null;
try {
  const saved = parseFloat(localStorage.getItem("turboHeatMusicVolume"));
  if (Number.isFinite(saved)) musicVolume = Math.min(1, Math.max(0, saved));
} catch { /* keep default */ }

// All sound (music players + WebAudio SFX) pauses while the tab is hidden
// or the window is unfocused, and resumes on return -- unless the user
// turned music off. Suspending the WebAudio context freezes the SFX
// loops and one-shots in place instead of letting them keep playing.
let tabHidden = document.hidden;
let windowBlurred = !document.hasFocus();
function isTabInactive() {
  return tabHidden || windowBlurred;
}

function pauseAudioForInactiveTab() {
  if (audioCtx && audioCtx.state === "running") {
    audioCtx.suspend()?.catch?.(() => {});
  }
  // A held horn must not blip back to life on resume: disconnect it now,
  // since stop times scheduled on a suspended context all fire at once.
  if (sfxState.horn) {
    const { oscs, gain } = sfxState.horn;
    sfxState.horn = null;
    try { gain.disconnect(); } catch { /* ignore */ }
    for (const osc of oscs) {
      try { osc.disconnect(); osc.stop(); } catch { /* ignore */ }
    }
  }
  // Cancel any crossfade; resume restarts the active track at full volume.
  if (musicFade) {
    musicFade.from.pause();
    musicFade.from.volume = 0;
    musicFade = null;
  }
  for (const player of musicPlayers) player.pause();
}

function resumeAudioForActiveTab() {
  if (isTabInactive()) return;
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume()?.catch?.(() => {});
  }
  if (musicEnabled && musicUnlocked) {
    updateMusicTrack(dayNight.worldTime);
    if (selectedMusicTrack) startMusicTrack(selectedMusicTrack);
  }
}

function syncAudioWithTabState() {
  if (isTabInactive()) pauseAudioForInactiveTab();
  else resumeAudioForActiveTab();
}

const musicTrackLabel = document.getElementById("musicTrack");
const musicToggle = document.getElementById("musicToggle");
function musicTrackForTime(time) {
  const minutes = Math.floor((((time % 1) + 1) % 1) * 24 * 60);
  const period = minutes >= 4 * 60 + 3 && minutes < 12 * 60
    ? "morning"
    : minutes >= 12 * 60 && minutes < 20 * 60 + 47
      ? "day"
      : "night";
  if (period !== lastMusicPeriod) {
    if (visitedMusicPeriods.has(period)) {
      musicTrackIndexes[period] = (musicTrackIndexes[period] + 1) % MUSIC_TRACKS[period].length;
    }
    visitedMusicPeriods.add(period);
    lastMusicPeriod = period;
  }
  return MUSIC_TRACKS[period][musicTrackIndexes[period]];
}

function playMusic(player) {
  if (isTabInactive()) return;
  const playPromise = player.play();
  if (playPromise?.catch) {
    playPromise.catch((error) => {
      if (error.name !== "AbortError") console.warn("Could not play background music.", error);
    });
  }
}

function startMusicTrack(track) {
  if (!musicEnabled || !musicUnlocked || isTabInactive()) return;
  if (activeMusicPlayer?.dataset.track === track.id) {
    if (activeMusicPlayer.paused) {
      activeMusicPlayer.volume = musicVolume;
      playMusic(activeMusicPlayer);
    }
    return;
  }

  if (musicFade) {
    musicFade.from.pause();
    musicFade.from.volume = 0;
    musicFade = null;
  }

  const outgoing = activeMusicPlayer;
  const incoming = outgoing === musicPlayers[0] ? musicPlayers[1] : musicPlayers[0];
  incoming.pause();
  incoming.src = track.src;
  incoming.dataset.track = track.id;
  // Rusty Anchor music is exclusive to the room: no overlap on entry or exit.
  const rustyAnchorId = MUSIC_TRACKS.rustyAnchor.id;
  const shouldCrossfade = Boolean(outgoing && !outgoing.paused
    && outgoing.dataset.track !== rustyAnchorId && track.id !== rustyAnchorId);
  if (!shouldCrossfade && outgoing) {
    outgoing.pause();
    outgoing.volume = 0;
  }
  incoming.volume = shouldCrossfade ? 0 : musicVolume;
  activeMusicPlayer = incoming;
  playMusic(incoming);

  if (shouldCrossfade) {
    musicFade = { from: outgoing, to: incoming, startedAt: performance.now() };

  }
}

function updateMusicFade(now = performance.now()) {
  if (!musicFade || isTabInactive()) return;
  const progress = Math.min(1, (now - musicFade.startedAt) / MUSIC_CROSSFADE_MS);
  musicFade.from.volume = musicVolume * (1 - progress);
  musicFade.to.volume = musicVolume * progress;
  if (progress === 1) {
    musicFade.from.pause();
    musicFade.from.currentTime = 0;
    musicFade.from.volume = 0;
    musicFade = null;
  }
}

function updateMusicTrack(time) {
  const interiorType = interiorState?.type;
  const track = interiorType === "neonBar" ? MUSIC_TRACKS.rustyAnchor
    : interiorType === "tikiBar" ? MUSIC_TRACKS.saltyParrot
    : musicTrackForTime(time);
  if (musicTrackLabel) musicTrackLabel.textContent = track.title;
  const changed = selectedMusicTrack?.id !== track.id;
  selectedMusicTrack = track;
  if (changed && musicUnlocked && musicEnabled) startMusicTrack(track);
  return changed;
}

function setMusicEnabled(enabled) {
  musicEnabled = enabled;
  musicToggle.textContent = t(`Music: ${musicEnabled ? "On" : "Off"}`);
  musicToggle.setAttribute("aria-pressed", String(musicEnabled));
  musicToggle.setAttribute("aria-label", `${musicEnabled ? "Pause" : "Play"} music`);
  if (musicEnabled && musicUnlocked) {
    updateMusicTrack(dayNight.worldTime);
    startMusicTrack(selectedMusicTrack);
  } else {
    musicFade = null;
    for (const player of musicPlayers) {
      player.pause();
      player.volume = 0;
    }
  }
}

function unlockMusic() {
  if (musicUnlocked) return;
  musicUnlocked = true;
  updateMusicTrack(dayNight.worldTime);
  startMusicTrack(selectedMusicTrack);
}

let sfxVolume = 0.8;
try {
  const saved = parseFloat(localStorage.getItem("turboHeatSfxVolume"));
  if (Number.isFinite(saved)) sfxVolume = Math.min(1, Math.max(0, saved));
} catch { /* keep default */ }

let sfxMaster = null;
let sfxNoiseBuffer = null;
let sfxLoops = null; // continuous nodes, built once on first unlock
const sfxState = {
  rpm: 0.18,
  gear: 1,
  prevSpeed: 0,
  prevHeading: 0,
  crashCooldown: 0,
  scrapeCooldown: 0,
  stepTimer: 0,
  stepSide: 1,
  wasJumping: false,
  fallSpeed: 0,
  reverseBeepTimer: 0,
  brakeWasHeld: false,
  horn: null,
  sirenPhase: 0,
  engineKind: "car", // profile kind of the currently driven vehicle (for start/stop sounds)
};

function ensureAudio() {
  if (isTabInactive()) return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!audioCtx) {
    audioCtx = new AudioCtx();
    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.ratio.value = 6;
    compressor.connect(audioCtx.destination);
    sfxMaster = audioCtx.createGain();
    sfxMaster.gain.value = sfxVolume;
    sfxMaster.connect(compressor);

    const len = audioCtx.sampleRate * 2;
    sfxNoiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = sfxNoiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    buildSfxLoops();
  }
  if (audioCtx.state === "suspended") audioCtx.resume()?.catch?.(() => {});
  return audioCtx;
}

// ---- per-vehicle engine profiles ----
// One shared procedural voice (saw + square + sub through a lowpass) retuned
// per vehicle kind, plus type-specific noise loops for water / rotor / prop /
// handbrake skid. Levels are capped at or below the car voice (max ~0.13)
// so bikes, boats and aircraft never overpower the mix.
//   gain*      -> engine gain at idle / full throttle / top speed
//   lopeDepth  -> amplitude "putt-putt" modulation (V-twin lope, 2-stroke putter)
//   waterGain  -> spray / hull noise coefficient (boats, seaplane floats)
//   handbrakeGain -> locked-wheel skid loop level while the brake is held
const ENGINE_PROFILE_CAR = {
  kind: "car", gearbox: true,
  idleFreq: 47, topFreq: 219, squareMult: 2.01, squareGain: 0.35, subMult: 0.5, subGain: 0.8, sawGain: 1,
  filterBase: 320, filterRange: 980, filterThrottle: 420, filterQ: 2.2,
  gainBase: 0.042, gainThrottle: 0.052, gainSpeed: 0.034, rpmAttack: 5.5, rpmDecay: 3.2, wobble: 1,
  windGain: 0.13, roadGain: 0.05, roadFilterFreq: 190, waterGain: 0,
  screechScale: 1, reverseBeep: true, landWheeled: true, handbrakeGain: 0.085, brakeSqueal: true,
};
const ENGINE_PROFILE_NO_ENGINE = {
  kind: "none", noEngine: true, gearbox: false,
  idleFreq: 47, topFreq: 120, squareMult: 2, squareGain: 0, subMult: 0.5, subGain: 0, sawGain: 0,
  filterBase: 320, filterRange: 0, filterThrottle: 0, filterQ: 1,
  gainBase: 0, gainThrottle: 0, gainSpeed: 0, wobble: 0,
  windGain: 0, roadGain: 0, roadFilterFreq: 500, waterGain: 0,
  screechScale: 0, reverseBeep: false, landWheeled: false, handbrakeGain: 0, brakeSqueal: false,
};
const ENGINE_PROFILES = {
  // Bikes (motorised). Bicycle/BMX below stay silent: no engine at all.
  harleyCruiser: { // big V-twin: low, lopey potato-potato rumble
    kind: "harleyCruiser",
    idleFreq: 34, topFreq: 102, squareMult: 2, squareGain: 0.5, subMult: 0.5, subGain: 1.05, sawGain: 1,
    filterBase: 210, filterRange: 430, filterThrottle: 160, filterQ: 3.2,
    gainBase: 0.05, gainThrottle: 0.045, gainSpeed: 0.02, rpmAttack: 4.5, wobble: 2.6,
    lopeDepth: 0.42, lopeRateBase: 7, lopeRateRange: 9,
    windGain: 0.05, roadGain: 0.02, roadFilterFreq: 620, screechScale: 0.3,
    landWheeled: true, handbrakeGain: 0.05,
  },
  sportBike: { // inline-4: thin high-revving screamer
    kind: "sportBike",
    idleFreq: 92, topFreq: 335, squareMult: 2, squareGain: 0.24, subMult: 0.5, subGain: 0.32, sawGain: 1.08,
    filterBase: 680, filterRange: 1850, filterThrottle: 650, filterQ: 1.5,
    gainBase: 0.025, gainThrottle: 0.05, gainSpeed: 0.03, rpmAttack: 8, wobble: 0.5,
    windGain: 0.1, roadGain: 0.018, roadFilterFreq: 700, screechScale: 0.35,
    landWheeled: true, handbrakeGain: 0.05,
  },
  dirtBike: { // single-cylinder 2-stroke: braaap with a resonant pipe bark
    kind: "dirtBike",
    idleFreq: 56, topFreq: 205, squareMult: 3.01, squareGain: 0.42, subMult: 0.5, subGain: 0.5, sawGain: 1,
    filterBase: 480, filterRange: 1350, filterThrottle: 480, filterQ: 4.2,
    gainBase: 0.032, gainThrottle: 0.04, gainSpeed: 0.02, rpmAttack: 7, wobble: 1.2,
    lopeDepth: 0.2, lopeRateBase: 11, lopeRateRange: 20,
    windGain: 0.06, roadGain: 0.03, roadFilterFreq: 560, screechScale: 0.25,
    landWheeled: true, handbrakeGain: 0.045,
  },
  scooter: { // small CVT single: buzzy lawnmower putter, no gear steps
    kind: "scooter",
    idleFreq: 66, topFreq: 172, squareMult: 2, squareGain: 0.5, subMult: 0.5, subGain: 0.55, sawGain: 1,
    filterBase: 400, filterRange: 680, filterThrottle: 240, filterQ: 2.8,
    gainBase: 0.025, gainThrottle: 0.035, gainSpeed: 0.014, rpmAttack: 6, wobble: 1,
    lopeDepth: 0.28, lopeRateBase: 13, lopeRateRange: 15,
    windGain: 0.045, roadGain: 0.016, roadFilterFreq: 680, screechScale: 0.2,
    landWheeled: true, handbrakeGain: 0.04,
  },
  quadBike: { // ATV single: lazy thump (bike-adjacent, listed with the bikes)
    kind: "quadBike",
    idleFreq: 47, topFreq: 148, squareMult: 2, squareGain: 0.4, subMult: 0.5, subGain: 0.95, sawGain: 1,
    filterBase: 300, filterRange: 620, filterThrottle: 280, filterQ: 2.5,
    gainBase: 0.04, gainThrottle: 0.04, gainSpeed: 0.02, rpmAttack: 5, wobble: 1.4,
    lopeDepth: 0.22, lopeRateBase: 8, lopeRateRange: 9,
    windGain: 0.06, roadGain: 0.028, roadFilterFreq: 540, screechScale: 0.6,
    landWheeled: true, handbrakeGain: 0.055,
  },
  goKart: { // tiny kart motor: buzzy and quick (bonus, same treatment)
    kind: "goKart",
    idleFreq: 84, topFreq: 258, squareMult: 2, squareGain: 0.3, subMult: 0.5, subGain: 0.35, sawGain: 1.05,
    filterBase: 620, filterRange: 1450, filterThrottle: 500, filterQ: 2,
    gainBase: 0.02, gainThrottle: 0.035, gainSpeed: 0.025, rpmAttack: 8, wobble: 0.6,
    windGain: 0.05, roadGain: 0.03, roadFilterFreq: 420, screechScale: 0.7,
    landWheeled: true, handbrakeGain: 0.06,
  },
  bicycle: { // pedal bike: NO engine — faint tyre whir + wind only
    ...ENGINE_PROFILE_NO_ENGINE, kind: "none",
    windGain: 0.035, roadGain: 0.014, roadFilterFreq: 720,
    landWheeled: true, handbrakeGain: 0.028, brakeSqueal: true,
  },
  bmxBike: { // BMX: NO engine — faint tyre whir + wind only
    ...ENGINE_PROFILE_NO_ENGINE, kind: "none",
    windGain: 0.035, roadGain: 0.014, roadFilterFreq: 720,
    landWheeled: true, handbrakeGain: 0.028, brakeSqueal: true,
  },

  // Boats / watercraft.
  jetSki: { // 2-stroke jet-drive: piercing whine + spray hiss, no gears/road
    kind: "jetSki",
    idleFreq: 78, topFreq: 295, squareMult: 2, squareGain: 0.3, subMult: 0.5, subGain: 0.38, sawGain: 1.12,
    filterBase: 760, filterRange: 2100, filterThrottle: 750, filterQ: 1.7,
    gainBase: 0.025, gainThrottle: 0.045, gainSpeed: 0.03, rpmAttack: 7, wobble: 0.7,
    lopeDepth: 0.1, lopeRateBase: 17, lopeRateRange: 18,
    windGain: 0.05, waterGain: 0.1, waterFilterFreq: 950,
  },
  speedboat: { // outboard V6: deep marine rumble + hull/wake wash
    kind: "speedboat",
    idleFreq: 41, topFreq: 162, squareMult: 2, squareGain: 0.38, subMult: 0.5, subGain: 0.95, sawGain: 1,
    filterBase: 250, filterRange: 600, filterThrottle: 280, filterQ: 2.4,
    gainBase: 0.04, gainThrottle: 0.04, gainSpeed: 0.025, rpmAttack: 4, wobble: 1.6,
    lopeDepth: 0.06, lopeRateBase: 7, lopeRateRange: 7,
    windGain: 0.04, waterGain: 0.065, waterFilterFreq: 540,
  },
  sailboat: { // pure sail (no motor in the model): wind + water lap only
    ...ENGINE_PROFILE_NO_ENGINE, kind: "sailboat",
    windGain: 0.07, waterGain: 0.032, waterFilterFreq: 420,
  },

  // Aircraft.
  seaplane: { // piston floatplane: governed prop putter + slipstream rush
    kind: "seaplane",
    idleFreq: 63, topFreq: 136, squareMult: 2, squareGain: 0.38, subMult: 0.5, subGain: 0.65, sawGain: 1,
    filterBase: 460, filterRange: 850, filterThrottle: 320, filterQ: 2,
    gainBase: 0.035, gainThrottle: 0.04, gainSpeed: 0.018, rpmAttack: 2.8, rpmDecay: 2, wobble: 0.8,
    windGain: 0.16, windFilterBase: 600, windFilterRange: 1600,
    roadGain: 0.015, roadFilterFreq: 300, waterGain: 0.035, waterFilterFreq: 700,
  },
  helicopter: { // turbine whine (quiet) under a loud chopped rotor — see rotor loop
    kind: "helicopter",
    idleFreq: 175, topFreq: 410, squareMult: 2, squareGain: 0.12, subMult: 0.5, subGain: 0.14, sawGain: 0.55,
    filterBase: 880, filterRange: 1700, filterThrottle: 380, filterQ: 1.3,
    gainBase: 0.014, gainThrottle: 0.014, gainSpeed: 0.008, rpmAttack: 3.5, wobble: 0,
    windGain: 0.055,
  },
};

function getEngineProfile(vehicle) {
  const model = vehicle?.carId || vehicle?.spec?.id || "";
  const id = model === "wakeComplaint" ? "jetSki" : model;
  if (ENGINE_PROFILES[id]) return ENGINE_PROFILES[id];
  const category = vehicle?.spec?.category || vehicle?.category;
  if (category === "bicycle") return ENGINE_PROFILES.bicycle;
  if (category === "watercraft") return ENGINE_PROFILES.speedboat;
  if (category === "aircraft") return ENGINE_PROFILES.seaplane;
  if (category === "motorcycle") return ENGINE_PROFILES.sportBike;
  return ENGINE_PROFILE_CAR;
}

function makeLoopNoise(filterType, freq, q = 0.7) {
  const src = audioCtx.createBufferSource();
  src.buffer = sfxNoiseBuffer;
  src.loop = true;
  const filter = audioCtx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const gain = audioCtx.createGain();
  gain.gain.value = 0;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(sfxMaster);
  src.start();
  return { src, filter, gain };
}

function buildSfxLoops() {
  // Engine: saw fundamental + square harmonic + sine sub through a lowpass.
  // Per-vehicle profiles (ENGINE_PROFILES) retune pitches, oscillator mix,
  // filter and gains; the lope LFO adds amplitude putter on top of the
  // engine gain (depth is kept proportional to level, so gain stays >= 0).
  const engineFilter = audioCtx.createBiquadFilter();
  engineFilter.type = "lowpass";
  engineFilter.frequency.value = 420;
  engineFilter.Q.value = 2.2;
  const engineGain = audioCtx.createGain();
  engineGain.gain.value = 0;
  engineFilter.connect(engineGain);
  engineGain.connect(sfxMaster);

  const oscSaw = audioCtx.createOscillator();
  oscSaw.type = "sawtooth";
  oscSaw.frequency.value = 62;
  const sawGain = audioCtx.createGain();
  sawGain.gain.value = 1;
  const oscSquare = audioCtx.createOscillator();
  oscSquare.type = "square";
  oscSquare.frequency.value = 124;
  const squareGain = audioCtx.createGain();
  squareGain.gain.value = 0.35;
  const oscSub = audioCtx.createOscillator();
  oscSub.type = "sine";
  oscSub.frequency.value = 31;
  const subGain = audioCtx.createGain();
  subGain.gain.value = 0.8;
  oscSaw.connect(sawGain);
  sawGain.connect(engineFilter);
  oscSquare.connect(squareGain);
  squareGain.connect(engineFilter);
  oscSub.connect(subGain);
  subGain.connect(engineFilter);
  oscSaw.start();
  oscSquare.start();
  oscSub.start();

  // Lope / putter AM (Harley V-twin idle, 2-stroke putter). Depth 0 = off.
  const lopeOsc = audioCtx.createOscillator();
  lopeOsc.type = "sine";
  lopeOsc.frequency.value = 8;
  const lopeGain = audioCtx.createGain();
  lopeGain.gain.value = 0;
  lopeOsc.connect(lopeGain);
  lopeGain.connect(engineGain.gain);
  lopeOsc.start();

  // Police siren (distance-gated in updateSfx, kept very quiet).
  const sirenOsc = audioCtx.createOscillator();
  sirenOsc.type = "triangle";
  sirenOsc.frequency.value = 760;
  const sirenGain = audioCtx.createGain();
  sirenGain.gain.value = 0;
  sirenOsc.connect(sirenGain);
  sirenGain.connect(sfxMaster);
  sirenOsc.start();

  // Noise loop whose gain is chopped by an LFO (helicopter rotor wop,
  // seaplane prop buzz). updateSfx sets the mean level + LFO depth/rate.
  function makeModLoop(filterType, freq, q, lfoFreq) {
    const loop = makeLoopNoise(filterType, freq, q);
    const lfo = audioCtx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = lfoFreq;
    const lfoGain = audioCtx.createGain();
    lfoGain.gain.value = 0;
    lfo.connect(lfoGain);
    lfoGain.connect(loop.gain.gain);
    lfo.start();
    return { ...loop, lfo, lfoGain };
  }

  sfxLoops = {
    engine: { oscSaw, oscSquare, oscSub, sawGain, squareGain, subGain, filter: engineFilter, gain: engineGain, lopeOsc, lopeGain },
    wind: makeLoopNoise("bandpass", 700, 0.5),
    road: makeLoopNoise("lowpass", 190, 0.6),
    screech: makeLoopNoise("bandpass", 950, 9),
    water: makeLoopNoise("bandpass", 650, 0.6),
    rotor: makeModLoop("bandpass", 420, 0.7, 11),
    prop: makeModLoop("bandpass", 950, 0.9, 24),
    handbrake: makeLoopNoise("bandpass", 1150, 6),
    siren: { osc: sirenOsc, gain: sirenGain },
  };
}

function sfxTone({ type = "sine", f0 = 440, f1 = null, dur = 0.12, vol = 0.08, delay = 0, filterFreq = null }) {
  if (!ensureAudio() || sfxVolume <= 0) return;
  const now = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, f0), now);
  if (f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), now + Math.min(0.015, dur * 0.3));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  if (filterFreq) {
    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = filterFreq;
    osc.connect(filter);
    filter.connect(gain);
  } else {
    osc.connect(gain);
  }
  gain.connect(sfxMaster);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function sfxNoise({ dur = 0.15, vol = 0.1, delay = 0, filterType = "lowpass", freq = 800, q = 0.8, freqEnd = null }) {
  if (!ensureAudio() || sfxVolume <= 0) return;
  const now = audioCtx.currentTime + delay;
  const src = audioCtx.createBufferSource();
  src.buffer = sfxNoiseBuffer;
  src.loop = true;
  src.playbackRate.value = 0.85 + Math.random() * 0.3;
  const filter = audioCtx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freq, now);
  if (freqEnd) filter.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + dur);
  filter.Q.value = q;
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), now + Math.min(0.012, dur * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(sfxMaster);
  src.start(now);
  src.stop(now + dur + 0.02);
}

// ---- one-shot recipes ----
function sfxDoor(opening) {
  sfxNoise({ dur: 0.1, vol: 0.07, freq: opening ? 900 : 520, freqEnd: 240 });
  sfxTone({ type: "sine", f0: opening ? 120 : 95, f1: 52, dur: 0.16, vol: 0.1, delay: opening ? 0 : 0.05 });
}
function sfxEngineStart(kind = sfxState.engineKind || "car") {
  // Pedal bikes and the sailboat have no engine to start.
  if (kind === "none" || kind === "sailboat") return;
  if (kind === "harleyCruiser") { // starter chug-chug, then a lopey blip
    for (let i = 0; i < 4; i++) {
      sfxTone({ type: "sawtooth", f0: 52, f1: 40, dur: 0.09, vol: 0.05, delay: i * 0.17, filterFreq: 380 });
    }
    sfxTone({ type: "sawtooth", f0: 68, f1: 165, dur: 0.3, vol: 0.06, delay: 0.75, filterFreq: 700 });
    sfxTone({ type: "sawtooth", f0: 92, f1: 68, dur: 0.25, vol: 0.04, delay: 1.05, filterFreq: 560 });
    return;
  }
  if (kind === "sportBike") { // starter whir, snappy rev catch
    sfxTone({ type: "square", f0: 320, f1: 540, dur: 0.18, vol: 0.028, filterFreq: 2400 });
    sfxTone({ type: "sawtooth", f0: 140, f1: 420, dur: 0.28, vol: 0.055, delay: 0.22, filterFreq: 2200 });
    sfxTone({ type: "sawtooth", f0: 420, f1: 205, dur: 0.25, vol: 0.05, delay: 0.5, filterFreq: 2400 });
    return;
  }
  if (kind === "dirtBike") { // kick coughs, then a braaap
    sfxTone({ type: "sawtooth", f0: 95, f1: 160, dur: 0.13, vol: 0.055, delay: 0, filterFreq: 1100 });
    sfxTone({ type: "sawtooth", f0: 95, f1: 170, dur: 0.13, vol: 0.055, delay: 0.18, filterFreq: 1100 });
    sfxTone({ type: "sawtooth", f0: 160, f1: 330, dur: 0.35, vol: 0.06, delay: 0.38, filterFreq: 1500 });
    return;
  }
  if (kind === "scooter") { // little putter-putter, settles to idle buzz
    for (let i = 0; i < 3; i++) {
      sfxTone({ type: "sawtooth", f0: 85, f1: 105, dur: 0.08, vol: 0.045, delay: i * 0.12, filterFreq: 800 });
    }
    sfxTone({ type: "sawtooth", f0: 105, f1: 175, dur: 0.3, vol: 0.05, delay: 0.4, filterFreq: 900 });
    return;
  }
  if (kind === "quadBike") {
    sfxTone({ type: "sawtooth", f0: 60, f1: 48, dur: 0.12, vol: 0.05, delay: 0, filterFreq: 450 });
    sfxTone({ type: "sawtooth", f0: 60, f1: 52, dur: 0.12, vol: 0.05, delay: 0.16, filterFreq: 450 });
    sfxTone({ type: "sawtooth", f0: 75, f1: 170, dur: 0.32, vol: 0.055, delay: 0.36, filterFreq: 700 });
    return;
  }
  if (kind === "goKart") { // pull-start buzz
    sfxTone({ type: "sawtooth", f0: 120, f1: 300, dur: 0.3, vol: 0.05, delay: 0.1, filterFreq: 1600 });
    sfxTone({ type: "square", f0: 300, f1: 410, dur: 0.18, vol: 0.03, delay: 0.42, filterFreq: 2200 });
    return;
  }
  if (kind === "jetSki") { // electric starter screams, 2-stroke catches and rings
    sfxTone({ type: "square", f0: 260, f1: 480, dur: 0.25, vol: 0.035, filterFreq: 2600 });
    sfxTone({ type: "sawtooth", f0: 150, f1: 340, dur: 0.3, vol: 0.055, delay: 0.3, filterFreq: 2200 });
    sfxTone({ type: "sawtooth", f0: 210, f1: 135, dur: 0.3, vol: 0.04, delay: 0.62, filterFreq: 1800 });
    return;
  }
  if (kind === "speedboat") { // crank-crank, low outboard rumble settles
    sfxTone({ type: "sawtooth", f0: 70, f1: 58, dur: 0.16, vol: 0.05, delay: 0, filterFreq: 500 });
    sfxTone({ type: "sawtooth", f0: 70, f1: 60, dur: 0.16, vol: 0.05, delay: 0.2, filterFreq: 500 });
    sfxTone({ type: "sawtooth", f0: 58, f1: 120, dur: 0.45, vol: 0.055, delay: 0.45, filterFreq: 450 });
    sfxTone({ type: "sawtooth", f0: 95, f1: 78, dur: 0.3, vol: 0.04, delay: 0.92, filterFreq: 420 });
    return;
  }
  if (kind === "seaplane") { // prop coughs a few times, catches, steadies
    for (let i = 0; i < 3; i++) {
      sfxTone({ type: "sawtooth", f0: 72, f1: 55, dur: 0.12, vol: 0.055, delay: i * 0.22, filterFreq: 700 });
      sfxNoise({ dur: 0.08, vol: 0.028, delay: i * 0.22, freq: 900, filterType: "bandpass", q: 2 });
    }
    sfxTone({ type: "sawtooth", f0: 80, f1: 150, dur: 0.8, vol: 0.05, delay: 0.7, filterFreq: 900 });
    sfxTone({ type: "sawtooth", f0: 122, f1: 104, dur: 0.4, vol: 0.04, delay: 1.5, filterFreq: 820 });
    return;
  }
  if (kind === "helicopter") { // turbine spool-up + rotor flicks coming up to speed
    sfxTone({ type: "sine", f0: 130, f1: 880, dur: 1.5, vol: 0.03, filterFreq: 2400 });
    sfxTone({ type: "sawtooth", f0: 220, f1: 640, dur: 1.4, vol: 0.016, delay: 0.15, filterFreq: 1800 });
    sfxNoise({ dur: 1.3, vol: 0.02, freq: 280, freqEnd: 1600, filterType: "bandpass", q: 1.2 });
    for (let i = 0; i < 6; i++) {
      sfxNoise({ dur: 0.05, vol: 0.018, delay: 0.3 + i * 0.19, freq: 420, filterType: "bandpass", q: 2 });
    }
    return;
  }
  // Car (existing recipe, unchanged).
  for (let i = 0; i < 3; i++) {
    sfxTone({ type: "sawtooth", f0: 68, f1: 112, dur: 0.09, vol: 0.055, delay: i * 0.13, filterFreq: 520 });
  }
  sfxTone({ type: "sawtooth", f0: 82, f1: 235, dur: 0.34, vol: 0.075, delay: 0.4, filterFreq: 900 });
  sfxTone({ type: "sawtooth", f0: 235, f1: 88, dur: 0.42, vol: 0.06, delay: 0.74, filterFreq: 760 });
}
function sfxEngineStop(kind = sfxState.engineKind || "car") {
  if (kind === "none" || kind === "sailboat") return;
  if (kind === "helicopter") { // turbine spool-down
    sfxTone({ type: "sine", f0: 820, f1: 95, dur: 1.1, vol: 0.028, filterFreq: 2200 });
    sfxNoise({ dur: 0.9, vol: 0.018, freq: 1500, freqEnd: 300, filterType: "bandpass", q: 1.2 });
    return;
  }
  if (kind === "seaplane") { // prop sputters out
    sfxTone({ type: "sawtooth", f0: 130, f1: 55, dur: 0.45, vol: 0.05, filterFreq: 700 });
    sfxTone({ type: "sawtooth", f0: 62, f1: 38, dur: 0.3, vol: 0.04, delay: 0.42, filterFreq: 620 });
    return;
  }
  const stops = {
    harleyCruiser: [56, 28, 0.5, 0.055, 420],
    sportBike: [300, 110, 0.35, 0.05, 2000],
    dirtBike: [190, 60, 0.4, 0.055, 1200],
    scooter: [150, 55, 0.4, 0.05, 800],
    quadBike: [130, 48, 0.45, 0.055, 550],
    goKart: [240, 80, 0.35, 0.045, 1500],
    jetSki: [260, 90, 0.4, 0.05, 2000],
    speedboat: [105, 36, 0.5, 0.055, 450],
  };
  const [f0, f1, dur, vol, filterFreq] = stops[kind] || [96, 34, 0.45, 0.06, 480];
  sfxTone({ type: "sawtooth", f0, f1, dur, vol, filterFreq });
  sfxNoise({ dur: 0.08, vol: 0.025, delay: dur - 0.03, freq: 1400, filterType: "bandpass", q: 4 });
}
function sfxAlarmChirp() {
  sfxTone({ type: "square", f0: 880, dur: 0.09, vol: 0.045, filterFreq: 2600 });
  sfxTone({ type: "square", f0: 1175, dur: 0.11, vol: 0.045, delay: 0.13, filterFreq: 2600 });
}
function sfxCrash(intensity) {
  const v = Math.min(1, intensity);
  sfxNoise({ dur: 0.34, vol: 0.1 + v * 0.2, freq: 420, freqEnd: 90 });
  sfxTone({ type: "sine", f0: 78, f1: 34, dur: 0.36, vol: 0.12 + v * 0.16 });
  sfxNoise({ dur: 0.16, vol: 0.05 + v * 0.08, filterType: "bandpass", freq: 1900, q: 7, delay: 0.02 });
  sfxNoise({ dur: 0.22, vol: 0.03 + v * 0.05, filterType: "bandpass", freq: 2600, q: 10, delay: 0.1 });
}
function sfxScrape() {
  sfxNoise({ dur: 0.26, vol: 0.055, filterType: "bandpass", freq: 720, freqEnd: 430, q: 3.5 });
}
function sfxGearShift() {
  sfxNoise({ dur: 0.045, vol: 0.035, filterType: "bandpass", freq: 1500, q: 5 });
  sfxTone({ type: "square", f0: 190, f1: 125, dur: 0.06, vol: 0.028, filterFreq: 900 });
}
function sfxBrakeSqueal() {
  sfxNoise({ dur: 0.38, vol: 0.038, filterType: "bandpass", freq: 2450, freqEnd: 1900, q: 13 });
}
// Handbrake lever: ratchet clack-clack-clack on pull, single click + thunk
// on release. The continuous locked-wheel skid while held is the
// sfxLoops.handbrake loop, driven per-frame in updateSfx.
function sfxHandbrakePull(released) {
  if (released) {
    sfxNoise({ dur: 0.04, vol: 0.035, filterType: "bandpass", freq: 2100, q: 6 });
    sfxTone({ type: "triangle", f0: 170, f1: 95, dur: 0.09, vol: 0.04, delay: 0.04 });
    return;
  }
  for (let i = 0; i < 3; i++) {
    sfxNoise({ dur: 0.03, vol: 0.032, delay: i * 0.045, filterType: "bandpass", freq: 2200 + i * 300, q: 6 });
  }
  sfxTone({ type: "triangle", f0: 190, f1: 100, dur: 0.1, vol: 0.045, delay: 0.1 });
}
function sfxFootstep(running) {
  sfxState.stepSide *= -1;
  sfxNoise({
    dur: 0.07, vol: running ? 0.045 : 0.028, freq: 380 + sfxState.stepSide * 45, freqEnd: 150,
  });
}
// Every UI press sounds through here: plain buttons, tabs, toggles,
// close/back, denied (disabled), sliders, selects, menu open/close and
// the mechanical weapon-swap click-clack. See ui-sfx.js for the recipes
// and the page-wide listener that feeds them.
function sfxUiClick(kind = "click") {
  if (!ensureAudio() || sfxVolume <= 0) return;
  playUiClick(audioCtx, sfxMaster, kind);
}
function sfxWeaponSwitch(changed) {
  sfxUiClick(changed ? "weapon" : "weaponSame");
}
// Jump: short fake-speech effort grunt (same engine as NPC voices) over a
// cloth whoosh. Landing: foot thud, plus a grunt only on a hard fall.
function sfxJump() {
  sfxNoise({ dur: 0.16, vol: 0.035, filterType: "bandpass", freq: 700, freqEnd: 1500, q: 1.1 });
  if (canPlayNpcVoice()) {
    playNpcVoice(audioCtx, sfxMaster,
      { cue: "jump", npcId: authUser?.id ?? "player" }, 0);
  }
}
function sfxLand(fallSpeed = 6) {
  const hard = Math.min(1, Math.max(0, (fallSpeed - 6) / 7));
  sfxNoise({ dur: 0.09 + hard * 0.06, vol: 0.055 + hard * 0.06, freq: 340, freqEnd: 130 });
  sfxTone({ type: "sine", f0: 105, f1: 52, dur: 0.1 + hard * 0.05, vol: 0.05 + hard * 0.05 });
  if (hard > 0.25 && canPlayNpcVoice()) {
    playNpcVoice(audioCtx, sfxMaster,
      { cue: "land", npcId: authUser?.id ?? "player" }, 0);
  }
}
// Advancing NPC dialogue speaks the next line in fake speech; closing it
// just clicks. Returns false when no conversation is open.
function sfxDialogueAdvance() {
  const talk = npcUi.conversation;
  if (!talk) return false;
  const hadNextLine = Boolean(talk.remaining?.length);
  if (!npcUi.advanceDialogue()) return false;
  if (hadNextLine) {
    sfxNpcVoice({
      cue: "companion",
      npcId: talk.npcId ?? talk.card?.id ?? talk.card?.npcId,
      presetId: talk.card?.bodyPreset ?? talk.card?.presetId,
    });
  } else {
    sfxUiClick("back");
  }
  return true;
}
let nextNpcVoiceAt = 0;
let lastGreeting = null;
function canPlayNpcVoice() {
  return audioCtx?.state === "running" && !isTabInactive() && sfxVolume > 0 && !paintGarage?.active;
}
function sfxNpcVoice(msg, distance = 0) {
  if (!canPlayNpcVoice()) return;
  const now = audioCtx.currentTime;
  if (now < nextNpcVoiceAt || (msg.cue === "greet" && lastGreeting?.npcId === msg.npcId &&
      now < lastGreeting.until)) return;
  if (!playNpcVoice(audioCtx, sfxMaster, msg, distance)) return;
  nextNpcVoiceAt = now + 0.23;
  if (msg.cue === "greet") lastGreeting = { npcId: msg.npcId, until: now + 2.8 };
}
function sfxRainCheer(actors) {
  const visit = interiorState;
  if (!visit || !actors.length || !canPlayNpcVoice() || audioCtx.currentTime < nextNpcVoiceAt) return;
  const distance = actor => Math.hypot(actor.x - player.x, actor.z - player.z);
  const nearby = actors.map(actor => ({ actor, distance: distance(actor) }))
    .sort((a, b) => a.distance - b.distance);
  const brightLead = nearby.findIndex(({ actor }) => hasHighNpcVoice(actor.presetId));
  if (brightLead > 0) nearby.unshift(...nearby.splice(brightLead, 1));
  const voices = nearby.slice(0, 3);
  // Accepted throws can land every .28 s; leave room for each crowd burst to finish.
  nextNpcVoiceAt = audioCtx.currentTime + .76;
  voices.forEach(({ actor }, i) => setTimeout(() => {
    if (interiorState !== visit || pendingInteriorExit || !canPlayNpcVoice()) return;
    playNpcVoice(audioCtx, sfxMaster,
      { cue: "cheer", npcId: actor.id, presetId: actor.presetId }, distance(actor));
  }, 60 + i * 113));
}
function sfxHitNpc(dead) {
  sfxTone({ type: "sine", f0: dead ? 120 : 165, f1: dead ? 42 : 72, dur: dead ? 0.3 : 0.13, vol: 0.11 });
  if (dead) sfxNoise({ dur: 0.2, vol: 0.06, freq: 300, freqEnd: 90, delay: 0.05 });
}
function sfxHitVehicle() {
  sfxNoise({ dur: 0.14, vol: 0.09, filterType: "bandpass", freq: 1250, q: 8 });
  sfxTone({ type: "triangle", f0: 320, f1: 150, dur: 0.12, vol: 0.05 });
}
function sfxShellCasing() {
  sfxNoise({ dur: 0.05, vol: 0.022, filterType: "bandpass", freq: 3400, q: 12, delay: 0.16 + Math.random() * 0.12 });
}

const trafficHonkActive = new Map();
function sfxTrafficHonkStart(id, dist) {
  if (!ensureAudio() || sfxVolume <= 0) {
    trafficHonkActive.set(id, null);
    return;
  }
  const atten = Math.max(0, 1 - dist / 38);
  const peak = 0.075 * atten * atten;
  if (peak < 0.002) {
    trafficHonkActive.set(id, null);
    return;
  }
  const now = audioCtx.currentTime;
  const pitch = 0.92 + ((id * 37) % 17) * 0.01 + (Math.random() - 0.5) * 0.03;
  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1250;
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peak, now + 0.025);
  filter.connect(gain);
  gain.connect(sfxMaster);
  const oscs = [370 * pitch, 466 * pitch].map((freq) => {
    const osc = audioCtx.createOscillator();
    osc.type = "square";
    osc.frequency.value = freq;
    osc.connect(filter);
    osc.start(now);
    osc.stop(now + 1.8);
    return osc;
  });
  trafficHonkActive.set(id, { oscs, gain });
}

function sfxTrafficHonkStop(id) {
  const active = trafficHonkActive.get(id);
  trafficHonkActive.delete(id);
  if (!active || !audioCtx) return;
  const { oscs, gain } = active;
  const now = audioCtx.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(Math.max(0.0002, gain.gain.value), now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
  for (const osc of oscs) {
    try { osc.stop(now + 0.08); } catch {}
  }
}

function sfxHornStart() {
  if (!ensureAudio() || sfxState.horn || sfxVolume <= 0) return;
  const now = audioCtx.currentTime;
  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1350;
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.11, now + 0.03);
  filter.connect(gain);
  gain.connect(sfxMaster);
  const oscs = [370, 466].map((freq) => {
    const osc = audioCtx.createOscillator();
    osc.type = "square";
    osc.frequency.value = freq;
    osc.connect(filter);
    osc.start(now);
    return osc;
  });
  sfxState.horn = { oscs, gain };
}
function sfxHornStop() {
  input.horn = false;
  if (!sfxState.horn || !audioCtx) return;
  const { oscs, gain } = sfxState.horn;
  sfxState.horn = null;
  const now = audioCtx.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(Math.max(0.0002, gain.gain.value), now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
  for (const osc of oscs) osc.stop(now + 0.09);
}

// ---- per-frame driving / movement audio ----
const SFX_GEAR_EDGES = [0, 0.16, 0.34, 0.53, 0.74, 1.01];
function updateSfx(dt, controls) {
  if (!audioCtx || !sfxLoops || isTabInactive()) return;
  const now = audioCtx.currentTime;
  const ramp = (param, value, timeConstant = 0.08) => {
    param.setTargetAtTime(Math.max(0, value), now, timeConstant);
  };
  sfxState.crashCooldown = Math.max(0, sfxState.crashCooldown - dt);
  sfxState.scrapeCooldown = Math.max(0, sfxState.scrapeCooldown - dt);

  // Landing thud when a jump (or fall in jump physics) reaches the ground.
  if (player.isJumping) {
    sfxState.wasJumping = true;
    sfxState.fallSpeed = Math.max(0, -player.jumpVy);
  } else if (sfxState.wasJumping) {
    sfxState.wasJumping = false;
    if (!player.isInVehicle && !player.isSwimming) sfxLand(sfxState.fallSpeed);
    sfxState.fallSpeed = 0;
  }

  const vehicle = player.isInVehicle ? player.vehicle : null;
  if (vehicle && !vehicle.engineLocked) {
    const speed = vehicle.speed || 0;
    const absSpeed = Math.abs(speed);
    const maxSpeed = vehicle.spec?.maxSpeed || 24;
    const speedNorm = Math.min(1, absSpeed / maxSpeed);
    const pedal = vehicleThrottle(controls);
    const throttle = pedal < 0 ? -pedal * (speed > 0.5 ? 0.25 : 0.85) : pedal;
    const steering = Math.abs(vehicleSteer(controls));

    // Per-vehicle-kind voice: cars keep the fake gearbox (RPM climbs inside
    // each gear, drops on shift); bikes/boats/aircraft rev continuously.
    const profile = getEngineProfile(vehicle);
    sfxState.engineKind = profile.kind;
    let targetRpm;
    if (profile.gearbox) {
      let gear = 1;
      while (gear < 5 && speedNorm > SFX_GEAR_EDGES[gear]) gear++;
      if (gear !== sfxState.gear) {
        if (throttle > 0 && absSpeed > 2) sfxGearShift();
        sfxState.gear = gear;
      }
      const gearLo = SFX_GEAR_EDGES[gear - 1];
      const gearHi = SFX_GEAR_EDGES[gear];
      const gearProgress = Math.min(1, Math.max(0, (speedNorm - gearLo) / (gearHi - gearLo)));
      targetRpm = speed < -0.5
        ? 0.3 + Math.min(1, absSpeed / 9) * 0.55
        : throttle > 0
          ? 0.34 + gearProgress * 0.66
          : 0.18 + speedNorm * 0.42;
    } else if (profile.kind === "helicopter") {
      targetRpm = 0.8 + throttle * 0.18; // governed rotor: near-constant RPM
    } else if (speed < -0.5) {
      targetRpm = 0.3 + Math.min(1, absSpeed / 9) * 0.5;
    } else if (throttle > 0) {
      // Includes a standstill rev blip (clutch in / throttle open at 0 mph).
      targetRpm = Math.min(0.98, 0.38 + speedNorm * 0.5 + (speedNorm < 0.15 ? 0.22 : 0));
    } else {
      targetRpm = 0.2 + speedNorm * 0.45;
    }
    const rpmRate = throttle > 0 ? (profile.rpmAttack || 5.5) : (profile.rpmDecay || 3.2);
    sfxState.rpm += (targetRpm - sfxState.rpm) * Math.min(1, dt * rpmRate);

    const wobble = profile.wobble
      ? (Math.sin(now * 47) * 1.6 + Math.sin(now * 31) * 1.1) * profile.wobble // idle roughness
      : 0;
    const freq = profile.idleFreq + sfxState.rpm * (profile.topFreq - profile.idleFreq)
      + (absSpeed < 0.4 ? wobble : 0);
    const engine = sfxLoops.engine;
    engine.oscSaw.frequency.setTargetAtTime(freq, now, 0.045);
    engine.oscSquare.frequency.setTargetAtTime(freq * profile.squareMult, now, 0.045);
    engine.oscSub.frequency.setTargetAtTime(freq * profile.subMult, now, 0.045);
    engine.sawGain.gain.setTargetAtTime(profile.sawGain || 0, now, 0.06);
    engine.squareGain.gain.setTargetAtTime(profile.squareGain || 0, now, 0.06);
    engine.subGain.gain.setTargetAtTime(profile.subGain || 0, now, 0.06);
    engine.filter.frequency.setTargetAtTime(
      profile.filterBase + sfxState.rpm * profile.filterRange + throttle * profile.filterThrottle, now, 0.07);
    engine.filter.Q.setTargetAtTime(profile.filterQ || 1, now, 0.06);
    const engineLevel = profile.noEngine
      ? 0
      : profile.gainBase + throttle * profile.gainThrottle + speedNorm * profile.gainSpeed;
    ramp(engine.gain.gain, engineLevel, 0.07);
    // Putter/lope AM, depth proportional to level so it can never blare past it.
    engine.lopeOsc.frequency.setTargetAtTime(
      (profile.lopeRateBase || 8) + sfxState.rpm * (profile.lopeRateRange || 0), now, 0.08);
    engine.lopeGain.gain.setTargetAtTime(engineLevel * (profile.lopeDepth || 0), now, 0.08);

    ramp(sfxLoops.wind.gain.gain, (profile.windGain || 0) * speedNorm * speedNorm, 0.12);
    sfxLoops.wind.filter.frequency.setTargetAtTime(
      (profile.windFilterBase || 420) + speedNorm * (profile.windFilterRange || 1350), now, 0.12);
    // Road/tyre hiss on land (pedal bikes: faint tyre whir only, no engine).
    ramp(sfxLoops.road.gain.gain, (profile.roadGain || 0) * speedNorm, 0.1);
    sfxLoops.road.filter.frequency.setTargetAtTime(profile.roadFilterFreq || 190, now, 0.12);
    // Water spray / hull wash on boats and seaplane floats.
    ramp(sfxLoops.water.gain.gain,
      (profile.waterGain || 0) * (0.35 * throttle + speedNorm), 0.12);
    sfxLoops.water.filter.frequency.setTargetAtTime(profile.waterFilterFreq || 650, now, 0.12);
    // Helicopter rotor chop: mean level + ~11 Hz LFO (2-blade pass frequency).
    const rotor = sfxLoops.rotor;
    if (profile.kind === "helicopter") {
      const rotorLevel = 0.055 + throttle * 0.015 + speedNorm * 0.02;
      ramp(rotor.gain.gain, rotorLevel, 0.1);
      rotor.lfoGain.gain.setTargetAtTime(rotorLevel * 0.82, now, 0.1);
      rotor.filter.frequency.setTargetAtTime(340 + speedNorm * 260 + throttle * 80, now, 0.12);
    } else {
      ramp(rotor.gain.gain, 0, 0.12);
      rotor.lfoGain.gain.setTargetAtTime(0, now, 0.12);
    }
    // Seaplane prop buzz under the slipstream wind.
    const prop = sfxLoops.prop;
    if (profile.kind === "seaplane") {
      const propLevel = 0.02 + throttle * 0.025 + speedNorm * 0.02;
      ramp(prop.gain.gain, propLevel, 0.1);
      prop.lfo.frequency.setTargetAtTime(20 + sfxState.rpm * 10, now, 0.1);
      prop.lfoGain.gain.setTargetAtTime(propLevel * 0.55, now, 0.1);
      prop.filter.frequency.setTargetAtTime(800 + speedNorm * 600, now, 0.12);
    } else {
      ramp(prop.gain.gain, 0, 0.12);
      prop.lfoGain.gain.setTargetAtTime(0, now, 0.12);
    }

    // Tire screech: hard steering / handbrake at speed, or fast heading change.
    let headingRate = 0;
    if (dt > 0) {
      let dHeading = vehicle.heading - sfxState.prevHeading;
      dHeading = Math.atan2(Math.sin(dHeading), Math.cos(dHeading));
      headingRate = Math.abs(dHeading / dt);
    }
    let screech = 0;
    if (steering && absSpeed > 8.5) screech = steering * Math.min(0.13, ((absSpeed - 8.5) / 15) * 0.13);
    if (headingRate > 1.25 && absSpeed > 8) screech = Math.max(screech, 0.11);
    // (Handbrake-held skid is the dedicated handbrake loop below, not this.)
    screech *= profile.screechScale || 0;
    ramp(sfxLoops.screech.gain.gain, screech, screech > 0 ? 0.05 : 0.14);
    sfxLoops.screech.filter.frequency.setTargetAtTime(880 + speedNorm * 260, now, 0.08);

    // Handbrake: lever clack on pull/release, brake squeal on a fast press,
    // and a locked-wheel skid loop while held and moving (land vehicles only).
    const brakeHeld = !!input.brake;
    if (brakeHeld && !sfxState.brakeWasHeld) {
      if (profile.landWheeled) sfxHandbrakePull(false);
      if (profile.brakeSqueal && absSpeed > 10) sfxBrakeSqueal();
    } else if (!brakeHeld && sfxState.brakeWasHeld && profile.landWheeled) {
      sfxHandbrakePull(true);
    }
    sfxState.brakeWasHeld = brakeHeld;
    const handbrakeSkid = profile.landWheeled && brakeHeld && absSpeed > 2.5;
    ramp(sfxLoops.handbrake.gain.gain,
      handbrakeSkid ? (profile.handbrakeGain || 0) * (0.35 + 0.65 * speedNorm) : 0,
      handbrakeSkid ? 0.04 : 0.12);
    sfxLoops.handbrake.filter.frequency.setTargetAtTime(950 + speedNorm * 550, now, 0.08);

    // Reverse beeper while backing up (road vehicles only — not bikes/boats/aircraft).
    if (profile.reverseBeep && speed < -1.2) {
      sfxState.reverseBeepTimer -= dt;
      if (sfxState.reverseBeepTimer <= 0) {
        sfxTone({ type: "square", f0: 1180, dur: 0.11, vol: 0.026, filterFreq: 2800 });
        sfxState.reverseBeepTimer = 0.72;
      }
    } else {
      sfxState.reverseBeepTimer = 0;
    }

    // Crash / scrape from sudden speed loss (wall, building, other car).
    const speedDrop = sfxState.prevSpeed - absSpeed;
    if (sfxState.prevSpeed > 7 && speedDrop > 5.5 && sfxState.crashCooldown <= 0) {
      sfxCrash(speedDrop / 14);
      sfxState.crashCooldown = 0.45;
    } else if (sfxState.prevSpeed > 5 && speedDrop > 2.6 && sfxState.scrapeCooldown <= 0) {
      sfxScrape();
      sfxState.scrapeCooldown = 0.5;
    }
    sfxState.prevSpeed = absSpeed;
    sfxState.prevHeading = vehicle.heading;
    sfxState.stepTimer = 0;
  } else {
    ramp(sfxLoops.engine.gain.gain, 0, 0.09);
    sfxLoops.engine.lopeGain.gain.setTargetAtTime(0, now, 0.09);
    ramp(sfxLoops.wind.gain.gain, 0, 0.15);
    ramp(sfxLoops.road.gain.gain, 0, 0.12);
    ramp(sfxLoops.screech.gain.gain, 0, 0.1);
    ramp(sfxLoops.water.gain.gain, 0, 0.12);
    ramp(sfxLoops.rotor.gain.gain, 0, 0.12);
    sfxLoops.rotor.lfoGain.gain.setTargetAtTime(0, now, 0.12);
    ramp(sfxLoops.prop.gain.gain, 0, 0.12);
    sfxLoops.prop.lfoGain.gain.setTargetAtTime(0, now, 0.12);
    ramp(sfxLoops.handbrake.gain.gain, 0, 0.1);
    sfxState.prevSpeed = 0;
    sfxState.brakeWasHeld = false;
    if (sfxState.horn) sfxHornStop();

    // Footsteps, timed to walk / sprint.
    if (player.animState === "walk" || player.animState === "run") {
      sfxState.stepTimer -= dt;
      if (sfxState.stepTimer <= 0) {
        sfxFootstep(player.animState === "run");
        sfxState.stepTimer = player.animState === "run" ? 0.27 : 0.4;
      }
    } else {
      sfxState.stepTimer = 0.05;
    }
  }

  // Police siren, quiet and distance-gated.
  let policeDist = Infinity;
  for (const npc of policeView.units) {
    const d = Math.hypot(npc.x - player.x, npc.z - player.z);
    if (d < policeDist) policeDist = d;
  }
  if (policeDist < 34) {
    sfxState.sirenPhase += dt;
    sfxLoops.siren.osc.frequency.setTargetAtTime(
      760 + Math.sin(sfxState.sirenPhase * Math.PI * 2 * 0.72) * 230, now, 0.03
    );
    ramp(sfxLoops.siren.gain.gain, 0.013 * (1 - policeDist / 34), 0.25);
  } else {
    ramp(sfxLoops.siren.gain.gain, 0, 0.3);
  }
}

// ---- settings panel: SFX and music volume sliders ----
{
  const settingsPanel = settingsOverlay?.querySelector("#settingsPanel");
  const footer = settingsPanel?.querySelector(".settings-footer");
  if (settingsPanel && footer) {
    const wrap = document.createElement("div");
    wrap.className = "settings-control";
    wrap.innerHTML =
      `<label for="sfxVolume">SFX volume <output id="sfxVolumeValue"></output></label>` +
      `<input id="sfxVolume" type="range" min="0" max="100" step="1" />`;
    settingsPanel.insertBefore(wrap, footer);
    const slider = wrap.querySelector("#sfxVolume");
    const output = wrap.querySelector("#sfxVolumeValue");
    slider.value = String(Math.round(sfxVolume * 100));
    output.value = `${Math.round(sfxVolume * 100)}%`;
    slider.addEventListener("input", () => {
      sfxVolume = Number(slider.value) / 100;
      output.value = `${slider.value}%`;
      try { localStorage.setItem("turboHeatSfxVolume", String(sfxVolume)); } catch { /* ignore */ }
      if (sfxMaster && audioCtx) {
        sfxMaster.gain.setTargetAtTime(sfxVolume, audioCtx.currentTime, 0.03);
      }
      // Drag ticks come from the page-wide UI listener below.
    });

    const musicWrap = document.createElement("div");
    musicWrap.className = "settings-control";
    musicWrap.innerHTML =
      `<label for="musicVolume">Music volume <output id="musicVolumeValue"></output></label>` +
      `<input id="musicVolume" type="range" min="0" max="100" step="1" />`;
    settingsPanel.insertBefore(musicWrap, footer);
    const musicSlider = musicWrap.querySelector("#musicVolume");
    const musicOutput = musicWrap.querySelector("#musicVolumeValue");
    musicSlider.value = String(Math.round(musicVolume * 100));
    musicOutput.value = `${Math.round(musicVolume * 100)}%`;
    musicSlider.addEventListener("input", () => {
      musicVolume = Number(musicSlider.value) / 100;
      musicOutput.value = `${musicSlider.value}%`;
      if (musicFade) updateMusicFade();
      else if (activeMusicPlayer) activeMusicPlayer.volume = musicEnabled ? musicVolume : 0;
      try { localStorage.setItem("turboHeatMusicVolume", String(musicVolume)); } catch { /* ignore */ }
    });
  }
}

// Unlock audio on the first user gesture (autoplay policy), UI clicks.
// A gesture also proves the tab is focused again after a blur, so retry
// resuming anything the browser kept suspended (e.g. a blocked play()).
window.addEventListener("pointerdown", () => {
  if (!document.hidden) windowBlurred = false;
  ensureAudio();
  unlockMusic();
  resumeAudioForActiveTab();
}, { passive: true });
window.addEventListener("keydown", () => {
  if (!document.hidden) windowBlurred = false;
  ensureAudio();
  unlockMusic();
  resumeAudioForActiveTab();
});

// Pause all music and SFX whenever the tab is no longer active (switched
// away, minimized, window/app blurred) and resume on return. Both signals
// must clear before audio resumes.
document.addEventListener("visibilitychange", () => {
  tabHidden = document.hidden;
  syncAudioWithTabState();
});
window.addEventListener("blur", () => {
  windowBlurred = true;
  syncAudioWithTabState();
});
window.addEventListener("focus", () => {
  windowBlurred = false;
  syncAudioWithTabState();
});
window.addEventListener("pagehide", () => {
  if (inLocalStoryPlaytest) net.disconnect();
  else if (net.isOnline) rememberDevRegion(authUser?.id, net.resumeRegionId);
  tabHidden = true;
  syncAudioWithTabState();
});
window.addEventListener("pageshow", () => {
  tabHidden = document.hidden;
  windowBlurred = !document.hasFocus();
  syncAudioWithTabState();
});
musicToggle.addEventListener("click", () => setMusicEnabled(!musicEnabled));
// All menus and buttons click: capture phase, so handlers that stop
// propagation cannot silence them, and non-button controls (tabs, links,
// toggles, tappable cards, sliders, selects) are covered too. Gameplay
// hold buttons keep their own sounds; weapon slots clack on select, so
// only a locked (disabled) slot sounds here, as a denied thock.
installUiClickSounds(sfxUiClick, {
  skip: (el) =>
    el.id === "mobileFire" || el.id === "mobileBrake" ||
    el.id === "mobileHorn" || el.id === "mobileAscend" ||
    ((el.classList?.contains("weapon-hud-slot") ||
      el.classList?.contains("weapon-wheel-slot")) && !el.disabled),
});

function playVehicleSound(kind = "bump", intensity = 1.0) {
  if (kind === "explosion") {
    sfxNoise({ dur: 0.65, vol: Math.min(0.32, 0.24 * intensity), freq: 520, freqEnd: 75 });
    sfxTone({ type: "sine", f0: 110, f1: 28, dur: 0.45, vol: 0.22 });
    return;
  }
  if (kind === "splash") {
    sfxNoise({ dur: 0.48, vol: Math.min(0.28, 0.16 + 0.08 * intensity), filterType: "bandpass", freq: 920, freqEnd: 260, q: 0.8 });
    sfxTone({ type: "sine", f0: 150, f1: 48, dur: 0.26, vol: Math.min(0.2, 0.12 * intensity) });
    return;
  }
  sfxTone({
    type: "triangle",
    f0: 125 + Math.min(80, intensity * 30),
    f1: 42,
    dur: 0.12,
    vol: Math.min(0.14, 0.06 + intensity * 0.04),
  });
}

function playExplosionSound() {
  try {
    if (!ensureAudio()) return;
    sfxNoise({ dur: 0.55, vol: 0.24, filterType: "lowpass", freq: 520, freqEnd: 95 });
    sfxTone({ type: "sine", f0: 110, f1: 32, dur: 0.48, vol: 0.22 });
  } catch {
    // Ignore audio errors
  }
}

function playWeaponSound(weaponId, kind = "shot") {
  try {
    if (!ensureAudio()) return;

    const now = audioCtx.currentTime;
    const gain = audioCtx.createGain();
    gain.connect(sfxMaster);

    if (kind === "reload") {
      sfxTone({ type: "triangle", f0: 520, f1: 760, dur: 0.08, vol: 0.06 });
      sfxTone({ type: "triangle", f0: 660, f1: 920, dur: 0.07, vol: 0.05, delay: 0.12 });
      return;
    }

    if (kind === "empty") {
      sfxTone({ type: "square", f0: 260, f1: 220, dur: 0.045, vol: 0.04 });
      return;
    }

    if (weaponId === "fists") {
      sfxTone({ type: "sine", f0: 170, f1: 65, dur: 0.085, vol: 0.11 });
      return;
    }

    if (weaponId === "knife") {
      sfxNoise({ dur: 0.09, vol: 0.09, filterType: "bandpass", freq: 3400, freqEnd: 1400, q: 1.6 });
      sfxTone({ type: "triangle", f0: 980, f1: 420, dur: 0.06, vol: 0.04 });
      return;
    }

    if (weaponId === "bat") {
      sfxNoise({ dur: 0.13, vol: 0.1, filterType: "bandpass", freq: 620, freqEnd: 240, q: 1.1 });
      sfxTone({ type: "sine", f0: 210, f1: 75, dur: 0.12, vol: 0.12 });
      return;
    }

    if (weaponId === "rpg") {
      sfxNoise({ dur: 0.34, vol: 0.18, filterType: "bandpass", freq: 720, freqEnd: 280, q: 0.7 });
      sfxTone({ type: "sawtooth", f0: 140, f1: 58, dur: 0.24, vol: 0.13, filterFreq: 420 });
      return;
    }

    // Short filtered noise burst + punch tone tailored per firearm
    const profiles = {
      pistol: { dur: 0.08, freq: 1450, vol: 0.1, punchF0: 220, punchVol: 0.06 },
      revolver: { dur: 0.15, freq: 1100, vol: 0.17, punchF0: 165, punchVol: 0.14 },
      smg: { dur: 0.055, freq: 2200, vol: 0.085, punchF0: 280, punchVol: 0.04 },
      shotgun: { dur: 0.19, freq: 880, vol: 0.19, punchF0: 125, punchVol: 0.16 },
      rifle: { dur: 0.11, freq: 1680, vol: 0.12, punchF0: 195, punchVol: 0.09 },
      sniper: { dur: 0.22, freq: 1950, vol: 0.2, punchF0: 145, punchVol: 0.16 },
    };
    const p = profiles[weaponId] || profiles.pistol;

    const bufferSize = Math.floor(audioCtx.sampleRate * p.dur);
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp((-i / bufferSize) * 4.5);
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = p.freq;

    gain.gain.setValueAtTime(p.vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + p.dur);

    noise.connect(filter);
    filter.connect(gain);
    noise.start(now);

    sfxTone({ type: "sine", f0: p.punchF0, f1: 48, dur: Math.min(0.14, p.dur), vol: p.punchVol });

    // Shotgun pump rack & sniper bolt cycle mechanical clicks
    if (weaponId === "shotgun") {
      sfxNoise({ dur: 0.05, vol: 0.05, delay: 0.22, filterType: "bandpass", freq: 1900, q: 2.2 });
      sfxNoise({ dur: 0.05, vol: 0.05, delay: 0.32, filterType: "bandpass", freq: 2400, q: 2.2 });
    } else if (weaponId === "sniper") {
      sfxNoise({ dur: 0.045, vol: 0.045, delay: 0.34, filterType: "bandpass", freq: 2600, q: 2.4 });
      sfxNoise({ dur: 0.045, vol: 0.045, delay: 0.46, filterType: "bandpass", freq: 2100, q: 2.4 });
    }
  } catch {
    // Ignore audio errors when autoplay is blocked or unsupported
  }
}

const weaponSlotButtons = new Map();
if (weaponSlotsEl) {
  for (const weapon of WEAPONS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "weapon-hud-slot";
    btn.textContent = weapon.hotkey ?? `${weapon.wheelSlot}`;
    btn.title = `${weapon.hotkey ?? weapon.wheelSlot}: ${weapon.name}${weapon.driveBy ? " (Drive-By)" : ""}`;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      weaponWheel.select(weapon.id);
    });
    weaponSlotsEl.appendChild(btn);
    weaponSlotButtons.set(weapon.id, btn);
  }
}

let tankCannonReadyAt = 0;
function updateWeaponHud() {
  const weapon = WEAPONS_BY_ID[loadout.selected];
  const ammo = getAmmo(loadout, loadout.selected);
  const ownedWeapons = WEAPONS.filter((entry) => loadout.weapons[entry.id]);
  const compactSlots = new Set(ownedWeapons.map((entry) => entry.id));
  for (const entry of WEAPONS) {
    if (compactSlots.size >= 5) break;
    compactSlots.add(entry.id);
  }
  weaponSlotsEl?.classList.toggle("compact", ownedWeapons.length <= 5);
  const weaponIcon = document.getElementById("weaponHudIcon");
  if (weaponIcon && weapon) weaponIcon.innerHTML = WEAPON_ICONS[weapon.id] || "";
  if (weaponNameEl && weapon) {
    weaponNameEl.textContent = t(weapon.name);
  }
  if (weaponAmmoEl && weapon && ammo) {
    if (weapon.infiniteAmmo) {
      weaponAmmoEl.innerHTML = "&infin;";
    } else {
      weaponAmmoEl.innerHTML = `${ammo.mag} <span class="reserve">/ ${ammo.reserve}</span>`;
    }
  }
  for (const [id, btn] of weaponSlotButtons.entries()) {
    btn.disabled = !loadout.weapons[id];
    btn.classList.toggle("compact-hidden", !compactSlots.has(id));
    btn.classList.toggle("active", id === loadout.selected);
  }
  if (weaponReloadBarEl && weaponReloadFillEl) {
    if (reloadState && reloadState.weaponId === loadout.selected) {
      weaponReloadBarEl.classList.add("active");
      const pct = Math.min(100, (reloadState.elapsed / Math.max(0.01, reloadState.duration)) * 100);
      weaponReloadFillEl.style.width = `${pct.toFixed(1)}%`;
      if (weaponStatusEl) weaponStatusEl.textContent = t("RELOADING...");
    } else {
      weaponReloadBarEl.classList.remove("active");
      weaponReloadFillEl.style.width = "0%";
      if (weaponStatusEl) {
        if (player.isInVehicle) {
          if (player.vehicle?.carId === "tank") {
            weaponStatusEl.textContent = t(performance.now() < tankCannonReadyAt ? "RELOADING..." : "CANNON READY");
          } else if (player.isDriveByVehicle) {
            weaponStatusEl.textContent = t(isDriveByWeapon(loadout.selected)
              ? "DRIVE-BY READY"
              : "USE PISTOL / MAGNUM / SMG");
          } else {
            weaponStatusEl.textContent = t("EXIT CAR TO SHOOT");
          }
        } else if (player.isSwimming) {
          weaponStatusEl.textContent = t("SWIMMING");
        } else if (weapon && !weapon.infiniteAmmo && ammo && ammo.mag === 0 && ammo.reserve === 0) {
          weaponStatusEl.textContent = t("OUT OF AMMO");
        } else {
          weaponStatusEl.textContent = "";
        }
      }
    }
  }
  weaponWheel.refresh();
}

const weaponWheel = new WeaponWheelUI({
  weapons: WEAPONS,
  owns: id => !!loadout.weapons[id],
  enabled: () => !interiorState,
  selected: loadout.selected,
  getAmmo: (id) => getAmmo(loadout, id),
  onOpen: () => sfxUiClick("menuOpen"),
  onClose: () => sfxUiClick("menuClose"),
  onSelect: (weaponId, changed) => {
    // Click-clack for HUD clicks, wheel picks and 1-0 hotkeys alike.
    sfxWeaponSwitch(changed);
    selectWeapon(loadout, weaponId);
    player.setEquippedWeapon(weaponId);
    if (reloadState && reloadState.weaponId !== weaponId) {
      reloadState = null;
      player.setReloadProgress(0);
    }
    updateWeaponHud();
  },
});

updateWeaponHud();

function startReload(weaponId = loadout.selected) {
  if (interiorState) return false;
  const weapon = WEAPONS_BY_ID[weaponId];
  const ammo = getAmmo(loadout, weaponId);
  if (!weapon || !ammo || weapon.infiniteAmmo) return false;
  if (player.isInVehicle && !player.canDriveBy(weaponId)) return false;
  if (reloadState && reloadState.weaponId === weaponId) return false;
  if (ammo.mag >= weapon.magSize || ammo.reserve <= 0) return false;
  reloadState = {
    weaponId,
    elapsed: 0,
    duration: Math.max(0.15, weapon.reloadSec),
  };
  player.setReloadProgress(0.01);
  playWeaponSound(weaponId, "reload");
  updateWeaponHud();
  return true;
}

function buildCombatTargets(excludeVehicleId = null, range = Infinity) {
  const nearby = (x, z, margin = 0) =>
    Math.abs(x - player.x) <= range + margin && Math.abs(z - player.z) <= range + margin;
  const targets = policeView.units.filter((u) => !u.dead && nearby(u.x, u.z, 3)).map(responderTarget);
  for (const n of policeView.people) {
    if (!n.dead && !n.armed && nearby(n.x, n.z, 1)) targets.push({id:n.id,type:"npc",x:n.x,z:n.z,radius:0.65,ref:n});
  }

  const allVehicles = getAllEnterableVehicles();
  for (let i = 0; i < allVehicles.length; i++) {
    const v = allVehicles[i];
    if (!v) continue;
    if (excludeVehicleId != null && v.id === excludeVehicleId) continue;
    if (!nearby(v.x, v.z, Math.hypot(v.halfW ?? 0.9, v.halfD ?? 1.85))) continue;
    targets.push({
      id: v.id || `vehicle_${i}`,
      type: "vehicle",
      x: v.x,
      z: v.z,
      halfW: v.halfW ?? 0.9,
      halfD: v.halfD ?? 1.85,
      heading: v.heading || 0,
      assist: !isWaterCapableVehicle(v.spec) && v.spec?.category !== "aircraft",
      ref: v,
    });
  }

  for (let i = 0; i < world.colliders.length; i++) {
    const c = world.colliders[i];
    if (!c) continue;
    if (!nearby(c.x, c.z, Math.hypot(c.halfW ?? 0, c.halfD ?? 0))) continue;
    // Ignore tiny street poles so shots don't get caught on thin posts
    if ((c.halfW ?? 0) < 0.35 && (c.halfD ?? 0) < 0.35) continue;
    targets.push({
      id: `collider_${i}`,
      type: "collider",
      blocker: true,
      x: c.x,
      z: c.z,
      halfW: c.halfW,
      halfD: c.halfD,
    });
  }

  return targets;
}

function applyCombatHits(hits, blast = false) {
  let anyHit = false;
  let hitVehicle = false;

  for (let i = 0; i < hits.length; i++) {
    const hit = hits[i];
    anyHit = true;
    if (hit.targetType === "police" || hit.targetType === "npc") {
      sfxHitNpc(false);
    } else if (hit.targetType === "vehicle" && hit.ref) {
      hitVehicle = true;
      const veh = hit.ref;
      applyDirectDamage(veh, hit.damage, { isBlast: blast });
      damageVfx.triggerCollisionSparks(hit.point?.x ?? veh.x, hit.point?.z ?? veh.z, 0.75);
      veh.suspension?.triggerImpact?.(0.55);
    }
  }

  if (hitVehicle) sfxHitVehicle();
  if (anyHit) shootingFx.triggerHitMarker(false);
}

const aimProjection = new THREE.Vector3();
const aimAssist = { preview: null, refreshAt: 0, mobileLock: null, steering: null, lastTurn: null };

// Camera projection is only for picking/highlighting a silhouette. Both
// touch and desktop still send a single horizontal heading for the shot.
function projectCombatTarget(target, rect) {
  const vehicle = target.halfW != null;
  const ground = (target.type === "vehicle" ? target.ref?.group?.position.y : null)
    ?? surfaceHeight(target.x, target.z, regionMap);
  const low = vehicle ? 0.10 : 0.06;
  const high = vehicle ? 1.62 : 1.66;
  const heading = target.heading || 0;
  const sin = Math.sin(heading), cos = Math.cos(heading);
  const width = vehicle ? target.halfW : 0.34;
  const length = vehicle ? target.halfD : 0.24;
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const side of [-width, width]) {
    for (const along of [-length, length]) {
      const x = target.x + side * cos + along * sin;
      const z = target.z - side * sin + along * cos;
      for (const height of [low, high]) {
        aimProjection.set(x, ground + height, z).project(renderer.camera);
        if (aimProjection.z < -1 || aimProjection.z > 1) return null;
        const px = rect.left + (aimProjection.x + 1) * rect.width / 2;
        const py = rect.top + (1 - aimProjection.y) * rect.height / 2;
        left = Math.min(left, px); right = Math.max(right, px);
        top = Math.min(top, py); bottom = Math.max(bottom, py);
      }
    }
  }
  const x = (left + right) / 2, y = (top + bottom) / 2;
  if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return null;
  return { x, y, halfW: (right - left) / 2, halfH: (bottom - top) / 2 };
}

function projectAimLock(target, rect) {
  if (target.halfW == null) {
    const npc = npcRenderer.entries.get(target.id)?.built;
    const head = npc?.parts.headPivot;
    if (!head || !npc.group.visible) return null;
    head.getWorldPosition(aimProjection).project(renderer.camera);
    if (Math.abs(aimProjection.x) > 1 || Math.abs(aimProjection.y) > 1
      || Math.abs(aimProjection.z) > 1) return null;
    return {
      x: rect.left + (aimProjection.x + 1) * rect.width / 2,
      y: rect.top + (1 - aimProjection.y) * rect.height / 2,
    };
  }
  return projectCombatTarget(target, rect);
}

function previewArcadeAim(weapon, targets = null) {
  if (!weapon || weapon.category === "melee" || (!isTouchDevice && !pointerAim.hasPointer)) return null;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const result = chooseArcadeAim({
    source: player,
    heading: isTouchDevice ? (aimAssist.steering ?? player.heading) : player.heading,
    range: weapon.range,
    targets: targets ?? buildCombatTargets(player.isInVehicle ? player.vehicle?.id : null, weapon.range + 6),
    project: (target) => projectCombatTarget(target, rect),
    pointer: isTouchDevice ? null : { x: pointerAim.clientX, y: pointerAim.clientY },
    lockedId: isTouchDevice ? aimAssist.mobileLock : null,
  });
  if (isTouchDevice) aimAssist.mobileLock = result?.target.id ?? null;
  return result;
}

function turnToShot(heading, sync = true) {
  if (!player.isInVehicle) {
    player.heading = heading;
    if (isTouchDevice) aimAssist.lastTurn = heading;
    if (sync) player.syncTransform();
  }
  player.setAimState({ worldHeading: heading, active: true });
}

function getPointerAimHeading() {
  if (!pointerAim.hasPointer) return player.heading;
  const groundY = hasTerrainGrade(regionMap)
    ? (player.vehicle?.group ?? player.group).position.y : 0;
  const aimWorld = renderer.screenToWorld(pointerAim.clientX, pointerAim.clientY, groundY + 1.0);
  if (!aimWorld) return player.heading;
  const dx = aimWorld.x - player.x;
  const dz = aimWorld.z - player.z;
  if (dx * dx + dz * dz <= 0.04) return player.heading;
  return Math.atan2(dx, dz);
}

const inTank = () => player.isInVehicle && player.vehicle?.carId === "tank";

function fireTankCannon() {
  const vehicle = player.vehicle;
  const now = performance.now();
  if (now < tankCannonReadyAt || vehicle.damage?.exploded) return false;
  tankCannonReadyAt = now + 2000;
  const aim = vehicle.turretHeading ?? vehicle.heading;
  const dir = { x: Math.sin(aim), z: Math.cos(aim) };
  const origin = { x: vehicle.x + dir.x * 3.4, z: vehicle.z + dir.z * 3.4 };
  net.sendAttack("tankCannon", aim);
  vehicle.turretRecoil = 1;
  vehicle.bumpVx = (vehicle.bumpVx || 0) - dir.x * 2.4;
  vehicle.bumpVz = (vehicle.bumpVz || 0) - dir.z * 2.4;
  playWeaponSound("rpg", "shot");
  playVehicleSound("explosion", 0.65);
  shootingFx.addCameraShake(1.1);
  const groundY = vehicle.group?.position.y ?? 0;
  shootingFx.spawnRocket(
    { weaponId: "tankCannon", origin, dir, heading: aim, speed: 55, range: 120,
      damage: 1400, splashRadius: 7, knockback: 14 },
    { x: origin.x, y: groundY + 1.5, z: origin.z },
    (impact, proj) => {
      playExplosionSound();
      const splashHits = resolveExplosion(
        impact, proj.splashRadius, proj.damage,
        buildCombatTargets(vehicle.id), proj.knockback);
      applyCombatHits(splashHits, true);
    });
  updateWeaponHud();
  return true;
}

function attemptFire() {
  if (captureUntil) return;
  if (characterMenu.open || characterMenu.waitingForTap) return false;
  if (interiorState) return false; // holstered indoors
  if (!settingsOverlay.hidden || weaponWheel.isOpen || paintGarage?.active) return false;
  if (renderer.mode === "overview" || player.isSwimming) return false;
  if (inTank()) return fireTankCannon();
  if (reloadState) return false;

  const weaponId = loadout.selected;
  const weapon = WEAPONS_BY_ID[weaponId];
  if (!weapon) return false;
  const now = performance.now();
  const lastFireMs = loadout.weapons[weaponId]?.lastFireMs;
  if (now - lastFireMs < 1000 / weapon.fireRate - 0.001) return false;

  const inDriveBy = player.isInVehicle;
  if (inDriveBy && !player.canDriveBy(weaponId)) return false;

  const excludeVehId = inDriveBy ? player.vehicle?.id : null;
  const targets = buildCombatTargets(excludeVehId, weapon.range + 6);
  const assisted = previewArcadeAim(weapon, targets);
  const aimHeading = assisted?.heading ?? (isTouchDevice
    ? (aimAssist.steering ?? player.heading) : getPointerAimHeading());
  turnToShot(aimHeading);

  const muzzleOffset = weapon.category === "melee" ? 0.35 : 0.65;
  const origin = {
    x: player.x + Math.sin(aimHeading) * muzzleOffset,
    z: player.z + Math.cos(aimHeading) * muzzleOffset,
  };

  const result = fireWeapon(
    loadout,
    weaponId,
    origin,
    aimHeading,
    targets,
    now,
    loadout.rng
  );

  if (!result.fired) {
    if (result.reason === "empty") {
      if (!startReload(weaponId)) {
        playWeaponSound(weaponId, "empty");
      }
    }
    return false;
  }

  aimAssist.preview = assisted;
  shootingFx.setHitMarkerPosition(assisted?.screen.x ?? pointerAim.clientX, assisted?.screen.y ?? pointerAim.clientY);
  net.sendAttack(weaponId, aimHeading);
  player.triggerWeaponAttack(weapon);
  playWeaponSound(weaponId, "shot");

  // Compute exact 3D weapon barrel tip after updating pose
  const muzzleWorld = player.getMuzzleWorldPosition(_muzzleVec);
  const muzzle3d = { x: muzzleWorld.x, y: muzzleWorld.y, z: muzzleWorld.z };

  if (weapon.category === "melee") {
    if (weapon.fx.slashColor) {
      shootingFx.spawnMeleeSlash(
        { x: player.x, y: player.y + 0.9, z: player.z },
        aimHeading,
        {
          color: weapon.fx.slashColor,
          radius: weapon.id === "bat" ? 1.45 : 1.0,
          swingAlt: player.weaponAnim.swingAlt,
        }
      );
    }
    if (weapon.fx.shake) shootingFx.addCameraShake(weapon.fx.shake);
    applyCombatHits(result.hits);
  } else if (result.projectile) {
    // RPG physical rocket with splash detonation
    shootingFx.spawnRocket(result.projectile, muzzle3d, (impact, proj) => {
      playExplosionSound();
      const splashHits = resolveExplosion(
        impact,
        proj.splashRadius,
        proj.damage,
        buildCombatTargets(null),
        proj.knockback
      );
      applyCombatHits(splashHits, true);
    });
  } else {
    // Hitscan firearms
    if (weapon.id !== "revolver") {
      sfxShellCasing();
      shootingFx.spawnShellCasing(muzzle3d, aimHeading, { isShotgun: weapon.id === "shotgun" });
    }

    for (let i = 0; i < result.tracers.length; i++) {
      const tr = result.tracers[i];
      shootingFx.spawnShot(
        muzzle3d,
        { x: tr.to.x, y: 1.0, z: tr.to.z },
        tr.hit,
        {
          muzzleFlash: i === 0 ? weapon.fx.muzzleFlash : "none",
          tracer: weapon.fx.tracer !== false,
          tracerColor: weapon.fx.tracerColor || "#ffe394",
          shake: i === 0 ? weapon.fx.shake : 0,
          impact: Boolean(tr.hit || tr.blockerId),
        }
      );
    }

    applyCombatHits(result.hits);
  }

  // Auto-reload when the magazine runs dry and reserve remains
  const ammoAfter = getAmmo(loadout, weaponId);
  if (!weapon.infiniteAmmo && ammoAfter && ammoAfter.mag === 0 && ammoAfter.reserve > 0) {
    startReload(weaponId);
  } else {
    updateWeaponHud();
  }
  return true;
}

const characterMenu=createCharacterInteraction({
  canvas,camera:()=>renderer.camera,label:companionText,choiceLabel:key=>companionText("party_"+key),
  getTarget(){
    if (!net.isOnline || player.isInVehicle || player.isEnteringVehicle || player.isSwimming || player.eject ||
      waitingForSpawn || renderer.mode==="overview" || document.hidden)return null;
    const member=companionUi.activeMember;
    if(!member)return null;
    const blocked=member.bodyInteraction===false || !settingsOverlay.hidden || islandMap.open ||
      missionBlocksSocialMessages() || wakeIntro?.playing || travisCinematics?.playing || missionState?.travisScene ||
      npcUi.dialogueOpen || worldSpeech.talking || isStreetTalkPending() ||
      paintGarage?.active || garageUI.isOpen() || weaponWheel.isOpen || shopMenu.open || standMenu.open ||
      docksidePhone.isOpen || pendingInteriorDoor || pendingInteriorExit ||
      document.body.classList.contains("game-ui-hidden") || isEditingMenuField(document.activeElement);
    if(interiorState){
      const entry=interiorWorld.people?.actors.find(e=>e.actor.companion && e.actor.npcId===member.id);
      return entry ? {member,root:entry.built.group,origin:player,seated:Boolean(entry.actor.seat),touch:isTouchDevice,blocked} : null;
    }
    const entry=npcRenderer.entries.get("town_"+member.npcId);
    return entry && !entry.fall && !entry.seated && member.status!=="riding"
      ? {member,root:entry.built.group,origin:player,touch:isTouchDevice,blocked} : null;
  },
  getOccluders:()=>interiorState ? [interiorWorld.group,player.group]
    : [world.group,worldVehicles.group,npcRenderer.group,remotePlayers.group,player.group],
  onAction:(id,action,value)=>companionUi.partyAction(id,action,value),
  onOpen:()=>{pointerAim.fireHeld=false;companionUi.closePartyMenu();},
});
function captureCharacterTap(e){
  if(!characterMenu.pointerDown(e))return false;
  pointerAim.fireHeld=false;
  e.preventDefault();e.stopImmediatePropagation();
  return true;
}
window.addEventListener("pointerup",event=>{
  if(!characterMenu.pointerUp(event))return;
  pointerAim.fireHeld=false;
  event.preventDefault();event.stopImmediatePropagation();
},true);
window.addEventListener("pointercancel",event=>characterMenu.cancelPointer(event));
window.addEventListener("blur",()=>{characterMenu.cancelPointer();characterMenu.close(false);});

window.addEventListener("pointermove", (e) => {
  if (isTouchDevice || e.pointerType === "touch" || characterMenu.open || characterMenu.waitingForTap) return;
  pointerAim.clientX = e.clientX;
  pointerAim.clientY = e.clientY;
  pointerAim.hasPointer = true;
  shootingFx.setReticlePosition(e.clientX, e.clientY);
});

canvas.addEventListener("pointerdown", (e) => {
  if (captureCharacterTap(e)) return;
  if (interiorState || isTouchDevice || e.pointerType === "touch" || e.button !== 0) return;
  pointerAim.clientX = e.clientX;
  pointerAim.clientY = e.clientY;
  pointerAim.hasPointer = true;
  shootingFx.setReticlePosition(e.clientX, e.clientY);
  pointerAim.fireHeld = true;
  attemptFire();
});

window.addEventListener("pointerup", (e) => {
  if (!isTouchDevice && e.button === 0) pointerAim.fireHeld = false;
});

const mobileAimZone = document.querySelector(".mobile-aim-zone");
const mobileGyroStatus = document.getElementById("mobileGyroStatus");
const mobileReleaseHandlers = new Set();
let activeStickPointer = null;
let activeAimPointer = null;
let gyroEnabled = false;
let lastGyroOrientation = null;
let gyroAvailabilityTimer = null;

function setTouchJoystick(clientX, clientY) {
  const rect = mobileStick.getBoundingClientRect();
  const stick = sampleTouchStick(
    clientX - (rect.left + rect.width * 0.5),
    clientY - (rect.top + rect.height * 0.5),
    Math.max(1, rect.width * 0.34),
    touchStickSprinting,
  );
  mobileStickKnob.style.transform =
    `translate(-50%, -50%) translate(${stick.dx}px, ${stick.dy}px)`;
  touchStick = stick;
  touchStickSprinting = !player.isInVehicle && stick.sprint;
  mobileStick.classList.toggle("is-sprinting", touchStickSprinting);
  input.left = stick.left;
  input.right = stick.right;
  input.up = stick.up;
  input.down = stick.down;
}

function resetTouchJoystick() {
  activeStickPointer = null;
  touchStick = null;
  touchStickSprinting = false;
  input.up = input.down = input.left = input.right = false;
  mobileStick.classList.remove("is-sprinting");
  mobileStickKnob.style.transform = "translate(-50%, -50%)";
}

function clearTouchMovement() {
  resetTouchJoystick();
  for (const release of mobileReleaseHandlers) release();
}

if (isTouchDevice) {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearTouchMovement();
  });
  // The outer phone can turn without changing the game's landscape dimensions.
  gamePage().matchMedia("(orientation: portrait)").addEventListener("change", () => {
    clearTouchMovement();
    activeAimPointer = null;
    lastGyroOrientation = null;
    renderer.isOrbiting = gyroEnabled;
  });
  mobileStick.addEventListener("pointerdown", (event) => {
    if (!settingsOverlay.hidden || activeStickPointer !== null) return;
    event.preventDefault();
    activeStickPointer = event.pointerId;
    mobileStick.setPointerCapture(event.pointerId);
    setTouchJoystick(event.clientX, event.clientY);
  });
  mobileStick.addEventListener("pointermove", (event) => {
    if (event.pointerId === activeStickPointer) {
      event.preventDefault();
      setTouchJoystick(event.clientX, event.clientY);
    }
  });
  const endStick = (event) => {
    if (event.pointerId === activeStickPointer) resetTouchJoystick();
  };
  mobileStick.addEventListener("pointerup", endStick);
  mobileStick.addEventListener("pointercancel", endStick);
  mobileStick.addEventListener("lostpointercapture", endStick);

  function bindMobileHold(button, start, stop) {
    let pointerId = null;
    const release = () => {
      if (pointerId === null) return;
      pointerId = null;
      stop();
    };
    mobileReleaseHandlers.add(release);
    button.addEventListener("pointerdown", (event) => {
      if (!settingsOverlay.hidden || pointerId !== null) return;
      event.preventDefault();
      pointerId = event.pointerId;
      button.setPointerCapture(event.pointerId);
      start();
    });
    const end = (event) => {
      if (event.pointerId === pointerId) release();
    };
    button.addEventListener("pointerup", end);
    button.addEventListener("pointercancel", end);
    button.addEventListener("lostpointercapture", end);
  }

  bindMobileHold(mobileFireButton, () => {
    if (characterMenu.open || characterMenu.waitingForTap) return;
    if (interiorState || (player.isInVehicle && !player.canDriveBy() && player.vehicle?.carId !== "tank")) return;
    const move = getCameraRelativeMoveDir(input, renderer.azimuth);
    if (!player.isInVehicle && move.moving) aimAssist.steering = Math.atan2(move.x, move.z);
    else if (aimAssist.lastTurn !== player.heading) aimAssist.steering = player.heading;
    pointerAim.fireHeld = true;
    attemptFire();
  }, () => { pointerAim.fireHeld = false; });
  bindMobileHold(mobileAscendButton, () => {
    touchHelicopterAscending = player.isInVehicle && player.vehicle?.carId === "helicopter";
  }, () => { touchHelicopterAscending = false; });
  bindMobileHold(mobileBrakeButton, () => {
    if (player.isInVehicle) input.brake = true;
    else if (player.jump()) sfxJump();
  }, () => { input.brake = false; });
  bindMobileHold(mobileHornButton, () => {
    if (player.isInVehicle) { input.horn = true; sfxHornStart(); }
  }, () => { input.horn = false; sfxHornStop(); });

  mobileAimZone.addEventListener("pointerdown", (event) => {
    if (!settingsOverlay.hidden || activeAimPointer !== null) return;
    if (captureCharacterTap(event)) return;
    event.preventDefault();
    activeAimPointer = event.pointerId;
    renderer.isOrbiting = true;
    renderer.noteManualOrbit();
    mobileAimZone.setPointerCapture(event.pointerId);
    mobileAimZone.dataset.lastX = String(event.clientX);
    mobileAimZone.dataset.lastY = String(event.clientY);
  });
  mobileAimZone.addEventListener("pointermove", (event) => {
    if (event.pointerId !== activeAimPointer) return;
    event.preventDefault();
    const lastX = Number(mobileAimZone.dataset.lastX);
    const lastY = Number(mobileAimZone.dataset.lastY);
    renderer.orbitBy(event.clientX - lastX, event.clientY - lastY);
    renderer.noteManualOrbit();
    mobileAimZone.dataset.lastX = String(event.clientX);
    mobileAimZone.dataset.lastY = String(event.clientY);
  });
  const endAim = (event) => {
    if (event.pointerId === activeAimPointer) {
      activeAimPointer = null;
      renderer.isOrbiting = gyroEnabled;
      renderer.noteManualOrbit();
    }
  };
  mobileAimZone.addEventListener("pointerup", endAim);
  mobileAimZone.addEventListener("pointercancel", endAim);
  mobileAimZone.addEventListener("lostpointercapture", endAim);

  mobileActionButton.addEventListener("click", () => {
    if (characterMenu.open) {characterMenu.confirm();return;}
    if (companionUi.partyMenuOpen) {companionUi.confirmPartyMenu();return;}
    if (paintGarage?.active) return;
    if (!npcUi.dialogueOpen && worldSpeech.companionTalking && atInteriorExit() && toggleInteriorInteraction(true))return;
    if (worldSpeech.advance() || isStreetTalkPending() || (!atInteriorExit() && companionUi.contextual()) ||
      toggleInteriorInteraction(true))return;
    if (!player.isInVehicle && openNearestShop()) return;
    if(!player.isInVehicle && !nearestNamedNpc(2.7) && characterMenu.openNearby())return;
    if (!player.isInVehicle && talkToNearestNpc()) return;
    toggleVehicleInteraction();
  });
  document.getElementById("mobileMenu").addEventListener("click", () => setSettingsOpen(true));
  document.getElementById("mobileChat").addEventListener("click", () => chat.toggle());

  // Orientation events are ignored while the menu is open. Rebase on the
  // first event after it closes so moving the phone in menus can't jump the camera.
  function handleGyroOrientation(event) {
    if (!Number.isFinite(event.alpha) || !Number.isFinite(event.beta) || !gyroEnabled) return;
    if (!settingsOverlay.hidden) {
      lastGyroOrientation = null;
      if (gyroAvailabilityTimer !== null) {
        clearTimeout(gyroAvailabilityTimer);
        gyroAvailabilityTimer = null;
        setGyroStatus("Gyro ready");
      }
      return;
    }
    if (gyroAvailabilityTimer !== null) {
      clearTimeout(gyroAvailabilityTimer);
      gyroAvailabilityTimer = null;
    }
    const current = { alpha: event.alpha, beta: event.beta };
    if (!lastGyroOrientation) {
      lastGyroOrientation = current;
      setGyroStatus("Gyro ready");
      return;
    }
    const deltaAlpha = ((current.alpha - lastGyroOrientation.alpha + 540) % 360) - 180;
    const deltaBeta = ((current.beta - lastGyroOrientation.beta + 540) % 360) - 180;
    lastGyroOrientation = current;
    renderer.orbitByAngles(
      -deltaAlpha * Math.PI / 180 * 0.75,
      deltaBeta * Math.PI / 180 * 0.6
    );
  }

  function setGyroStatus(message) {
    if (mobileGyroStatus) mobileGyroStatus.textContent = t(message);
    mobileGyroButton.title = t(message);
  }

  mobileGyroButton.addEventListener("click", async () => {
    if (gyroEnabled) {
      window.removeEventListener("deviceorientation", handleGyroOrientation);
      gyroEnabled = false;
      renderer.isOrbiting = false;
      lastGyroOrientation = null;
      if (gyroAvailabilityTimer !== null) {
        clearTimeout(gyroAvailabilityTimer);
        gyroAvailabilityTimer = null;
      }
      mobileGyroButton.textContent = t("Gyro off");
      mobileGyroCalibrateButton.disabled = true;
      mobileGyroButton.setAttribute("aria-pressed", "false");
      mobileGyroButton.setAttribute("aria-label", t("Enable gyro camera"));
      setGyroStatus("Gyro camera off");
      return;
    }

    const orientationApi = window.DeviceOrientationEvent;
    if (!orientationApi) {
      setGyroStatus("Motion sensor unavailable; swipe to orbit");
      return;
    }
    if (typeof orientationApi.requestPermission === "function") {
      try {
        const permission = await orientationApi.requestPermission();
        if (permission !== "granted") {
          setGyroStatus("Motion permission denied; swipe to orbit");
          return;
        }
      } catch (error) {
        console.warn("Could not request motion sensor permission.", error);
        setGyroStatus("Motion permission unavailable; swipe to orbit");
        return;
      }
    }
    gyroEnabled = true;
    renderer.isOrbiting = true;
    lastGyroOrientation = null;
    window.addEventListener("deviceorientation", handleGyroOrientation);
    mobileGyroButton.textContent = t("Gyro on");
    mobileGyroCalibrateButton.disabled = false;
    mobileGyroButton.setAttribute("aria-pressed", "true");
    mobileGyroButton.setAttribute("aria-label", t("Disable gyro camera"));
    setGyroStatus("Waiting for motion sensor...");
    gyroAvailabilityTimer = setTimeout(() => {
      gyroAvailabilityTimer = null;
      if (gyroEnabled && !lastGyroOrientation) {
        setGyroStatus("No motion data; swipe to orbit");
      }
    }, 2500);
  });

  mobileGyroCalibrateButton.addEventListener("click", () => {
    lastGyroOrientation = null;
    setGyroStatus(gyroEnabled ? "Gyro recalibrated; hold phone steady" : "Turn gyro on to use calibration");
  });
}

function setCameraMode(mode) {
  renderer.setMode(mode);
  if (btnThirdPerson) btnThirdPerson.classList.toggle("active", mode === "thirdPerson");
  if (btnFollow) btnFollow.classList.toggle("active", mode === "follow");
}

if (btnMovementStats) btnMovementStats.addEventListener("click", () => {
  measureMovement = !measureMovement;
  correctionCount = peakCorrection = 0;
  movementStats.hidden = !measureMovement;
  movementStats.textContent = "";
  btnMovementStats.classList.toggle("active", measureMovement);
  btnMovementStats.setAttribute("aria-pressed", String(measureMovement));
  renderer.renderer.info.autoReset = !measureMovement;
});

if (btnThirdPerson) btnThirdPerson.addEventListener("click", () => setCameraMode("thirdPerson"));
if (btnFollow) btnFollow.addEventListener("click", () => setCameraMode("follow"));
if (btnOverview) btnOverview.addEventListener("click", () => islandMap.toggle());

// Hand keyboard focus back to the game after using debugger controls,
// so WASD/space drive instead of re-triggering the focused button/select.
debuggerOverlay.addEventListener("click", (e) => {
  if (e.target?.tagName === "BUTTON") e.target.blur();
});
debuggerOverlay.addEventListener("change", (e) => {
  if (e.target?.tagName === "SELECT") e.target.blur();
});

worldTimeSelect.addEventListener("change", () => {
  const selectedTime = worldTimeSelect.value;
  if (selectedTime === "server") dayNight.setManualOverride(null);
  else dayNight.setManualOverride(Number(selectedTime));
});

// Native counter/cutscene shortcuts run first. The selected overlay gets the
// key before gameplay, even when a click leaves focus on the canvas.
const menuLayers = [
  { open: () => garageUI.isOpen(), close: garageUI.close, confirm: garageUI.confirmMenu },
  { open: () => islandMap.open, close: () => islandMap.setOpen(false) },
  { open: () => paintGarage?.active, close: () => paintGarage.cancelMenu(), confirm: () => paintGarage.confirmMenu() },
  { open: () => !settingsOverlay.hidden, close: () => setSettingsOpen(false), confirm: () => setSettingsOpen(false) },
  { open: () => chat.isVisible && isEditingMenuField(document.activeElement), close: () => chat.setVisible(false) },
  { open: () => missionChoiceUI?.isOpen, close: () => missionChoiceUI.close(), confirm: () => missionChoiceUI.confirmMenu() },
  { open: () => docksidePhone.isOpen, close: docksidePhone.close, confirm: docksidePhone.confirmMenu },
  { open: () => weaponWheel.isOpen, close: () => weaponWheel.close(), confirm: () => {
    if (weaponWheel.hovered && weaponWheel.select(weaponWheel.hovered)) weaponWheel.close();
  } },
  { open: () => npcUi.conversation || npcUi.storyOpen, close: () => npcUi.hideDialogue(), confirm: () => {
    if (!sfxDialogueAdvance()) { sfxUiClick("back"); npcUi.hideDialogue(); }
  } },
  { open: () => companionUi.partyMenuOpen, close: companionUi.closePartyMenu, confirm: companionUi.confirmPartyMenu, cycle: companionUi.cyclePartyMenu },
  { open: () => characterMenu.open, close: () => characterMenu.close(), confirm: characterMenu.confirm, cycle: characterMenu.cycle },
  { open: () => worldSpeech.talking || (isStreetTalkPending() && !pendingStreetTalk.cancelled),
    close: closeStreetTalk, confirm: () => {
      if (worldSpeech.companionTalking && atInteriorExit() && toggleInteriorInteraction())return;
      if (worldSpeech.advance() && !worldSpeech.talking) sfxUiClick("back");
    } },
  { open: () => companionUi.actionMenuOpen && !atInteriorExit(), close: companionUi.close,
    confirm: companionUi.confirmChoice,cycle:companionUi.cycleChoice },
  { open:()=>npcChat.focused,close:npcChat.hide,confirm:npcChat.hide },
];
const closePassiveOverlayOrPause = () => {
  if (companionUi.partyMenuOpen) companionUi.closePartyMenu();
  else if (companionUi.dismissible) companionUi.close();
  else if (!debuggerOverlay.hidden) debuggerOverlay.hidden = true;
  else if (chat.isVisible) chat.setVisible(false);
  else if (worldSpeech.ambientVisible) worldSpeech.dismiss();
  else setSettingsOpen(true);
};
window.addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() === "q" && !e.defaultPrevented && !e.isComposing && !e.ctrlKey && !e.altKey && !e.metaKey && !isEditingMenuField(e.target)) {
    const layer=menuLayers.find(item=>item.open());
    if((layer && (layer.cycle || interiorState)) || (interiorState && companionUi.dismissible)){
      e.preventDefault();e.stopImmediatePropagation();
      if(!e.repeat && layer?.cycle?.())sfxUiClick("confirm");
      return;
    }
  }
  if (e.key === "Escape" || e.key.toLowerCase() === "e") {
    // Menu keys click too, except layers that already sound on their own
    // (map, settings, weapon wheel) and dialogue confirm (fake speech).
    const layerIndex = menuLayers.findIndex((layer) => layer.open());
    const fallbackSounds = layerIndex === -1 &&
      (companionUi.partyMenuOpen || companionUi.dismissible || !debuggerOverlay.hidden || chat.isVisible || worldSpeech.ambientVisible);
    if (routeMenuKey(e, menuLayers, closePassiveOverlayOrPause) && !e.repeat) {
      const selfSounding = layerIndex === 1 || layerIndex === 3 || layerIndex === 7 ||
        ((layerIndex === 8 || layerIndex === 9) && e.key.toLowerCase() === "e");
      if (fallbackSounds || (layerIndex !== -1 && !selfSounding)) {
        sfxUiClick(e.key === "Escape" ? "menuClose" : "confirm");
      }
    }
  }
}, true);

window.addEventListener("keydown", (e) => {
  // Debugger is a passive top-left panel: driving/control stays live.
  if (paintGarage?.active || !settingsOverlay.hidden || garageUI.isOpen() || isEditingMenuField(e.target)) return;

  const k = e.key.toLowerCase();
  if (islandMap.open && k !== "m") return;
  if (k === "c" && !e.repeat) {
    sfxUiClick(chat.isVisible ? "menuClose" : "menuOpen");
    chat.toggle();
    return;
  }
  if (k === "w" || k === "arrowup") input.up = true;
  if (k === "s" || k === "arrowdown") input.down = true;
  if (k === "a" || k === "arrowleft") input.left = true;
  if (k === "d" || k === "arrowright") input.right = true;
  if (k === " ") {
    if (player.isInVehicle) {
      input.brake = true;
    } else {
      e.preventDefault();
      if (!e.repeat && player.jump()) sfxJump();
    }
  }
  if (k === "r" && !e.repeat && (!player.isInVehicle || player.canDriveBy())) {
    startReload();
  }
  if (k==="q" && !e.repeat && !e.defaultPrevented && !e.isComposing && !e.ctrlKey && !e.altKey && !e.metaKey &&
    interiorState && !shopMenu.open && !npcUi.conversation && !pendingInteriorExit &&
    !missionBlocksSocialMessages() && isBarInterior(interiorState.type)) {
    e.preventDefault();
    net.sendInteriorTransact("make_it_rain", crypto.randomUUID(), null);
    return;
  }
  if (k === "shift") input.sprint = true;
  if (k === "f" && !e.repeat) {
    if (!interiorState) toggleVehicleInteraction();
    updateWeaponHud();
    return;
  }
  if (k === "e" && !e.repeat && !e.isComposing && !e.ctrlKey && !e.altKey && !e.metaKey) {
    const foamCar = getFoamVehicle();
    if (foamCar) return requestFoamRepair(foamCar);
    if (getGarageVehicle()) {
      paintGarage?.open();
      return;
    }
    const spot = nearestAuthoredVehicleSpot();
    const door = nearestDoor();
    if (spot && (!door || spot.dist <= door.dist) && openAuthoredVehicleSpot()) return;
    if((atInteriorExit() || !companionUi.contextual()) && !toggleInteriorInteraction() &&
      !player.isInVehicle && !openNearestShop() && !(!nearestNamedNpc(2.7) && characterMenu.openNearby()))
      talkToNearestNpc();
    updateWeaponHud();
    return;
  }
  if (k === "t" && !e.repeat && isDevShortcutEnabled && !inLocalStoryPlaytest) net.sendDevSpawnCar();
  if (k === "p" && !e.repeat) openContacts();
  if (k === "j" && !e.repeat) {
    e.preventDefault();
    openCurrentMission();
  }
  if (k === "m" && !e.repeat) {
    islandMap.toggle();
  }
  if (k === "h" && !e.repeat && player.isInVehicle) {
    input.horn = true;
    sfxHornStart();
  }
});

window.addEventListener("keyup", (e) => {
  if (!settingsOverlay.hidden) return;
  const k = e.key.toLowerCase();
  if (k === "w" || k === "arrowup") input.up = false;
  if (k === "s" || k === "arrowdown") input.down = false;
  if (k === "a" || k === "arrowleft") input.left = false;
  if (k === "d" || k === "arrowright") input.right = false;
  if (k === " ") input.brake = false;
  if (k === "shift") input.sprint = false;
  if (k === "h") { input.horn = false; sfxHornStop(); }
});

window.addEventListener("blur", () => {
  if (isTouchDevice) clearTouchMovement();
  activeAimPointer = null;
  if (gyroEnabled) lastGyroOrientation = null;
  renderer.isOrbiting = gyroEnabled;
  input.up = false;
  input.down = false;
  input.left = false;
  input.right = false;
  input.brake = false;
  input.sprint = false;
  input.horn = false;
  pointerAim.fireHeld = false;
  sfxHornStop();
});

window.addEventListener("resize", () => renderer.resize());

const minimapRoads = getRoadLayout(regionMap).sampledRoads;
missionNav.setMap(regionMap, minimapRoads, world.colliders);

// Pre-render static island minimap base onto offscreen canvas for fast per-frame blit
const mmBase = document.createElement("canvas");
const mmOutline = renderer.overviewOutline;
const mmCenterX = mmOutline?.x ?? 0, mmCenterZ = mmOutline?.z ?? 0;
const mmHalfSpanX = mmOutline ? mmOutline.spanX / 2 + 32 : Math.max(165, getBridgeExtent(regionMap) + 12);
const mmHalfSpanZ = mmOutline ? mmOutline.spanZ / 2 + 32 : Math.max(72, (regionMap?.terrain?.halfWidth ?? 52) + 28);
const mmZoom = 1.3;

// Rasterize the touch map at its closer zoom, not by enlarging the tiny desktop
// overview. The device keeps a local, square-scale view; the one cached base
// stays bounded even for larger regions.
const mmTouchScale = mmZoom * Math.min(
  minimapCanvas.width / Math.min(mmHalfSpanX * 0.84, 210),
  2048 / (2 * Math.max(mmHalfSpanX, mmHalfSpanZ))
);
mmBase.width = isTouchDevice ? Math.ceil(2 * mmHalfSpanX * mmTouchScale) : Math.ceil(minimapCanvas.width * mmZoom);
mmBase.height = isTouchDevice ? Math.ceil(2 * mmHalfSpanZ * mmTouchScale) : Math.ceil(minimapCanvas.height * mmZoom);
const bCtx = mmBase.getContext("2d");
const mmScaleX = isTouchDevice ? mmTouchScale : mmBase.width / (mmHalfSpanX * 2);
const mmScaleZ = isTouchDevice ? mmTouchScale : mmBase.height / (mmHalfSpanZ * 2);

function worldToBaseMap(wx, wz) {
  return [
    mmBase.width * 0.5 + (wx - mmCenterX) * mmScaleX,
    mmBase.height * 0.5 + (wz - mmCenterZ) * mmScaleZ,
  ];
}

function worldToMap(wx, wz) {
  return [
    minimapCanvas.width * 0.5 + (wx - player.x) * mmScaleX,
    minimapCanvas.height * 0.5 + (wz - player.z) * mmScaleZ,
  ];
}

function drawStaticMinimap() {
  bCtx.fillStyle = "#2bb5b8";
  bCtx.fillRect(0, 0, mmBase.width, mmBase.height);

  // Use the exact authored terrain outline (including holes and offshore islets)
  // and road samples used by the 3D scene.
  const terrain = regionMap?.terrain;
  const polygon = terrain?.polygon;
  const outline = Array.isArray(polygon) && polygon.length >= 3
    ? polygon
    : [...island.northPts, ...island.southPts.slice().reverse()];
  const traceRing = (ring) => {
    if (!Array.isArray(ring) || ring.length < 3) return;
    ring.forEach(([x, z], idx) => {
      const [mx, my] = worldToBaseMap(x, z);
      if (idx === 0) bCtx.moveTo(mx, my);
      else bCtx.lineTo(mx, my);
    });
    bCtx.closePath();
  };
  bCtx.fillStyle = isRustHarbor ? "#797e55" : "#7dc243";
  bCtx.beginPath();
  traceRing(outline);
  for (const hole of terrain?.holes ?? []) traceRing(hole);
  for (const [outer, ...holes] of terrain?.islets ?? []) {
    traceRing(outer);
    for (const hole of holes) traceRing(hole);
  }
  bCtx.fill("evenodd");
  bCtx.strokeStyle = "#e8d7aa";
  bCtx.lineWidth = 1.5;
  bCtx.stroke();

  for(const walk of terrain?.walkways ?? []){
    bCtx.beginPath();
    walk.points.forEach(([x,z],i)=>{const [mx,my]=worldToBaseMap(x,z);if(i)bCtx.lineTo(mx,my);else bCtx.moveTo(mx,my);});
    bCtx.strokeStyle="#a79b7e";
    bCtx.lineWidth=.76;
    bCtx.stroke();
  }

  // Match the scene's authored road network instead of drawing the legacy grid.
  const roadScale = (mmScaleX + mmScaleZ) * 0.5;
  for (const { samples, width } of minimapRoads) {
    bCtx.beginPath();
    samples.forEach(([x, z], idx) => {
      const [mx, my] = worldToBaseMap(x, z);
      if (idx === 0) bCtx.moveTo(mx, my);
      else bCtx.lineTo(mx, my);
    });
    bCtx.strokeStyle = "#484d57";
    bCtx.lineWidth = Math.max(1, width * roadScale);
    bCtx.lineCap = "round";
    bCtx.lineJoin = "round";
    bCtx.stroke();
  }

  // Building footprints
  for (const fp of world.footprints) {
    const [mx, my] = worldToBaseMap(fp.x, fp.z);
    bCtx.fillStyle = fp.color;
    const width = isRustHarbor || isTouchDevice ? Math.max(1, fp.w * mmScaleX) : 5;
    const depth = isRustHarbor || isTouchDevice ? Math.max(1, fp.d * mmScaleZ) : 5;
    bCtx.fillRect(mx - width / 2, my - depth / 2, width, depth);
  }
}

drawStaticMinimap();

// Fullscreen island map (M): literal top-down render of the actual island
// (orthographic overview camera), traffic/NPCs/vehicles hidden,
// full-resolution rendering, name plates for missions / named NPCs / enterable
// interiors. SFX pause while it is open.
let mapWaypoint = null;
initResprayShowroomLink({accountId:authUser?.id,garageLocation,getRegion:()=>activeRegionId,onWaypoint:point=>{mapWaypoint=point;showPickupToast(t("Garage waypoint set")+" · "+point.name);}});
collectorGarageUI=createCollectorGarageUI({
  apiUrl:API_URL,getToken:()=>urlParams.get("offline")==="1"?null:window.__AUTH__?.token||getToken(),
  userId:authUser?.id,getRegion:()=>activeRegionId,getGarage:id=>authoredGarages.find(g=>g.id===id),
  onWaypoint:(point,closeMenu)=>{mapWaypoint=point;if(closeMenu)setSettingsOpen(false)},
  notify:showPickupToast,t,getLang:()=>GAME_LANGUAGE,
  onBalance:balance=>{document.getElementById("profileHeat").textContent=new Intl.NumberFormat("en-US").format(balance)},
});
const mapProjectedPoint = new THREE.Vector3();
const islandMap = new IslandMap({
  title: regionMap?.name || "Island Map",
  getMarkers() {
    const runner = createMissionRunner(activeRegionId);
    const missions = runner.catalog
      .map((mission) => {
        const anchor = runner.anchors[mission.steps[0].anchor];
        return anchor && { x: anchor.x, z: anchor.z, name: mission.title };
      })
      .filter(Boolean);
    const anchorById = new Map(buildingAnchors.map((a) => [a.id, a]));
    const shops = [];
    const homes = [];
    for (const door of interiorDoors) {
      const sign = anchorById.get(door.buildingId)?.signText;
      const name = sign
        ? sign.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
        : door.label;
      if (isHomeInterior(door.type)) homes.push({ x: door.x, z: door.z, name });
      else shops.push({ x: door.x, z: door.z, name });
    }
    for (const spot of [...authoredCustoms, ...authoredDealerships, ...accessibleGarages]) {
      (spot.propertyId ? homes : shops).push({ x: spot.x, z: spot.z, name: spot.label });
    }
    if (garageLocation) {
      shops.push({ ...garageLocation.approach, name: "Pay ’n Spray" });
    }
    const civicAssets = new Set([
      "house:fireStation", "house:policeStation", "house:hospital",
      "house:rh-intake",
    ]);
    const civic = (regionMap.objects || [])
      .filter((obj) => !obj.deleted && civicAssets.has(obj.assetType) &&
        Number.isFinite(obj.pos?.[0]) && Number.isFinite(obj.pos?.[2]))
      .map((obj) => ({ x: obj.pos[0], z: obj.pos[2], name: obj.name || "Civic building" }));
    const npcs = namedNpcBodies.map((b) => ({ x: b.x, z: b.z, name: b.name }));
    const ownedHomes = listProperties(regionMap, activeRegionId)
      .filter((p) => ownedPropertyIds.has(p.id))
      .map((p) => ({ x: p.x, z: p.z, name: p.name }));
    return { missions, shops, homes, ownedHomes, civic, npcs, player };
  },
  getNavigation: () => {
    const objective = getEffectiveMissionObjective() ?? companionUi.destination;
    return {
      waypoint: mapWaypoint,
      objective,
      route: missionNav.route(player, mapWaypoint ?? objective, { connectDestination: !mapWaypoint }),
    };
  },
  onWaypoint: (waypoint) => { mapWaypoint = waypoint; },
  project(wx, wz) {
    const v = mapProjectedPoint.set(wx, 0, wz).project(renderer.camera);
    return [(v.x * 0.5 + 0.5) * window.innerWidth, (-v.y * 0.5 + 0.5) * window.innerHeight];
  },
  getZoom: () => renderer.zoom,
  onPan(dx, dy) {
    // Convert screen px to world units through the ortho frustum height.
    const halfH = (renderer.orthoCamera.top - renderer.orthoCamera.bottom) / 2;
    const perPx = (halfH * 2) / window.innerHeight;
    renderer.overviewPan.x -= dx * perPx;
    renderer.overviewPan.z -= dy * perPx;
    renderer.clampOverviewPan();
  },
  onZoom(factor) {
    const minZoom = renderer.overviewOutline ? 1 : 0.5;
    renderer.zoom = Math.max(minZoom, Math.min(6, renderer.zoom * factor));
    renderer.clampOverviewPan();
  },
  onToggle(open) {
    sfxUiClick(open ? "menuOpen" : "menuClose");
    if (btnOverview) btnOverview.classList.toggle("active", open);
    if (open) {
      if (isTouchDevice) clearTouchMovement();
      input.up = input.down = input.left = input.right = false;
      input.brake = input.sprint = false;
      sfxHornStop();
      setCameraMode("overview");
      island.ocean.visible = false;
      island.setIsletsVisible(false);
      if (isletWorldGroup) isletWorldGroup.visible = false;
      worldVehicles.group.visible = false; // no traffic
      npcRenderer.group.visible = false;
      remotePlayers.group.visible = false;
      doorMarkers.setVisible(false);
      pickupWorld.setVisible(false);
      missionMarker.group.visible = false;
      player.group.visible = false;
    } else {
      setCameraMode("thirdPerson");
      island.ocean.visible = true;
      island.setIsletsVisible(true);
      if (isletWorldGroup) isletWorldGroup.visible = true;
      worldVehicles.group.visible = !interiorState;
      npcRenderer.group.visible = !interiorState;
      remotePlayers.group.visible = !interiorState;
      doorMarkers.setVisible(!interiorState);
      pickupWorld.setVisible(!interiorState);
      missionMarker.group.visible = !interiorState && Boolean(missionState?.run?.objective);
      player.group.visible = true;
    }
    if (sfxMaster && audioCtx) {
      sfxMaster.gain.setTargetAtTime(open ? 0 : sfxVolume, audioCtx.currentTime, 0.05);
    }
  },
});

function findTravisStoryCar() {
  const storyId = missionState?.storyVehicleId;
  if (storyId) {
    const live = worldVehicles.get(storyId);
    if (live) return live;
  }
  const paint = missionState?.storyPaint || WAKE_CAR_PAINT;
  return worldVehicles.list.find((v) =>
    v.carId === WAKE_CAR_ID &&
    (storyId ? v.netId === storyId : v.colorHex === paint) &&
    [VEHICLE_STATE.PARKED, VEHICLE_STATE.COASTING].includes(v.netState),
  ) || null;
}

function getEffectiveMissionObjective() {
  const run = missionState?.run;
  const storyCar = run?.missionId === TRAVIS_CAR_MISSION && run.status === "active"
    ? findTravisStoryCar()
    : null;
  return resolveNavigationObjective({
    run,
    storyVehicleId: missionState?.storyVehicleId ?? null,
    storyPaint: missionState?.storyPaint ?? null,
    storyVehiclePose: missionState?.storyVehiclePose ?? null,
    travisScene: missionState?.travisScene ?? null,
    isInVehicle: player.isInVehicle,
    vehicle: player.isInVehicle ? player.vehicle : null,
    storyCar,
  });
}

function drawMinimapOverlay() {
  if (interiorState || !hudSettings.minimap) return;
  const [playerBaseX, playerBaseY] = worldToBaseMap(player.x, player.z);
  mmCtx.fillStyle = "#2bb5b8";
  mmCtx.fillRect(0, 0, minimapCanvas.width, minimapCanvas.height);
  mmCtx.drawImage(mmBase, minimapCanvas.width * 0.5 - playerBaseX, minimapCanvas.height * 0.5 - playerBaseY);

  for (const npc of [
    ...npcManager.npcs.filter((n) => n.routineId === "police_patrol"),
    ...policeView.people.filter((n) => n.routineId === "police_patrol"),
  ]) {
    if (npc.inVehicle || npc.armed || npc.dead) continue;
    const [nx, ny] = worldToMap(npc.x, npc.z);
    mmCtx.fillStyle = npc.reaction ? "#ff6b6b" : "#60a5fa";
    mmCtx.fillRect(nx - 1.1, ny - 1.1, 2.2, 2.2);
  }

  const passengerId = missionState?.run?.objective?.passenger?.npcId;
  const hidesTravis = travisCinematics?.hidesTravis || missionState?.travisScene?.phase?.startsWith("travis_");
  for (const npc of namedNpcBodies) {
    if (npc.tier !== 2) continue;
    if (npc.npcId === passengerId) continue;
    if (hidesTravis && npc.npcId === "travis-philips") continue;
    if (wakeIntro?.playing && ["luana-caminos", "travis-philips"].includes(npc.npcId)) continue;
    const [nx, ny] = worldToMap(npc.x, npc.z);
    mmCtx.fillStyle = "#ffd166";
    mmCtx.fillRect(nx - 1.5, ny - 1.5, 3, 3);
  }

  if (policeView.last) {
    const [x,y] = worldToMap(policeView.last.x,policeView.last.z);
    mmCtx.strokeStyle = "#ffca54";
    mmCtx.beginPath();
    mmCtx.arc(x,y,7,0,Math.PI*2);
    mmCtx.stroke();
  }
  for (const rp of remotePlayers.getMarkers()) {
    const [rx, ry] = worldToMap(rp.x, rp.z);
    mmCtx.save();
    mmCtx.translate(rx, ry);
    mmCtx.rotate(-rp.heading + Math.PI);
    mmCtx.fillStyle = "#ef4444";
    mmCtx.strokeStyle = "#181c22";
    mmCtx.lineWidth = 1.2;
    mmCtx.beginPath();
    mmCtx.moveTo(0, -5);
    mmCtx.lineTo(3.5, 4);
    mmCtx.lineTo(-3.5, 4);
    mmCtx.closePath();
    mmCtx.fill();
    mmCtx.stroke();
    mmCtx.restore();
  }

  const navObjective = getEffectiveMissionObjective();
  const navTarget = navObjective ?? companionUi.destination;
  missionNav.drawMinimap(mmCtx, worldToMap, player, navTarget, mapWaypoint, { dashed: !player.isInVehicle });
  missionMarker.drawMinimap(mmCtx, worldToMap);
  if (navObjective?.redirectedToCar && !mapWaypoint) {
    drawWaypointPin(mmCtx, worldToMap, navObjective, 5, "#27afff");
  }
  if (raceFinish) raceMarker.drawMinimap(mmCtx, worldToMap);
  const [px, py] = worldToMap(player.x, player.z);

  mmCtx.save();
  mmCtx.translate(px, py);
  mmCtx.rotate(-player.heading + Math.PI);
  mmCtx.fillStyle = "#3b82f6";
  mmCtx.strokeStyle = "#181c22";
  mmCtx.lineWidth = 1.4;
  mmCtx.beginPath();
  mmCtx.moveTo(0, -5);
  mmCtx.lineTo(3.5, 4);
  mmCtx.lineTo(-3.5, 4);
  mmCtx.closePath();
  mmCtx.fill();
  mmCtx.stroke();
  mmCtx.restore();
}

function predictVehicleContacts(activeVehicle, simVehicles, input) {
  const prevPlayerDriven = activeVehicle.isPlayerDriven;
  activeVehicle.isPlayerDriven = true;
  try {
    for (let j = 0; j < simVehicles.length; j++) {
      const b = simVehicles[j];
      if (!b || b === activeVehicle) continue;
      const npcDrivenB = Boolean(npcManager?.isVehicleControlledByNpc?.(b.id));
      const prevNpcDrivenB = b.npcDriven;
      if (npcDrivenB) b.npcDriven = true;
      const bIsPlayerBike = isTwoWheeler(b) && isPlayerDrivenVehicle(b);
      const bIsNpcBike = isTwoWheeler(b) && isNpcDrivenVehicle(b);
      const pair = resolveVehiclePairCollision(activeVehicle, b, regionMap, world.colliders, input);
      b.npcDriven = prevNpcDrivenB;
      if (!pair.collided) continue;

      // Tank crush mirror (server does the same in resolveDrivenContacts).
      if (activeVehicle.carId === "tank" && b.carId !== "tank" &&
          Math.abs(activeVehicle.speed) > 2 && b.damage &&
          b.damage.stage !== "burning" && !b.damage.exploded) {
        applyDirectDamage(b, 99999);
        b.crushed = true;
        b.bumpVx = (b.bumpVx || 0) + pair.nx * 7;
        b.bumpVz = (b.bumpVz || 0) + pair.nz * 7;
        activeVehicle.speed *= 0.92;
        playVehicleSound("bump", 1.6);
      }

      activeVehicle.syncTransform();
      b.syncTransform?.();

      if (isTwoWheeler(b) && !bIsPlayerBike && pair.impactSpeed > 1.8) {
        npcManager?.ejectRiderFromCrash?.(b.id, pair.nx, pair.nz, pair.impactSpeed);
      }

      if (pair.impactSpeed > 3.2) {
        const massA = activeVehicle.spec?.mass ?? 1.2;
        const massB = b.spec?.mass ?? 1.2;
        applyImpactDamage(activeVehicle, pair.impactSpeed * Math.min(1.35, massB / Math.max(0.5, massA)));
        applyImpactDamage(b, pair.impactSpeed * Math.min(1.85, (massA / Math.max(0.5, massB)) * 1.25));

        const midX = (activeVehicle.x + b.x) * 0.5;
        const midZ = (activeVehicle.z + b.z) * 0.5;
        const fxScale = Math.min(2.0, pair.impactSpeed / 10);
        damageVfx.triggerCollisionSparks(midX, midZ, fxScale);
        if (!isTwoWheeler(activeVehicle)) {
          activeVehicle.suspension?.triggerImpact?.(fxScale * 0.85);
        }
        if (!bIsPlayerBike) {
          b.suspension?.triggerImpact?.(fxScale * 1.05 * (isTwoWheeler(b) ? 0.1 : 1));
        }
        if (pair.impactSpeed >= 5.0) {
          // pair.nx/nz points from activeVehicle -> b; compute frontal alignment for each car
          const afx = Math.sin(activeVehicle.heading || 0);
          const afz = Math.cos(activeVehicle.heading || 0);
          const frontA = afx * pair.nx + afz * pair.nz;
          activeVehicle.triggerImpactDeformation?.(pair.impactSpeed, renderer.scene, {
            nx: -pair.nx,
            nz: -pair.nz,
            frontFactor: frontA,
          });
          const bfx = Math.sin(b.heading || 0);
          const bfz = Math.cos(b.heading || 0);
          const frontB = -(bfx * pair.nx + bfz * pair.nz);
          b.triggerImpactDeformation?.(pair.impactSpeed, renderer.scene, {
            nx: pair.nx,
            nz: pair.nz,
            frontFactor: frontB,
          });
        }
        playVehicleSound("bump", fxScale);
      }
    }
  } finally {
    activeVehicle.isPlayerDriven = prevPlayerDriven;
  }
}

// Main game loop
let lastTime = performance.now();
let fpsFrameCount = 0;
let longFrameCount = 0;
let graphicsWindowInterrupted = true;
let lastClockMinute = -1;
let fpsLastUpdatedAt = lastTime;
let lastDrawAt = 0;
function tick(now) {
  requestAnimationFrame(tick);
  // Bound resume after a suspended tab, but keep real movement time at low FPS.
  const movementDt = Math.max(0, Math.min(NET_DEFAULTS.MAX_CATCHUP_SECONDS, (now - lastTime) / 1000));
  const dt = Math.min(0.1, movementDt);
  lastTime = now;
  if (captureUntil) {
    if (waitingForSpawn || now < captureUntil) return;
    hideCapture();
  }
  const playing = !windowBlurred && !document.hidden && settingsOverlay.hidden && !islandMap.open &&
    !interiorState && !paintGarage?.active && !wakeIntro?.playing && !missionState?.travisScene &&
    spawnSettledAt && now - spawnSettledAt > 2000;
  if (!playing) graphicsWindowInterrupted = true;
  const fpsElapsed = now - fpsLastUpdatedAt;
  if (fpsElapsed >= 500) {
    const fps = (fpsFrameCount * 1000) / fpsElapsed;
    fpsCounterEl.textContent = String(Math.round(fps));
    const validWindow = playing && !graphicsWindowInterrupted;
    // Draw-distance thresholds were calibrated around a 60 FPS budget.
    const distanceFps = fps * (60 / graphicsQuality.target);
    const changedDistance = autoDrawDistance.checked
      ? drawDistance.adjustForFps(distanceFps, validWindow ? fpsElapsed : 0)
      : null;
    if (changedDistance) applyDrawDistance(drawDistance.preset);
    const changedQuality = graphicsQuality.sample({
      fps,
      longFrameRatio: longFrameCount / Math.max(1, fpsFrameCount),
      elapsedMs: fpsElapsed,
      playing: validWindow && !changedDistance,
      // When distance sees acceptable average FPS, still let repeated hitches
      // lower visual effects even if the distance has not reached Near.
      allowReduction: !autoDrawDistance.checked || drawDistance.preset.id === 0 || distanceFps >= 50,
    });
    if (changedQuality) applyGraphicsQuality();
    if (measureMovement) {
      const calls = renderer.renderer.info.render.calls;
      movementStats.textContent = `${drawDistance.preset.buildingDist} m | ${calls} draws | ${net.pendingInputs.length} pending | ${correctionCount} corrections | peak ${(peakCorrection * 100).toFixed(1)} cm`;
    }
    fpsFrameCount = 0;
    longFrameCount = 0;
    graphicsWindowInterrupted = !playing;
    fpsLastUpdatedAt = now;
  }

  const activeVehicle = player.isInVehicle ? player.vehicle : null;
  const run = missionState?.run;
  paintGarage?.update({
    storyPhase: missionState?.travisScene?.phase,
    storyEligible: inWakeUpBroke && run?.missionId === TRAVIS_CAR_MISSION &&
      run.status === "active" && run.stepIndex === 1 && activeVehicle?.netId === missionState?.storyVehicleId &&
      !islandMap.open && !chat.isVisible,
  });
  const footControls = !activeVehicle && touchStickSprinting ? { ...input, sprint: true } : input;
  const vehicleControls = activeVehicle?.carId === "helicopter" && touchHelicopterAscending
    ? { ...input, sprint: true }
    : activeVehicle ? touchDriveInput(input, touchStick, activeVehicle.spec) : input;
  if (activeVehicle?.carId === "tank") {
    activeVehicle.targetTurretHeading = isTouchDevice
      ? (aimAssist.steering ?? activeVehicle.heading)
      : (pointerAim.hasPointer ? getPointerAimHeading() : activeVehicle.targetTurretHeading);
  }
  const baseInput = (wakeIntro?.playing || missionState?.travisScene || player.isEnteringVehicle)
    ? {}
    : activeVehicle
      ? (paintGarage?.active || activeVehicle.washLeft ? { brake: true } : vehicleControls)
      : { ...footControls, jump: Boolean(player.isJumping && player.jumpY > 0.25) };
  const activeInput = activeVehicle?.carId === "tank"
    ? { ...baseInput, turret: activeVehicle.targetTurretHeading }
    : baseInput;

  if (!interiorState) net.recordInput(activeInput, renderer.azimuth, movementDt);

  // Local prediction for the player-driven vehicle only; all other vehicles interpolate from server snapshots.
  const activeNetId = activeVehicle ? (activeVehicle.netId || 0) : 0;
  const simVehicles = getAllSimulatedVehicles();
  worldVehicles.updateRemote(dt, activeNetId, now);
  if (activeVehicle) {
    const prevActivePlayerDriven = activeVehicle.isPlayerDriven;
    activeVehicle.isPlayerDriven = true;
    let res;
    const step = 1 / NET_DEFAULTS.TICK_RATE;
    try {
      for (let left = movementDt; left > 1e-9; left -= step) {
        const result = activeVehicle.update(Math.min(step, left), activeInput, world.colliders, regionMap);
        if (result.exhaustLaunch === "burst") damageVfx.triggerExhaustLaunch(activeVehicle, 6);
        else if (result.exhaustLaunch === "trail") damageVfx.triggerExhaustLaunch(activeVehicle, 2);
        predictVehicleContacts(activeVehicle, simVehicles, activeInput);
        if (result.collided && (!res || result.impactSpeed > res.impactSpeed)) res = result;
        if (result.crashed) {
          res = { ...res, crashed: true };
          break;
        }
        if (result.inWater && !isWaterCapableVehicle(activeVehicle.spec)) {
          res = { ...res, inWater: true };
          break;
        }
      }
    } finally {
      activeVehicle.isPlayerDriven = prevActivePlayerDriven;
    }
    if (res?.crashed && !activeVehicle.damage?.exploded) {
      activeVehicle.damage.hp = 0;
      activeVehicle.damage.exploded = true;
      activeVehicle.damage.stage = "wrecked";
      activeVehicle.altitude = 0;
      activeVehicle.flightPhase = activeVehicle.carId === "helicopter" ? "grounded" : "water";
      activeVehicle.netState = VEHICLE_STATE.WRECKED;
      damageVfx.triggerExplosion(activeVehicle.x, activeVehicle.z, 10);
      playVehicleSound("explosion", 1.2);
      explosionShakeTimer = 0.48;
      explosionShakeMag = 0.55;
      player.exitVehicle(world.colliders, worldVehicles.list);
      expectedVehicleMode = player.isSwimming ? PLAYER_MODE.SWIMMING : PLAYER_MODE.ON_FOOT;
      pendingVehicleActionUntil = performance.now() + 250;
      net.sendVehicleExit();
      sfxHornStop();
      sfxEngineStop();
      if (lastUsedVehicle === activeVehicle) lastUsedVehicle = null;
      updateControlsHud();
      updateWeaponHud();
    } else if (res?.inWater && !isWaterCapableVehicle(activeVehicle.spec) && !activeVehicle.sinking) {
      activeVehicle.startSinking();
      const splashIntensity = Math.max(1.0, Math.min(1.6, Math.abs(activeVehicle.speed) / 10));
      damageVfx.triggerWaterSplash(activeVehicle.x, activeVehicle.z, splashIntensity);
      playVehicleSound("splash", splashIntensity);
      player.exitVehicle(world.colliders, worldVehicles.list);
      expectedVehicleMode = PLAYER_MODE.SWIMMING;
      pendingVehicleActionUntil = performance.now() + 250;
      net.sendVehicleExit();
      sfxHornStop();
      sfxEngineStop();
      if (lastUsedVehicle === activeVehicle) lastUsedVehicle = null;
      updateControlsHud();
      updateWeaponHud();
    } else if (res?.collided && res.impactSpeed > 4.2) {
      damageVfx.triggerCollisionSparks(
        activeVehicle.x - res.normalX * (activeVehicle.spec.radius * 0.7),
        activeVehicle.z - res.normalZ * (activeVehicle.spec.radius * 0.7),
        Math.min(1.8, res.impactSpeed / 12)
      );
      playVehicleSound("bump", Math.min(1.5, res.impactSpeed / 14));
    }
  }

  worldVehicles.updateYachtWakes(dt);

  // Record dual rear-tire skidmarks for the driven vehicle
  if (activeVehicle) {
    skidmarks.recordVehicle(activeVehicle, activeInput, dt);
  }
  skidmarks.update(dt);

  // Step fire countdowns, detonations & radial chain-reaction explosions!
  const explosionEvents = stepDamageAndExplosions(simVehicles, dt);
  for (let i = 0; i < explosionEvents.length; i++) {
    const ev = explosionEvents[i];
    damageVfx.triggerExplosion(ev.x, ev.z, ev.radius);
    playVehicleSound("explosion", 1.2);

    const explodedVeh = simVehicles.find((v) => v.id === ev.id);
    if (explodedVeh) {
      explodedVeh.speed = 0;
      explodedVeh.targetSpeed = 0;
      explodedVeh.bumpVx = 0;
      explodedVeh.bumpVz = 0;
      explodedVeh.netState = VEHICLE_STATE.WRECKED;
      npcManager?.ejectRiderFromCrash?.(explodedVeh.id, Math.cos(explodedVeh.heading || 0), -Math.sin(explodedVeh.heading || 0), 14);
    }

    const distToPlayer = Math.hypot(player.x - ev.x, player.z - ev.z);
    if (distToPlayer < 36) {
      explosionShakeTimer = 0.48;
      explosionShakeMag = Math.max(explosionShakeMag, 0.55 * (1 - distToPlayer / 40));
    }

    // Safely eject player if their current car explodes so they are never stuck!
    if (player.isInVehicle && player.vehicle && player.vehicle.id === ev.id) {
      player.exitVehicle(world.colliders, worldVehicles.list);
      net.sendVehicleExit();
      sfxHornStop();
      sfxEngineStop();
      if (lastUsedVehicle === ev) lastUsedVehicle = null;
      updateControlsHud();
      updateWeaponHud();
    }
  }

  const allVehicles = getAllEnterableVehicles();
  const footInput = (wakeIntro?.playing || missionState?.travisScene || shopMenu.open) ? {} : footControls;
  if (interiorState?.cast && !pendingInteriorExit) {
    net.recordInteriorInput(footInput,renderer.azimuth,movementDt,player.speed > 0);
  }
  const playerState = player.update(movementDt, player.isInVehicle ? activeInput : footInput, {
    azimuth: renderer.azimuth,
    colliders: interiorState?.obstacles ?? world.colliders,
    vehicles: interiorState ? [] : worldVehicles.list,
    enterable: interiorState ? [] : allVehicles,
  });
  const districtPosition = player.isInVehicle && player.vehicle ? player.vehicle : player;
  updateDistrictHud(districtPosition.x, districtPosition.z, now);

  if (!interiorState) {
    doorMarkers.update(player,55,now);
    pickupWorld.update(dt, player, (pickup) => net.sendPickupClaim(pickup.id), {
      canClaim: !player.isInVehicle && !player.isSwimming,
    });
  }
  interiorWorld.tick(dt, player, renderer.azimuth);
  if(playerCompanionEmote){
    if(playerCompanionEmote.visitId!==(interiorState?.visitId??null) ||
      player.isInVehicle || player.isSwimming || player.isJumping || player.speed>.50 ||
      missionBlocksSocialMessages() || !companionUi.hasParty ||
      !activeCompanionEmote(playerCompanionEmote.clip,performance.now()/1000,player.npc,
        {seated:Boolean(interiorState?.dateScene?.seated && player.group.position.y>.42)}))
      playerCompanionEmote=null;
  }

  const garageVehicle = !paintGarage?.active ? getGarageVehicle() : null;
  const foamCar = !paintGarage?.active && getFoamVehicle();
  if (mobilePaintButton) {
    mobilePaintButton.hidden = !garageVehicle && !foamCar || !!activeVehicle?.washLeft;
    const label = t(foamCar ? `REPAIR $${FOAM_PRICE}` : "PAINT");
    if (mobilePaintButton.textContent !== label) {
      mobilePaintButton.textContent = t(label);
      mobilePaintButton.setAttribute("aria-label", label);
    }
  }
  const authoredSpot = !garageVehicle && !foamCar ? nearestAuthoredVehicleSpot() : null;
  if (mobileOwnershipButton) {
    mobileOwnershipButton.hidden = !authoredSpot;
    if (authoredSpot) {
      mobileOwnershipButton.textContent = t(authoredSpot.mode === "customs" ? "CUSTOMS" : authoredSpot.mode === "dealership" ? "AUTO SALES" : "GARAGE");
      mobileOwnershipButton.setAttribute("aria-label", authoredSpot.spot.label);
    }
  }
  const conversation = npcUi.conversation;
  if (conversation) {
    const nearby = conversation.venue
      ? interiorState && interiorPrompt()?.actor === conversation.card
      : !interiorState && nearestNamedNpc()?.npcId === conversation.npcId;
    if (!nearby) npcUi.hideDialogue();
  }
  companionUi.update();
  if (interactPrompt) {
    const prompt = interiorPrompt();
    const near = prompt ? null : nearestDoor();
    const nearby = playerState.nearbyVehicle;
    const vehicleDist = nearby ? Math.hypot(player.x - nearby.x, player.z - nearby.z) : Infinity;
    const npc = !interiorState && !player.isInVehicle && (!isTouchDevice || !nearby) ? nearestNamedNpc() : null;
    const ambient = !npc && !interiorState && !player.isInVehicle ? nearestAmbientNpc() : null;
    const shopNear = !near && !authoredSpot ? nearestShop() : null;
    if (standMenu.open && (!shopNear || shopNear.anchor.id !== standMenu.anchorId)) standMenu.close();
    let text = null;
    let mobileLabel = null;
    let vehicleEnterPrompt = false;
    let sideNpcPos = null;
    let sideNpcId = null;
    if (worldSpeech.talking && !(worldSpeech.companionTalking && prompt?.kind==="exit")) {
      mobileLabel = worldSpeech.hasNext ? "NEXT" : "CLOSE";
    } else if (player.isInVehicle && player.vehicle?.engineLocked) {
      text = viceKeyText(wakeText(isTouchDevice ? "wake.car.deadTouch" : "wake.car.dead"));
      mobileLabel = "EXIT";
    } else if (activeVehicle?.washLeft) {
      text = activeVehicle.washLeft > 1 ? "Sudden Foam - Washing..." : "Sudden Foam - Rinsing...";
    } else if (foamCar) {
      text = isTouchDevice ? "SUDDEN FOAM" : `E: Repair car ($${FOAM_PRICE})`;
    } else if (garageVehicle) {
      text = isTouchDevice ? "PAY ’N SPRAY" : "E: Pay ’n Spray";
    } else if (prompt?.kind!=="exit" && companionUi.indoorContextReady) {
      // The date card already shows the price and E/Q. Don't also tell
      // the player to open the unrelated ordinary shop at this counter.
      if(isTouchDevice)mobileLabel=companionText("date_options");
    } else if (prompt) {
      text = prompt.text;
      mobileLabel = npcUi.conversation ? (npcUi.conversation.remaining?.length ? "NEXT" : "CLOSE")
        : prompt.kind==="exit" ? "LEAVE" : prompt.kind==="companion" ? companionText("open_companion_menu")
          : prompt.kind==="talk" ? "TALK" : prompt.kind==="rain" ? "RAIN" : "SHOP";
      if (!isTouchDevice && prompt.kind === "talk" && isSidePromptNpc(prompt.actor)) {
        sideNpcPos = getInteriorActorWorldPos(prompt.actor);
      }
    } else if (authoredSpot && (!near || authoredSpot.dist <= near.dist)) {
      text = isTouchDevice ? authoredSpot.spot.label : `E: ${authoredSpot.spot.label}`;
    } else if (near && (!isTouchDevice || near.dist <= vehicleDist)) {
      text = `Press E to enter ${near.door.label}`;
      mobileLabel = "ENTER";
    } else if (nearby && !npc) {
      text = isTouchDevice ? `ENTER: ${getVehicleShortName(nearby)}` : `F to enter ${getVehicleShortName(nearby)}`;
      mobileLabel = `ENTER ${getVehicleShortName(nearby)}`;
      vehicleEnterPrompt = true;
    } else if (shopNear) {
      text = isTouchDevice ? `SHOP: ${shopNear.shop.label}` : `E: Shop at ${shopNear.shop.label}`;
      mobileLabel = "SHOP";
    } else if (npc) {
      text = isTouchDevice ? `TALK: ${npc.name}` : inWakeUpBroke
        ? viceKeyText(wakeText("wake.talk", { name: npc.name })) : `E to talk: ${npc.name}`;
      mobileLabel = "TALK";
      if (!isTouchDevice && isSidePromptNpc(npc)) {
        sideNpcPos = getOutdoorNpcWorldPos(npc);
        sideNpcId = npc.id;
      }
    } else if (!characterMenu.open && characterMenu.nearby) {
      mobileLabel=companionText("open_companion_menu");
      text=isTouchDevice?mobileLabel:"E · "+mobileLabel;
    } else if (ambient && !near && !authoredSpot) {
      text = isTouchDevice ? `TALK: ${t(npcLabelForPreset(ambient.presetId))}`
        : `E to talk: ${t(npcLabelForPreset(ambient.presetId))}`;
      mobileLabel = "TALK";
      if (!isTouchDevice && isSidePromptNpc(ambient)) {
        sideNpcPos = getOutdoorNpcWorldPos(ambient);
      }
    }
    const dialogueOpen = npcUi.dialogueOpen || npcChat.focused || worldSpeech.talking;
    if (sideNpcPos && dialogueOpen) {
      text = null;
      sideNpcPos = null;
      sideNpcId = null;
    }
    let activeSideNpcTagId = null;
    if (text && !(isTouchDevice && vehicleEnterPrompt)) {
      renderInteractPrompt(interactPrompt, text);
      if (sideNpcPos && positionInteractPromptBesideNpc(sideNpcPos)) {
        activeSideNpcTagId = sideNpcId;
      } else {
        interactPrompt.classList.remove("interact-prompt--floating");
        interactPrompt.style.transform = "";
      }
      interactPrompt.classList.remove("hidden");
    } else {
      interactPrompt.classList.add("hidden");
    }
    for (const [id, tag] of namedNpcTags) {
      tag.visible = id !== activeSideNpcTagId;
    }
    if (isTouchDevice) mobileActionButton.classList.toggle("vehicle-available", vehicleEnterPrompt);
    if (isTouchDevice && mobileLabel) {
      if (vehicleEnterPrompt) {
        if (!mobileActionButton.firstElementChild) {
          const action = document.createElement("span");
          const name = document.createElement("span");
          action.textContent = t("ENTER");
          name.className = "mobile-action-vehicle-name";
          mobileActionButton.replaceChildren(action, name);
        }
        mobileActionButton.lastElementChild.textContent = getVehicleShortName(nearby);
      } else {
        mobileActionButton.textContent = t(mobileLabel);
      }
      mobileActionButton.setAttribute("aria-label",text?.split(" • ").map(segment=>t(segment)).join(" • ")??t(mobileLabel));
    } else if (isTouchDevice) {
      mobileActionButton.textContent = t(player.isInVehicle ? "EXIT" : "ENTER");
      mobileActionButton.setAttribute("aria-label", t(player.isInVehicle ? "Exit vehicle" : "Enter nearby vehicle"));
    }
  }

  foamWash.update(simVehicles, dt, activeVehicle, () => showPickupToast("Car repaired"));
  damageVfx.syncVehicles(simVehicles, dt);
  damageVfx.update(dt);

  npcManager.update(dt, {
    player,
    trafficVehicles: simVehicles,
    activePlayerVehicleId: activeVehicle ? activeVehicle.id : null,
    onNpcHit: ({ killed }) => {
      sfxHitNpc(killed);
    },
  });
  policeView.update(dt, now, renderer.camera, nightLights.lampFactor);
  syncNamedNpcs(now, dt);
  tickPairedCompanion(now);
  missionMarker.tick(dt, player);
  if (docksideLoader) {
    const van = player.isInVehicle ? player.vehicle
      : worldVehicles.list.find((v) => v.carId === DOCKSIDE_CAR_ID && v.colorHex === DOCKSIDE_CAR_COLOR);
    docksideLoader.tick(dt, van ? { x: van.x, z: van.z, heading: van.heading } : null);
  }
  if (missionChoiceUI) {
    const run = settingsOverlay.hidden && !wakeIntro?.playing && !interiorState ? missionState?.run : null;
    missionChoiceUI.update(run, player, run?.objective?.kind === "choice"
      ? missionState?.catalog?.find(({ id }) => id === run.missionId)?.giver : null);
  }
  docksidePhone?.refreshAvailability();
  if (docksideCarMarker) {
    const run = missionState?.run;
    const stealCaminbro = run?.missionId === TRAVIS_CAR_MISSION && run.status === "active" && run.stepIndex < 3;
    const inStoryCar = isDrivingTravisCar({
      isInVehicle: player.isInVehicle,
      vehicle: player.isInVehicle ? player.vehicle : null,
      storyVehicleId: missionState?.storyVehicleId ?? null,
      storyPaint: missionState?.storyPaint ?? null,
    });
    const needTravisCar = stealCaminbro && !inStoryCar;
    const needDocksideVan = !player.isInVehicle &&
      run?.missionId === DOCKSIDE_MISSION && run.status === "active" &&
      run.objective?.dockside?.stage === "van";
    const car = !wakeIntro?.playing && !missionState?.travisScene && (needTravisCar || needDocksideVan)
      ? (needTravisCar ? findTravisStoryCar() : worldVehicles.list.find((v) =>
        v.carId === DOCKSIDE_CAR_ID &&
        v.colorHex === DOCKSIDE_CAR_COLOR &&
        [VEHICLE_STATE.PARKED, VEHICLE_STATE.COASTING].includes(v.netState),
      ))
      : null;
    docksideCarMarker.update(car, car ? surfaceHeight(car.x, car.z, regionMap) : 0, now);
  }

  remotePlayers.update(dt, (vid) => worldVehicles.get(vid));

  // Keep touch movement direction separate from the last assisted turn,
  // so snapping the gun cannot recursively widen the target cone.
  if (isTouchDevice) {
    const move = getCameraRelativeMoveDir(footInput, renderer.azimuth);
    if (!player.isInVehicle && move.moving) aimAssist.steering = Math.atan2(move.x, move.z);
    else if (aimAssist.lastTurn !== player.heading || player.isInVehicle) aimAssist.steering = player.heading;
  }
  const equipped = WEAPONS_BY_ID[loadout.selected];
  const canFireNow =
    !captureUntil && !interiorState && !weaponWheel.isOpen && settingsOverlay.hidden &&
    !characterMenu.open && !characterMenu.waitingForTap &&
    !paintGarage?.active && renderer.mode !== "overview" && !player.isSwimming &&
    (!player.isInVehicle || player.canDriveBy() || inTank());

  if (!canFireNow || equipped?.category === "melee" || inTank()) {
    aimAssist.preview = null;
    aimAssist.mobileLock = null;
    aimAssist.refreshAt = 0;
  } else if (now >= aimAssist.refreshAt) {
    // Recheck on the actual shot as well, so this UI cadence never decides hits.
    aimAssist.preview = previewArcadeAim(equipped);
    aimAssist.refreshAt = now + 55;
  }
  if (canFireNow && pointerAim.fireHeld && (isTouchDevice || pointerAim.hasPointer)) {
    const heading = aimAssist.preview?.heading ?? (isTouchDevice
      ? (aimAssist.steering ?? player.heading) : getPointerAimHeading());
    turnToShot(heading, false);
  } else {
    player.setAimState({ active: false });
  }

  if (canFireNow && pointerAim.fireHeld && (inTank() || (equipped
    && (equipped.auto || (isTouchDevice && equipped.category !== "melee" && !equipped.explosive))))) {
    attemptFire();
  }
  if (inTank() && weaponStatusEl) {
    const status = t(now < tankCannonReadyAt ? "RELOADING..." : "CANNON READY");
    if (weaponStatusEl.textContent !== status) weaponStatusEl.textContent = status;
  }

  // Timed reload progress & character reload animation
  if (reloadState) {
    reloadState.elapsed += dt;
    const pct = Math.min(1, reloadState.elapsed / Math.max(0.01, reloadState.duration));
    player.setReloadProgress(pct);
    if (reloadState.elapsed >= reloadState.duration) {
      reloadWeapon(loadout, reloadState.weaponId);
      reloadState = null;
      player.setReloadProgress(0);
    }
    updateWeaponHud();
  }

  const lock = aimAssist.preview?.target;
  const lockScreen = lock && !lock.ref?.dead && projectAimLock(
    { ...lock, x: lock.ref?.x ?? lock.x, z: lock.ref?.z ?? lock.z, heading: lock.ref?.heading ?? lock.heading },
    canvas.getBoundingClientRect(),
  );
  shootingFx.setAimLock(lockScreen);

  // Dynamic crosshair reticle
  const activeBloom = equipped ? getWeaponBloom(loadout, equipped.id, performance.now()) : 0;
  shootingFx.setReticleState({
    visible: Boolean(canFireNow && pointerAim.hasPointer && !isTouchDevice && !lockScreen),
    spread: (equipped?.spread || 0) + activeBloom,
    isMelee: isMeleeWeapon(loadout.selected),
  });

  updateSfx(dt, activeInput);
  shootingFx.update(dt, () => buildCombatTargets(player.isInVehicle ? player.vehicle?.id : null));
  const shake = shootingFx.getShakeOffset();
  let expX = 0;
  let expY = 0;
  if (explosionShakeTimer > 0) {
    explosionShakeTimer = Math.max(0, explosionShakeTimer - dt);
    const amp = explosionShakeMag * (explosionShakeTimer / 0.48);
    expX = (Math.random() - 0.5) * 2 * amp;
    expY = (Math.random() - 0.5) * 2 * amp;
    if (explosionShakeTimer <= 0) explosionShakeMag = 0;
  }
  renderer.setShakeOffset(shake.offsetX + expX, shake.offsetY + expY);

  // The shown room outlives its visit briefly during the exit fade.
  const roomAtmos = interiorWorld.atmosphere;
  const timeState = dayNight.update(dt, roomAtmos?.background);
  if (roomAtmos?.sunIntensity !== undefined) {
    renderer.sunLight.color.setHex(roomAtmos.sunColor);
    renderer.sunLight.intensity = roomAtmos.sunIntensity;
    if (renderer.sunLight.shadow && "intensity" in renderer.sunLight.shadow) {
      renderer.sunLight.shadow.intensity = 0.45;
    }
    renderer.hemiLight.intensity = roomAtmos.hemiIntensity;
  }
  updateMusicTrack(timeState.worldTime);
  updateMusicFade();
  worldVehicles.updateCloseups(dt, player, activeVehicle,
    renderer.mode === "overview" || !graphicsQuality.profile.stockCloseups);
  harborAfterDark?.update(dt,timeState.worldTime,renderer.target);
  harborAfterDark?.updateAudio(audioCtx,sfxMaster,player,timeState.worldTime);
  const minutes = Math.floor(timeState.worldTime * 24 * 60) % (24 * 60);
  if (minutes !== lastClockMinute) {
    lastClockMinute = minutes;
    worldClock.textContent = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  }
  const vehicleSpeed = player.isInVehicle && player.vehicle ? player.vehicle.speed : 0;
  const targetY = hasTerrainGrade(regionMap)
    ? (player.isInVehicle && player.vehicle ? player.vehicle.group.position.y : player.y)
    : (player.isInVehicle && player.vehicle ? (player.vehicle.altitude || 0) : 0);
  const cinematic = wakeIntro?.playing || travisCinematics?.playing;
  renderer.updateCamera(player.x, player.z, dt, player.heading, !player.isInVehicle, vehicleSpeed, targetY, cinematic, {
    autoFollowWalk: isTouchDevice,
    isAiming: Boolean(pointerAim.fireHeld),
    moveSpeed: player.speed || 0,
  });
  wakeIntro?.update(now, Boolean(initialWelcomeDone && document.getElementById("loadingScreen")?.hidden &&
    missionState?.run?.missionId === WAKE_UP_BROKE && missionState.run.objective?.kind === "intro"));
  if (wakeIntro?.finished && missionState?.run?.missionId === WAKE_UP_BROKE
      && !missionState.wakeUpBroke?.completed && now - lastIntroAck >= 1200
      && net.sendMissionAction("finish_intro", WAKE_UP_BROKE)) lastIntroAck = now;
  travisCinematics?.update(now, missionState);
  if (drawDistance.advanceHaze(dt)) applyDrawDistance(drawDistance.preset);
  renderer.setCoastalHaze(drawDistance.hazeDistance);
  drawDistance.update(renderer.target.x, renderer.target.z, {
    isOverview: renderer.mode === "overview",
    vehicles: worldVehicles.list,
    activeVehicle,
    npcEntries: npcRenderer.entries,
    remotePlayers: remotePlayers.players,
  });
  for (const foliage of foliageBatches) foliage.flush();
  nightLights.update(dt, {
    worldTime: timeState.worldTime,
    camera: renderer.camera,
    player,
    input: activeInput,
    vehicles: worldVehicles.list,
    isNpcControlled: (id) => npcManager.isVehicleControlledByNpc(id),
    wantedStars: policeView.wantedStars,
    extraSirenVehicles: policeView.getActiveSirenRigs(),
  });
  skyWeather.update(dt, renderer.camera, { isOverview: renderer.mode === "overview" });
  island.water.update(dt, renderer.camera);
  // Visible but unfocused window: keep sim/network at full rate, draw at
  // ~10 FPS so a backgrounded game doesn't burn GPU. Hidden tabs already
  // get no rAF at all from the browser.
  const skipDraw = windowBlurred && now - lastDrawAt < 100;
  if (!skipDraw) {
    if (lastDrawAt && now - lastDrawAt > (graphicsQuality.target === 30 ? 1600 / 30 : 1000 / 30)) longFrameCount++;
    lastDrawAt = now;
    const navDestination = mapWaypoint ?? getEffectiveMissionObjective() ?? companionUi.destination;
    const showRoute = !interiorState && !islandMap.open && settingsOverlay.hidden && navDestination &&
      !cinematic && !document.body.classList.contains("game-ui-hidden");
    const navRoute = showRoute
      ? missionNav.route(player, navDestination, { connectDestination: !mapWaypoint })
      : null;
    const cue = routeChevron.update({
      dt,
      roadStart: missionNav.cached?.roadStart,
      route: navRoute,
      x: player.x,
      z: player.z,
      speed: player.isInVehicle ? (player.vehicle?.speed || 0) : (player.speed || 0),
      azimuth: renderer.azimuth,
      onFoot: !player.isInVehicle,
    });
    turnMarkers.update(player.isInVehicle && renderer.mode !== "overview" && cue ? navRoute : null,
      player.x, player.z, missionNav.cached?.roadStart);
    // The walking trail continues to the pin even after the HUD arrow fades.
    walkingTrail.update(!player.isInVehicle && !player.isSwimming && renderer.mode !== "overview" ? navRoute : null,
      player.x, player.z);
    animateFerrisWheels(now, nightLights.lampFactor);
    if (activeShadowMode === "contact") {
      if (interiorState || renderer.mode === "overview") contactShadows.hide();
      else contactShadows.update(renderer.target, player, worldVehicles.list, npcRenderer.entries);
    }
    if (measureMovement) {
      const { info } = renderer.renderer;
      const autoReset = info.autoReset;
      info.autoReset = false;
      info.reset();
      try {
        renderer.render();
      } finally {
        // Report all passes, not just the last native-resolution sign pass.
        info.autoReset = autoReset;
      }
    } else {
      renderer.render();
    }
    fpsFrameCount++;
  }
  if (spawnSettledAt && !renderedAfterSpawn) {
    renderedAfterSpawn = true;
    tryResolveGameReady();
  }
  if (!skipDraw) {
    updateNameTags(renderer.camera, player);
    if (characterMenu.open && companionUi.partyMenuOpen) characterMenu.close(false);
    characterMenu.update(now);
    worldSpeech.update(renderer.camera,player,{
      enabled:(!interiorState || Boolean(interiorState.cast)) && !pendingInteriorDoor && !pendingInteriorExit &&
        settingsOverlay.hidden && !islandMap.open && renderer.mode!=="overview" && !cinematic &&
        !paintGarage?.active && !shopMenu.open && !standMenu.open && !docksidePhone.isOpen,
      allowNpc:!interiorState && !missionBlocksSocialMessages() && !companionUi.hasParty,
      allowCompanion:!missionBlocksSocialMessages() && companionUi.hasParty,
      blockPrimary:npcUi.dialogueOpen || npcUi.storyOpen,
      blockAmbient:!routeChevron.el.hidden,
    });
  }

  if (!isTouchDevice) {
    const currentSpeed = player.isInVehicle ? player.vehicle.speed : player.speed || 0;
    speedOut.textContent = Math.round(Math.abs(currentSpeed) * 2.4);
    if (speedUnit) speedUnit.textContent = "MPH";
  }
  updateVehicleHud(player.isInVehicle ? player.vehicle : null);
  if (!skipDraw) {
    drawMinimapOverlay();
    const spot=companionUi.spot;
    companionSpotRing.visible=Boolean(interiorState && spot);
    if(spot && interiorState)companionSpotRing.position.set(spot.x,.03,spot.z);
    const companionDestination=companionUi.destination;
    const storyObjective=getEffectiveMissionObjective();
    companionMarker.update(!interiorState && !mapWaypoint && !missionState?.run?.objective && companionDestination
      ? {objective:{...companionDestination,radius:1.5,kind:"reach",role:"dropoff"}} : null);
  }
}

setLoadProgress(88, urlParams.get("offline") === "1" ? "Starting solo..." : "Connecting to the server...");
let soloRoom = null;
if (urlParams.get("offline") === "1") {
  const { connectSolo } = await import("./solo.js");
  soloRoom = await connectSolo(net, regionMap, activeRegionId);
  // The building viewer can start an isolated playtest even on a map that
  // lacks this business. Leaving the room returns to the normal solo spawn.
  const type = urlParams.get("interior");
  if (Object.hasOwn(INTERIOR_TYPES,type)) {
    const doorId = "playtest:" + type;
    soloRoom.doorsById.set(doorId,{doorId,type,x:player.x,z:player.z,exitHeading:player.heading});
    net.sendInteriorEnter(doorId);
    soloRoom.doorsById.delete(doorId);
  }
} else {
  net.connect();
}
armSpawnWatchdog();
requestAnimationFrame(tick);

// Localhost-only QA hook: lets headless checks teleport/talk/screenshot
// without synthetic walking. Never exposed on the production host.
if (["localhost", "127.0.0.1"].includes(location.hostname) || location.hostname.endsWith(".local") || location.hostname.endsWith(".test")) {
  window.__turboDebug = {
    player, net, npcUi, missionHud, namedNpcBodies, talkToNearestNpc, openContacts,
    ...(inDocksidePlaytest ? { docksideCarMarker, missionMarker } : {}),
    teleportToNpc(npcId) {
      const body = namedNpcBodies.find((b) => b.npcId === npcId);
      if (!body) return false;
      player.setPosition(body.x + 1.6, body.z + 1.6, Math.atan2(body.x - (body.x + 1.6), body.z - (body.z + 1.6)));
      const roomPlayer = net.soloRoom?.players.get(net.playerId);
      if (roomPlayer) { roomPlayer.x = body.x + 1.6; roomPlayer.z = body.z + 1.6; }
      return true;
    },
  };
}

// QA/debug hook, only with ?debug=1. Client-side only; the server still
// validates every enter/claim/transaction.
if (window.__turboDebug && urlParams.get("debug") === "1") {
  window.__TV_DEBUG__ = {
    player,
    net,
    renderer,
    async cityRenderCensus() {
      if (!localCityDiagnostics) throw new Error("Use a local offline debug session.");
      const { cityRenderCensus } = await import("./city-render-census.js");
      return cityRenderCensus(renderer, world.cullables);
    },
    async profileRender(rounds) {
      const { profileRender } = await import("./render-profile.js");
      return profileRender(island.ocean, world.cullables, rounds, foliageBatches);
    },
    doors: interiorDoors,
    pickups: worldPickups,
    collectibles: worldCollectibles,
    get interiorState() { return interiorState; },
    teleport(x, z, heading = 0) {
      player.setPosition(x, z, heading);
      const serverPlayer = soloRoom?.players.get(net.playerId);
      if (serverPlayer) {
        serverPlayer.x = x;
        serverPlayer.z = z;
        serverPlayer.heading = heading;
        soloRoom.grid.upsert(net.playerId, x, z);
      }
      renderer.target.set(x, 0.6, z);
      renderer.desiredTarget.copy(renderer.target);
    },
  };
}
