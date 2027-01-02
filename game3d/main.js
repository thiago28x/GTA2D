import { BEACH_WALKERS } from "../shared/beach-walkers.js";
import { AMBIENT_LIFE_HEARING, AMBIENT_LIFE_LINE_EVENT, ambientLineText } from "../shared/ambient-life-lines.js";
import { isWildlife } from "../shared/population-authoring.js";
import { gameText as t, GAME_LANGUAGE, setGameLanguage, translateGameMarkup } from "./game-ui-locale.js";
import { InteriorMenu, interiorFeedback } from "./interior-menu.js";
import { CasinoMenu, casinoFixtureAt, CASINO_TITLES } from "./casino-menu.js";
import { nearestArcadeCabinet, arcadePlayPose } from "../shared/arcade-cabinets.js";
import { createArcadeGame } from "../shared/arcade-games.js";
import { CasinoAudio } from "./casino-audio.js";
import {HomeFridgeMenu,fridgeText} from "./home-fridge-menu.js";
import {createHomeSeatController} from "./home-seat-controller.js";
import {HOME_SEAT_ACTION} from "../shared/home-seats.js";
import {HOME_FRIDGE_ACTION} from "../shared/home-storage.js";
import {HOME_TV_ACTION} from "../shared/home-tv.js";
import {homeTvPrompt,createHomeTvController} from "./home-tv-ui.js";
import {fridgeAt} from "../shared/home-routines.js";
import { WardrobeMenu } from "./wardrobe-menu.js";
import {COMPANION_WARDROBE_ACTION} from "../shared/companion-wardrobe.js";
import { WARDROBE_ACTION, wardrobeAt } from "../shared/home-wardrobe.js";
import {homeGuestText,homeInviteBlocked} from "./home-guest-copy.js";
import { homePropSpec } from "../shared/home-prop-catalog.js";
import { canTalk, interactionAt, residentColliders } from "../shared/interior-life.js";
import { withTravisOpeningAssets } from "../shared/travis-opening-layout.js";
import { HarborAfterDark } from "./harbor-after-dark.js";
import { RUST_HARBOR_ID } from "../shared/rust-harbor.js";
import * as THREE from "three";
import { OutdoorScene } from "./outdoor-scene.js";
import { configureWakeText, TRAVIS_CAR_MISSION, WAKE_CAR_ID, WAKE_CAR_PAINT, WAKE_UP_BROKE, wakeUpBrokeLocations, wakeText } from "../shared/wake-up-broke.js";
import { buildIslandTerrain } from "./island.js";
import {
  distanceToPolygonEdges2D,
  getMainRoadZ,
  hasTerrainGrade,
  isOnLandOrBridge,
  isPointInPolygon2D,
  surfaceHeight,
} from "../shared/island-math.js";
import { DEFAULT_REGION_ID, getRegion } from "../shared/regions.js";
import { fetchRegionMap } from "../shared/island-map-schema.js";
import { requestRegionMap } from "../shared/region-map-request.js";
import { districtAt, ZONE_BY_ID } from "../shared/island-zones.js";
import { getRoadLayout } from "../shared/road-furniture.js";
import { createFerrisAnimation } from "../buildings3d/ferris-wheel.js";
import { createGarageDoorController } from "./garage-doors.js";
import { setAnimatedPools } from "../buildings3d/pool-props.js";
import { batchStaticCity } from "./static-batches.js";
import { CameraCollision } from "./camera-collision.js";
import { batchFoliageInstances, batchSeededFoliage, batchSmallGroundFoliage } from "./foliage-instances.js";
import { setMeadowBender, clearMeadowBender } from "./meadow-grass.js";
import { createBeachCollectiblesView } from "./beach-collectibles-view.js";
import { HIVE_FALL_EVENT } from "../shared/honey-finds.js";
import { createWorldFruitTrees } from "./world-fruit-trees.js";
import { TREE_HIT_INTERVAL_MS } from "../shared/fruit-tree-config.js";
import { canShakeTree, FRUIT_TREE_EVENT } from "../shared/fruit-trees.js";
import { populateIslandWorld } from "./world.js";
import { WorldVehiclesManager } from "./world-vehicles.js";
import { NET_DEFAULTS, PLAYER_MODE, VEHICLE_STATE } from "../shared/protocol.js";
import { isWaterCapableVehicle } from "../shared/seaplane-physics.js";
import { VEHICLE_SPECS } from "../shared/vehicle-catalog.js";
import { createVehicleHud, getVehicleShortName } from "./vehicle-hud.js";
import { createTouchActionHud } from "./touch-action-hud.js";
import { mountMobileHud, mobileHudOwner, touchSpeechObstacles } from "./mobile-hud.js";
import { UserPlayer } from "./player.js";
import { resolveLookConfig } from "../shared/player-look.js";
import { NPC_PRESETS_BY_ID } from "../npcs3d/presets.js";
import { PixelGameRenderer } from "./renderer.js";
import { createRenderSettings } from "./render-settings.js";
import { ContactShadows } from "./contact-shadows.js";
import { NetClient, NET_STATE } from "./net.js";
import { mountVersionBanner } from "./version-banner.js";
import { MissionHUD } from "./mission-ui.js";
import { soloPropertyClient } from "../shared/session-housing.js";
import { propertyClient } from "./property-market.js";
import { validPropertyMarketStatus } from "./property-market-state.js";
import { propertySaleSignSites, availablePropertySignIds } from "../shared/property-sale-signs.js";
import { createPropertySaleSignWorld, propertySalePrompt } from "./property-sale-sign-world.js";
import { createDocksideChatter } from "./dockside-chatter.js";
import { createDocksidePhone } from "./dockside-phone.js";
import { createCharacterInteraction } from "./character-interaction.js";
import { createTravisCarCinematics } from "./travis-car-cinematics.js";
import { updateNamedNpcRoutines } from "./named-npc-routine.js";
import { createLuanaCompanion } from "./luana-companion.js";
import { atFoam, foamLocations, FOAM_PRICE } from "../shared/sudden-foam.js";
import { isRoadMissionCar } from "../shared/missions.js";
import { resprayGarage } from "../shared/pay-n-spray-location.js";
import { initResprayShowroomLink } from "./respray-showroom-link.js";
import { createPayNSpray, isAtPayNSpray } from "./pay-n-spray.js";
import { mountResprayStage } from "./respray-stage.js";
import { hdCarsEnabled, setHdCarsEnabled } from "./car-detail-setting.js";
import { isEditingMenuField, isPlainGameKey, routeMenuKey } from "./menu-keys.js";
import { createMissionChoiceUI } from "./mission-choice-ui.js";
import { missionInteractionLabel, visibleMissionInteraction, missionHandoffPhase } from "./mission-interaction.js";
import { MissionInteractionVisual, CurbsideMissionVisual } from "./mission-interaction-visual.js";
import {
  DOCKSIDE_MISSION, DOCKSIDE_NPC, DOCKSIDE_REGION, DOCKSIDE_CAR_ID, DOCKSIDE_CAR_COLOR,
  docksideLocations, marinaPlacementColliders,
} from "../shared/dockside-playtest.js";
import { NpcUI, findMeshPortraitBuilt } from "./npc-ui.js";
import { namedNpcs } from "../shared/npc-registry.js";
import { CrimeUI, loadLeaderboard } from "./crime-ui.js";
import { DocksideCarMarker, DocksideLoader, MissionMarker, OwnedGarageBayMarkers } from "./mission-world.js";
import { createWakeIntro } from "./wake-intro-scene.js";
import { listProperties } from "../shared/property-catalog.js";
import {
  alignVehicleInGarageBay,
  doesVehicleCrossGarageBay,
  findFreeGarageBay,
  resolveBuildingParkingBays,
  resolveDestinationParkingSpot,
} from "../shared/building-parking.js";
import { DoorMarkers } from "./door-markers.js";
import { HomeSeatVisual } from "./home-seat-visual.js";
import {localInteriorFollowDistance} from "./interior-room-focus.js";
import { createInteriorTransition } from "./interior-transition.js";
import { isBarInterior } from "./make-it-rain.js";
import { MakeItRainHUD } from "./make-it-rain-hud.js";
import { PickupWorld } from "./pickup-world.js";
import { pirateGang, PIRATE_CHEST_PREFIX } from "../shared/pirate-authoring.js";
import { pirateText } from "./pirate-copy.js";
import { derivePickups, POLICE_SIDEARM_DROP } from "../shared/pickups.js";

import { buildIslandClientLayout, buildIslandStaticLayout } from "../shared/island-layout.js";
import { projectResidentialGarageVehicles,residentialGarageCarCollider } from "../shared/residential-garage-vehicles.js";
import {
  INTERIOR_ENTER_RADIUS,
  INTERIOR_TYPES,
  interiorRoom,
  isHomeInterior,
  matchesInteriorDoorHeight,
  deriveDoors,
  interiorColliders,
} from "../shared/interiors.js";
import { hasReachedNavigationDestination, isDrivingTravisCar, MissionNav, resolveNavigationObjective } from "./mission-nav.js";
import { createMinimapHud, isMinimapVisible } from "./minimap-hud.js";
import { createMusicController, isWaterVehicleAfloat } from "./music-controller.js";
import { createVenueAudio, VENUE_EQ_BAND_COUNT } from "./venue-audio.js";
import { COMPANION_EVENT, COMPANION_PICKUP, companionCarProblem } from "../shared/companions.js";
import {COMPANION_LOCATE_EVENT} from "../shared/companion-locator.js";
import {COMPANION_LOCATE_COPY} from "./npc-ui-copy.js";
import { createCompanionUi, companionText } from "./companion-ui.js";
import { activeCompanionEmote, companionEmote } from "./companion-emotes.js";
import {highFiveFrame} from "./paired-social-pose.js";
import {HIGH_FIVE_DURATION} from "../shared/paired-social.js";
import { RouteChevron } from "./route-chevron.js";
import { createHudDirector, HUD_TIER, TOAST_PRIORITY } from "./hud-director.js";
import { TurnMarkers, roadLaneOffsetAt } from "./turn-markers.js";
import { WalkingTrail } from "./walking-trail.js";
import { padHeight } from "./ground-pads.js";
import { IslandMap } from "./island-map.js";
import { createIslandMapPins } from "./island-map-pins.js";
import { createCollectingBag } from "./collecting-bag-ui.js";
import { createCollectionVenueUI } from "./collection-venue-ui.js";
import { createCollectionCollectorView } from "./collection-collector-view.js";
import { createCollectionStorageView } from "./collection-storage-view.js";
import { createPhotoStore, captureGalleryImage, renderCameraScene } from "./photo-gallery.js";
import { createCollectionWildlifeView } from "./collection-wildlife-view.js";
import { collectionIndoorAt,collectionOutdoorAt } from "../shared/collection-interaction.js";
import { COLLECTION_VENUES } from "../shared/collection-venues.js";
import { bagText, collectingItemName, collectingPickupLabel } from "./collecting-ui-copy.js";
import { createChat } from "./chat.js";
import { createFriendsPanel } from "./friends.js";
import { createPlayerInteractionsUI, statRows } from "./player-interactions.js";
import { createNpcChat } from "./npc-chat.js";
import { createWorldSpeech, NPC_SPEECH_PRIMARY_RADIUS } from "./world-speech.js";
import { createLuanaCarBanter } from "./luana-car-banter.js";
import { createShopMenu } from "./shop-menu.js";
import { shopForAnchor } from "../shared/items-catalog.js";
import { createNpcPortraits } from "./npc-portraits.js";
import { buildNpc } from "../npcs3d/builders.js";
import { pickNpcLine } from "../shared/npc-lines.js";
import { npcJobLabel } from "../shared/npc-jobs.js";
import {
  classifyWorldNpcInteraction,
  createWeaponReactionThrottle,
  createWorldSocialMemory,
  isFemaleWorldNpc,
  isFistsWeapon,
  isInteriorStaffActor,
  pickShortTextLine,
  resolveWorldSocialAction,
  venueKindFromTag,
  weaponReactionLine,
  worldSocialContext,
} from "../shared/world-social.js";
import { RemotePlayersManager } from "./remote-players.js";
import { createNameTag, projectOverlayPoint, syncNamedNpcNameTags, updateNameTags } from "./nametag.js";
import { API_URL, getToken, redirectToLanding } from "./auth.js";
import { isBundledCapacitorOrigin, isInteriorEnterable } from "../shared/platform-runtime.js";
import { createGarageUI } from "./garage-ui.js";
import { createCollectorGarageUI } from "./collector-garage-ui.js";
import { extractCustomsFromMap, extractDealershipsFromMap, extractGaragesFromMap } from "../shared/vehicle-ownership.js";
import { clearDevResume, rememberDevRegion } from "./dev-resume.js";
import { DayNightController } from "./day-night.js";
import { SkyWeatherSystem } from "./sky.js";
import { AmbientPlaneSystem } from "./ambient-plane.js";
// Road traffic & parked cars are server-authoritative via WorldVehiclesManager
import { PoliceView } from "./police-view.js";
import { getCameraRelativeMoveDir } from "../shared/player-physics.js";
import { createTouchPedals, sampleTouchStick, touchDriveInput, touchLegacyInput, touchWalkInput, usesTouchRoadControls } from "./touch-joystick.js";
import { buildTouchRoadAssist, createTouchRoadState, touchRoadControl } from "./touch-road-assist.js";
import { mountMobileDrivingSliders } from "./mobile-drive-settings.js";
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
import { createVehicleAudio, engineProfile } from "../cars3d/studio-engine.js";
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
import { startDeviceReporting } from "./device-profile.js";
import { localizeViceKeyMissionState, viceKeyText } from "./vice-key-mission-i18n.js";

const canvas = document.getElementById("gameCanvas");
const debuggerOverlay = document.getElementById("debugger");
const minimapCanvas = document.getElementById("minimap");

const gameConfig = window.__GAME_CONFIG__ || { version: "0.1.0", devMode: false };
const isLocalhost = ["localhost", "127.0.0.1", "[::1]", "::1"].includes(location.hostname);
const inMissionStudio = isLocalhost && gameConfig.missionStudio === true;
const isDevShortcutEnabled = isLocalhost && (window.__GAME_CONFIG__ ? Boolean(gameConfig.devMode) : true);
// Suppress the browser menu over the live HUD without changing RMB gameplay input.
if (!isLocalhost && !gameConfig.devMode && !gameConfig.localDev) {
  document.addEventListener("contextmenu", event => event.preventDefault());
}
if (gameConfig.storyWorkshop) configureWakeText(gameConfig.wakeCopy);
translateGameMarkup(document.body);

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
if (worldTimeSelect) worldTimeSelect.selectedIndex = -1;
const controlsHint = document.getElementById("controlsHint");
const mapNameOut = document.getElementById("map-name");
const interactPrompt = document.getElementById("interactPrompt");
const mobileControls = document.getElementById("mobileControls");
const mobileStick = document.getElementById("mobileStick");
const mobileStickKnob = document.getElementById("mobileStickKnob");
const mobileFireButton = document.getElementById("mobileFire");
const mobileActionButton = document.getElementById("mobileAction");
const touchActionHud = createTouchActionHud(mobileActionButton, t);
const mobileAscendButton = document.getElementById("mobileAscend");
const mobileBrakeButton = document.getElementById("mobileBrake");
const mobileAccelerateButton = document.getElementById("mobileAccelerate");
const mobileSprintButton = document.getElementById("mobileSprint");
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
const settingsModal = settingsOverlay.querySelector(".settings-modal");
const settingsSubnav = document.getElementById("settingsSubnav");
const settingsBackBtn = document.getElementById("settingsBackBtn");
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
const vehicleHud = createVehicleHud({
  card: vehicleHudEl, name: vehicleHudNameEl, healthFill: vehicleHpFillEl,
  status: vehicleHudStageEl, speed: speedOut, unit: speedUnit, translate: t,
});
const districtHudEl = document.getElementById("districtHud");
const districtHudRowEl = document.getElementById("districtHudRow");
const districtHudNameEl = document.getElementById("districtHudName");
const hudToggleInputs = {
  minimap: document.getElementById("hudToggleMinimap"),
  vehicle: document.getElementById("hudToggleVehicle"),
  weapons: document.getElementById("hudToggleWeapons"),
};

const desktopRoadAssist = document.getElementById("desktopRoadAssist");
const mobileDrivingSettings = document.getElementById("mobileDrivingSettings");
const mobileDriveTuning = isTouchDevice ? mountMobileDrivingSliders(mobileDrivingSettings) : undefined;
if (isTouchDevice) {
  mobileDrivingSettings.hidden = false;
  document.body.classList.add("touch-device");
  mobileControls.hidden = false;
  document.getElementById("mobileCameraSettings").hidden = false;
} else {
  document.getElementById("desktopDrivingSettings").hidden = false;
  const key = "turboVice.desktopRoadAssist.v1";
  try { desktopRoadAssist.checked = localStorage.getItem(key) === "on"; } catch { /* default off */ }
  desktopRoadAssist.addEventListener("change", () => {
    try { localStorage.setItem(key, desktopRoadAssist.checked ? "on" : "off"); } catch { /* session only */ }
  });
}

const touchNoticeDock = isTouchDevice ? mountMobileHud(document) : null;
const hudDirector = createHudDirector();
let touchOwner = "game";
let touchActionHandler = null;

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
const renderSettings = createRenderSettings({ document, isTouchDevice, deviceMemory: navigator.deviceMemory, translate: t, missionStudio: inMissionStudio });
const { drawDistance, graphicsQuality, initialProfile, pixelScale } = renderSettings;
const renderer = new PixelGameRenderer(canvas, initialProfile, pixelScale);
performance.mark("tv:renderer-ready");
const renderControls = renderSettings.bindRenderer(renderer, {
  setAnimatedPools, makeContactShadows: scene => new ContactShadows(scene), hdCarsEnabled, setHdCarsEnabled,
});
const { applyDrawDistance, applyGraphicsQuality } = renderControls;
// One device-config report per session (model/GPU/RAM + measured FPS),
// after ~30s of valid play windows. See game3d/device-profile.js.
const deviceReporting = startDeviceReporting({
  apiUrl: API_URL,
  getToken: () => window.__AUTH__?.token || getToken(),
  getQuality: () => ({ qualityTier: graphicsQuality.profile?.id, pixelScale }),
});
// HUD visibility toggles (Settings menu). Car info off still flashes for
// 10s when entering a car — see the vehicle HUD controller.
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
    updateControlsHud();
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
// Exterior-only scene objects stay hidden even when their own updates change visibility.
const outdoorScene = new OutdoorScene(renderer.scene);
const outdoorEffects = outdoorScene.group;

const skyWeather = new SkyWeatherSystem(outdoorEffects);
const ambientPlane = new AmbientPlaneSystem(outdoorEffects);
const dayNight = new DayNightController({
  scene: renderer.scene,
  sunLight: renderer.sunLight,
  ambientLight: renderer.hemiLight,
  renderer,
  skyWeather,
});

// Build Coastal Island Terrain, Roads, Bridges & Piers for active region
const urlParams = new URLSearchParams(location.search);
const inSceneDirector = isLocalhost && gameConfig.devMode === true && gameConfig.localDev === true &&
  urlParams.get("offline") === "1" && urlParams.get("director") === "1";
let sceneDirector = null;
// Only set through the opted-in localhost Director/debug API. Ordinary play
// samples the audible venue track, not the capture timeline.
let liveClubMusicPulse = null, captureClubMusicPulse = null;
const requestedRegionId = urlParams.get("regionId");
const inLocalStoryPlaytest = gameConfig.docksidePlaytest === true && urlParams.get("offline") !== "1";
const activeRegion = getRegion(window.__GAME_ACTIVE_REGION_ID__ ?? (inLocalStoryPlaytest ? DOCKSIDE_REGION : requestedRegionId))
  || getRegion(DEFAULT_REGION_ID);
const activeRegionId = activeRegion.id;
const inLiveViceKeyStory = gameConfig.liveViceKeyStory === true && activeRegionId === DOCKSIDE_REGION && urlParams.get("offline") !== "1";
const inDocksidePlaytest = !inSceneDirector && (inLocalStoryPlaytest || inLiveViceKeyStory || urlParams.get("offline") === "1") && activeRegionId === DOCKSIDE_REGION;
const inWakeUpBroke = inDocksidePlaytest && (gameConfig.wakeUpBroke === true || inLiveViceKeyStory);

setLoadProgress(38, "Loading ${name}...", { name: activeRegion.name });
const baseRegionMap = await fetchRegionMap(activeRegionId, {
  request: window.__GAME_MAP_LOADING__,
  fallbackRequest: isBundledCapacitorOrigin() ? () => requestRegionMap(activeRegionId) : undefined,
  strict: true,
});
const regionMap = inLiveViceKeyStory ? withTravisOpeningAssets(baseRegionMap) : baseRegionMap;
const washes = foamLocations(regionMap);
const garageLocation = resprayGarage(regionMap);
const authoredCustoms = extractCustomsFromMap(regionMap);
const authoredGarages = extractGaragesFromMap(regionMap);
// Never put private garage prompts on every home. Rights are checked again by
// the server on each action, and active rights survive a disabled storefront.
let accessibleGarages = authoredGarages.filter(g => !g.propertyId);
const regionProperties = listProperties(regionMap, activeRegionId);
const propertyDoors = new Map(regionProperties.map(p => [p.id, p.doorId]));
let ownedPropertyIds = new Set(), doorMarkers = null, ownedBayMarkers = null, garageDoors = null;
let saleSignWorld=null, refreshSignMarket=null;
const propertyPlacements = new Map(regionProperties.map(p => [p.id, p.placementId]));
const mapObjectById = new Map((regionMap?.objects || []).filter(o => o && !o.deleted && o.id).map(o => [o.id, o]));
function syncOwnedGarageBayMarkers() {
  if (!ownedBayMarkers) return;
  const bays = [];
  for (const p of regionProperties) {
    if (!ownedPropertyIds.has(p.id)) continue;
    const entry = mapObjectById.get(p.placementId);
    const resolved = entry ? resolveBuildingParkingBays(entry, { map: regionMap, property: p }) : [];
    for (const box of resolved) {
      bays.push({
        ...box,
        propertyId: p.id,
        garageId: p.garageId,
        capacity: p.capacity,
        doorId: p.doorId,
        modelId: p.modelId,
        placementId: p.placementId,
      });
    }
  }
  ownedBayMarkers.setBays(bays);
}
function applyOwnedProperties(ids) {
  ownedPropertyIds=new Set(ids);
  saleSignWorld?.setOwned(ownedPropertyIds);
  accessibleGarages=authoredGarages.filter(g=>!g.propertyId || ownedPropertyIds.has(g.propertyId));
  doorMarkers?.setOwnedDoors(new Set([...ownedPropertyIds].map(id=>propertyDoors.get(id)).filter(Boolean)));
  garageDoors?.setOwnedPlacements([...ownedPropertyIds].map(id=>propertyPlacements.get(id)).filter(Boolean));
  syncOwnedGarageBayMarkers();
}
let housingAccessRequest = 0;
async function refreshHomeGarageAccess() {
  const request = ++housingAccessRequest;
  void refreshSignMarket?.();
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

setLoadProgress(42, "Building ${name}...", { name: activeRegion.name });
await nextFrame();
performance.mark("tv:terrain-start");
const island = buildIslandTerrain(regionMap, null, {
  indexShoreline: activeRegionId === DEFAULT_REGION_ID && !(isLocalhost &&
    urlParams.get("debug") === "1" && urlParams.get("shorelineFullScan") === "1"),
  gameplayTerrainChunks: isLocalhost && urlParams.get("debug") === "1" &&
    urlParams.get("offline") === "1" && urlParams.get("terrainChunks") === "1",
});
performance.mark("tv:terrain-ready");
island.water.setCoastalHazeMask(true);
outdoorEffects.add(island.group);
drawDistance.addMany(island.cullables);
dayNight.setWaterSystem(island.water);

// Populate Island with Procedural 3D Buildings & Trees (plus authored map edits)
// Parked cars + road traffic come from the authoritative server VehicleRegistry.
setLoadProgress(56, "Populating the city...");
await nextFrame();
// Independent switches exist only for the local solo benchmark.
const localCityDiagnostics = isLocalhost && urlParams.get("debug") === "1" && urlParams.get("offline") === "1";
const cityEnabled = key => !localCityDiagnostics || urlParams.get(key) !== "0";
performance.mark("tv:city-start");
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
  outdoorEffects.add(isletWorldGroup);
}
const disposeCityRenderBatches = batchStaticCity(island, world, {
  optimizeViceKey: activeRegionId === DOCKSIDE_REGION,
  cityMaterialBatching: cityEnabled("cityMaterialBatching"),
  spatialGeometryCenters: cityEnabled("citySpatialCenters"),
});
const medianEntries = island.medianTrees.map(obj => ({obj}));
const fruitTreeEffects = createWorldFruitTrees(outdoorEffects, world, regionMap,
  (x, z) => surfaceHeight(x, z, regionMap), medianEntries, playFruitImpact);
const beachCollectibles = createBeachCollectiblesView(outdoorEffects, (x, z) => surfaceHeight(x, z, regionMap), fruitTreeEffects.bindHive);
const foliageBatches = [];
const treeSources = world.cullables.filter(entry => entry.tier === "tree" && entry.obj.parent === world.group && !fruitTreeEffects.isHarvestRoot(entry.obj))
  .map(entry => ({ entry, obj: entry.obj }));
if (cityEnabled("cityFoliageInstances")) {
  // Shared whole-model palms keep a single copy of their detailed geometry.
  // Instancing individual low-poly parts before merging cost extra draw calls.
  foliageBatches.push(batchFoliageInstances(world.group,
    treeSources.filter(({ obj }) => obj.userData.palmVariant), { cellSize: 24 }));
}
if (cityEnabled("cityFoliageMerge")) {
  foliageBatches.push(batchSeededFoliage(world.group, treeSources));
  if (medianEntries.length) foliageBatches.push(batchSeededFoliage(island.roadGroup,
    medianEntries.map(entry => ({entry,obj:entry.obj})), {minRoots:1}));
}
if (cityEnabled("cityGroundFoliage")) {
  const smallGround = batchSmallGroundFoliage(world.group, world.cullables, { map:regionMap });
  if (smallGround.batches.length) foliageBatches.push(smallGround);
}
window.addEventListener("pagehide", event => {
  if (!event.persisted) {
    fruitTreeEffects.dispose();
    beachCollectibles.dispose();
    for (const foliage of foliageBatches) foliage.dispose();
    disposeCityRenderBatches();
    renderControls.dispose();
  }
});
outdoorEffects.add(world.group);
performance.mark("tv:city-ready");
const animateFerrisWheels = createFerrisAnimation(world.group);
garageDoors = createGarageDoorController(world.group);
garageDoors.setOwnedPlacements([...ownedPropertyIds].map(id => propertyPlacements.get(id)).filter(Boolean));
drawDistance.addMany(world.cullables);
const harborAfterDark=isRustHarbor?new HarborAfterDark(outdoorEffects,world.group):null;

const worldVehicles = new WorldVehiclesManager(outdoorEffects, regionMap);
let lastUsedVehicle = null;
let welcomeVehicleCount = null;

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
const localNameTag = authUser?.username ? createNameTag(authUser.username, { y: 1.75 }) : null;
if (localNameTag) player.group.add(localNameTag);
renderer.scene.add(player.group);
player.setPosition(-6, getMainRoadZ(-6, regionMap) + 2.2, Math.PI * 0.5);
renderer.target.set(player.x, 0.6, player.z);
// Actual server-authoritative bag and in-world collection UI.
let collectionCollectors=[],activeCollectionSite=null;
const collectorView=createCollectionCollectorView(world.group,(x,z)=>surfaceHeight(x,z,regionMap));
const collectionStorageView=createCollectionStorageView(renderer.scene);
const collectionVenue=createCollectionVenueUI({
  send:payload=>net.sendCollectionAction({op:"deliver",...payload,siteId:activeCollectionSite?.id}),
  canOpen:()=>!shopMenu.open&&!wardrobeMenu?.open&&!fridgeMenu?.open,
  onClose:()=>{activeCollectionSite=null;},
});
const photoStore=createPhotoStore(authUser?.id);
const wildlifeView=createCollectionWildlifeView({scene:outdoorEffects,camera:()=>renderer.camera,player:()=>player,
  captureImage:()=>captureGalleryImage({canvas:renderer.canvas,render:renderGameScene}),
  saveImage:photo=>photoStore.save(photo),
  onPhoto:({birdId,nonce})=>net.sendCollectionAction({op:"photo",targetId:birdId,nonce}),
  onFish:({action,spotId,token})=>net.sendCollectionAction({op:action==="start"?"fishStart":"fishFinish",siteId:spotId,token,nonce:crypto.randomUUID()}),
  onStatus:showPickupToast,
});
function renderGameScene(){
  renderCameraScene(renderer,player.group,wildlifeView.cameraOpen,()=>{
    renderControls.updateContactShadows(interiorState || renderer.mode === "overview",
      renderer.target, player, worldVehicles.list, npcRenderer.entries);
  });
}
function openCollectionVenue(site){
  if(!site)return false;
  activeCollectionSite=site;
  collectingBag.close();npcUi.hideDialogue();
  return collectionVenue.openAt({...site,inventory:collectingBag.inventory,progress:collectingBag.progress,money:profileMoney});
}
function collectionOutdoorPrompt(){
  if(!net.isOnline||interiorState||player.isInVehicle||player.isSwimming||homeMenuOpen())return null;
  return collectionOutdoorAt(collectionCollectors,player);
}
function tryCollectionOutdoor(){
  if(wildlifeView.fishing)return wildlifeView.fishAtNearest();
  const site=collectionOutdoorPrompt();
  if(site)return openCollectionVenue(site);
  return Boolean(wildlifeView.fishAtNearest?.());
}

function locateCollectionSink(sinkId){
  const inside=interiorState?.type;
  if(inside&&(COLLECTION_VENUES[inside]??[]).some(s=>s.id===sinkId)||inside&&isHomeInterior(inside)&&["juice","cook"].includes(sinkId)){
    showPickupToast("You're already here");return true;
  }
  const ownedDoorIds=new Set(regionProperties.filter(p=>ownedPropertyIds.has(p.id)).map(p=>p.doorId));
  const sites=sinkId==="beachCollector"?collectionCollectors.map(c=>({...c,name:c.actorName+" · "+c.label})):
    interiorDoors.filter(d=>(COLLECTION_VENUES[d.type]??[]).some(s=>s.id===sinkId)||
      ["juice","cook"].includes(sinkId)&&isHomeInterior(d.type)&&ownedDoorIds.has(d.doorId)).map(d=>({...d,name:d.label}));
  if(!sites.length){showPickupToast(sinkId==="cook"?"Use a home kitchen":"No recipient on this map");return false;}
  const near=sites.reduce((best,s)=>Math.hypot(s.x-player.x,s.z-player.z)<Math.hypot(best.x-player.x,best.z-player.z)?s:best,sites[0]);
  setMapWaypoint({x:near.x,z:near.z,name:near.name},{snapToParking:false});showPickupToast("Waypoint set · "+near.name);return true;
}
const collectingBag = createCollectingBag({
  onLocateSink:locateCollectionSink,
  buttonDock:isTouchDevice?mobileActionButton?.parentElement:null,
  canOpen:()=>!homeMenuOpen() && !docksidePhone.isOpen && !shopMenu.open && !wildlifeView.cameraOpen,
});
renderer.desiredTarget.set(player.x, 0.6, player.z);

const remotePlayers = new RemotePlayersManager(outdoorEffects, regionMap);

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
const skidmarks = new SkidmarkManager(outdoorEffects, regionMap);
const foamWash = new FoamWashVfx(outdoorEffects);
const damageVfx = new DamageVfxManager(outdoorEffects);
let explosionShakeTimer = 0;
let explosionShakeMag = 0;

// Drivers are assigned once the first vehicle snapshots arrive.
setLoadProgress(80, "Waking the locals...");
await nextFrame();
const npcManager = new NpcManager({
  // Only seated traffic riders live locally. The room owns pedestrians.
  authoredPopulationEnabled: false,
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
const policeView = new PoliceView(outdoorEffects, regionMap);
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
  music.setMuted(true);
  captureSound.volume = sfxVolume;
  captureSound.currentTime = 0;
  captureSound.play().catch(() => {});
}

function hideCapture() {
  if (captureUntil) music.setMuted(false);
  captureScreen.hidden = true;
  canvas.classList.remove("frozen");
  captureUntil = 0;
  waitingForSpawn = false;
}
let confirmedKills = 0;
const npcRenderer = new NpcRenderer(outdoorEffects, regionMap, {
  reuseNpcAtlases: cityEnabled("cityNpcAtlasCache") ? undefined : false,
  onWaterImpact(npc) {
    if (interiorState || pendingInteriorDoor) return;
    const distance = Math.hypot(npc.x - player.x, npc.z - player.z);
    damageVfx.triggerWaterSplash(npc.x, npc.z, .85, .58);
    if (distance < 22) {
      playWaterSplash("small", 0.8 * (1 - distance / 22) ** 2);
    }
    sfxNpcVoice({ cue: "overboard", npcId: npc.id, presetId: npc.presetId }, distance);
  },
});
const waterfrontActivity = createWaterfrontActivity(activeRegionId, regionMap, world.colliders);
npcRenderer.sync(npcManager.npcs);

// Warm sodium street lamps + car headlights / brake lights at night.
const nightLights = new NightLighting(renderer.scene, regionMap, island.cullables);
renderSettings.bindReflections(level => nightLights.setReflectionLevel(level));
world.colliders.push(...nightLights.colliders);

let initialWelcomeDone = false;
let pendingVehicleActionUntil = 0;
let expectedVehicleMode = null;
let missionState = null;
// Social invitations are free-roam distractions, never mission dialogue.
function missionBlocksSocialMessages(state = missionState) {
  return state?.run?.status === "active" || state?.run?.status === "reward_pending";
}
const resolveObjectiveParkingBox = (objective) => resolveDestinationParkingSpot(objective, {
  map: regionMap,
  properties: regionProperties,
  garages: authoredGarages,
  dealerships: authoredDealerships,
  customs: authoredCustoms,
  garageLocation,
  sampledRoads: minimapRoads,
  fallbackToRoadStall: true,
});
const missionMarker = new MissionMarker(outdoorEffects,
  (x, z) => surfaceHeight(x, z, regionMap),
  { resolveParkingBox: resolveObjectiveParkingBox });
const missionInteractionVisual = new MissionInteractionVisual(renderer.scene,(x,z)=>surfaceHeight(x,z,regionMap) ?? 0);
const curbsideMissionVisual = new CurbsideMissionVisual(outdoorEffects,(x,z)=>surfaceHeight(x,z,regionMap) ?? 0);
const waypointMarker = new MissionMarker(outdoorEffects,
  (x, z) => surfaceHeight(x, z, regionMap),
  { showChevron: false });
ownedBayMarkers = new OwnedGarageBayMarkers(outdoorEffects,
  (x, z) => surfaceHeight(x, z, regionMap));
syncOwnedGarageBayMarkers();
const raceMarker = new MissionMarker(outdoorEffects, null);
const companionMarker = new MissionMarker(outdoorEffects,(x,z)=>surfaceHeight(x,z,regionMap));
const companionSpotRing = new THREE.Mesh(new THREE.RingGeometry(.53,.60,26),
  new THREE.MeshBasicMaterial({color:0xed69b4,transparent:true,opacity:.83,side:THREE.DoubleSide,depthWrite:false}));
companionSpotRing.rotation.x=-Math.PI/2;
companionSpotRing.visible=false;
renderer.scene.add(companionSpotRing);
let raceFinish = null;
const docksideCarMarker = inDocksidePlaytest ? new DocksideCarMarker(outdoorEffects) : null;
const docksideLoader = activeRegionId === DOCKSIDE_REGION
  ? new DocksideLoader(outdoorEffects, (x, z) => surfaceHeight(x, z, regionMap)) : null;
const crimeUi = new CrimeUI({ onLevelUp: isTouchDevice ? showPickupToast : null });

// Solo hosts its own room. Online vehicles arrive with the welcome and
// snapshots, and ordinary client movement already uses world.colliders.
const soloLayout = urlParams.get("offline") === "1" ? buildIslandStaticLayout({ map: regionMap }) : null;
function resolveStartupSites() {
  let layout = soloLayout;
  let marinaColliders;
  // Unpinned story positions require the server's exact obstacle list.
  // Share that same pass with doors and pickups, even for multiple NPCs.
  function getMarinaColliders() {
    layout ??= buildIslandClientLayout(regionMap, { includeColliders: true });
    return marinaColliders ??= marinaPlacementColliders(regionMap, layout);
  }
  const wakeLayout = inWakeUpBroke ? wakeUpBrokeLocations(regionMap, { getMarinaColliders }) : null;
  const redbanMeet = inDocksidePlaytest && !wakeLayout
    ? docksideLocations(regionMap, { getMarinaColliders }).meet : null;
  layout ??= buildIslandClientLayout(regionMap);
  return { buildingAnchors: layout.buildingAnchors, wakeLayout, redbanMeet };
}
const { buildingAnchors, wakeLayout, redbanMeet } = resolveStartupSites();
const interiorDoors = deriveDoors(buildingAnchors).filter((door) => isInteriorEnterable(door.type));
doorMarkers = new DoorMarkers(outdoorEffects, interiorDoors,(x,z)=>surfaceHeight(x,z,regionMap) || 0);
const saleSignSites=propertySaleSignSites(regionMap,world.colliders,regionProperties);
if(saleSignSites.length){
  saleSignWorld=createPropertySaleSignWorld(world.group,saleSignSites,
    (x,z)=>Math.max(surfaceHeight(x,z,regionMap),padHeight(regionMap,x,z)),
    ()=>GAME_LANGUAGE);
  window.addEventListener("pagehide",event=>{if(!event.persisted)saleSignWorld.dispose();});
}
applyOwnedProperties(ownedPropertyIds);
const worldPickups = derivePickups(buildingAnchors);
const pickupWorld = new PickupWorld(outdoorEffects, worldPickups, regionMap);
let pirateView, pirateImport, pirateSnapshot, piratePhase;
let pirateClaimAt=0;
function syncPirates(snapshot){
  pirateSnapshot=snapshot;
  if(snapshot?.phase!==piratePhase){
    piratePhase=snapshot?.phase;
    const line=piratePhase==="warning"?"Pirates spotted. Reach shore, outrun them, or fight back."
      :piratePhase==="escaped"?"You lost the pirates."
      :piratePhase==="won"?"Crew down. Slow down to recover the floating loot.":null;
    if(line)showPickupToast(pirateGang(regionMap.regionId,regionMap.pirates).name+" · "+pirateText(line,GAME_LANGUAGE),4400);
  }
  pirateView?.sync(snapshot);
  if(snapshot&&!pirateView&&!pirateImport){
    pirateImport=import("./pirate-view.js").then(({PirateView})=>{
      pirateView=new PirateView(outdoorEffects,regionMap);
      pirateView.sync(pirateSnapshot);
    }).catch(error=>console.warn("[pirates] Could not load world view",error)).finally(()=>{pirateImport=null;});
  }
}
function nearPirateLoot(){
  return !interiorState&&!isCrossingDoor()?pirateView?.nearest(player)??null:null;
}
function tryPirateLoot(){
  const loot=nearPirateLoot();
  if(!loot)return false;
  if(performance.now()<pirateClaimAt)return true;
  pirateClaimAt=performance.now()+400;
  net.sendPickupClaim(loot.id);
  return true;
}

const pickupToast = document.createElement("div");
pickupToast.className = "pickup-status-toast";
pickupToast.setAttribute("role", "status");
pickupToast.hidden = isTouchDevice;
pickupToast.style.cssText =
  "position:fixed;left:50%;bottom:18%;transform:translateX(-50%);background:rgba(18,22,34,0.85);color:#ffd166;font:700 16px system-ui,sans-serif;padding:8px 16px;border-radius:6px;border:1px solid rgba(255,209,102,0.5);opacity:0;transition:opacity 180ms ease;pointer-events:none;z-index:55";
(touchNoticeDock ?? document.body).appendChild(pickupToast);
let pickupToastTimer = 0;
function showPickupToast(text,duration=1800) {
  const copy = t(text);
  if (touchNoticeDock) {
    const expiresAt = performance.now() + 12000;
    hudDirector.enqueueToast({
      id: "pickup-feedback", priority: TOAST_PRIORITY.AMBIENT, durationMs: duration,
      isValid: () => performance.now() < expiresAt,
      show() { pickupToast.textContent = copy; pickupToast.hidden = false; },
      hide() { pickupToast.hidden = true; },
    });
    return;
  }
  pickupToast.textContent = copy;
  pickupToast.style.opacity = "1";
  clearTimeout(pickupToastTimer);
  pickupToastTimer = setTimeout(() => { pickupToast.style.opacity = "0"; }, duration);
}
function updateArmorHud(armor) {
  const fill = document.getElementById("hudArmorFill");
  if (fill && Number.isFinite(armor)) {
    const value = Math.max(0, Math.min(100, armor));
    fill.style.width = `${value}%`;
    const track = document.getElementById("hudArmorTrack");
    if (track) track.hidden = value <= 0;
  }
}
let interiorWorld = null;
let interiorRoomClass = null;
let interiorRoomImport = null;
const localInteriorSeat = new HomeSeatVisual();
const localInteriorTv = new Map();
function loadInteriorRoom() {
  return interiorRoomImport ??= import("./interior-world.js").then(module => {
    interiorRoomClass = module.InteriorWorld;
    return interiorRoomClass;
  }, error => {
    interiorRoomImport = null;
    throw error;
  });
}
function requestInteriorEntry(door, options) {
  pendingInteriorDoor = door;
  // The first explicit entry starts fetching in parallel with server approval
  // and the fade. Approaching a venue never eagerly downloads its rooms.
  void loadInteriorRoom().catch(() => {});
  if (net.sendInteriorEnter(door.doorId, options)) return true;
  pendingInteriorDoor = null;
  return false;
}
const casinoMenu=new CasinoMenu({
  t,onOpen:fixture=>{
    clearGameplayInput();pointerAim.fireHeld=false;
    ensureAudio();
    interiorWorld?.homeRoom?.casinoVisuals?.reserve(fixture.id);
    if(fixture.kind==="slots")interiorWorld?.people?.casino?.playerUsesSlot(fixture.id,player);
  },
  onEvent:(fixture,event)=>interiorWorld?.homeRoom?.casinoVisuals?.play(fixture.id,event),
  onClose:()=>{
    clearGameplayInput();interiorWorld?.homeRoom?.casinoVisuals?.reserve(null);
    interiorWorld?.people?.casino?.playerUsesSlot(null,player);
  },
});
const rainHud = new MakeItRainHUD();
// Playing an arcade cabinet: first-person camera on the screen, player mesh
// hidden, movement frozen. The minigame paints onto the cabinet's own screen
// canvas (attract mode resumes when stepping away).
let arcadePlay = null;
function startArcadePlay(cabinet) {
  if (arcadePlay) return false;
  const screens = interiorWorld?.arcadeScreens();
  const game = createArcadeGame(cabinet.variant);
  if (!screens || !game) return false;
  clearGameplayInput();
  pointerAim.fireHeld = false;
  const pose = arcadePlayPose(cabinet);
  player.setPosition(pose.stand.x, pose.stand.z, pose.heading, cabinet.y ?? 0);
  player.group.visible = false;
  screens.setPainter(cabinet, ctx => game.paint(ctx));
  arcadePlay = { cabinet, game, screens, pose, blend: 0, closing: false, fireHeld: false };
  showPickupToast(isTouchDevice
    ? "Stick to move, push up to fire"
    : "A/D move · Space fire · E step away");
  return true;
}
function stopArcadePlay(instant = false) {
  if (!arcadePlay || arcadePlay.closing && !instant) return;
  if (instant) { finishArcadePlay(); return; }
  arcadePlay.closing = true;
}
function finishArcadePlay() {
  if (!arcadePlay) return;
  arcadePlay.screens.setPainter(arcadePlay.cabinet, null);
  arcadePlay = null;
  player.group.visible = true;
  clearGameplayInput();
}
function updateArcadePlay(dt) {
  if (!arcadePlay) return;
  arcadePlay.blend = Math.max(0, Math.min(1,
    arcadePlay.blend + (arcadePlay.closing ? -dt / .3 : dt / .35)));
  if (arcadePlay.closing && arcadePlay.blend <= 0) { finishArcadePlay(); return; }
  if (!arcadePlay.closing) {
    const stick = isTouchDevice ? touchStick : null;
    arcadePlay.game.update(dt, {
      left: input.left || (stick?.moveX ?? 0) < -.25,
      right: input.right || (stick?.moveX ?? 0) > .25,
      fire: arcadePlay.fireHeld || input.up || (stick?.moveY ?? 0) > .45,
    });
  }
}
// After the normal interior camera update, ease into the cabinet screen.
const arcadeCamPos = new THREE.Vector3(), arcadeCamLook = new THREE.Vector3();
function applyArcadeCamera() {
  if (!arcadePlay || arcadePlay.blend <= 0) return;
  const { pose, blend } = arcadePlay;
  const ease = blend * blend * (3 - 2 * blend);
  const cam = renderer.camera;
  arcadeCamPos.set(pose.camera.x, pose.camera.y, pose.camera.z);
  arcadeCamLook.set(pose.screen.x, pose.screen.y, pose.screen.z);
  cam.position.lerp(arcadeCamPos, ease);
  renderer.lookTarget.lerp(arcadeCamLook, ease);
  cam.lookAt(renderer.lookTarget);
}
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
let wardrobeMenu = null;
let fridgeMenu = null;
function openHomeFridge() {
  fridgeMenu ??= new HomeFridgeMenu({
    send:(op,itemId,txId)=>net.sendInteriorTransact(HOME_FRIDGE_ACTION,txId,null,{op,itemId}),
    onFixture:key=>{if(interiorWorld)interiorWorld.localFridge=key;},
  });
  collectingBag.close();
  fridgeMenu.show(interiorState?.visitId,{guestHere:interiorWorld?.people?.homeActivity?.id==="fridge"});
}
const homeMenuOpen=()=>Boolean(wardrobeMenu?.open || fridgeMenu?.open || collectionVenue.open || casinoMenu.open);
const homeSeatController=createHomeSeatController({
  visit:()=>interiorState,visual:localInteriorSeat,notify:showPickupToast,
  send:(op,txId)=>net.sendInteriorTransact(HOME_SEAT_ACTION,txId,null,{op}),
});
const homeTvController=createHomeTvController({
  visit:()=>interiorState,settings:localInteriorTv,notify:showPickupToast,
  send:(change,txId)=>net.sendInteriorTransact(HOME_TV_ACTION,txId,null,change),
});
function openWardrobeMenu() {
  if (!wardrobeMenu) {
    wardrobeMenu = new WardrobeMenu({
      getLook: () => currentLookValue,
      getCollectionProgress:()=>collectingBag.progress,
      activeContact:()=>companionUi.activeMember?.id,
      sendCompanion:(txId,request)=>net.sendInteriorTransact(COMPANION_WARDROBE_ACTION,txId,null,request),
      send: (txId,playerMesh) => net.sendInteriorTransact(WARDROBE_ACTION,txId,null,{playerMesh}),
    });
  }
  wardrobeMenu.show();
}
let pendingInteriorDoor = null;
let pendingInteriorExit = false;
let pendingGarageEnterVehicleId = null;
let suppressGarageAutoEnter = null;

function snapWorldVehiclePose(veh, pose) {
  if (!veh || !pose || !Number.isFinite(pose.x) || !Number.isFinite(pose.z)) return;
  veh.x = pose.x;
  veh.z = pose.z;
  if (Number.isFinite(pose.heading)) veh.heading = pose.heading;
  veh.speed = 0;
  veh.vx = 0;
  veh.vz = 0;
  veh.targetX = veh.x;
  veh.targetZ = veh.z;
  veh.targetHeading = veh.heading;
  veh.targetSpeed = 0;
  veh.syncTransform?.();
}

function getGarageParkedVehicles(property, priorityNetId = null) {
  if (!property) return [];
  const entry = mapObjectById.get(property.placementId);
  if (!entry) return [];
  const bays = resolveBuildingParkingBays(entry, { map: regionMap, property });
  return projectResidentialGarageVehicles(bays,interiorRoom(property.modelId)?.garageMats,worldVehicles.list,priorityNetId);
}

function tryAutoEnterOwnedGarage() {
  if (
    !net.isOnline || interiorState || isCrossingDoor() || garageUI.isOpen() ||
    paintGarage?.active || wakeIntro?.playing || missionBlocksSocialMessages() ||
    !player.isInVehicle || player.isEnteringVehicle || !player.vehicle ||
    isWaterCapableVehicle(player.vehicle.spec) || !ownedBayMarkers?.entries?.length
  ) {
    if (!player.isInVehicle) suppressGarageAutoEnter = null;
    return;
  }
  const veh = player.vehicle;
  let crossedEntry = null;
  for (const entry of ownedBayMarkers.entries) {
    const bay = entry.bay;
    if (bay.source !== "garage-bay" || !bay.doorId) continue;
    if (!(interiorRoom(bay.modelId)?.garageBays > 0)) continue;
    if (doesVehicleCrossGarageBay(bay, veh)) {
      crossedEntry = entry;
      break;
    }
  }
  if (!crossedEntry) {
    suppressGarageAutoEnter = null;
    return;
  }
  if (suppressGarageAutoEnter) {
    if (suppressGarageAutoEnter.vehicleNetId === veh.netId) return;
    suppressGarageAutoEnter = null;
  }
  const homeBays = ownedBayMarkers.entries
    .filter(e => e.bay.propertyId === crossedEntry.bay.propertyId && e.bay.source === "garage-bay")
    .map(e => e.bay);
  const targetBay = findFreeGarageBay(homeBays, worldVehicles.list, {
    excludeNetId: veh.netId,
    preferredBayIndex: crossedEntry.bay.bayIndex,
    near: veh,
  });
  if (!targetBay) return;
  const door = interiorDoors.find(d => d.doorId === crossedEntry.bay.doorId);
  if (!door) return;
  const aligned = alignVehicleInGarageBay(targetBay, veh.heading);
  pendingGarageEnterVehicleId = veh.netId;
  lastUsedVehicle = veh;
  player.exitVehicle(world.colliders, worldVehicles.list, { animate: false });
  snapWorldVehiclePose(veh, aligned);
  pendingVehicleActionUntil = performance.now() + 450;
  expectedVehicleMode = PLAYER_MODE.ON_FOOT;
  sfxHornStop();
  sfxEngineStop();
  if (!requestInteriorEntry(door, { viaGarage: true, bayIndex: targetBay.bayIndex })) {
    pendingGarageEnterVehicleId = null;
  }
  updateControlsHud();
}

function tryEnterInteriorVehicle() {
  if (!interiorState || !isHomeInterior(interiorState.type) || isCrossingDoor() || pendingInteriorExit) return false;
  if (shopMenu.open || homeMenuOpen() || npcUi.dialogueOpen || npcChat.focused) return false;
  const nearby = player.findNearbyVehicle(interiorWorld?.vehicles ?? []);
  if (!nearby) return false;
  pendingInteriorExit = true;
  if (!net.sendInteriorExit({ vehicleId: nearby.netId })) pendingInteriorExit = false;
  return true;
}
const interiorFade = document.createElement("div");
interiorFade.style.cssText =
  "position:fixed;inset:0;background:#0b0e16;opacity:0;pointer-events:none;transition:opacity 200ms ease;z-index:60";
document.body.appendChild(interiorFade);
const interiorTransition = createInteriorTransition({ overlay: interiorFade });
const interiorLoadError = document.createElement("div");
interiorLoadError.hidden = true;
interiorLoadError.setAttribute("role", "alert");
interiorLoadError.style.cssText = "position:fixed;inset:0;z-index:10000;background:#0b0e16;color:#fff;place-content:center;text-align:center;padding:24px";
const interiorLoadErrorText = document.createElement("p");
const reloadInteriorButton = document.createElement("button");
reloadInteriorButton.type = "button";
reloadInteriorButton.addEventListener("click", () => location.reload());
interiorLoadError.append(interiorLoadErrorText, reloadInteriorButton);
document.body.append(interiorLoadError);
function clearInteriorLoadError() {
  interiorLoadError.hidden = true;
  interiorLoadError.style.display = "";
}
function showInteriorLoadError(error) {
  console.error("Could not load the interior scene.", error);
  interiorLoadErrorText.textContent = t("Could not load the interior. Refresh to try again.");
  reloadInteriorButton.textContent = t("Refresh");
  interiorLoadError.hidden = false;
  interiorLoadError.style.display = "grid";
  reloadInteriorButton.focus();
}
function isCrossingDoor() {
  return Boolean(interiorTransition.pending || pendingInteriorDoor || pendingInteriorExit ||
    (interiorState && !interiorState.cast));
}
function setOutdoorVisible(visible) {
  if (visible && !outdoorScene.visible) {
    drawDistance.invalidateStaticWindow();
    nightLights.refreshAssignments();
  }
  outdoorScene.setVisible(visible);
  island.group.visible = visible;
  world.group.visible = visible;
  const street = visible && renderer.mode !== "overview";
  worldVehicles.group.visible = street;
  skidmarks.setOutdoorVisible(visible);
  remotePlayers.group.visible = street;
  npcRenderer.group.visible = street;
  doorMarkers.setVisible(street);
  pickupWorld.setVisible(street);
  missionMarker.group.visible = street && Boolean(missionState?.run?.objective)
    && !["intro", "talk", "take_car"].includes(missionState.run.objective.kind);
  missionInteractionVisual.reset();
  curbsideMissionVisual.group.visible = false;
  waypointMarker.group.visible = street && Boolean(mapWaypoint?.parkingBox) && !ownedPropertyIds.has(mapWaypoint?.propertyId);
  ownedBayMarkers?.setVisible(street);
  if (nightLights?.group) nightLights.group.visible = visible;
  skyWeather.setRoomSky(renderer.scene, visible ? null : interiorWorld?.atmosphere?.worldSky);
  ambientPlane?.setVisible(visible);
}
function enterInteriorLocal(msg) {
  if (!isInteriorEnterable(msg?.type)) return;
  collectionVenue.close();wildlifeView.closeCamera?.();
  homeTvController.clear();
  homeSeatController.clear();
  worldSpeech.clear();
  pendingStreetTalk = null;
  const visit = {
    type:msg.interiorType, doorId:msg.doorId, label:msg.label, visitId:msg.visitId,
    propertyAccess:msg.propertyAccess,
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
  const garageVehicleId = pendingInteriorDoor?.doorId === msg.doorId ? pendingGarageEnterVehicleId : null;
  pendingGarageEnterVehicleId = null;
  pendingInteriorDoor = null;
  pendingInteriorExit = false;
  clearInteriorLoadError();
  interiorTransition.run("enter", () => {
    if (interiorState !== visit || !net.isOnline || net.visitId !== visit.visitId) return;
    const door = interiorDoors.find(d => d.doorId === msg.doorId);
    const placement = door?.type === "grocery"
      ? regionMap?.objects?.find(obj => obj.id === door.buildingId) : null;
    if (msg.tidiedVehicle?.netId) {
      snapWorldVehiclePose(worldVehicles.get(msg.tidiedVehicle.netId), msg.tidiedVehicle);
    }
    const property = door ? regionProperties.find(p => p.doorId === door.doorId) : null;
    const parkedVehicles = msg.garageParkedVehicles ?? (property && isHomeInterior(msg.interiorType)
      ? getGarageParkedVehicles(property, msg.tidiedVehicle?.netId ?? garageVehicleId)
      : []);
    interiorWorld ??= new interiorRoomClass(renderer.scene, {
      localSeat: localInteriorSeat, localTv: localInteriorTv,
    });
    interiorWorld.show(msg.interiorType, msg.cast, {
      id: door?.buildingId, seed: placement?.randomBuildingSeed ?? placement?.seed,
      presetKey: msg.doorId === "playtest:sevenEleven" ? "sevenEleven"
        : door?.type === "grocery" ? buildingAnchors.find(a => a.id === door.buildingId)?.presetKey : undefined,
      parkedVehicles,
    });
    setOutdoorVisible(false);
    collectionStorageView.sync(msg.collectionDrops??[]);
    visit.cast = interiorWorld.people.cast;
    for(const patch of visit.companionActors??[])syncInteriorCompanionActor(patch);
    visit.companionActors=null;
    if(visit.dateScene)interiorWorld.people.setDateScene(visit.dateScene);
    visit.obstacles = [
      ...interiorColliders(visit.type),
      ...residentColliders(visit.cast),
      ...interiorWorld.vehicles.map(residentialGarageCarCollider),
    ];
    player.interiorMode = true;
    player.setHolstered(true);
    const room = interiorRoom(msg.interiorType);
    visit.floorProfile=room.floorProfile;
    visit.cameraRooms=room.roomFocus?.rooms;
    const spawn = msg.interiorPosition ?? (msg.viaGarage && room.garageSpawn ? room.garageSpawn : room.spawn);
    player.setPosition(spawn.x, spawn.z, spawn.heading, spawn.elevY ?? 0);
    renderer.setInteriorCamera(true);
    renderer.azimuth = 0; // behind player, looking toward the counter (-Z)
    renderer.elevation = 0.78;
    renderer.target.set(player.x, player.y + 1.1, player.z);
    renderer.desiredTarget.copy(renderer.target);
    updateControlsHud();
  }, null, { ready: interiorRoomClass ? null : loadInteriorRoom(), onError: showInteriorLoadError });
}
function exitInteriorLocal(msg) {
  stopArcadePlay(true);
  clearInteriorLoadError();
  casinoMenu.close();
  collectionVenue.close();collectionStorageView.sync([]);
  homeTvController.clear();
  homeSeatController.clear();
  pendingHomeInvite=null;
  worldSpeech.clear();
  companionUi.closePartyMenu();
  npcChat.hide();
  rainHud.hide();
  npcUi.hideDialogue();
  shopMenu.close();
  wardrobeMenu?.close(true);
  fridgeMenu?.close(true);
  net.beginVisit(null);
  interiorState = null;
  docksidePhone.refreshHomeInvite();
  applyHudSettings();
  pendingInteriorExit = false;
  const enteredVehicleId = msg?.enteredVehicleId ?? null;
  const vehiclePose = msg?.vehiclePose ?? null;
  if (enteredVehicleId) {
    pendingVehicleActionUntil = performance.now() + 450;
    expectedVehicleMode = PLAYER_MODE.IN_VEHICLE;
  }
  interiorTransition.run("exit", pose => {
    restoreExteriorScene();
    const car = enteredVehicleId ? worldVehicles.get(enteredVehicleId) : null;
    if (car) {
      if (vehiclePose) snapWorldVehiclePose(car, vehiclePose);
      player.enterVehicle(car, { animate: false });
      lastUsedVehicle = car;
      suppressGarageAutoEnter = { vehicleNetId: car.netId };
      renderer.azimuth = car.heading + Math.PI;
      updateWeaponHud();
    } else {
      player.setPosition(pose.x, pose.z, pose.heading, pose.elevY);
    }
    renderer.target.set(player.x, player.y + 0.6, player.z);
    renderer.desiredTarget.copy(renderer.target);
    updateControlsHud();
  }, msg);
}
function restoreExteriorScene() {
  stopArcadePlay(true);
  casinoMenu.close();
  collectionVenue.close();collectionStorageView.sync([]);
  homeSeatController.clear();
  wardrobeMenu?.close(true);
  fridgeMenu?.close(true);
  luanaCompanion.leaveRoom();
  interiorWorld?.hide();
  player.interiorMode = false;
  player.setHolstered(false);
  setOutdoorVisible(true);
  renderer.setInteriorCamera(false);
}

function nearestDoor() {
  if (player.isInVehicle || player.isSwimming || interiorState) return null;
  let best = null;
  let bestDist = INTERIOR_ENTER_RADIUS;
  const desiredDoor = missionState?.run?.objective?.venue?.doorId;
  for (const door of interiorDoors) {
    const d = Math.hypot(player.x - door.x, player.z - door.z);
    if ((d < bestDist || (door.doorId===desiredDoor && d<INTERIOR_ENTER_RADIUS)) && d < (door.enterRadius ?? INTERIOR_ENTER_RADIUS) && matchesInteriorDoorHeight(door,player.elevY)) {
      if (door.doorId === desiredDoor) return {door,dist:d};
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
  if (arcadePlay) return arcadePlay.closing ? null
    : { kind: "arcadeExit", label: "STEP AWAY", text: isTouchDevice ? "Step away" : "E to step away" };
  if (!interiorState?.cast || shopMenu.open || homeMenuOpen() || collectingBag.open) return null;
  const stand=homeSeatController.prompt(player,{standOnly:true,touch:isTouchDevice});
  if(stand)return stand;
  const prompt = interactionAt(interiorState.type, interiorState.cast, player);
  if(interiorState.type==="luckyTideCasino"&&prompt?.kind!=="exit"&&!npcUi.conversation&&
      !worldSpeech.talking&&!docksidePhone.isOpen){
    const fixture=casinoFixtureAt(interiorRoom(interiorState.type),player);
    if(fixture){
      const label=t("Play")+" "+t(CASINO_TITLES[fixture.kind]);
      return {kind:"casinoGame",fixture,label,text:isTouchDevice?label:"E: "+label};
    }
  }
  if(prompt?.kind!=="exit"&&!npcUi.conversation&&!worldSpeech.talking&&!docksidePhone.isOpen){
    const cabinet=nearestArcadeCabinet(
      interiorWorld?.arcadeScreens()?.cabinets.filter(c=>c.playable),player);
    if(cabinet)return {kind:"arcade",cabinet,label:"PLAY",
      text:isTouchDevice?"Play "+cabinet.title:"E to play · "+cabinet.title};
  }
  if(prompt?.kind!=="exit"&&interiorState.propertyAccess!=="tour"){
    const drop=collectionStorageView.nearest(player);
    if(drop){const label=collectingPickupLabel(drop.itemId);return {kind:"collectionStorage",drop,text:isTouchDevice?label:"E · "+label};}
    const sink=collectionIndoorAt(interiorState.type,player);
    if(sink){const label=sink.label;return {kind:"collectionVenue",sink,text:isTouchDevice?label:"E · "+label};}
  }
  const wardrobe = prompt?.kind !== "exit" && interiorState.propertyAccess !== "tour" &&
    interiorState.property?.access !== "tour" ? wardrobeAt(interiorState.type, player) : null;
  if (wardrobe) {
    const label=t("Change outfit");
    return {kind:"wardrobe",wardrobe,text:isTouchDevice?label:"E · "+label};
  }
  const fridge = prompt?.kind !== "exit" && interiorState.propertyAccess==="owner" &&
    interiorState.property?.access==="owner" ? fridgeAt(interiorState.type,player) : null;
  if(fridge){
    const placement=interiorRoom(interiorState.type).props[Number(fridge.fixtureId.split(":")[1])];
    const label=fridgeText("open");
    return {kind:"fridge",placement,text:isTouchDevice?label:"E · "+label};
  }
  const sit=prompt?.kind!=="exit" && !missionBlocksSocialMessages() && homeSeatController.prompt(player,{touch:isTouchDevice,
    guestFixture:interiorWorld?.people?.homeActivity?.seatFixtureId,
  });
  if(sit)return sit;
  const tv=prompt?.kind!=="exit" && !missionBlocksSocialMessages() &&
    homeTvPrompt(interiorState,player,localInteriorTv,interiorWorld?.people?.homeActivity,{touch:isTouchDevice});
  if(tv)return tv;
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

function nearbyCollectingPickup() {
  if (!net.isOnline || interiorState || isCrossingDoor() || player.isInVehicle || player.isSwimming || collectingBag.open) return null;
  const fruit = fruitTreeEffects.nearestPickup(player);
  const beach = beachCollectibles.nearestPickup(player);
  if (!fruit || !beach) return fruit ?? beach;
  return Math.hypot(player.x - fruit.x, player.z - fruit.z) <= Math.hypot(player.x - beach.x, player.z - beach.z) ? fruit : beach;

}

function nearbyPropertySaleSign() {
  if(!saleSignWorld || !net.isOnline || interiorState || isCrossingDoor() ||
    player.isInVehicle || player.isEnteringVehicle || player.isSwimming || docksidePhone.isOpen ||
    islandMap.open || renderer.mode==="overview")return null;
  return saleSignWorld.nearest(player);
}
function tryPropertySaleSign() {
  const sale=nearbyPropertySaleSign();
  return !!sale && docksidePhone.openProperty(sale.id);
}

function tryCollectingPickup() {
  const fruit = nearbyCollectingPickup();
  if (!fruit) return false;
  net.sendPickupClaim(fruit.id);
  return true;
}

function toggleInteriorInteraction(preferCloserVehicle = false) {
  if (isCrossingDoor()) return true;
  if (sfxDialogueAdvance()) return true;
  if (interiorState) {
    const prompt = interiorPrompt();
    if (!prompt) return true;
    if (prompt.kind === "exit" && !pendingInteriorExit) {
      pendingInteriorExit = true;
      if (!net.sendInteriorExit()) pendingInteriorExit = false;
    } else if(prompt.kind==="casinoGame"){
      npcUi.hideDialogue();casinoMenu.show(prompt.fixture,interiorState.visitId);
    } else if(prompt.kind==="arcade"){
      npcUi.hideDialogue();startArcadePlay(prompt.cabinet);
    } else if(prompt.kind==="arcadeExit"){
      stopArcadePlay();
    } else if(prompt.kind==="collectionStorage"){
      net.sendCollectionAction({op:"storage",dropId:prompt.drop.id,nonce:crypto.randomUUID()});
    } else if(prompt.kind==="collectionVenue"){
      openCollectionVenue(prompt.sink);
    } else if (prompt.kind === "wardrobe") {
      npcUi.hideDialogue();
      openWardrobeMenu();
    } else if(prompt.kind==="fridge"){
      npcUi.hideDialogue();
      openHomeFridge();
    } else if(prompt.kind==="sitHomeSeat" || prompt.kind==="standHomeSeat"){
      homeSeatController.request(prompt.kind==="sitHomeSeat"?"sit":"stand");
    } else if(prompt.kind==="homeTV"){
      homeTvController.request(prompt);
    } else if (prompt.kind === "companion") {
      if(!characterMenu.openNearby())companionUi.contextualTalk();
    } else if (prompt.kind === "talk") {
      const actor=prompt.actor;
      if(isFistsWeapon(loadout.selected) && classifyWorldNpcInteraction(actor)==="menu_tree" && characterMenu.openNearby()){
        // Opened Sims-style radial menu for a non-staff female venue guest.
      } else if(actor.casinoGuest || actor.landmarkGuest || isInteriorStaffActor(actor)){
        // Interior staff & venue regulars get quick venue-flavored short text (no menu tree).
        interiorWorld?.people?.respond(actor.id,player);
        const line = isInteriorStaffActor(actor)
          ? pickShortTextLine({ npc: actor, interiorType: interiorState?.type, lastLine: lastStreetNpcId === actor.id ? lastStreetLine : null })
          : actor.line;
        lastStreetNpcId = actor.id;
        lastStreetLine = line;
        npcUi.showTalk({ok:true,card:actor,line,remaining:[],venue:interiorState.label},
          () => getMeshPortrait(actor.id));
        sfxNpcVoice({cue:"greet",npcId:actor.id,presetId:actor.presetId},Math.hypot(actor.x-player.x,actor.z-player.z));
      }else net.sendInteriorTransact("talk",crypto.randomUUID(),actor.id);
    } else if (prompt.kind === "counter") {
      npcUi.hideDialogue();
      interiorWorld?.people?.respond(prompt.actor.id,player);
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
  requestInteriorEntry(near.door);
  return true;
}
const missionNav = new MissionNav();
const routeChevron = new RouteChevron();
if (touchNoticeDock) touchNoticeDock.append(routeChevron.el);
const turnMarkers = new TurnMarkers(outdoorEffects, (x, z) => surfaceHeight(x, z, regionMap), {
  laneOffsetAt: (x, z) => roadLaneOffsetAt(x, z, minimapRoads),
});
const walkingTrail = new WalkingTrail(outdoorEffects, (x, z) =>
  Math.max(surfaceHeight(x, z, regionMap), padHeight(regionMap, x, z)));
const missionHud = new MissionHUD({
  list: document.getElementById("missionList"),
  banner: document.getElementById("districtMission"),
  current: document.getElementById("currentMission"),
  shortcut: document.getElementById("missionShortcut"),
  hudDirector,
  noticeDock: touchNoticeDock,
  phoneObjectives: inDocksidePlaytest,
  onObjectiveNotice({ mission, text, requirement, key, silent }) {
    docksidePhone?.receiveMissionUpdate({
      missionId: mission.id,
      sender: mission.giver?.name || mission.title,
      portrait: mission.giver?.portrait || null,
      title: mission.title,
      text,
      requirement,
      key,
      silent,
    });
  },
  onAction(action, missionId) {
    if (net.sendMissionAction(action, missionId) && action === "start") setSettingsOpen(false);
  },
});

const docksideChatter = docksideLoader && createDocksideChatter(missionHud);
let docksideBikers, bikerModule, previousChase;
const missionChoiceUI = inDocksidePlaytest && (gameConfig.storyWorkshop || inLiveViceKeyStory) ? createMissionChoiceUI({
  send: ({ missionId, stepId, optionId, visitId }) => net.sendMissionAction("choose", missionId, { stepId, optionId, visitId }),
}) : null;

let pendingMissionAction = null;
let handoffPhaseKey = null, handoffPhaseAt = 0, handoffInitialMs = 0, handoffLocked = false;
let handoffFocusBlend = 0, handoffFocusActive = false, handoffShotAzimuth = 0;
let handoffOriginalAzimuth = 0,handoffOriginalElevation = 0;
const handoffFocus = new THREE.Vector3();
function updateHandoffLock(run, now) {
  const phase = net.isOnline && !interiorState && player.isInVehicle && missionHandoffPhase(run);
  if (!phase) {
    handoffPhaseKey = null;
    handoffLocked = false;
    return false;
  }
  if (phase.key !== handoffPhaseKey) {
    handoffPhaseKey = phase.key;
    handoffPhaseAt = now;
    handoffInitialMs = Math.max(0,Math.min(phase.durationMs,Date.now()-phase.startedAt));
  }
  // A lost state transition or wrong clock cannot strand the controls.
  const elapsed = now-handoffPhaseAt+handoffInitialMs;
  handoffLocked = elapsed <= phase.durationMs + 1250;
  return handoffLocked;
}

function missionReactionOpen() {
  return missionState?.storyReaction?.id?.startsWith("venue:") && npcUi.dialogueOpen
    && !npcUi.storyOpen && !npcUi.conversation;
}
function currentMissionInteraction() {
  if (isCrossingDoor() || (interiorState && !interiorState.cast) || missionReactionOpen()
      || shopMenu.open || homeMenuOpen() || npcUi.dialogueOpen || worldSpeech.talking
      || !settingsOverlay.hidden || islandMap.open || docksidePhone.isOpen) return null;
  return visibleMissionInteraction(missionState?.run, player, interiorState);
}
function tryMissionInteraction() {
  if (handoffLocked) return true;
  if (missionReactionOpen()) {
    npcUi.hideDialogue();
    return true;
  }
  if (missionChoiceUI?.isOpen) return true;
  const objective = currentMissionInteraction();
  if (!objective) return false;
  const run = missionState.run, visitId = interiorState?.visitId;
  const key = [run.missionId,run.stepIndex,objective.stepId,visitId].join("/");
  const now = performance.now();
  if (pendingMissionAction?.key === key && now < pendingMissionAction.until) return true;
  if (net.sendMissionAction("interact",run.missionId,{stepId:objective.stepId,visitId})) {
    pendingMissionAction = { key, until: now + 950 };
  }
  return true;
}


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
  const indoor=interiorState?.cast && interiorWorld?.people?.actors.find(entry=>entry.actor.id===pair.actorId);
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
  const people=interiorWorld?.people;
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
const REJECT_SPEECH_COOLDOWN_MS = 20_000;
let nextRejectLineAt = 0;

const companionUi = createCompanionUi({
  send: (sub,npcId,extras)=>{
    if(extras?.visitId)net.flushInteriorInput();
    return net.sendNpcAction("companion",npcId,{sub,...extras});
  },
  getContext: ()=>{
    const canUse=net.isOnline && !missionBlocksSocialMessages() && settingsOverlay.hidden && !islandMap.open && !paintGarage?.active &&
      (!interiorState || Boolean(interiorState.cast)) && !shopMenu.open && !homeMenuOpen() && !pendingInteriorExit &&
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
    const actor=interiorWorld?.people?.actors.find(e=>e.actor.npcId===member.id);
    const built=actor?.built ?? npcRenderer.entries.get("town_"+member.npcId)?.built;
    if(built)return renderNpcPortrait(built);
    if(!member.presetId)return null;
    const bust=buildNpc(member.presetId);
    try {return renderNpcPortrait(bust);} finally {bust.dispose();}
  },
  onPartyStarted(){worldSpeech.clearNpc();},
  onPose(pose){
    if(pose.visitId===interiorState?.visitId)interiorWorld?.people?.moveCompanion(pose);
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
    if(interiorState)interiorWorld?.people?.playCompanionEmote(emote.actorId,emote.partner,delay);
    else npcRenderer.playCompanionEmote(emote.npcId,emote.partner,delay);
  },
  onScene(scene){
    if(!interiorState || (scene && scene.visitId!==interiorState.visitId))return;
    interiorState.dateScene=scene;
    if(scene?.stage==="activity" || scene?.stage==="serving")playerCompanionEmote=null;
    if(interiorState.cast)interiorWorld?.people?.setDateScene(scene);
  },
  showLine(msg,text){
    if (missionBlocksSocialMessages() || !settingsOverlay.hidden || islandMap.open || paintGarage?.active || document.hidden || (isTouchDevice && touchOwner !== "game")) return;
    if(msg.cue?.startsWith("home_") && msg.visitId!==interiorState?.visitId)return;
    const actor=interiorState?.cast?.find(a=>a.npcId===msg.contact);
    if(actor) interiorWorld?.people?.respond(actor.id,player);
    if(msg.emote?.pair==="high_five" && player.weaponMesh?.group.visible)text=companionText("high_five_hands_free");
    const voice=companionVoiceCue(msg.cue);
    const silent=/^home_(?:moment_|notice_|tv_off$|prep$|request_prep$)/.test(msg.cue??"");
    const boardingVisible=msg.stage==="boarding" && !interiorState;
    if(boardingVisible || (!player.isInVehicle && (actor || !interiorState))){
      const primary=["party_chat","warm","neutral","awkward"].includes(msg.cue) || msg.cue?.startsWith("discover_") || msg.cue?.startsWith("home_request_");
      if (primary && (!isTouchDevice || docksidePhone.isOpen)) docksidePhone.closeForDialogue();
      worldSpeech.companion({id:msg.messageId,npcId:msg.npcId,actorId:actor?.id,visitId:msg.visitId,
        name:msg.name,presetId:msg.presetId,text,voice,silent},{primary});
      return;
    }
    let stop;
    if(npcChat.showLine({id:"town_"+msg.npcId,presetId:msg.presetId,name:msg.name},
      text,3400,false,()=>stop?.(),()=>npcChat.hide()) && !silent && canPlayNpcVoice()){
      stop=playNpcVoice(audioCtx,sfxMaster,{cue:voice,npcId:msg.contact,presetId:msg.presetId},0,{handle:true});
      if(!stop)stop=null;
    }
  },
  onActor:syncInteriorCompanionActor,
  onCash(money){profileMoney=money;updateProfilePanel();},
  onCarRefusal(npcId,problem,{explicit=false}={}){
    if (missionBlocksSocialMessages() || interiorState || pendingInteriorDoor ||
      !settingsOverlay.hidden || islandMap.open || paintGarage?.active || document.hidden) return;
    // Keep slow-down hints and explicit player-triggered refusals responsive,
    // but skip passive drive-by text clutter for rejected vehicles (NPCs show disgusted emojis).
    if (problem !== "pull_over" && !explicit) return;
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
    setMapWaypoint({x:msg.point.x,z:msg.point.z,name:contact.name},{snapToParking:false});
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
  touch: isTouchDevice,
  // Starting a conversation closes the phone panel: dialogue and phone
  // never share the screen (Thiago, 2026-12-22).
  onDialogueOpen: () => {
    if (isTouchDevice) {
      hudDirector.setLock("dialogue", HUD_TIER.DIALOGUE, true);
      if (docksidePhone.isOpen) docksidePhone.closeForDialogue();
      if (chat.isVisible) chat.setVisible(false);
    } else docksidePhone.closeForDialogue();
  },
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
  setMapWaypoint({ x: p.x, z: p.z, name: p.name, propertyId: p.id, garageId: p.garageId, isCarTarget: true });
  docksidePhone.close();
}
const propertyService = urlParams.get("offline") === "1"
  ? soloPropertyClient({map:regionMap,regionId:activeRegionId,getRoom:()=>net.soloRoom,onPurchase:homePurchased,onWaypoint:homeWaypoint})
  : propertyClient({apiUrl:API_URL,getToken:()=>window.__AUTH__?.token || getToken(),regionId:activeRegionId,onPurchase:homePurchased,onWaypoint:homeWaypoint});
if(saleSignWorld){
  const load=propertyService.load;
  let started=0,accepted=0;
  let postedScope=propertyService.sessionScope?.();
  // Phone refreshes and world reconnects use the same authenticated market.
  // Read-only; signs do not grant access or create a quote.
  propertyService.load=async (owner=propertyService.sessionScope?.(),signal)=>{
    if(postedScope!==owner){postedScope=owner;saleSignWorld.setAvailable([]);}
    const request=++started;
    const status=await load(owner,signal);
    if(request>accepted && postedScope===owner && validPropertyMarketStatus(status)){
      accepted=request;
      saleSignWorld.setAvailable(availablePropertySignIds(status,activeRegionId));
    }
    return status;
  };
  refreshSignMarket=async ()=>{
    try{await propertyService.load();}
    catch{/* Keep the last known stock on a brief connection failure. */}
  };
}
let pendingHomeInvite=null,homeHintShown=false;
const homeInviteProblem=contact=>homeInviteBlocked({contact,
  owner:interiorState?.property?.access==="owner" && interiorState?.propertyAccess==="owner",
  busy:!net.isOnline || missionBlocksSocialMessages(),party:companionUi.activeMember});
function maybeShowHomeInviteHint(){
  if(homeHintShown || !wakeContacts.some(contact=>contact.companion && contact.met && !homeInviteProblem(contact)))return false;
  homeHintShown=true;
  const key="tv-home-visitor-hint:"+(authUser?.id??"solo");
  try{
    if(localStorage.getItem(key))return false;
    localStorage.setItem(key,"1");
  }catch{}
  showPickupToast(homeGuestText("home_invite_hint"),4300);
  return true;
}
function inviteCompanionHome(contactId) {
  const problem=homeInviteProblem(wakeContacts.find(c=>c.id===contactId && c.companion && c.met));
  if(problem){showPickupToast(homeGuestText(problem));return false;}
  if(pendingHomeInvite && performance.now()-pendingHomeInvite.at<4500)return false;
  const requestId=crypto.randomUUID();
  // Solo loopback can deliver its acknowledgement inside sendNpcAction().
  const request=pendingHomeInvite={requestId,visitId:interiorState.visitId,at:performance.now()};
  try{
    net.flushInteriorInput();
    if(net.sendNpcAction("companion",contactId,{sub:"invite_home",visitId:request.visitId,requestId}))return true;
  }catch{}
  if(pendingHomeInvite===request)pendingHomeInvite=null;
  showPickupToast(homeGuestText("home_busy"));
  return false;
}
const presetPortraitCache = new Map();
const getPresetPortrait = (presetId) => {
  if (!presetId) return null;
  if (presetPortraitCache.has(presetId)) return presetPortraitCache.get(presetId);
  const built = buildNpc(presetId);
  let src = null;
  try { src = renderNpcPortrait(built); } finally { built.dispose(); }
  if (src) {
    if (presetPortraitCache.size >= 128) presetPortraitCache.delete(presetPortraitCache.keys().next().value);
    presetPortraitCache.set(presetId, src);
  }
  return src;
};
const docksidePhone = createDocksidePhone({
  hudDirector, noticeDock: touchNoticeDock, photoStore,
  onCamera:()=>wildlifeView.openCamera(),
  onBag:()=>collectingBag.openBag(),
  onInviteHome:inviteCompanionHome,homeInviteProblem,
  getPortrait:getPresetPortrait,
  waifuOptions: authUser && urlParams.get("offline") !== "1" && !inLocalStoryPlaytest ? {
    apiUrl:API_URL,getToken:()=>window.__AUTH__?.token || getToken(),
    onAvailability:()=>npcUi.updateContacts(npcUi.contacts),
    canAlert:()=>!missionBlocksSocialMessages() && !wakeIntro?.playing && !missionState?.travisScene &&
      !npcUi.dialogueOpen && !npcChat.focused && !worldSpeech.talking && !interiorState && !islandMap.open,
    getPortrait:getPresetPortrait,
  } : null,
  propertyService,
  onNewMessage: () => {
    // Silent while an NPC dialogue is open; the offer pops after it closes.
    if (sfxVolume <= 0 || npcUi.dialogueOpen) return;
    missionMessageSound.volume = sfxVolume;
    missionMessageSound.currentTime = 0;
    missionMessageSound.play().catch(() => {});
  },
  action: (offerId) => net.sendMissionAction("accept_offer", offerId),
  missionAction: (action, missionId, options) => net.sendMissionAction(action, missionId, options),
  missionResetLabel: isLocalhost && gameConfig.devMode && gameConfig.localDev && gameConfig.missionResetLabel,
  onMissionNavigate: state => {
    // A selected mission takes priority over a stale manually chosen map pin.
    setMapWaypoint(null);
    missionNav.cached=null;
    pendingMissionAction=null;
    missionChoiceUI?.update(null,player);
    missionHud.dismissReceipt({ includeQueued: true });
    missionHud.updateNotice(null);
    missionHud.update(state);
  },
  canUse: () => settingsOverlay.hidden && !homeMenuOpen() && !collectingBag.open && !wakeIntro?.playing && !npcUi.storyOpen && !npcUi.dialogueOpen && !missionState?.travisScene && !paintGarage?.active &&
    (!isTouchDevice || touchOwner === "game" || touchOwner === "phone"),
  canAccept: () => !player.isInVehicle,
  canPresentMissionOffer: () => missionHud.nextMissionOfferReady,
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
      : card.id === DOCKSIDE_NPC ? redbanMeet : null;
    return pos && {
      id: `named_${card.id}`, npcId: card.id, name: card.name, tier: card.tier,
      presetId: card.bodyPreset, x: pos.x, z: pos.z,
      heading: Math.atan2(-pos.x, -pos.z), pose: "idle", animPhase: 0,
    };
  })
  .filter(Boolean);
const namedNpcTags = new Map();
const luanaCompanion = createLuanaCompanion(namedNpcBodies, npcRenderer.entries, regionMap, world.colliders);
let lastIntroAck = -Infinity;
const wakeIntro = wakeLayout ? createWakeIntro({
  renderer, layout: wakeLayout, map: regionMap, actors: namedNpcBodies, playerGroup: player.group,
  getPlayerLook: () => player.npcConfig, profileId: authUser?.id,
  replayable: inMissionStudio,
  ground: (x, z) => surfaceHeight(x, z, regionMap),
  // Reuse the driving SFX: locked-wheel screech into Codex's crash recipe.
  prepareAudio: () => { ensureAudio(); },
  brakeSfx: () => {
    // A suspended context would queue the cue and play it out of sync on a later click.
    if (ensureAudio()?.state !== "running") return;
    sfxNoise({ dur: .85, vol: .12, filterType: "bandpass", freq: 1150, freqEnd: 720, q: 9 });
    sfxBrakeSqueal();
  },
  impactSfx: () => {
    if (ensureAudio()?.state !== "running") return;
    sfxCrash(1); sfxScrape();
  },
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
  luanaCompanion.update(missionState?.run, player, dt, wakeIntro?.playing || waitingForSpawn, interiorState, interiorWorld?.people);
  // Hide a named body while that NPC is the active mission passenger, so
  // Marta never stands at her trailer and rides in your cab at once.
  const passengerId = missionState?.run?.objective?.passenger?.npcId;
  const objective = missionState?.run?.objective;
  const missionActorId = !interiorState && !objective?.venue && (["interaction","choice"].includes(objective?.kind) || objective?.curbside)
    ? (objective.interaction?.speaker?.npcId ?? objective.interaction?.npcId
      ?? missionState?.catalog?.find(m=>m.id===missionState?.run?.missionId)?.giver?.npcId) : null;
  const hidesTravis = docksideLoader?.stage || travisCinematics?.hidesTravis || missionState?.travisScene?.phase?.startsWith("travis_");
  const bodies = namedNpcBodies.filter((b) => b.npcId !== passengerId && b.npcId !== missionActorId && (!hidesTravis || b.npcId !== "travis-philips") &&
    (!(wakeIntro?.playing||catchStudioVisual?.active) || !["luana-caminos", "travis-philips"].includes(b.npcId)));
  updateNamedNpcRoutines(bodies, dt, {
    regionMap,
    pauseAll: Boolean(wakeIntro?.playing || interiorState || npcUi?.storyOpen),
  });
  for (const body of bodies) if (!body.storyPassenger) body.animPhase = now / 1000;
  const scenery = (interiorState || wakeIntro?.playing || travisCinematics?.hidesTravis)
    ? [] : waterfrontActivity(player.x, player.z, now);
  npcRenderer.sync(
    [...npcManager.npcs, ...policeView.people, ...bodies, ...scenery],
    worldVehicles.list,
    undefined,
    player.isInVehicle ? player.vehicle : null,
  );
  syncNamedNpcNameTags(namedNpcTags, bodies, npcRenderer.entries);
}
function nearestNamedNpc(maxDist = 4) {
  if (player.isInVehicle) return null;
  let best = null;
  const targetId = inWakeUpBroke ? missionState?.run?.objective?.npcId : null;
  const objective = missionState?.run?.objective;
  const missionActorId = !objective?.venue && (["interaction","choice"].includes(objective?.kind) || objective?.curbside)
    ? (objective.interaction?.speaker?.npcId ?? objective.interaction?.npcId
      ?? missionState?.catalog?.find(m=>m.id===missionState?.run?.missionId)?.giver?.npcId) : null;
  for (const body of namedNpcBodies) {
    if (body.storyPassenger || body.npcId===missionActorId || (targetId && body.npcId !== targetId)) continue;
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
  interiorActors: interiorWorld?.people?.actors,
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
    if (kind === "companion" && message.kind === "luana_car")
      return missionState?.run?.missionId === TRAVIS_CAR_MISSION && missionState.run.status === "active"
        ? luanaCompanion.speaker : null;
    if(kind==="companion" && message.actorId){
      if(message.visitId!==interiorState?.visitId)return null;
      const entry=interiorWorld?.people?.actors.find(a=>a.actor.id===message.actorId && a.actor.companion);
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
    if(message.silent)return;
    sfxNpcVoice({cue:message.voice??(message.kind==="reject"?"near":message.kind==="next"?"companion":"greet"),
      npcId:message.npcId, presetId:message.presetId },distance);
  },
});
const luanaCarBanter = createLuanaCarBanter(worldSpeech);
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
  interactNpcWorldPos.set(actor.x, (actor.seat || 0.04)+1.05+(interiorState?.floorProfile?(actor.elevY??0):0), actor.z);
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
  if (el.dataset.promptText === text && el.dataset.promptLanguage === GAME_LANGUAGE) return;
  el.dataset.promptText = text;
  el.dataset.promptLanguage = GAME_LANGUAGE;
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

// Anchor the prompt just above the actual wardrobe mesh. The shared plan
// supplies its placement and catalog height, so rotated wardrobes and
// different house layouts need no hard-coded screen coordinates.
function positionInteractPromptAboveHomeProp(placement) {
  const prop = homePropSpec(placement);
  if (!prop || !renderer.camera) return false;
  interactProj.set(prop.x,(prop.y??0)+prop.h,prop.z).project(renderer.camera);
  if (interactProj.z < -1 || interactProj.z > 1 ||
      Math.abs(interactProj.x)>1 || Math.abs(interactProj.y)>1) return false;
  const w=window.innerWidth,h=window.innerHeight;
  interactPrompt.classList.add("interact-prompt--floating","interact-prompt--wardrobe");
  const width=interactPrompt.offsetWidth,height=interactPrompt.offsetHeight;
  const edge=isTouchDevice?6:12, gap=isTouchDevice?6:9;
  const sx=(interactProj.x*.5+.5)*w,sy=(-interactProj.y*.5+.5)*h;
  const left=Math.max(edge,Math.min(w-width-edge,sx-width/2));
  const top=Math.max(edge,Math.min(h-height-edge,sy-height-gap));
  interactPrompt.style.transform=`translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
  return true;
}

/** Nearest ambient pedestrian (dating-system basis: anyone is talkable). */
function nearestAmbientNpc(maxDist = NPC_SPEECH_PRIMARY_RADIUS) {
  if (player.isInVehicle || interiorState) return null;
  let best = null;
  for (const npc of [...npcManager.npcs, ...policeView.people]) {
    if (!npc.presetId || isWildlife(npc.presetId) || npc.dead || npc.inVehicle || npc.dispatched) continue;
    const dist = Math.hypot(player.x - npc.x, player.z - npc.z);
    if (dist <= maxDist && (!best || dist < best.dist)) best = { ...npc, dist };
  }
  return best;
}

const BEACH_GIRL_PRESETS = new Set(BEACH_WALKERS);

let lastStreetNpcId = null, lastStreetLine = null;
let pendingStreetTalk = null;
const isStreetTalkPending = () => Boolean(pendingStreetTalk && pendingStreetTalk.until > performance.now());
function closeStreetTalk() {
  if (isStreetTalkPending()) pendingStreetTalk.cancelled = true;
  worldSpeech.dismiss();
}

const weaponReactionThrottle = createWeaponReactionThrottle();
const worldSocialMemory = createWorldSocialMemory();
let nextWeaponReactionProbe = 0;

function nearbySocialVenueTag(x, z, maxDist = 18) {
  for (const anchor of buildingAnchors) {
    const tag = anchor.presetKey || anchor.type || anchor.id;
    if (!venueKindFromTag(tag)) continue;
    const dist = Math.hypot(x - anchor.x, z - anchor.z) - Math.max(anchor.radiusX || 0, anchor.radiusZ || 0);
    if (dist <= maxDist) return tag;
  }
  return null;
}

function runWorldSocialShortTalk(npc, { interior = false } = {}) {
  if (!npc) return false;
  const armedLine = !isFistsWeapon(loadout.selected) ? weaponReactionLine(loadout.selected) : null;
  const line = armedLine ?? pickShortTextLine({
    npc,
    interiorType: interior ? interiorState?.type : null,
    lastLine: lastStreetNpcId === npc.id ? lastStreetLine : null,
  });
  lastStreetNpcId = npc.id;
  lastStreetLine = line;
  if (interior) {
    interiorWorld?.people?.respond(npc.id, player);
    const displayName = npc.name || t(npcJobLabel(npc));
    npcUi.showTalk({ ok: true, card: { name: displayName, portrait: npc.portrait }, line, remaining: [], venue: interiorState?.label },
      () => getMeshPortrait(npc.id));
    sfxNpcVoice({ cue: "greet", npcId: npc.id, presetId: npc.presetId }, Math.hypot((npc.x ?? 0) - player.x, (npc.z ?? 0) - player.z));
    return true;
  }
  const live = npcManager.npcs.find((n) => n.id === npc.id);
  if (live && live.routineId === "beach" && BEACH_GIRL_PRESETS.has(live.presetId) && live.routineState) {
    live.routineState.talkTimer = 2.8;
    live.routineState.talkTarget = { x: player.x, z: player.z };
  }
  return worldSpeech.talk(npc, line);
}

let pendingWorldSocialReaction = null;
let pendingWorldSocialState = null;
const worldSocialProj = new THREE.Vector3();

function cancelPendingWorldSocialReaction() {
  if (pendingWorldSocialReaction) {
    clearTimeout(pendingWorldSocialReaction);
    pendingWorldSocialReaction = null;
  }
  pendingWorldSocialState = null;
}

function spawnWorldSocialFloat(root, { badge, sentiment, hearts = false } = {}) {
  if (!root || !badge || !renderer?.camera) return;
  root.getWorldPosition(worldSocialProj);
  worldSocialProj.y += 1.65;
  if (!projectOverlayPoint(worldSocialProj, renderer.camera)) return;
  const rect = canvas.getBoundingClientRect();
  const x = rect.left + (worldSocialProj.x + 1) * rect.width / 2;
  const y = rect.top + (1 - worldSocialProj.y) * rect.height / 2;
  const el = document.createElement("div");
  const cls = sentiment === "negative" ? "is-negative"
    : hearts ? "is-romance"
    : sentiment === "positive" ? "is-positive"
    : "is-neutral";
  el.className = "world-social-float " + cls;
  el.textContent = badge;
  el.style.left = Math.round(x) + "px";
  el.style.top = Math.round(y) + "px";
  document.body.append(el);
  setTimeout(() => el.remove(), 1400);
}

function showWorldSocialPill(text, { isContact = false } = {}) {
  if (!text) return;
  const el = document.createElement("div");
  el.className = "world-social-pill" + (isContact ? " is-contact" : "");
  el.textContent = text;
  document.body.append(el);
  setTimeout(() => el.remove(), 2500);
}

function runWorldSocialAction(target, value) {
  const npc = target?.actor;
  if (!npc) return false;
  const mem = worldSocialMemory.get(npc);
  const outcome = resolveWorldSocialAction({
    npc,
    value,
    context: target.context,
    state: mem,
    lastLine: mem.lastLine ?? (lastStreetNpcId === npc.id ? lastStreetLine : null),
  });
  if (!outcome) return false;
  cancelPendingWorldSocialReaction();

  // Send authoritative world_social request to server / solo room so relationship,
  // Phone > Waifus contact unlock, and Charisma XP persist cleanly.
  const nearbyVenueType = interiorState ? null : nearbySocialVenueTag(npc.x ?? 0, npc.z ?? 0);
  const sent = net.sendNpcAction("world_social", npc.id, {
    value,
    presetId: npc.presetId,
    actorName: target.member?.name ?? null,
    nearbyVenueType,
    warmth: mem.warmth,
  });

  const activeRequest = { npcId: npc.id, value, fallback: outcome, server: null };
  pendingWorldSocialState = activeRequest;
  if (!sent) {
    worldSocialMemory.record(npc, {
      delta: outcome.warmthDelta ?? 0,
      positive: outcome.sentiment === "positive",
      gotNumber: outcome.gotNumber,
      line: outcome.line,
    });
  }
  lastStreetNpcId = npc.id;
  lastStreetLine = outcome.line;

  const visitId = interiorState?.visitId ?? null;
  const nowSec = performance.now() / 1000;

  // Step 2: Player faces the NPC, performs the menu action animation + gibberish voice SFX.
  if (!player.isInVehicle && !player.isSwimming) {
    const dx = (npc.x ?? 0) - player.x;
    const dz = (npc.z ?? 0) - player.z;
    if (Math.hypot(dx, dz) > 0.08) player.heading = Math.atan2(dx, dz);
    if (outcome.playerEmote) {
      playerCompanionEmote = {
        clip: companionEmote(outcome.playerEmote, nowSec),
        visitId,
        worldSocial: true,
      };
    }
    sfxNpcVoice({
      cue: outcome.playerVoiceCue ?? "companion",
      npcId: authUser?.id ?? "local-player",
      presetId: currentLookValue ?? "jason_coastal",
    }, 0);
  }

  // Hold the NPC's attention while watching the player perform Step 2.
  if (interiorState) {
    interiorWorld?.people?.respond(npc.id, player);
  } else {
    const live = npcManager.npcs.find((n) => n.id === npc.id);
    if (live?.routineState) {
      live.routineState.talkTimer = 4.2;
      live.routineState.talkTarget = { x: player.x, z: player.z };
    }
  }

  // Step 3: After the player performs the action, the NPC reacts with her emote + floating ++/-- + voice + textbox.
  const delayMs = outcome.reactionDelayMs ?? 950;
  pendingWorldSocialReaction = setTimeout(() => {
    pendingWorldSocialReaction = null;
    const resolved = activeRequest.server ?? outcome;
    if (pendingWorldSocialState === activeRequest) pendingWorldSocialState = null;
    if ((interiorState?.visitId ?? null) !== visitId || player.isInVehicle || player.isSwimming ||
      missionBlocksSocialMessages()) return;
    if (interiorState) {
      const liveEntry = interiorWorld?.people?.actors.find((a) => a.actor.id === npc.id);
      if (!liveEntry) return;
      const dist = Math.hypot((liveEntry.actor.x ?? 0) - player.x, (liveEntry.actor.z ?? 0) - player.z);
      if (dist > 6.5) return;
      interiorWorld.people.respond(npc.id, player);
      if (resolved.npcEmote) interiorWorld.people.playSocialEmote(npc.id, resolved.npcEmote);
      spawnWorldSocialFloat(liveEntry.built?.group, resolved);
      npcUi.showTalk({ ok: true, card: { name: resolved.name || target.member.name, portrait: npc.portrait }, line: resolved.line, remaining: [], venue: interiorState.label },
        () => getMeshPortrait(npc.id));
      sfxNpcVoice({ cue: resolved.warm ? "greet" : "companion", npcId: npc.id, presetId: npc.presetId }, dist);
    } else {
      const liveNpc = [...npcManager.npcs, ...policeView.people].find((n) => n.id === npc.id);
      if (!liveNpc || liveNpc.dead || liveNpc.inVehicle) return;
      if (Math.hypot(liveNpc.x - player.x, liveNpc.z - player.z) > 6.5) return;
      if (resolved.npcEmote) {
        npcRenderer.playSocialEmote(liveNpc.id, resolved.npcEmote, { hearts: resolved.hearts, disgust: resolved.disgust });
      }
      const entry = npcRenderer.entries.get(liveNpc.id);
      if (entry?.built?.group) spawnWorldSocialFloat(entry.built.group, resolved);
      worldSpeech.talk(liveNpc, resolved.line);
    }
    if (resolved.newContact) {
      showWorldSocialPill(`♥ ${resolved.name ? resolved.name + " · " : ""}${t("Added to Phone → Waifus!")} (${t("Fling")})`, { isContact: true });
    } else if (resolved.charismaXpAwarded > 0) {
      showWorldSocialPill(`+${resolved.charismaXpAwarded} ${t("Charisma XP")}`);
    }
  }, delayMs);

  return true;
}

function talkToAmbientNpc() {
  const npc = nearestAmbientNpc();
  if (!npc) return false;
  if (!isFistsWeapon(loadout.selected)) {
    const warn = weaponReactionLine(loadout.selected);
    if (warn) {
      lastStreetNpcId = npc.id;
      lastStreetLine = warn;
      return worldSpeech.talk(npc, warn);
    }
  }
  const mode = classifyWorldNpcInteraction(npc);
  if (mode === "menu_tree" && isFistsWeapon(loadout.selected) && characterMenu.openNearby()) {
    return true;
  }
  return runWorldSocialShortTalk(npc, { interior: false });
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
  maybeShowHomeInviteHint();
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
    missionHud.noticeKey = null;
    if (inMissionStudio && state.run?.missionId === WAKE_UP_BROKE) {
      wakeIntro?.reset();
      lastIntroAck = -Infinity;
    } else wakeIntro?.cancel();
    if (inMissionStudio) {
      clearGameplayInput();
      pendingVehicleActionUntil = 0;
      expectedVehicleMode = null;
      hideCapture();
    }
    if (npcUi.storyOpen) npcUi.hideDialogue();
    if (state.phoneResult?.action !== "phone_reset") docksidePhone?.resetPlaytest();
    missionMarker.update(null);
    docksideLoader?.update(null);
    docksideBikers?.clear();
    previousChase = null;
  }
  if (state?.playtestJump !== missionState?.playtestJump || state?.run?.status !== "active" ||
      state.run.objective?.dockside?.stage !== "delivery") docksideChatter?.reset();
  const currentId = state?.run?.missionId;
  if (currentId !== TRAVIS_CAR_MISSION || state.run.status !== "active" || state.playtestJump !== missionState?.playtestJump)
    luanaCarBanter.reset();
  if (notify && state?.run?.status === "succeeded" && window.TurboAttribution) {
    window.TurboAttribution.trackMetaOnce("vk_meta_activated", "Activated", {}, true);
  }
  const paid = notify && currentId && state.run.status === "succeeded"
    && missionState?.run?.status === "reward_pending";
  const rideLine = state?.storyReaction;
  const venueReaction = rideLine?.id?.startsWith("venue:");
  if ((venueReaction || (!travisCinematics && (rideLine?.id?.startsWith("marta:") || rideLine?.id?.startsWith("dockside:"))))
      && rideLine.id !== missionState?.storyReaction?.id) {
    if (venueReaction) {
      missionChoiceUI?.close();
      worldSpeech.clearNpc();
      if (npcUi.dialogueOpen) npcUi.hideDialogue();
    }
    npcUi.showRideLine(rideLine, () => {
      if (venueReaction && (missionInteractionVisual.actor || curbsideMissionVisual.actor))
        return renderNpcPortrait(missionInteractionVisual.actor ?? curbsideMissionVisual.actor);
      return getMeshPortrait(namedNpcBodies.find(body => body.npcId === rideLine.speaker?.npcId)?.id ?? rideLine.speaker?.npcId);
    });
  }
  if (notify && state?.chapter?.trailer?.id && state.chapter.trailer.id !== missionState?.chapter?.trailer?.id)
    void refreshHomeGarageAccess();
  const enteringMission = missionBlocksSocialMessages(state) && !missionBlocksSocialMessages();
  if (state?.run?.missionId !== missionState?.run?.missionId ||
      state?.run?.stepIndex !== missionState?.run?.stepIndex || state?.run?.status !== missionState?.run?.status) {
    pendingMissionAction = null;
  }
  missionState = state;
  if (enteringMission) {
    worldSpeech.clearNpc();
    if (npcChat.focused) npcChat.hide();
    companionUi.update();
  }
  if (storyCrossing) storyCrossing.hidden = state?.chapter?.debtDue !== 0 ||
    !state?.catalog?.some((mission) => mission.id === "leave_vice_key" && mission.completed === true);
  missionHud.update(state, { paid, notify });
  syncDocksidePhone(state);
  const objective = state?.run?.objective;
  if (objective?.eventSms && docksidePhone) {
    const giver = state.catalog.find(m => m.id === currentId)?.giver;
    docksidePhone.receiveText({
      id: ["step", currentId, state.run.stepIndex, objective.presentationEvent].join(":"),
      sender: giver?.name || "Vice Mobile", portrait: giver?.portrait, text: objective.eventSms,
    }, { silent: !notify });
  }
  if (state?.respraySms) docksidePhone?.receiveText(state.respraySms, { silent: !notify && Boolean(state.respraySms.historical) });
  if (state?.taxiSms) docksidePhone?.receiveText(state.taxiSms, { silent: !notify && Boolean(state.taxiSms.historical) });
  if (inWakeUpBroke) setWakeContacts(wakeContacts);
  missionMarker.update(state?.run);
  if (interiorState || isCrossingDoor() || islandMap.open || wakeIntro?.playing || travisCinematics?.playing || Boolean(state?.travisScene)) {
    missionMarker.group.visible = false;
  }
  docksideLoader?.update(state?.run);
  if (!docksideLoader?.stage && docksideBikers?.spares.size) docksideBikers.clear();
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
  onLobbyRedirect(code, message) {
    clearDevResume();
    if (inLocalStoryPlaytest) {
      if (code === "MAP_UNAVAILABLE") {
        showLoadError(t(message || "Could not load the game. Please refresh and try again."));
        return;
      }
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
      if (message) sessionStorage.setItem("vk_lobby_msg", t(message));
    } catch {}
    gamePage().location.replace("lobby.html");
  },
  onStatusChange({ status, detail, rttMs, playerCount, netState }) {
    if (status !== "online") {
      wardrobeMenu?.close(true);
      fridgeMenu?.close(true);
      homeTvController.clear();
      homeSeatController.clear();
      pendingHomeInvite=null;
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
      netStatus.textContent = t(detail ? `Offline (${t(detail)})` : "Offline (Solo)");
    }
  },
  onPlayerMeta(msg) {
    remotePlayers.applyMetaList(msg.players);
    updatePeoplePanel();
  },
  onPlayerEvent(msg) {
    if (msg.event === "dockside_chase") {
      const dock = missionState?.run?.objective?.dockside;
      if (dock?.stage === "delivery" && dock.vanId === msg.vanId) {
        dock.chase = msg.chase;
        const damage = worldVehicles.get(msg.vanId)?.damage;
        if (damage && !damage.exploded && msg.chase.vanMaxHp) {
          damage.hp = msg.chase.vanHp;
          damage.maxHp = msg.chase.vanMaxHp;
          damage.stage = msg.chase.vanStage;
        }
      }
      return;
    }
    if (msg.event === "rocketImpact") {
      shootingFx.finishRocket(msg.shotId);
      if (msg.hit) shootingFx.triggerHitMarker(false);
      // A tracked wreck plays its own fireball on the state transition.
      if (!msg.wreck || !worldVehicles.get(msg.wreck)) triggerWorldExplosion(msg.x, msg.z, msg.radius);
      return;
    }
    if(msg.event==="collection_result"){
      if(msg.ok){
        if(msg.itemId&&Number.isInteger(msg.itemQuantity))collectingBag.setItemQuantity(msg.itemId,msg.itemQuantity);
        if(msg.collection){collectingBag.syncProgress(msg.collection);collectionVenue.syncProgress(msg.collection);}
        collectionVenue.syncInventory(collectingBag.inventory);
        if(Number.isFinite(msg.money)){profileMoney=msg.money;updateProfilePanel();}
        if(Number.isFinite(msg.hp)){if(interiorState)interiorState.law.hp=msg.hp;const fill=document.getElementById("hudHpFill");if(fill)fill.style.width=`${Math.max(0,Math.min(100,msg.hp))}%`;}
        if(msg.dropId)collectionStorageView.remove(msg.dropId);
      }
      if(msg.op==="deliver")collectionVenue.handleReceipt(msg);
      else if(msg.op==="storage")showPickupToast(msg.ok?`+1 ${collectingItemName(msg.itemId)}`:msg.code==="BAG_FULL"?bagText("full"):"Unavailable");
      else if(msg.op==="photo")wildlifeView.photoResult(msg);
      else if(msg.op==="fishStart"||msg.op==="fishFinish")wildlifeView.fishingResult(msg);
      return;
    }
    if (msg.event === HIVE_FALL_EVENT) { beachCollectibles.dropHive(msg.pickupId); return; }
    if (msg.event === "beach_collectibles") { beachCollectibles.sync(msg.items, msg.beachTime); return; }
    if (msg.event===FRUIT_TREE_EVENT) {
      if (!interiorState && Math.hypot(player.x-msg.x,player.z-msg.z)<80) fruitTreeEffects.trigger(msg);
      else {
        fruitTreeEffects.applyCrop(msg);
        for (const drop of msg.drops ?? []) fruitTreeEffects.addPickup(drop);
      }
      return;
    }
    if (msg.event === COMPANION_EVENT) {
      const before=companionUi.activeMember;
      companionUi.receive(msg);
      const after=companionUi.activeMember;
      if(before?.id!==after?.id || before?.status!==after?.status)docksidePhone.refreshHomeInvite();
      return;
    }
    if (msg.event === "home_invitation") {
      if(msg.requestId===null){
        if(msg.problem && interiorState?.visitId && msg.visitId===interiorState.visitId)showPickupToast(homeGuestText(msg.problem));
        return;
      }
      if(msg.requestId!==pendingHomeInvite?.requestId)return;
      const sameRoom=pendingHomeInvite.visitId===interiorState?.visitId && msg.visitId===pendingHomeInvite.visitId;
      pendingHomeInvite=null;
      if(!sameRoom)return;
      if(!msg.problem)docksidePhone.close();
      showPickupToast(homeGuestText(msg.problem??(msg.alreadyInside?"invited_here":"invited")));
      return;
    }
    if (msg.event===COMPANION_LOCATE_EVENT){receiveCompanionLocate(msg);return;}
    if (msg.event === NPC_TRAFFIC_VOICE_EVENT) {
      if (!interiorState && !pendingInteriorDoor) {
        sfxNpcVoice(msg, Math.hypot(msg.x - player.x, msg.z - player.z));
      }
      return;
    }
    if (msg.event === AMBIENT_LIFE_LINE_EVENT) {
      if (!missionBlocksSocialMessages() && !companionUi.hasParty && !interiorState && !pendingInteriorDoor &&
          !player.isInVehicle && !wakeIntro?.playing && !travisCinematics?.hidesTravis) {
        const text=ambientLineText(msg.activity,msg.index,GAME_LANGUAGE);
        if(text)worldSpeech.npc({...msg,kind:"ambient_life",text},AMBIENT_LIFE_HEARING,{overheadOnly:true});
      }
      return;
    }
    if (msg.event === NIGHT_WORKER_LINE_EVENT) {
      if (!missionBlocksSocialMessages() && !companionUi.hasParty && !interiorState && !pendingInteriorDoor) {
        if (msg.kind === "reject") {
          const nowMs = performance.now();
          if (nowMs < nextRejectLineAt) return;
          nextRejectLineAt = nowMs + REJECT_SPEECH_COOLDOWN_MS;
        }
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
  onChatControl(msg) {
    chat.control(msg);
    if (msg.removed) worldSpeech.clearPlayers();
  },
  onChatHistory(messages, settings) {
    worldSpeech.clearPlayers();
    chat.addHistory(messages, settings);
  },
  onMissionState(msg) {
    applyMissionState(msg, true);
  },
  onNpcState(msg) {
    setWakeContacts(msg.contacts ?? []);
    if(msg.companionSaved || msg.worldSocial?.newContact)docksidePhone.refreshWaifuContacts();
    if (msg.worldSocial) {
      const ws = msg.worldSocial;
      if (ws.collection) {
        collectingBag.syncProgress(ws.collection);
        collectionVenue.syncProgress(ws.collection);
      }
      if (pendingWorldSocialState && pendingWorldSocialState.npcId === ws.npcId && pendingWorldSocialState.value === ws.value) {
        pendingWorldSocialState.server = ws;
      }
      worldSocialMemory.record({ id: ws.npcId, companionId: ws.companionId }, {
        delta: ws.warmthDelta ?? 0,
        positive: ws.sentiment === "positive",
        gotNumber: ws.gotNumber,
        line: ws.line,
      });
    }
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
    if (msg.inside && msg.visitId !== interiorState?.visitId) enterInteriorLocal(msg);
    else if (!msg.inside && interiorState) exitInteriorLocal(msg);
    else {
      pendingInteriorDoor = null;
      pendingInteriorExit = false;
      pendingGarageEnterVehicleId = null;
    }
    if (msg.inside && msg.visitId === interiorState?.visitId) interiorState.propertyAccess = msg.propertyAccess;
    if (msg.inside && msg.visitId === interiorState?.visitId && msg.property &&
        interiorState.property?.access !== msg.property.access) {
      interiorState.property = msg.property;
      if(msg.property.access === "tour"){wardrobeMenu?.close(true);fridgeMenu?.close(true);homeSeatController.clear();homeTvController.clear();}
      const prefix = t(msg.property.access === "owner" ? "Your home" : "Open house tour");
      if(!maybeShowHomeInviteHint())showPickupToast(prefix + " · " + msg.property.name);
      docksidePhone.refreshHomeInvite();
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
    if(msg.pickupType==="pirate_treasure"){
      if(msg.ok){
        if(msg.pickupId.startsWith(PIRATE_CHEST_PREFIX))pirateView?.opened(msg.pickupId);
        if(Number.isFinite(msg.quantity))collectingBag.setItemQuantity(msg.itemId,msg.quantity);
        if(msg.collection)collectingBag.syncProgress(msg.collection);
        showPickupToast(msg.alreadyOpened?pirateText("This chest is empty.",GAME_LANGUAGE):"+1 "+collectingItemName(msg.itemId));
        sfxUiClick("confirm");
      }else if(msg.code==="BAG_FULL")showPickupToast(bagText("full"));
      return;
    }
    if(msg.pickupType==="pirate_weapon"){
      if(msg.ok){
        if(msg.grantedWeapon)grantWeapon(loadout,msg.weaponId);
        const state=loadout.weapons[msg.weaponId];
        if(state){
          if(Number.isFinite(msg.mag))state.mag=msg.mag;
          if(Number.isFinite(msg.reserve))state.reserve=msg.reserve;
          updateWeaponHud();
        }
        const label=WEAPONS_BY_ID[msg.weaponId]?.name??msg.weaponId;
        showPickupToast(msg.grantedWeapon?pirateText("Picked up",GAME_LANGUAGE)+" · "+label
          :`+${msg.amount} ${label} ${pirateText("rounds",GAME_LANGUAGE)}`);
        sfxUiClick("confirm");
      }else if(msg.code==="FULL_AMMO")showPickupToast(pirateText("Ammo full",GAME_LANGUAGE));
      return;
    }
    if (msg.pickupType === "fruit" || msg.pickupType === "collecting") {
      if (msg.ok) {
        fruitTreeEffects.removePickup(msg.pickupId);
        beachCollectibles.remove(msg.pickupId);
        collectingBag.setItemQuantity(msg.itemId, msg.quantity);
        if(msg.collection)collectingBag.syncProgress(msg.collection);
        if(Number.isFinite(msg.money)){profileMoney=msg.money;updateProfilePanel();}
        showPickupToast("+" + (msg.count ?? 1) + " " + collectingItemName(msg.itemId) + (msg.amount>0?" +$"+msg.amount:""));
        sfxUiClick("confirm");
      } else if (msg.code === "BAG_FULL") showPickupToast(bagText("full"));
      return;
    }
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

    };
    showPickupToast(labels[msg.pickupType] || "Pickup");
    sfxTone({ type: "triangle", f0: 880, f1: 1320, dur: 0.14, vol: 0.05 });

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
    if (msg.pickupType === "fruit" || msg.pickupType === "collecting") { fruitTreeEffects.removePickup(msg.pickupId); beachCollectibles.remove(msg.pickupId); return; }
    pickupWorld.markTaken(msg.pickupId, msg.respawnAt);
  },
  onInteriorResult(msg) {
    if (!interiorState || msg.visitId !== interiorState.visitId) return;
    if(msg.action===COMPANION_WARDROBE_ACTION){wardrobeMenu?.companions.receive(msg);return;}
    if(msg.action===HOME_SEAT_ACTION){homeSeatController.receive(msg);return;}
    if(msg.action===HOME_TV_ACTION){homeTvController.receive(msg);return;}
    if(msg.action===HOME_FRIDGE_ACTION){
      if(msg.ok && msg.itemId)collectingBag.setItemQuantity(msg.itemId,msg.itemQuantity);
      fridgeMenu?.receive(msg);
      return;
    }
    if (msg.action === "exit") pendingInteriorExit = false;
    if (msg.position) {
      homeSeatController.invalidate();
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
    if (msg.actorId) interiorWorld?.people?.respond(msg.actorId,player);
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
    if (msg.action === WARDROBE_ACTION) {
      wardrobeMenu?.receive(msg);
      if(msg.ok)showPickupToast("Outfit changed");
      return;
    }
    if (msg.action === "make_it_rain") {
      if (msg.ok) {
        if (!msg.idempotentReplay) {
          const mult = msg.multiplier ?? 1;
          const intensity = mult >= 10 ? 2.0 : mult >= 5 ? 1.6 : mult >= 2 ? 1.25 : 1.0;
          const crowd = interiorWorld?.makeItRain(player, mult);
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
    fruitTreeEffects.sync(msg.fruitTrees, msg.fruitDrops);
    beachCollectibles.sync(msg.beachFinds, msg.beachTime);
    collectingBag.syncInventory(msg.bagInventory);
    collectingBag.syncProgress(msg.collectionProgress);
    collectionVenue.syncProgress(msg.collectionProgress);
    collectionCollectors=msg.collectionCollectors??[];collectorView.sync(collectionCollectors);
    wildlifeView.sync(msg.collectionWildlife??{},msg.beachTime);
    worldSpeech.clear();
    pendingStreetTalk = null;
    // Login/reconnect balance sync is not a gain or loss: seed the HUD
    // silently (covers msg.money, mission-state money, first snapshot).
    moneyFxSilentUntil = performance.now() + 1500;
    void refreshHomeGarageAccess();
    docksidePhone.refreshProperties();
    versionBanner.observe(msg.serverRelease);
    companionUi.reset();
    pendingHomeInvite=null;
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
    const returningFromInterior = Boolean(interiorState || interiorTransition.pending || player.interiorMode || renderer.interiorCamera);
    interiorTransition.cancel();
    clearInteriorLoadError();
    if (returningFromInterior) {
      interiorState = null;
      applyHudSettings();
      npcChat.hide();
      rainHud.hide();
      npcUi.hideDialogue();
      restoreExteriorScene();
    }
    pendingInteriorDoor = null;
    pendingInteriorExit = false;
    pendingGarageEnterVehicleId = null;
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
    updateArmorHud(msg.self?.armor);
    const firstWelcome = !initialWelcomeDone;
    if (msg.worldClock) {
      dayNight.syncServerClock(msg.worldClock);
    }
    if (msg.vehicles) {
      worldVehicles.clear();
      lastUsedVehicle = null;
      welcomeVehicleCount = Number.isFinite(msg.vehicleCount) ? msg.vehicleCount : null;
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
      if (!initialWelcomeDone || returningFromInterior) {
        initialWelcomeDone = true;
        renderer.target.set(player.x, (returningFromInterior ? player.y : 0) + 0.6, player.z);
        renderer.desiredTarget.copy(renderer.target);
      }
    }
    if (msg.interior?.inside) {
      // Build the restored room before the loading cover is lifted; the
      // ordinary interior transition marks the first actual indoor frame.
      net.onInteriorState(msg.interior);
    }
    if (firstWelcome) markSpawnSettled("server");
    updateStatsHud();
  },
  onServerVersion(msg) {
    versionBanner.observe(msg.serverRelease);
  },
  onWorldClock(msg) {
    if (msg.worldClock) {
      dayNight.setManualOverride(null);
      dayNight.syncServerClock(msg.worldClock);
    }
  },
  onProtocolMismatch(msg) {
    versionBanner.show(msg.serverRelease);
  },
  onSnapshot(msg, pendingInputs) {
    const receivedAt = performance.now();
    beachCollectibles.syncClock(msg.beachTime, receivedAt);
    wildlifeView.syncClock(msg.beachTime, receivedAt);
    // Private interior: street snapshots must not reconcile the local room.
    if (interiorState || pendingInteriorDoor) { if(pirateSnapshot)syncPirates(null);return; }
    if(msg.pirates||pirateSnapshot)syncPirates(msg.pirates);
    const justExited = interiorTransition.phase === "exit";
    // Consume the street/vehicle updates so parked cars do not lose their one
    // hot frame, but apply the newest exterior pose only at the scene handoff.
    if (justExited) interiorTransition.rememberStreetPose(msg.self);
    if (msg.police) {
      if (msg.police.sidearmDrops) pickupWorld.syncPoliceDrops(msg.police.sidearmDrops);
      if (!justExited && waitingForSpawn && !msg.police.respawning) {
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
        if (!justExited) player.setPosition(msg.self.x, msg.self.z, msg.self.heading);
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
    const movementReady = !justExited && net.acceptMovement(msg.self);
    if (movementReady) {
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
      // Only garage scene handoffs still use the short visual grace period.
      const allowModeSync = performance.now() >= pendingVehicleActionUntil;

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
      }
    }
    // A pre-entry snapshot must not pull the predicted car back to its parked position.
    const drivenNetId = movementReady && player.isInVehicle && msg.self.vehicleId === player.vehicle.netId
      ? player.vehicle.netId : 0;
    worldVehicles.applySnapshot(msg.vehicles, drivenNetId, pendingInputs, world.colliders, regionMap, (v) => {
      damageVfx.triggerWaterSplash(v.x, v.z, Math.max(1.0, Math.min(1.6, Math.abs(v.speed || 0) / 10)));
      const distance = Math.hypot(v.x - player.x, v.z - player.z);
      playWaterSplash("sea", Math.max(0, 1 - distance / 65) ** 2);
    }, msg.tick, receivedAt, (v) => {
      const exX = v.targetX ?? v.x;
      const exZ = v.targetZ ?? v.z;
      triggerWorldExplosion(exX, exZ, 10, v.group?.position.y ?? null);
    });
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
  const vehCount = welcomeVehicleCount ?? worldVehicles.metadata.size;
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
let touchSprintHeld = false;
let touchStick = null;
let touchHelicopterAscending = false;
let touchMode = "foot";
let roadAssistIndex = null;
const roadAssistState = createTouchRoadState();
const touchPedals = createTouchPedals();
const mobileReleaseHandlers = new Set();
let activeStickPointer = null;

function clearGameplayInput() {
  if (isTouchDevice) clearTouchMovement();
  for (const key of Object.keys(input)) input[key] = false;
}

function getServiceVehicle() {
  if (handoffLocked) return null;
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

function setSettingsView(view) {
  if (settingsModal) settingsModal.dataset.view = view;
  if (settingsSubnav) settingsSubnav.hidden = view !== "panel";
}

function setSettingsOpen(open) {
  settingsOverlay.hidden = !open;
  sfxTone({ type: "triangle", f0: open ? 520 : 760, f1: open ? 780 : 520, dur: 0.07, vol: 0.03 });
  if (open) {
    setSettingsView("menu");
    updatePeoplePanel();
    const activeTab = settingsTabs.find((tab) => tab.getAttribute("aria-selected") === "true") || settingsTabs[0];
    if (isTouchDevice) clearTouchMovement();
    input.up = input.down = input.left = input.right = input.brake = input.sprint = false;
    if (input.horn) {
      input.horn = false;
      sfxHornStop();
    }
    pointerAim.fireHeld = false;
    activeTab?.focus();
  } else {
    canvas.focus({ preventScroll: true });
  }
}

function closeOrBackSettings() {
  if (settingsModal?.dataset.view === "panel") {
    sfxUiClick("back");
    setSettingsView("menu");
    const activeTab = settingsTabs.find((tab) => tab.getAttribute("aria-selected") === "true") || settingsTabs[0];
    activeTab?.focus();
    return;
  }
  setSettingsOpen(false);
}

settingsBackBtn?.addEventListener("click", () => {
  sfxUiClick("back");
  setSettingsView("menu");
  const activeTab = settingsTabs.find((tab) => tab.getAttribute("aria-selected") === "true") || settingsTabs[0];
  activeTab?.focus();
});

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
  setSettingsView("panel");
  const content = settingsOverlay.querySelector(".settings-content");
  if (content) content.scrollTop = 0;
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
  if (focus) {
    settingsBackBtn?.focus();
  }
}

const missionsTab = document.getElementById("missionsTab");
missionsTab.textContent = viceKeyText("Missions");
document.getElementById("missionsHeading").textContent = missionsTab.textContent;

function openCurrentMission() {
  if (wakeIntro?.playing || npcUi.storyOpen || missionState?.travisScene || paintGarage?.active) return;
  setSettingsOpen(true);
  activateSettingsTab(missionsTab, true);
}

document.getElementById("missionShortcut").addEventListener("click", openCurrentMission);

for (const tab of settingsTabs) {
  tab.addEventListener("click", () => activateSettingsTab(tab, true));
  tab.addEventListener("keydown", (event) => {
    const currentIndex = settingsTabs.indexOf(tab);
    let nextIndex = currentIndex;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") nextIndex = (currentIndex + 1) % settingsTabs.length;
    else if (event.key === "ArrowUp" || event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + settingsTabs.length) % settingsTabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = settingsTabs.length - 1;
    else return;
    event.preventDefault();
    sfxUiClick("tab");
    const nextTab = settingsTabs[nextIndex];
    for (const item of settingsTabs) {
      item.tabIndex = item === nextTab ? 0 : -1;
    }
    nextTab.focus();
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
const CAR_DRIFT_HINT =
  "WASD / Arrows: Drive • Space + steer: Drift • H: Horn • F: Exit Car • M: Map View • C: Chat • RMB Drag: Orbit";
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
              : isTwoWheeler(player.vehicle) || ["watercraft", "aircraft"].includes(player.vehicle?.category)
                ? VEHICLE_CONTROLS_HINT
                : CAR_DRIFT_HINT);
  }
  if (isTouchDevice) {
    const inVehicle = player.isInVehicle;
    touchActionHud.default(inVehicle);
    mobileFireButton.hidden = !!interiorState || (inVehicle && !canShootInVeh);
    mobileAscendButton.hidden = !isHelicopter;
    if (!isHelicopter) touchHelicopterAscending = false;
    const road = inVehicle && usesTouchRoadControls(player.vehicle?.spec);
    const mode = road ? "road" : inVehicle ? "legacy" : "foot";
    if (touchMode !== mode) {
      clearTouchMovement();
      touchMode = mode;
    }
    mobileControls.dataset.mode = mode;
    mobileStick.setAttribute("aria-label", t(road ? "Steering joystick" : "Movement joystick"));
    mobileAccelerateButton.hidden = !road || !!interiorState;
    mobileSprintButton.hidden = inVehicle || !!interiorState;
    mobileBrakeButton.hidden = !!interiorState;
    const spaceLabel = road ? t("BRAKE") + "\n" + t("REV") : t(!inVehicle ? "JUMP" : isHelicopter ? "DOWN" : "BRAKE");
    mobileBrakeButton.textContent = spaceLabel;
    mobileBrakeButton.setAttribute("aria-label", road ? t("Brake; hold at a stop to reverse") : spaceLabel);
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

  // Mission hints override the district message while a notice is showing.
  const missionShowing = Boolean(missionHud.banner && !missionHud.banner.hidden);
  if (districtHudRowEl) districtHudRowEl.hidden = missionShowing;
  const districtShowing = !isTouchDevice && Boolean(districtHudHideAt) && now < districtHudHideAt;
  districtHudEl.hidden = !(missionShowing || (districtShowing && !interiorState));
}

function toggleVehicleInteraction() {
  if (handoffLocked || !net.isOnline) return;
  if (player.isInVehicle && player.vehicle?.washLeft) return;
  if (captureUntil) return;
  if (player.isInVehicle) {
    const wasEntering = player.isEnteringVehicle;
    lastUsedVehicle = player.vehicle;
    player.exitVehicle(world.colliders, worldVehicles.list);
    if (!wasEntering && player.isSwimming && isWaterCapableVehicle(lastUsedVehicle.spec)) {
      playWaterSplash("small");
    }
    pendingVehicleActionUntil = 0;
    expectedVehicleMode = null;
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
    pendingVehicleActionUntil = 0;
    expectedVehicleMode = null;
    net.sendVehicleEnter(nearby.netId);
    player.enterVehicle(nearby, {
      animate: true,
      onComplete: () => {
        if (!player.isInVehicle || player.vehicle !== nearby) return;
        if (!isWatercraft && !isOpenTwoWheel) sfxDoor(true);
        if (wasTraffic && nearby.spec?.category !== "watercraft") sfxAlarmChirp();
        if (!nearby.engineLocked && !usesVehicleSamples(nearby)) sfxEngineStart(getEngineProfile(nearby).kind);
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
const shootingFx = new ShootingFxManager(outdoorEffects);
let rocketSequence = 0;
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
// Vehicle recordings, aircraft and fallback loops, actions and UI share
// a single Web Audio context.
// Everything routes through one master gain controlled by the
// "SFX volume" slider injected into the settings modal below.
// =====================================================================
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
  music.pause();
}

function resumeAudioForActiveTab() {
  if (isTabInactive()) return;
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume()?.catch?.(() => {});
  }
  music.resume(dayNight.worldTime, interiorState?.type, isNavigatingWater());
}

function syncAudioWithTabState() {
  if (isTabInactive()) pauseAudioForInactiveTab();
  else resumeAudioForActiveTab();
}

// Beach music stays latched once the player starts navigating on water,
// until they leave the water/vehicle (so momentarily throttling down does
// not cut the track back and forth).
let waterMusicActive = false;
function isNavigatingWater() {
  if (interiorState) { waterMusicActive = false; return false; }
  const vehicle = player.isInVehicle ? player.vehicle : null;
  if (!isWaterVehicleAfloat(vehicle, regionMap)) { waterMusicActive = false; return false; }
  if (Math.abs(vehicle.speed || 0) > 0.5) waterMusicActive = true;
  return waterMusicActive;
}

const musicToggle = document.getElementById("musicToggle");
const music = createMusicController({
  label: document.getElementById("musicTrack"), toggle: musicToggle, translate: t, inactive: isTabInactive,
});
// Bar/club songs: full inside, spatial/muffled leaking out the door nearby.
const venueAudio = createVenueAudio({
  doors: interiorDoors,
  getContext: () => audioCtx,
  isEnabled: () => music.enabled,
  getVolume: () => music.volume,
});

let sfxVolume = 0.8;
try {
  const saved = parseFloat(localStorage.getItem("turboHeatSfxVolume"));
  if (Number.isFinite(saved)) sfxVolume = Math.min(1, Math.max(0, saved));
} catch { /* keep default */ }

let sfxMaster = null;
const casinoAudio = new CasinoAudio({
  context:()=>audioCtx, master:()=>sfxMaster, enabled:()=>!isTabInactive()&&sfxVolume>0,
});
let vehicleAudio = null;
let sampledVehicle = null;

function usesVehicleSamples(vehicle) {
  if (vehicle.category === "aircraft") return isWaterVehicleAfloat(vehicle, regionMap);
  return vehicle.category === "watercraft" || vehicle.category === "bicycle" || Boolean(engineProfile(vehicle));
}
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
    vehicleAudio = createVehicleAudio(sfxMaster);

    const len = audioCtx.sampleRate * 2;
    sfxNoiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = sfxNoiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    buildSfxLoops();
    preloadExplosionSample(audioCtx);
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
  // SIREN DISABLED: oscillator was started here. Left stopped so it never
  // produces sound. Re-enable by restoring the line below.
  // sirenOsc.start();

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
  if (sampledVehicle) {
    vehicleAudio.stop();
    sampledVehicle = null;
    return;
  }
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
function updateSfx(dt, controls, waveTime, waveSplash) {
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

  const driven = player.isInVehicle ? player.vehicle : null;
  const vehicle = driven && !driven.engineLocked && !driven.damage?.exploded && !driven.sinking ? driven : null;
  const next = vehicle && usesVehicleSamples(vehicle) ? vehicle : null;
  if (next !== sampledVehicle) {
    sampledVehicle = next;
    if (next) {
      fadeDrivingLoops();
      void vehicleAudio.drive(next);
    } else {
      vehicleAudio.stop();
    }
    sfxState.prevSpeed = 0;
    sfxState.brakeWasHeld = false;
  }

  if (vehicle) {
    const speed = vehicle.speed || 0;
    const absSpeed = Math.abs(speed);
    const profile = getEngineProfile(vehicle);
    sfxState.engineKind = profile.kind;
    if (vehicleAudio.active) {
      vehicleAudio.update(controls, dt, waveTime, waveSplash);
    } else {
      updateFallbackDriving(vehicle, profile, speed, absSpeed);
    }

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

    sfxState.prevSpeed = absSpeed;
    sfxState.prevHeading = vehicle.heading;
    sfxState.stepTimer = 0;
  } else {
    fadeDrivingLoops();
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

  function fadeDrivingLoops() {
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
  }

  // Aircraft in flight and models without a recording retain their own
  // sound. This path also covers a failed sample download.
  function updateFallbackDriving(vehicle, profile, speed, absSpeed) {
    const maxSpeed = vehicle.spec?.maxSpeed || 24;
    const speedNorm = Math.min(1, absSpeed / maxSpeed);
    const pedal = vehicleThrottle(controls);
    const throttle = pedal < 0 ? -pedal * (speed > 0.5 ? 0.25 : 0.85) : pedal;
    const steering = Math.abs(vehicleSteer(controls));

    // Per-vehicle-kind voice: cars keep the fake gearbox (RPM climbs inside
    // each gear, drops on shift); bikes/boats/aircraft rev continuously.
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
    const brakeHeld = !!controls.brake;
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

    // Sudden speed loss is only a fallback for vehicles without samples.
    const speedDrop = sfxState.prevSpeed - absSpeed;
    if (sfxState.prevSpeed > 7 && speedDrop > 5.5 && sfxState.crashCooldown <= 0) {
      sfxCrash(speedDrop / 14);
      sfxState.crashCooldown = 0.45;
    } else if (sfxState.prevSpeed > 5 && speedDrop > 2.6 && sfxState.scrapeCooldown <= 0) {
      sfxScrape();
      sfxState.scrapeCooldown = 0.5;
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
      `<label for="sfxVolume">${t("SFX volume")} <output id="sfxVolumeValue"></output></label>` +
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
      `<label for="musicVolume">${t("Music volume")} <output id="musicVolumeValue"></output></label>` +
      `<input id="musicVolume" type="range" min="0" max="100" step="1" />`;
    settingsPanel.insertBefore(musicWrap, footer);
    const musicSlider = musicWrap.querySelector("#musicVolume");
    const musicOutput = musicWrap.querySelector("#musicVolumeValue");
    musicSlider.value = String(Math.round(music.volume * 100));
    musicOutput.value = `${Math.round(music.volume * 100)}%`;
    musicSlider.addEventListener("input", () => {
      music.setVolume(Number(musicSlider.value) / 100);
      musicOutput.value = `${musicSlider.value}%`;
    });
  }
}

// Unlock audio on the first user gesture (autoplay policy), UI clicks.
// A gesture also proves the tab is focused again after a blur, so retry
// resuming anything the browser kept suspended (e.g. a blocked play()).
window.addEventListener("pointerdown", () => {
  if (!document.hidden) windowBlurred = false;
  ensureAudio();
  music.unlock(dayNight.worldTime, interiorState?.type, isNavigatingWater());
  resumeAudioForActiveTab();
}, { passive: true });
window.addEventListener("keydown", event => {
  if (!document.hidden) windowBlurred = false;
  ensureAudio();
  if (!event.repeat) music.unlock(dayNight.worldTime, interiorState?.type, isNavigatingWater());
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
  net.flushInteriorInput();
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
musicToggle?.addEventListener("click", () => music.setEnabled(!music.enabled, dayNight.worldTime, interiorState?.type, isNavigatingWater()));
// All menus and buttons click: capture phase, so handlers that stop
// propagation cannot silence them, and non-button controls (tabs, links,
// toggles, tappable cards, sliders, selects) are covered too. Gameplay
// hold buttons keep their own sounds; weapon slots clack on select, so
// only a locked (disabled) slot sounds here, as a denied thock.
installUiClickSounds(sfxUiClick, {
  skip: (el) =>
    el.id === "mobileFire" || el.id === "mobileBrake" ||
    el.id === "mobileHorn" || el.id === "mobileAscend" ||
    el.id === "mobileAccelerate" || el.id === "mobileSprint" ||
    ((el.classList?.contains("weapon-hud-slot") ||
      el.classList?.contains("weapon-wheel-slot")) && !el.disabled),
});

let lastFruitImpact = -Infinity;
function playFruitImpact(point, listener, light) {
  if (!listener) return;
  const distance = Math.hypot(point.x-listener.x, point.z-listener.z);
  const now = performance.now();
  // A handful landing together should sound like one soft impact.
  if (distance >= 14 || now-lastFruitImpact < 65) return;
  lastFruitImpact = now;
  playSample(light ? "light-land" : "fruit-land", .65 * (1-distance/14) ** 2);
}

function playWaterSplash(size, volume = 1) {
  return playSample(size + "-water-splash", volume);
}

const sfxSamples = new Map();
async function playSample(name, volume) {
  if (volume <= 0 || sfxVolume <= 0 || isTabInactive()) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  let sample = sfxSamples.get(name);
  if (!sample) {
    const url = new URL("../assets/music/sfx/" + name + ".wav", import.meta.url);
    sample = fetch(url).then(response => response.arrayBuffer()).then(bytes => ctx.decodeAudioData(bytes));
    sfxSamples.set(name, sample);
  }
  try {
    const buffer = await sample;
    if (isTabInactive() || sfxVolume <= 0) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(sfxMaster);
    source.start();
  } catch {
    sfxSamples.delete(name);
  }
}

const EXPLOSION_SFX_URL = new URL("../assets/music/sfx/dbz-explosion.mp3", import.meta.url).href;
let explosionSample = null;

function preloadExplosionSample(ctx) {
  if (explosionSample || !ctx) return explosionSample;
  explosionSample = fetch(EXPLOSION_SFX_URL)
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.arrayBuffer();
    })
    .then((bytes) => ctx.decodeAudioData(bytes))
    .catch(() => {
      explosionSample = null;
      return null;
    });
  return explosionSample;
}

async function playExplosionSound(volume = 1) {
  if (volume <= 0 || sfxVolume <= 0 || isTabInactive()) return;
  const clampedVol = Math.max(0, Math.min(1.5, volume));
  const ctx = ensureAudio();
  if (ctx) {
    try {
      const buffer = await preloadExplosionSample(ctx);
      if (buffer) {
        if (isTabInactive() || sfxVolume <= 0) return;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const gain = ctx.createGain();
        gain.gain.value = clampedVol;
        source.connect(gain).connect(sfxMaster);
        source.start();
        return;
      }
    } catch {
      explosionSample = null;
    }
  }
  // Fallback to HTMLAudioElement if Web Audio decode failed, then synth boom.
  try {
    const audio = new Audio(EXPLOSION_SFX_URL);
    audio.volume = Math.max(0, Math.min(1, sfxVolume * clampedVol));
    await audio.play();
    return;
  } catch {
    try {
      if (!ensureAudio()) return;
      sfxNoise({ dur: 0.55, vol: 0.24, filterType: "lowpass", freq: 520, freqEnd: 95 });
      sfxTone({ type: "sine", f0: 110, f1: 32, dur: 0.48, vol: 0.22 });
    } catch {
      // Ignore audio errors
    }
  }
}

function triggerWorldExplosion(x, z, radius = 10, y = null) {
  const groundY = surfaceHeight(x, z, regionMap);
  damageVfx.triggerExplosion(x, z, radius, groundY, y);
  if (interiorState) return;
  const dist = Math.hypot(player.x - x, player.z - z);
  if (dist < 110) {
    const vol = dist <= 22 ? 1.0 : Math.max(0.14, Math.pow(1 - (dist - 22) / 88, 1.5));
    playExplosionSound(vol);
  }
  if (dist < 42) {
    explosionShakeTimer = Math.max(explosionShakeTimer, 0.56);
    explosionShakeMag = Math.max(explosionShakeMag, 0.72 * (1 - dist / 46));
  }
}

let lastWaveSplashSfxAt = 0;
function playVehicleSound(kind = "bump", intensity = 1.0) {
  if (kind === "explosion") {
    playExplosionSound(Math.max(0.25, Math.min(1.0, intensity)));
    return;
  }
  if (kind === "waveSplash") {
    const k = Math.max(0.2, Math.min(1.0, intensity));
    sfxNoise({ dur: 0.22, vol: 0.045 + 0.065 * k, filterType: "bandpass", freq: 1350, freqEnd: 460, q: 0.9 });
    sfxTone({ type: "sine", f0: 115 + 30 * k, f1: 46, dur: 0.11, vol: 0.03 + 0.04 * k });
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
            weaponStatusEl.textContent = "";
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
  if(pirateView)targets.push(...pirateView.targets(player.x,player.z,range));
  for (const n of policeView.people) {
    if (!n.dead && !n.armed && !isWildlife(n.presetId) && nearby(n.x, n.z, 1)) targets.push({id:n.id,type:"npc",x:n.x,z:n.z,radius:0.65,ref:n});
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
      heading: c.heading,
      x: c.x,
      z: c.z,
      halfW: c.halfW,
      halfD: c.halfD,
    });
  }

  return targets;
}

function applyCombatHits(hits, blast = false, rpgTarget = null) {
  let anyHit = false;
  let hitVehicle = false;

  for (let i = 0; i < hits.length; i++) {
    const hit = hits[i];
    anyHit = true;
    if (hit.targetType === "pirateHull") {
      hitVehicle=true;
    } else if (hit.targetType === "police" || hit.targetType === "npc" || hit.targetType === "pirateCrew") {
      sfxHitNpc(false);
    } else if (hit.targetType === "vehicle" && hit.ref) {
      hitVehicle = true;
      const veh = hit.ref;
      applyDirectDamage(veh, hit.damage, { isBlast: blast, directRpg: veh === rpgTarget });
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
  const hostileBoat=target.type==="pirateHull"||target.type==="pirateCrew";
  const ground = (hostileBoat?pirateView?.targetHeight(target.ref):target.type === "vehicle" ? target.ref?.group?.position.y : null)
    ?? surfaceHeight(target.x, target.z, regionMap);
  const low = hostileBoat ? (vehicle ? .06 : .70) : vehicle ? .10 : .06;
  const high = hostileBoat ? (vehicle ? .72 : 1.68) : vehicle ? 1.62 : 1.66;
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
  if (target.halfW == null && target.type!=="pirateCrew") {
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
  sfxTone({ type: "sine", f0: 95, f1: 28, dur: 0.22, vol: 0.2 });
  shootingFx.addCameraShake(1.1);
  const groundY = vehicle.group?.position.y ?? 0;
  shootingFx.spawnRocket(
    { weaponId: "tankCannon", origin, dir, heading: aim, speed: 55, range: 120,
      damage: 1400, splashRadius: 7, knockback: 14 },
    { x: origin.x, y: groundY + 1.5, z: origin.z },
    (impact, proj) => {
      triggerWorldExplosion(impact.x, impact.z, proj.splashRadius, impact.y ?? groundY);
      const splashHits = resolveExplosion(
        impact, proj.splashRadius, proj.damage,
        buildCombatTargets(vehicle.id), proj.knockback);
      applyCombatHits(splashHits, true);
    });
  updateWeaponHud();
  return true;
}

let treeSwing = null;

function faceTree(heading, dt) {
  const delta = heading - player.heading;
  const turn = Math.atan2(Math.sin(delta),Math.cos(delta));
  turnToShot(player.heading + turn * (1-Math.exp(-22*dt)));
}

function attemptFire(repeatTree = false) {
  if (!repeatTree) treeSwing = null;
  if (wildlifeView.fishing || wildlifeView.cameraOpen || isCrossingDoor() || handoffLocked) return false;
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
  const interval = 1000 / weapon.fireRate;
  if (now - lastFireMs < interval - .001) return false;

  const inDriveBy = player.isInVehicle;
  if (inDriveBy && !player.canDriveBy(weaponId)) return false;

  const excludeVehId = inDriveBy ? player.vehicle?.id : null;
  const targets = buildCombatTargets(excludeVehId, weapon.range + 6);
  if (!inDriveBy && !interiorState && canShakeTree(weaponId)) targets.push(...fruitTreeEffects.state.near(player.x,player.z));
  const assisted = previewArcadeAim(weapon, targets);
  const intended = assisted?.heading ?? (isTouchDevice
    ? (aimAssist.steering ?? player.heading) : getPointerAimHeading());
  const tree = !inDriveBy && weapon.category === "melee"
    ? fruitTreeEffects.chooseTree(player,intended,weapon,targets,repeatTree ? treeSwing.trunk : null)
    : null;
  if (repeatTree && !tree) {
    treeSwing = null;
    return false;
  }
  const aimHeading = tree?.heading ?? intended;
  if (tree) faceTree(aimHeading, .016);
  else turnToShot(aimHeading);

  const treeId = tree && canShakeTree(weaponId) ? tree.trunk.cropId : null;
  const muzzleOffset = tree ? 0 : weapon.category === "melee" ? 0.35 : 0.65;
  const origin = {
    x: player.x + Math.sin(aimHeading) * muzzleOffset,
    z: player.z + Math.cos(aimHeading) * muzzleOffset,
  };

  const result = fireWeapon(
    loadout,
    weaponId,
    origin,
    aimHeading,
    tree ? (treeId ? [fruitTreeEffects.state.entries.get(treeId)] : []) : targets,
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
  if (weaponId === "rpg" && result.projectile && net.isOnline) {
    result.projectile.shotId = ++rocketSequence;
  }
  if (tree) treeSwing = { ...tree, weaponId, until:now+220,
    next:now+Math.max(interval,TREE_HIT_INTERVAL_MS+30) };
  net.sendAttack(weaponId, intended, result.projectile?.shotId,
    tree ? {id:tree.hiveId ?? treeId,repeat:repeatTree} : undefined);
  player.triggerWeaponAttack(weapon);
  playWeaponSound(weaponId, "shot");

  // Compute exact 3D weapon barrel tip after updating pose
  const muzzleWorld = player.getMuzzleWorldPosition(_muzzleVec);
  const muzzle3d = { x: muzzleWorld.x, y: muzzleWorld.y, z: muzzleWorld.z };

  if (weapon.category === "melee") {
    if (!inDriveBy) fruitTreeEffects.hitScenery(origin, aimHeading, weapon, targets, result.hits, tree?.trunk);
    if (!net.isOnline) for (const hit of result.hits) {
      if (hit.targetType!=="fruitTree") continue;
      const event=fruitTreeEffects.state.hit(hit.targetId,weaponId,now);
      if(event) fruitTreeEffects.trigger(event);
    }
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
    shootingFx.spawnRocket(result.projectile, { ...origin, y: muzzle3d.y }, (impact, proj) => {
      triggerWorldExplosion(impact.x, impact.z, proj.splashRadius, impact.y ?? null);
      const splashHits = resolveExplosion(
        impact,
        proj.splashRadius,
        proj.damage,
        buildCombatTargets(null),
        proj.knockback
      );
      applyCombatHits(splashHits, true, proj.weaponId === "rpg" ? impact.hitTarget?.ref : null);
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
  getTargets(){
    if (player.isInVehicle || player.isEnteringVehicle || player.isSwimming || player.eject ||
      waitingForSpawn || renderer.mode==="overview" || document.hidden)return [];
    const uiBlocked=!settingsOverlay.hidden || islandMap.open ||
      missionBlocksSocialMessages() || wakeIntro?.playing || travisCinematics?.playing || missionState?.travisScene ||
      npcUi.dialogueOpen || worldSpeech.talking || isStreetTalkPending() ||
      paintGarage?.active || garageUI.isOpen() || weaponWheel.isOpen || shopMenu.open || homeMenuOpen() || standMenu.open ||
      docksidePhone.isOpen || pendingInteriorDoor || pendingInteriorExit ||
      document.body.classList.contains("game-ui-hidden") || isEditingMenuField(document.activeElement);
    const targets=[];
    const member=net.isOnline ? companionUi.activeMember : null;
    if(member){
      const blocked=member.bodyInteraction===false || uiBlocked;
      if(interiorState){
        const entry=interiorWorld?.people?.actors.find(e=>e.actor.companion && e.actor.npcId===member.id);
        if(entry)targets.push({kind:"companion",member,root:entry.built.group,origin:player,seated:Boolean(entry.actor.seat),touch:isTouchDevice,blocked});
      }else{
        const entry=npcRenderer.entries.get("town_"+member.npcId);
        if(entry && !entry.fall && !entry.seated && member.status!=="riding")
          targets.push({kind:"companion",member,root:entry.built.group,origin:player,touch:isTouchDevice,blocked});
      }
    }
    // World & venue NPC menus/short-text only trigger while walking with fists
    // equipped; skip completely when holding any gun or melee weapon.
    if(!isFistsWeapon(loadout.selected))return targets;
    if(interiorState && interiorWorld?.people){
      for(const entry of interiorWorld.people.actors){
        const actor=entry.actor;
        if(!actor || actor.companion || actor.missionStaged || !entry.built?.group)continue;
        if(Math.hypot((actor.x??0)-player.x,(actor.z??0)-player.z)>4.2)continue;
        const mode=classifyWorldNpcInteraction(actor);
        if(mode==="mission" || mode==="none")continue;
        const jobLabel=t(npcJobLabel(actor));
        const name=actor.name || jobLabel;
        const subtitle=actor.name && actor.role ? t(actor.role) : (actor.name ? jobLabel : null);
        targets.push({
          kind:mode==="menu_tree"?"world_social":"short_text",
          member:{id:"int:"+actor.id,name},
          subtitle,
          tone:isFemaleWorldNpc(actor)?"female":"male",
          actor,
          encounterState:worldSocialMemory.get(actor),
          context:worldSocialContext(actor,{interiorType:interiorState.type}),
          root:entry.built.group,
          origin:player,
          seated:Boolean(actor.seat),
          touch:isTouchDevice,
          blocked:uiBlocked,
        });
      }
      return targets;
    }
    const activeCompanionNpcId=member?.npcId ? "town_"+member.npcId : null;
    for(const npc of [...npcManager.npcs, ...policeView.people]){
      if(!npc?.presetId || isWildlife(npc.presetId) || npc.dead || npc.inVehicle || npc.dispatched)continue;
      if(activeCompanionNpcId && npc.id===activeCompanionNpcId)continue;
      if(Math.hypot(npc.x-player.x,npc.z-player.z)>4.2)continue;
      const entry=npcRenderer.entries.get(npc.id);
      if(!entry?.built?.group || entry.fall || entry.seated)continue;
      const mode=classifyWorldNpcInteraction(npc);
      if(mode==="mission" || mode==="none")continue;
      const jobLabel=t(npcJobLabel(npc));
      const name=npc.companionName || npc.displayName || npc.name || jobLabel;
      const subtitle=(npc.companionName || npc.displayName || npc.name) ? jobLabel : null;
      const nearVenue=nearbySocialVenueTag(npc.x,npc.z);
      targets.push({
        kind:mode==="menu_tree"?"world_social":"short_text",
        member:{id:"world:"+npc.id,name},
        subtitle,
        tone:isFemaleWorldNpc(npc)?"female":"male",
        actor:npc,
        encounterState:worldSocialMemory.get(npc),
        context:worldSocialContext(npc,{nearbyVenueType:nearVenue}),
        root:entry.built.group,
        origin:player,
        touch:isTouchDevice,
        blocked:uiBlocked,
      });
    }
    return targets;
  },
  getOccluders:()=>interiorState && interiorWorld ? [interiorWorld.group,player.group]
    : [world.group,worldVehicles.group,npcRenderer.group,remotePlayers.group,player.group],
  onAction:(id,action,value,target)=>{
    if(action==="world_social")return runWorldSocialAction(target,value);
    return companionUi.partyAction(id,action,value);
  },
  onDirectTalk:(target)=>runWorldSocialShortTalk(target.actor,{interior:Boolean(interiorState)}),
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
  if (interiorState || isCrossingDoor() || handoffLocked || isTouchDevice || e.pointerType === "touch" || e.button !== 0) return;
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
let activeAimPointer = null;
let gyroEnabled = false;
let lastGyroOrientation = null;
let gyroAvailabilityTimer = null;

let roadStickOriginX = null;

function setTouchJoystick(clientX, clientY) {
  const rect = mobileStick.getBoundingClientRect();
  const stick = sampleTouchStick(
    clientX - (roadStickOriginX ?? (rect.left + rect.width * 0.5)),
    clientY - (rect.top + rect.height * 0.5),
    Math.max(1, rect.width * 0.34),
    touchMode === "road",
  );
  mobileStickKnob.style.transform =
    `translate(-50%, -50%) translate(${stick.dx}px, ${stick.dy}px)`;
  touchStick = stick;
}

function resetTouchJoystick() {
  activeStickPointer = null;
  roadStickOriginX = null;
  touchStick = null;
  mobileStick.classList.remove("is-sprinting");
  mobileStickKnob.style.transform = "translate(-50%, -50%)";
}

function clearTouchMovement() {
  resetTouchJoystick();
  for (const release of mobileReleaseHandlers) release();
  Object.assign(touchPedals, createTouchPedals());
  touchSprintHeld = false;
  Object.assign(roadAssistState, createTouchRoadState());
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
    if (handoffLocked || !settingsOverlay.hidden || activeStickPointer !== null) return;
    event.preventDefault();
    activeStickPointer = event.pointerId;
    // Contact is neutral; road vehicles only steer on motion after contact.
    roadStickOriginX = touchMode === "road" ? event.clientX : null;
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
      if (handoffLocked || !settingsOverlay.hidden || pointerId !== null) return;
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
    const move = getCameraRelativeMoveDir(touchWalkInput(input, touchMode === "foot" ? touchStick : null), renderer.azimuth - renderer.walkCameraInput.offset);
    if (!player.isInVehicle && move.moving) aimAssist.steering = Math.atan2(move.x, move.z);
    else if (aimAssist.lastTurn !== player.heading) aimAssist.steering = player.heading;
    pointerAim.fireHeld = true;
    attemptFire();
  }, () => { pointerAim.fireHeld = false; });
  bindMobileHold(mobileAscendButton, () => {
    touchHelicopterAscending = player.isInVehicle && player.vehicle?.carId === "helicopter";
  }, () => { touchHelicopterAscending = false; });
  bindMobileHold(mobileAccelerateButton, () => { touchPedals.gas = touchMode === "road"; },
    () => { touchPedals.gas = false; touchPedals.gasTime = 0; });
  bindMobileHold(mobileSprintButton, () => {
    touchSprintHeld = touchMode === "foot" && !interiorState;
    mobileStick.classList.toggle("is-sprinting", touchSprintHeld);
  }, () => {
    touchSprintHeld = false;
    mobileStick.classList.remove("is-sprinting");
  });
  bindMobileHold(mobileBrakeButton, () => {
    if (touchMode === "road") touchPedals.brake = true;
    else if (player.isInVehicle) input.brake = true;
    else if (player.jump()) sfxJump();
  }, () => {
    input.brake = false;
    touchPedals.brake = false;
    touchPedals.reversing = false;
    touchPedals.stoppedTime = 0;
  });
  bindMobileHold(mobileHornButton, () => {
    if (player.isInVehicle) { input.horn = true; sfxHornStart(); }
  }, () => { input.horn = false; sfxHornStop(); });

  mobileAimZone.addEventListener("pointerdown", (event) => {
    if (handoffLocked || !settingsOverlay.hidden || activeAimPointer !== null) return;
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
    if (isCrossingDoor() || handoffLocked || (touchOwner !== "game" && touchOwner !== "dialogue")) return;
    touchActionHandler?.();
  });
  document.getElementById("mobileMenu").addEventListener("click", () => setSettingsOpen(true));
  document.getElementById("mobileChat").addEventListener("click", () => chat.toggle());

  // Orientation events are ignored while the menu is open. Rebase on the
  // first event after it closes so moving the phone in menus can't jump the camera.
  function handleGyroOrientation(event) {
    if (handoffLocked || !Number.isFinite(event.alpha) || !Number.isFinite(event.beta) || !gyroEnabled) return;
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
  const selectedTime = Number(worldTimeSelect.value);
  if (!Number.isFinite(selectedTime)) return;
  dayNight.setManualOverride(null);
  if (!net.sendDevWorldTime(selectedTime)) {
    dayNight.setWorldTime(selectedTime);
  }
});

// Native counter/cutscene shortcuts run first. The selected overlay gets the
// key before gameplay, even when a click leaves focus on the canvas.
const menuLayers = [
  {open:()=>Boolean(arcadePlay&&!arcadePlay.closing),close:()=>stopArcadePlay(),confirm:()=>stopArcadePlay()},
  {open:()=>wildlifeView.cameraOpen,close:()=>wildlifeView.closeCamera(),confirm:()=>wildlifeView.capturePhoto()},
  {open:()=>casinoMenu.open,close:casinoMenu.close,confirm:casinoMenu.primary},
  {open:()=>collectionVenue.open,close:collectionVenue.close},
  { open: () => wardrobeMenu?.open, close: () => wardrobeMenu?.close(), confirm: () => wardrobeMenu?.confirm() },
  { open: () => fridgeMenu?.open, close: () => fridgeMenu?.close(), confirm: () => fridgeMenu?.confirm(), cycle: () => fridgeMenu?.cycle() },
  { open: () => collectingBag.open, close: collectingBag.close },
  { open: () => garageUI.isOpen(), close: garageUI.close, confirm: garageUI.confirmMenu },
  { open: () => islandMap.open, close: () => islandMap.setOpen(false), sound: false },
  { open: () => paintGarage?.active, close: () => paintGarage.cancelMenu(), confirm: () => paintGarage.confirmMenu() },
  { open: () => !settingsOverlay.hidden, close: closeOrBackSettings, confirm: () => setSettingsOpen(false), sound: false },
  { open: () => chat.isVisible && isEditingMenuField(document.activeElement), close: () => chat.setVisible(false) },
  { open: () => missionChoiceUI?.isOpen, close: () => missionChoiceUI.close(), confirm: () => missionChoiceUI.confirmMenu() },
  { open: () => docksidePhone.isOpen, close: docksidePhone.close, confirm: docksidePhone.confirmMenu },
  { open: () => weaponWheel.isOpen, close: () => weaponWheel.close(), sound: { close: false, confirm: false }, confirm: () => {
    if (weaponWheel.hovered && weaponWheel.select(weaponWheel.hovered)) weaponWheel.close();
  } },
  { open: () => npcUi.conversation || npcUi.storyOpen, close: () => npcUi.hideDialogue(), sound: { confirm: false }, confirm: () => {
    if (!sfxDialogueAdvance()) { sfxUiClick("back"); npcUi.hideDialogue(); }
  } },
  { open: () => companionUi.partyMenuOpen, close: companionUi.closePartyMenu, confirm: companionUi.confirmPartyMenu, cycle: companionUi.cyclePartyMenu, sound: { confirm: false } },
  { open: () => characterMenu.open, close: () => characterMenu.close(), confirm: characterMenu.confirm, cycle: characterMenu.cycle },
  { open: () => worldSpeech.talking || (isStreetTalkPending() && !pendingStreetTalk.cancelled),
    close: closeStreetTalk, confirm: () => {
      if (worldSpeech.companionTalking && atInteriorExit() && toggleInteriorInteraction())return;
      if (worldSpeech.advance() && !worldSpeech.talking) sfxUiClick("back");
    } },
  { open: () => companionUi.actionMenuOpen && !atInteriorExit(), close: companionUi.close,
    confirm: companionUi.confirmChoice,cycle:companionUi.cycleChoice },
  { open:()=>npcChat.focused,close:npcChat.hide,confirm:npcChat.hide },
  // Lowest priority: a real menu/dialogue above the JOB DONE receipt gets
  // E/Esc first; with nothing else open, E OKs it and Esc closes it instead
  // of interacting or opening pause.
  { open: () => missionHud.receiptOpen, close: () => missionHud.dismissReceipt(),
    confirm: () => missionHud.dismissReceipt() },
];
const closePassiveOverlayOrPause = () => {
  if (companionUi.partyMenuOpen) companionUi.closePartyMenu();
  else if (companionUi.dismissible) companionUi.close();
  else if (!debuggerOverlay.hidden) debuggerOverlay.hidden = true;
  else if (chat.isVisible) chat.setVisible(false);
  else if (worldSpeech.ambientVisible) worldSpeech.dismiss();
  else {
    setSettingsOpen(true);
    return false;
  }
  return true;
};
const menuKeyOptions = { cycle: true, playSound: sfxUiClick };
window.addEventListener("keydown", e => {
  if (routeMenuKey(e, menuLayers, closePassiveOverlayOrPause, menuKeyOptions)) return;
  if (interiorState && companionUi.dismissible && e.key?.toLowerCase() === "q" &&
      isPlainGameKey(e) && !isEditingMenuField(e.target)) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
}, true);

window.addEventListener("keydown", (e) => {
  // Debugger is a passive top-left panel: driving/control stays live.
  if (!isPlainGameKey(e) || isEditingMenuField(e.target)) return;
  const k = e.key.toLowerCase();
  if(k==="o"&&!e.repeat){
    e.preventDefault();
    docksidePhone.close();
    if(wildlifeView.cameraOpen)wildlifeView.closeCamera();else wildlifeView.openCamera();
    return;
  }
  if (homeMenuOpen() || isCrossingDoor() || paintGarage?.active || !settingsOverlay.hidden || garageUI.isOpen()) return;
  if (handoffLocked && ["w","a","s","d","arrowup","arrowdown","arrowleft","arrowright"," ","shift","f","e","r","q","h"].includes(k)) {e.preventDefault();return;}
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
  if (k === " " && arcadePlay) {
    e.preventDefault();
    arcadePlay.fireHeld = true;
    return;
  }
  if (k === " ") {
    if (player.isInVehicle) {
      input.brake = true;
    } else {
      e.preventDefault();
      if (!e.repeat && player.jump()) sfxJump();
    }
  }
  if (k === "v" && e.altKey && !e.ctrlKey && !e.metaKey && !e.repeat && !isEditingMenuField(e.target)) {
    e.preventDefault();
    const nextStyle = renderControls.toggleVisualPolish();
    showPickupToast(`Visual style: ${nextStyle === "enhanced" ? "Enhanced" : "Classic"}`);
    return;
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
    if (interiorState) tryEnterInteriorVehicle();
    else toggleVehicleInteraction();
    updateWeaponHud();
    return;
  }
  if (k === "e" && !e.repeat) {
    if (wildlifeView.fishing) { wildlifeView.fishAtNearest();return; }
    if (tryMissionInteraction()) return;
    if (tryPirateLoot()) return;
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
      !player.isInVehicle && !tryPropertySaleSign() && !tryCollectionOutdoor() && !tryCollectingPickup() && !openNearestShop() && !(!nearestNamedNpc(2.7) && characterMenu.openNearby()))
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
  if (k === " " && arcadePlay) arcadePlay.fireHeld = false;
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

const localRoadLayout = getRoadLayout(regionMap);
const minimapRoads = localRoadLayout.sampledRoads;
missionNav.setMap(regionMap, minimapRoads, world.colliders);

const minimapHud = createMinimapHud({
  canvas: minimapCanvas, map: regionMap, outline: renderer.overviewOutline,
  north: island.northPts, south: island.southPts, roads: minimapRoads,
  footprints: world.footprints, touch: isTouchDevice, harbor: isRustHarbor,
});

// Fullscreen island map (M): literal top-down render of the actual island
// (orthographic overview camera), traffic/NPCs/vehicles hidden,
// full-resolution rendering, name plates for missions / named NPCs / enterable
// interiors. SFX pause while it is open.
let mapWaypoint = null;
function setMapWaypoint(point, { snapToParking = true } = {}) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z)) {
    mapWaypoint = null;
    waypointMarker.update(null);
    return;
  }
  const box = snapToParking ? resolveDestinationParkingSpot(point, {
    map: regionMap,
    properties: regionProperties,
    garages: authoredGarages,
    dealerships: authoredDealerships,
    customs: authoredCustoms,
    garageLocation,
    sampledRoads: minimapRoads,
    includeDefault: false,
    fallbackToRoadStall: false,
  }) : null;
  if (box) {
    mapWaypoint = {
      ...point,
      x: box.x,
      z: box.z,
      parkingBox: box,
      isCarTarget: true,
      radius: Math.max(2.5, Math.max(box.width, box.length) * 0.5),
    };
    waypointMarker.update({
      status: "active",
      stepIndex: 0,
      objective: { x: box.x, z: box.z, parkingBox: box, isCarTarget: true },
    });
    // Owned homes already render their exact 1- or 2-bay dashed rectangles via ownedBayMarkers.
    waypointMarker.group.visible = !interiorState && renderer.mode !== "overview" && !ownedPropertyIds.has(point.propertyId);
  } else {
    mapWaypoint = { x: point.x, z: point.z, name: point.name };
    waypointMarker.update(null);
  }
}
initResprayShowroomLink({accountId:authUser?.id,garageLocation,getRegion:()=>activeRegionId,onWaypoint:point=>{setMapWaypoint({...point,isCarTarget:true});showPickupToast(t("Garage waypoint set")+" · "+point.name);}});
collectorGarageUI=createCollectorGarageUI({
  apiUrl:API_URL,getToken:()=>urlParams.get("offline")==="1"?null:window.__AUTH__?.token||getToken(),
  userId:authUser?.id,getRegion:()=>activeRegionId,getGarage:id=>authoredGarages.find(g=>g.id===id),
  onWaypoint:(point,closeMenu)=>{setMapWaypoint({...point,isCarTarget:true});if(closeMenu)setSettingsOpen(false)},
  notify:showPickupToast,t,getLang:()=>GAME_LANGUAGE,
  onBalance:balance=>{document.getElementById("profileHeat").textContent=new Intl.NumberFormat("en-US").format(balance)},
});
const mapProjectedPoint = new THREE.Vector3();
const mapPins = createIslandMapPins({
  map: regionMap, regionId: activeRegionId, buildingAnchors, interiorDoors, authoredCustoms,
  authoredDealerships, garageLocation, properties: regionProperties,
});
const islandMap = new IslandMap({
  title: regionMap?.name || "Island Map",
  getMarkers: () => mapPins({
    garages: accessibleGarages, ownedIds: ownedPropertyIds, namedNpcs: namedNpcBodies, player,
  }),
  getNavigation: () => {
    const objective = getEffectiveMissionObjective() ?? companionUi.destination;
    return {
      waypoint: mapWaypoint,
      objective,
      route: missionNav.route(player, mapWaypoint ?? objective, { connectDestination: true }),
    };
  },
  onWaypoint: (waypoint) => { setMapWaypoint(waypoint); },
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
      missionInteractionVisual.group.visible = false;
      curbsideMissionVisual.group.visible = false;
      waypointMarker.group.visible = false;
      ownedBayMarkers?.setVisible(false);
      player.group.visible = false;
    } else {
      setCameraMode("thirdPerson");
      island.ocean.visible = true;
      island.setIsletsVisible(true);
      if (isletWorldGroup) isletWorldGroup.visible = true;
      worldVehicles.group.visible = outdoorScene.visible;
      npcRenderer.group.visible = outdoorScene.visible;
      remotePlayers.group.visible = outdoorScene.visible;
      doorMarkers.setVisible(outdoorScene.visible);
      pickupWorld.setVisible(outdoorScene.visible);
      missionMarker.group.visible = outdoorScene.visible && Boolean(missionState?.run?.objective) &&
        !["intro", "take_car"].includes(missionState.run.objective.kind) &&
        !wakeIntro?.playing && !travisCinematics?.playing && !missionState?.travisScene;
      waypointMarker.group.visible = outdoorScene.visible && Boolean(mapWaypoint?.parkingBox) && !ownedPropertyIds.has(mapWaypoint?.propertyId);
      ownedBayMarkers?.setVisible(outdoorScene.visible);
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
  if (!isMinimapVisible({
    enabled: hudSettings.minimap, interior: interiorState, touch: isTouchDevice, classes: document.body.classList,
  })) return;
  minimapHud.draw({
    player, patrols: npcManager.npcs, policePeople: policeView.people, policeLast: policeView.last,
    namedNpcs: namedNpcBodies, remotes: remotePlayers.players.values(),
    passengerId: missionState?.run?.objective?.passenger?.npcId,
    hidesTravis: docksideLoader?.stage || travisCinematics?.hidesTravis || missionState?.travisScene?.phase?.startsWith("travis_"),
    wakeIntroPlaying: wakeIntro?.playing, missionNav, missionMarker, raceMarker: raceFinish ? raceMarker : null,
    navObjective: getEffectiveMissionObjective(), companionDestination: companionUi.destination, waypoint: mapWaypoint,
  });
}

function predictVehicleContacts(activeVehicle, simVehicles, input) {
  let impactSpeed = 0;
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
      const pair = resolveVehiclePairCollision(activeVehicle, b, regionMap, world.colliders, input, simVehicles);
      b.npcDriven = prevNpcDrivenB;
      if (!pair.collided) continue;

      impactSpeed = Math.max(impactSpeed, pair.impactSpeed || 0);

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
      if (pair.firstRearBump) {
        const strength = Math.min(1, pair.closingSpeed / 20);
        activeVehicle.suspension?.triggerImpact(0.20 + 0.16 * strength, -pair.bumpSide * 0.25);
        b.tipFromBump(pair.bumpSide, strength);
        if (vehicleAudio?.active) impactSpeed = Math.max(impactSpeed, 3 + 4 * strength);
        else playVehicleSound("bump", 0.3);
      }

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
          activeVehicle.triggerImpactDeformation?.(pair.impactSpeed, outdoorEffects, {
            nx: -pair.nx,
            nz: -pair.nz,
            frontFactor: frontA,
          });
          const bfx = Math.sin(b.heading || 0);
          const bfz = Math.cos(b.heading || 0);
          const frontB = -(bfx * pair.nx + bfz * pair.nz);
          b.triggerImpactDeformation?.(pair.impactSpeed, outdoorEffects, {
            nx: pair.nx,
            nz: pair.nz,
            frontFactor: frontB,
          });
        }
        if (!vehicleAudio?.active) playVehicleSound("bump", fxScale);
      }
    }
  } finally {
    activeVehicle.isPlayerDriven = prevPlayerDriven;
  }
  return impactSpeed;
}

// Main game loop
let lastTime = performance.now();
let fpsFrameCount = 0;
let longFrameCount = 0;
let graphicsWindowInterrupted = true;
let lastClockMinute = -1;
let fpsLastUpdatedAt = lastTime;
let lastDrawAt = 0;
let catchStudioVisual=null;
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
    renderControls.sample({ fps, longFrameRatio: longFrameCount / Math.max(1, fpsFrameCount),
      elapsedMs: fpsElapsed, playing: validWindow });
    deviceReporting.sample(fps, validWindow);
    if (measureMovement) {
      const calls = renderer.renderer.info.render.calls;
      movementStats.textContent = `${drawDistance.preset.buildingDist} m | ${calls} draws | ${net.pendingInputs.length} pending | ${correctionCount} corrections | peak ${(peakCorrection * 100).toFixed(1)} cm`;
    }
    fpsFrameCount = 0;
    longFrameCount = 0;
    graphicsWindowInterrupted = !playing;
    fpsLastUpdatedAt = now;
  }

  const crossingDoor = isCrossingDoor();
  const footPose = net.takeFootPose();
  if (footPose && !player.isInVehicle && !interiorState && !crossingDoor && !pendingInteriorDoor) {
    const oldX = player.x, oldZ = player.z;
    player.reconcileOnFoot(footPose, net.predictedInputs(), world.colliders, worldVehicles.list);
    if (measureMovement) {
      const delta = Math.hypot(player.x - oldX, player.z - oldZ);
      if (delta > 0) correctionCount++;
      peakCorrection = Math.max(peakCorrection, delta);
    }
  }
  const activeVehicle = player.isInVehicle ? player.vehicle : null;
  const run = missionState?.run;
  const wasHandoffScene=handoffLocked;
  const handoffScene = updateHandoffLock(run,now);
  if (handoffScene) {
    doorMarkers.setVisible(false);
    pickupWorld.setVisible(false);
    waypointMarker.group.visible=false;
    clearGameplayInput();
    pointerAim.fireHeld=false;
    sfxHornStop();
  } else if (wasHandoffScene && !interiorState && !crossingDoor && !islandMap.open) {
    doorMarkers.setVisible(true);
    pickupWorld.setVisible(true);
    waypointMarker.group.visible=Boolean(mapWaypoint?.parkingBox)&&!ownedPropertyIds.has(mapWaypoint?.propertyId);
  }
  paintGarage?.update({
    storyPhase: missionState?.travisScene?.phase,
    storyEligible: inWakeUpBroke && run?.missionId === TRAVIS_CAR_MISSION &&
      run.status === "active" && run.stepIndex === 1 && activeVehicle?.netId === missionState?.storyVehicleId &&
      !islandMap.open && !chat.isVisible,
  });
  const footControls = isTouchDevice && !activeVehicle && touchMode === "foot"
    ? touchWalkInput(input, touchStick, touchSprintHeld) : input;
  let vehicleControls = input;
  let guideRoad = false;
  if (activeVehicle && islandMap.open && usesTouchRoadControls(activeVehicle.spec)) {
    vehicleControls = { mapStop: true };
    if (roadAssistState.car) Object.assign(roadAssistState, createTouchRoadState());
  } else if (activeVehicle) {
    if ((!isTouchDevice || touchMode === "road") && usesTouchRoadControls(activeVehicle.spec)) {
      const braking = input.brake || (isTouchDevice ? touchPedals.brake : input.down);
      const normalDrive = touchOwner === "game" && !interiorState && !handoffScene &&
        settingsOverlay.hidden && !paintGarage?.active && !activeVehicle.washLeft &&
        !wakeIntro?.playing && !missionState?.travisScene && !player.isEnteringVehicle;
      guideRoad = (isTouchDevice ? mobileDriveTuning.roadAssist > 0 : desktopRoadAssist.checked) && normalDrive && !braking;
      if (!guideRoad) {
        if (roadAssistState.car) Object.assign(roadAssistState, createTouchRoadState());
        if (isTouchDevice) vehicleControls = touchDriveInput(input, touchStick, touchPedals, activeVehicle.speed, movementDt, 0, mobileDriveTuning);
      }
    } else if (isTouchDevice) {
      vehicleControls = touchLegacyInput(input, touchMode === "legacy" ? touchStick : null);
      if (activeVehicle.carId === "helicopter" && touchHelicopterAscending) vehicleControls = { ...vehicleControls, sprint: true };
    }
  }
  if (activeVehicle?.carId === "tank") {
    activeVehicle.targetTurretHeading = isTouchDevice
      ? (aimAssist.steering ?? activeVehicle.heading)
      : (pointerAim.hasPointer ? getPointerAimHeading() : activeVehicle.targetTurretHeading);
  }
  const baseInput = handoffScene ? {brake:true}
    : (wakeIntro?.playing || missionState?.travisScene || player.isEnteringVehicle)
    ? {}
    : activeVehicle
      ? (paintGarage?.active || activeVehicle.washLeft ? { brake: true } : vehicleControls)
      : { ...footControls, jump: Boolean(player.isJumping && player.jumpY > 0.25) };
  let activeInput = activeVehicle?.carId === "tank"
    ? { ...baseInput, turret: activeVehicle.targetTurretHeading }
    : baseInput;

  const walk = renderer.walkCameraInput.resolve(
    activeVehicle || crossingDoor || !renderer.mobileAutoFollow || renderer.mode === "overview"
      ? null : activeInput, renderer.azimuth,
  );
  if (!guideRoad && !interiorState && !crossingDoor) net.recordInput(activeInput, walk.azimuth, movementDt);

  // Local prediction for the player-driven vehicle only; all other vehicles interpolate from server snapshots.
  const activeNetId = activeVehicle ? (activeVehicle.netId || 0) : 0;
  const simVehicles = getAllSimulatedVehicles();
  worldVehicles.updateRemote(dt, activeNetId, now);
  if (activeVehicle) {
    const prevActivePlayerDriven = activeVehicle.isPlayerDriven;
    activeVehicle.isPlayerDriven = true;
    let res;
    let contactSpeed = 0;
    const step = 1 / NET_DEFAULTS.TICK_RATE;
    try {
      for (let left = movementDt; left > 1e-9; left -= step) {
        const seconds = Math.min(step, left);
        // At low frame rates a fast car can traverse a whole junction in one
        // render. Sample the lane at each physics step and send that same input.
        if (guideRoad) {
          roadAssistIndex ??= buildTouchRoadAssist(regionMap, world.colliders);
          const assist = touchRoadControl(roadAssistIndex, roadAssistState, activeVehicle, {
            axis: isTouchDevice ? touchStick?.roadAxis : vehicleSteer(baseInput),
            dt: seconds, mobile: isTouchDevice, vehicles: simVehicles, strength: isTouchDevice ? mobileDriveTuning.roadAssist / 100 : 1,
          });
          if (isTouchDevice) {
            activeInput = touchDriveInput(baseInput, touchStick, touchPedals, activeVehicle.speed, seconds, assist, mobileDriveTuning);
          } else {
            activeInput = assist ? {
              ...baseInput, throttle: vehicleThrottle(baseInput), roadAssist: true,
              steer: assist.steer * assist.blend + vehicleSteer(baseInput) * assist.thumbScale * (1 - assist.blend),
            } : baseInput;
          }
          if (activeVehicle.carId === "tank") activeInput = { ...activeInput, turret: activeVehicle.targetTurretHeading };
          if (!crossingDoor) net.recordInput(activeInput, renderer.azimuth, seconds);
        }
        const result = activeVehicle.update(seconds, activeInput, world.colliders, regionMap);
        if (result.exhaustLaunch === "burst") damageVfx.triggerExhaustLaunch(activeVehicle, 6);
        else if (result.exhaustLaunch === "trail") damageVfx.triggerExhaustLaunch(activeVehicle, 2);
        contactSpeed = Math.max(contactSpeed, predictVehicleContacts(activeVehicle, simVehicles, activeInput));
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
    // One sound for the strongest contact across all substeps of this frame.
    const impactSpeed = Math.max(contactSpeed, res?.impactSpeed || 0);
    if (impactSpeed >= 2) vehicleAudio?.impact(impactSpeed);
    if (res?.crashed && !activeVehicle.damage?.exploded) {
      activeVehicle.damage.hp = 0;
      activeVehicle.damage.exploded = true;
      activeVehicle.damage.stage = "wrecked";
      activeVehicle.altitude = 0;
      activeVehicle.flightPhase = activeVehicle.carId === "helicopter" ? "grounded" : "water";
      activeVehicle.netState = VEHICLE_STATE.WRECKED;
      triggerWorldExplosion(activeVehicle.x, activeVehicle.z, 10, activeVehicle.group?.position.y ?? null);
      player.exitVehicle(world.colliders, worldVehicles.list);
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
      playWaterSplash("sea", Math.min(1, splashIntensity * 0.8));
      player.exitVehicle(world.colliders, worldVehicles.list);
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
      if (!vehicleAudio?.active) playVehicleSound("bump", Math.min(1.5, res.impactSpeed / 14));
    }
  }

  const waveTime = island.water.elapsedTime + dt;
  const waveSplash = worldVehicles.updateWaterMotion(dt, waveTime, activeVehicle, island.water.waveMask);
  catchStudioVisual?.update(dt,now,waveTime,!interiorState&&world.group.visible);
  if (!vehicleAudio?.active && waveSplash >= 0.32 && now - lastWaveSplashSfxAt > 340) {
    lastWaveSplashSfxAt = now;
    playVehicleSound("waveSplash", waveSplash);
  }
  worldVehicles.updateYachtWakes(dt);
  pirateView?.tick(dt,!interiorState&&world.group.visible,player,waveTime,island.water.waveMask,shootingFx,
    playWeaponSound,(x,z,strength)=>damageVfx.triggerWaterSplash(x,z,strength),net.netId);

  // Road-only effects: interiors share coordinates with the outdoor map.
  if (activeVehicle && !interiorState && skidmarks.group.visible) {
    skidmarks.recordVehicle(activeVehicle, activeInput, dt);
  }
  skidmarks.update(dt);

  // Step fire countdowns, detonations & radial chain-reaction explosions!
  const explosionEvents = stepDamageAndExplosions(simVehicles, dt);
  for (let i = 0; i < explosionEvents.length; i++) {
    const ev = explosionEvents[i];
    const explodedVeh = simVehicles.find((v) => v.id === ev.id);
    triggerWorldExplosion(ev.x, ev.z, ev.radius, explodedVeh?.group?.position.y ?? null);

    if (explodedVeh) {
      explodedVeh.speed = 0;
      explodedVeh.targetSpeed = 0;
      explodedVeh.bumpVx = 0;
      explodedVeh.bumpVz = 0;
      explodedVeh.netState = VEHICLE_STATE.WRECKED;
      npcManager?.ejectRiderFromCrash?.(explodedVeh.id, Math.cos(explodedVeh.heading || 0), -Math.sin(explodedVeh.heading || 0), 14);
    }

    // Safely eject player if their current car explodes so they are never stuck!
    if (player.isInVehicle && player.vehicle && player.vehicle.id === ev.id) {
      player.exitVehicle(world.colliders, worldVehicles.list);
      net.sendVehicleExit();
      sfxHornStop();
      sfxEngineStop();
      if (lastUsedVehicle?.id === ev.id) lastUsedVehicle = null;
      updateControlsHud();
      updateWeaponHud();
    }
  }

  const allVehicles = getAllEnterableVehicles();
  const footInput = (arcadePlay || handoffScene || wakeIntro?.playing || missionState?.travisScene || shopMenu.open || homeMenuOpen()) ? {} : footControls;
  if(interiorState)homeSeatController.update({
    moving:Boolean(footInput.up||footInput.down||footInput.left||footInput.right),
    jumping:player.isJumping,interrupted:missionBlocksSocialMessages(),position:player,
  });
  if (interiorState?.cast && !crossingDoor) {
    net.recordInteriorInput(footInput,walk.azimuth,movementDt,player.speed > 0);
  }
  const wasOnFoot = !player.isInVehicle && !player.isSwimming && !interiorState;
  const playerState = crossingDoor ? null : player.update(movementDt, player.isInVehicle ? activeInput : footInput, {
    azimuth: walk.azimuth,
    colliders: interiorState?.obstacles ?? world.colliders,
    floorProfile:interiorState?.floorProfile,
    vehicles: interiorState ? [] : worldVehicles.list,
    enterable: interiorState ? (isHomeInterior(interiorState.type) ? (interiorWorld?.vehicles ?? []) : []) : allVehicles,
  });
  if (wasOnFoot && player.isSwimming) {
    damageVfx.triggerWaterSplash(player.x, player.z, 0.75);
    playWaterSplash("small");
  }
  tryAutoEnterOwnedGarage();
  const districtPosition = player.isInVehicle && player.vehicle ? player.vehicle : player;
  updateDistrictHud(districtPosition.x, districtPosition.z, now);

  if (!interiorState && !crossingDoor) {
    doorMarkers.update(player,55,now,{
      hideUnownedHomes: player.isInVehicle || missionBlocksSocialMessages(),
      missionDoorId: missionState?.run?.objective?.venue?.doorId,
    });
    pickupWorld.update(dt, player, (pickup) => net.sendPickupClaim(pickup.id), {
      canClaim: !player.isInVehicle && !player.isSwimming,
    });
  }
  casinoAudio.tick(now,(!crossingDoor&&interiorState?.type==="luckyTideCasino")
    ? interiorWorld?.homeRoom?.casinoVisuals : null,player,renderer.azimuth,interiorWorld?.people?.actors);
  if(playerCompanionEmote){
    if(playerCompanionEmote.visitId!==(interiorState?.visitId??null) ||
      player.isInVehicle || player.isSwimming || player.isJumping || player.speed>.50 ||
      missionBlocksSocialMessages() || (!playerCompanionEmote.worldSocial && !companionUi.hasParty) ||
      !activeCompanionEmote(playerCompanionEmote.clip,performance.now()/1000,player.npc,
        {seated:Boolean(player.npc?.parts?.seatFrame?.active)}))
      playerCompanionEmote=null;
  }

  const garageVehicle = !paintGarage?.active ? getGarageVehicle() : null;
  const foamCar = !paintGarage?.active && getFoamVehicle();
  const authoredSpot = !garageVehicle && !foamCar ? nearestAuthoredVehicleSpot() : null;
  const conversation = npcUi.conversation;
  if (conversation) {
    const nearby = conversation.venue
      ? interiorState && interiorPrompt()?.actor === conversation.card
      : !interiorState && nearestNamedNpc()?.npcId === conversation.npcId;
    if (!nearby) npcUi.hideDialogue();
  }
  companionUi.update();
  saleSignWorld?.update(player,!interiorState && !islandMap.open && renderer.mode!=="overview");
  if (interactPrompt) {
    const missionAction = handoffScene ? null : currentMissionInteraction();
    const prompt = interiorPrompt();
    const near = prompt ? null : nearestDoor();
    // The bag button lives in the top-right vitals row, clear of the touch
    // Action hit area, so it no longer hides during mission approaches.
    const nearby = playerState?.nearbyVehicle;
    const vehicleDist = nearby ? Math.hypot(player.x - nearby.x, player.z - nearby.z) : Infinity;
    const npc = !interiorState && !player.isInVehicle && (!isTouchDevice || !nearby) ? nearestNamedNpc() : null;
    const ambient = !npc && !interiorState && !player.isInVehicle ? nearestAmbientNpc() : null;
    const saleNear = nearbyPropertySaleSign();
    const fruitNear = nearbyCollectingPickup();
    const pirateLootNear = nearPirateLoot();
    const collectorNear=collectionOutdoorPrompt();
    const fishNear=!homeMenuOpen()&&!interiorState&&!player.isInVehicle&&!player.isSwimming?wildlifeView.nearFishingSpot?.():null;
    const shopNear = !near && !authoredSpot ? nearestShop() : null;
    if (standMenu.open && (!shopNear || shopNear.anchor.id !== standMenu.anchorId)) standMenu.close();
    let text = null;
    let mobileLabel = null;
    let mobileTarget = null;
    let mobileHandler = null;
    let vehicleEnterPrompt = false;
    let sideNpcPos = null;
    let sideNpcId = null;
    if (crossingDoor || handoffScene || casinoMenu.open || (isTouchDevice && (npcUi.dialogueOpen || npcChat.focused ||
        wildlifeView.fishing || (touchOwner !== "game" && touchOwner !== "dialogue")))) {
      // Do not display a prompt from one scene over the other scene's fade.
    } else if (missionReactionOpen()) {
      mobileLabel = "CLOSE";
    } else if (missionChoiceUI?.isOpen || characterMenu.open) {
      // The choice already owns its single dialogue/prompt; do not show an unrelated shop action.
    } else if (missionAction) {
      const action = t(missionInteractionLabel(missionAction));
      text = isTouchDevice ? action : "E · " + action;
      mobileLabel = action;
      mobileHandler = tryMissionInteraction;
    } else if (worldSpeech.talking && !(worldSpeech.companionTalking && prompt?.kind === "exit")) {
      mobileLabel = worldSpeech.hasNext ? "NEXT" : "CLOSE";
      mobileHandler = worldSpeech.advance;
    } else if (player.isInVehicle && player.vehicle?.engineLocked) {
      text = viceKeyText(wakeText(isTouchDevice ? "wake.car.deadTouch" : "wake.car.dead"));
      mobileLabel = "EXIT";
      mobileHandler = toggleVehicleInteraction;
    } else if (activeVehicle?.washLeft) {
      text = activeVehicle.washLeft > 1 ? "Sudden Foam - Washing..." : "Sudden Foam - Rinsing...";
    } else if (foamCar) {
      text = isTouchDevice ? null : `E: Repair car ($${FOAM_PRICE})`;
      mobileLabel = `REPAIR $${FOAM_PRICE}`;
      mobileHandler = () => { const car = getFoamVehicle(); if (car) requestFoamRepair(car); };
    } else if (garageVehicle) {
      text = isTouchDevice ? null : "E: Pay ’n Spray";
      mobileLabel = "PAINT";
      mobileHandler = () => { if (getGarageVehicle()) paintGarage?.open(); };
    } else if (prompt?.kind!=="exit" && companionUi.indoorContextReady) {
      // The date card already shows the price and E/Q. Don't also tell
      // the player to open the unrelated ordinary shop at this counter.
      if (isTouchDevice && !companionUi.dismissible) {
        mobileLabel = companionText("date_options");
        mobileHandler = companionUi.contextual;
      }
    } else if (prompt) {
      text = prompt.text;
      mobileLabel = npcUi.conversation ? (npcUi.conversation.remaining?.length ? "NEXT" : "CLOSE")
        : prompt.kind==="exit" ? "LEAVE" : prompt.kind==="companion" ? companionText("open_companion_menu")
          : prompt.kind==="talk" ? "TALK" : prompt.kind==="rain" ? "RAIN" : prompt.kind==="wardrobe" ? "CHANGE OUTFIT" : prompt.kind==="fridge" ? fridgeText("open") : prompt.kind==="collectionStorage" ? "GET" : prompt.kind==="collectionVenue" ? prompt.sink.label
            : prompt.label??"SHOP";
      mobileTarget = prompt.kind === "talk" || prompt.kind === "counter" ? prompt.actor?.name : null;
      mobileHandler = () => toggleInteriorInteraction(true);
      if (!isTouchDevice && prompt.kind === "talk" && isSidePromptNpc(prompt.actor)) {
        sideNpcPos = getInteriorActorWorldPos(prompt.actor);
      }
    } else if (authoredSpot && (!near || authoredSpot.dist <= near.dist)) {
      const canStoreDriven = authoredSpot.mode === "garage" && player.isInVehicle && Boolean(player.vehicle);
      text = isTouchDevice
        ? (canStoreDriven ? "STORE CAR" : authoredSpot.spot.label)
        : (canStoreDriven ? `E: Store vehicle · ${authoredSpot.spot.label}` : `E: ${authoredSpot.spot.label}`);
      mobileLabel = canStoreDriven ? "STORE CAR" : authoredSpot.mode === "customs" ? "CUSTOMS"
        : authoredSpot.mode === "dealership" ? "AUTO SALES" : "GARAGE";
      mobileTarget = authoredSpot.spot.label;
      mobileHandler = openAuthoredVehicleSpot;
    } else if (near && (!isTouchDevice || near.dist <= vehicleDist)) {
      text = isTouchDevice ? null : `Press E to enter ${near.door.label}`;
      mobileLabel = "ENTER";
      mobileTarget = near.door.label;
      mobileHandler = () => toggleInteriorInteraction(true);
    } else if (saleNear) {
      const label=propertySalePrompt(saleNear,GAME_LANGUAGE);
      text=isTouchDevice?label:"[E] "+label;
      mobileLabel=label;
      mobileHandler=tryPropertySaleSign;
    } else if(pirateLootNear){
      const label=pirateText(pirateLootNear.kind==="chest"?"Open treasure chest":
        pirateLootNear.kind==="weapon"?"Recover weapon":"Recover floating cache",GAME_LANGUAGE);
      text=isTouchDevice?label:"E · "+label;
      mobileLabel=label;
      mobileHandler=tryPirateLoot;
    } else if(collectorNear){
      text=isTouchDevice?collectorNear.label:`E · ${collectorNear.label}`;mobileLabel=collectorNear.label;
      mobileHandler=tryCollectionOutdoor;
    } else if(fishNear || wildlifeView.fishing){
      const label=wildlifeView.fishingPrompt;
      if(label){text=isTouchDevice?label:`E · ${label}`;mobileLabel=label.toUpperCase();}
      mobileHandler=() => wildlifeView.fishAtNearest();
    } else if (fruitNear) {
      const label = collectingPickupLabel(fruitNear.itemId) + (fruitNear.pickupCount > 1 ? " ×" + fruitNear.pickupCount : "");
      text = isTouchDevice ? label : "[E] " + label;
      mobileLabel = label;
      mobileHandler = tryCollectingPickup;
    } else if (nearby && !npc) {
      text = isTouchDevice ? `ENTER: ${getVehicleShortName(nearby)}` : `F to enter ${getVehicleShortName(nearby)}`;
      mobileLabel = "ENTER";
      mobileTarget = getVehicleShortName(nearby);
      mobileHandler = () => interiorState ? tryEnterInteriorVehicle() : toggleVehicleInteraction();
      vehicleEnterPrompt = true;
    } else if (shopNear) {
      text = isTouchDevice ? `SHOP: ${shopNear.shop.label}` : `E: Shop at ${shopNear.shop.label}`;
      mobileLabel = "SHOP";
      mobileTarget = shopNear.shop.label;
      mobileHandler = openNearestShop;
    } else if (npc) {
      text = isTouchDevice ? `TALK: ${npc.name}` : inWakeUpBroke
        ? viceKeyText(wakeText("wake.talk", { name: npc.name })) : `E to talk: ${npc.name}`;
      mobileLabel = "TALK";
      mobileTarget = npc.name;
      mobileHandler = talkToNearestNpc;
      if (!isTouchDevice && isSidePromptNpc(npc)) {
        sideNpcPos = getOutdoorNpcWorldPos(npc);
        sideNpcId = npc.id;
      }
    } else if (characterMenu.nearbyKind === "companion") {
      mobileLabel=companionText("open_companion_menu");
      text=isTouchDevice?mobileLabel:"E · "+mobileLabel;
      mobileHandler=() => characterMenu.openNearby();
    } else if (ambient && !near && !authoredSpot) {
      const ambientLabel = t(npcJobLabel(ambient));
      text = isTouchDevice ? `TALK: ${ambientLabel}` : `E to talk: ${ambientLabel}`;
      mobileLabel = "TALK";
      mobileTarget = ambientLabel;
      mobileHandler = talkToNearestNpc;
      if (!isTouchDevice && isSidePromptNpc(ambient)) {
        sideNpcPos = getOutdoorNpcWorldPos(ambient);
      }
    }
    const dialogueOpen = npcUi.dialogueOpen || npcChat.focused || worldSpeech.talking;
    const homeFixture=prompt?.wardrobe??prompt?.placement;
    if ((sideNpcPos || homeFixture) && dialogueOpen) {
      text = null;
      sideNpcPos = null;
      sideNpcId = null;
    }
    let activeSideNpcTagId = null;
    if (!homeFixture || missionAction) interactPrompt.classList.remove("interact-prompt--wardrobe");
    if (text && !isTouchDevice) {
      renderInteractPrompt(interactPrompt, text);
      if (homeFixture && !missionAction) {
        const positioned=positionInteractPromptAboveHomeProp(homeFixture);
        interactPrompt.classList.toggle("hidden",!positioned);
      } else if (sideNpcPos && positionInteractPromptBesideNpc(sideNpcPos)) {
        activeSideNpcTagId = sideNpcId;
      } else {
        interactPrompt.classList.remove("interact-prompt--floating");
        interactPrompt.style.transform = "";
      }
      if (!homeFixture || missionAction) interactPrompt.classList.remove("hidden");
    } else {
      interactPrompt.classList.add("hidden");
    }
    for (const [id, tag] of namedNpcTags) {
      tag.visible = id !== activeSideNpcTagId;
    }
    if (isTouchDevice) {
      const vehicleExit = !crossingDoor && !handoffScene && touchOwner === "game" &&
        !npcUi.dialogueOpen && !npcChat.focused && !wildlifeView.fishing &&
        !activeVehicle?.washLeft && player.isInVehicle;
      touchActionHandler = mobileHandler ?? (vehicleExit ? toggleVehicleInteraction : null);
      if (mobileLabel && mobileHandler) {
        touchActionHud.prompt(mobileLabel, null, mobileTarget, GAME_LANGUAGE, { vehicle: vehicleEnterPrompt });
      } else touchActionHud.default(vehicleExit);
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
  const worldObjective = missionState?.run?.objective;
  if (worldObjective && !["intro", "take_car"].includes(worldObjective.kind)) {
    missionMarker.group.visible = !interiorState && !crossingDoor && !islandMap.open &&
      !handoffScene && !wakeIntro?.playing && !travisCinematics?.playing && !missionState?.travisScene;
  }
  missionMarker.tick(dt, player);
  const actionRun = missionState?.run;
  const actionGiver = actionRun?.objective?.interaction?.speaker
    ?? missionState?.catalog?.find(m=>m.id===actionRun?.missionId)?.giver;
  missionInteractionVisual.tick(dt);
  missionInteractionVisual.update(actionRun,player,interiorState,{
    enabled: !crossingDoor && !islandMap.open && settingsOverlay.hidden && !wakeIntro?.playing
      && !travisCinematics?.playing && (!interiorState || Boolean(interiorState.cast)),
    giver:actionGiver,interiorActors:interiorWorld?.people?.actors,
  });
  curbsideMissionVisual.update(actionRun,player,{
    enabled: !interiorState && !crossingDoor && !islandMap.open && settingsOverlay.hidden &&
      !wakeIntro?.playing && !travisCinematics?.playing,giver:actionGiver,dt,
  });
  missionHud.setVehicleRequirement(actionRun,player);
  if (docksideLoader && (docksideLoader.group.visible || previousChase || docksideLoader.vanDoors.vehicle)) {
    const run = missionState?.run;
    const dock = run?.objective?.dockside;
    const van = worldVehicles.get(dock?.vanId ?? docksideLoader.vanDoors.vehicle?.netId);
    const chase = dock?.chase;
    docksideLoader.tick(dt, van ?? null);
    if (dock?.stage === "load" || dock?.stage === "delivery") {
      bikerModule ??= import("./dockside-bikers.js").then(({DocksideBikers}) => {
        docksideBikers = new DocksideBikers(outdoorEffects,(x,z)=>surfaceHeight(x,z,regionMap));
      });
    }
    if (dock?.phase === "loading" && !interiorState) docksideBikers?.prepare();
    if (chase && van && !interiorState) {
      if (previousChase && chase !== previousChase) {
        if (chase.travisShots > previousChase.travisShots) playWeaponSound("pistol");
        if (chase.hits + chase.misses > previousChase.hits + previousChase.misses) playWeaponSound("pistol");
        if (chase.hits > previousChase.hits) shootingFx.addCameraShake(.27);
      }
      docksideBikers?.tick(dt,van,chase,shootingFx,docksideLoader.firing ? docksideLoader.muzzle : null);
    } else if (previousChase || (dock?.phase !== "loading" && dock?.stage !== "delivery")) docksideBikers?.clear();
    previousChase = chase;
    docksideChatter.update(run,van,player,dt,!interiorState && !islandMap.open && settingsOverlay.hidden);
  }
  if (missionChoiceUI) {
    const run = settingsOverlay.hidden && !wakeIntro?.playing && !crossingDoor && !islandMap.open &&
      !missionReactionOpen() && !npcUi.dialogueOpen && !shopMenu.open && !homeMenuOpen() &&
      (!isTouchDevice || (!chat.isVisible && !docksidePhone.isOpen && !collectingBag.open && !wildlifeView.cameraOpen && !garageUI.isOpen())) &&
      (!interiorState || Boolean(interiorState.cast)) ? missionState?.run : null;
    missionChoiceUI.update(run, player, run?.objective?.kind === "choice" ? actionGiver : null, interiorState);
  }
  hudDirector.setLock("wake-intro", HUD_TIER.CUTSCENE, Boolean(wakeIntro?.playing));
  hudDirector.setLock("travis-cinematic", HUD_TIER.CUTSCENE, Boolean(travisCinematics?.playing || missionState?.travisScene));
  hudDirector.setLock("handoff", HUD_TIER.CUTSCENE, Boolean(handoffScene));
  const overlayOpen = Boolean(casinoMenu.open || islandMap.open || !settingsOverlay.hidden || shopMenu.open || wardrobeMenu?.open ||
    collectionVenue.open || collectingBag.open || wildlifeView.cameraOpen || standMenu.open || paintGarage?.active ||
    (isTouchDevice && (chat.isVisible || fridgeMenu?.open || garageUI.isOpen() || weaponWheel.isOpen || document.body.classList.contains("game-ui-hidden"))));
  const choiceOpen = Boolean(missionChoiceUI?.isOpen);
  const dialogueOpen = npcUi.dialogueOpen || (isTouchDevice && (worldSpeech.talking || npcChat.focused));
  hudDirector.setLock("overlay", HUD_TIER.OVERLAY, overlayOpen || wildlifeView.fishing);
  hudDirector.setLock("dialogue", HUD_TIER.DIALOGUE, dialogueOpen || choiceOpen || (isTouchDevice && (characterMenu.open || companionUi.dismissible || companionUi.partyMenuOpen)));
  if (isTouchDevice) {
    const nextOwner = mobileHudOwner({
      cinematic: crossingDoor || wakeIntro?.playing || travisCinematics?.playing || missionState?.travisScene || handoffScene,
      overlay: overlayOpen, phone: docksidePhone.isOpen, choice: choiceOpen, dialogue: dialogueOpen,
    });
    if (touchOwner !== nextOwner || !document.body.dataset.touchHud) {
      touchOwner = nextOwner;
      document.body.dataset.touchHud = nextOwner;
      if (nextOwner !== "game") {
        clearGameplayInput();
        pointerAim.fireHeld = false;
        sfxHornStop();
      }
    }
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
      (run.objective?.dockside?.stage === "van" || run.objective?.dockside?.recoverVan);
    const car = !wakeIntro?.playing && !missionState?.travisScene && (needTravisCar || needDocksideVan)
      ? (needTravisCar ? findTravisStoryCar() : worldVehicles.get(run.objective.dockside.vanId) ?? worldVehicles.list.find((v) =>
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
    const move = getCameraRelativeMoveDir(footInput, walk.azimuth);
    if (!player.isInVehicle && move.moving) aimAssist.steering = Math.atan2(move.x, move.z);
    else if (aimAssist.lastTurn !== player.heading || player.isInVehicle) aimAssist.steering = player.heading;
  }
  const equipped = WEAPONS_BY_ID[loadout.selected];
  const canFireNow = !wildlifeView.fishing && !wildlifeView.cameraOpen && !handoffScene &&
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
  if (treeSwing && (!canFireNow || player.isInVehicle || equipped?.id !== treeSwing.weaponId)) treeSwing = null;
  if (treeSwing && !pointerAim.fireHeld) treeSwing.repeat = false;
  if (treeSwing && !treeSwing.repeat && now >= treeSwing.until) treeSwing = null;
  if (treeSwing) {
    faceTree(treeSwing.heading, dt);
    if (treeSwing.repeat && pointerAim.fireHeld && now >= treeSwing.next) attemptFire(true);
  } else if (canFireNow && pointerAim.fireHeld && (isTouchDevice || pointerAim.hasPointer)) {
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

  updateSfx(dt, activeInput, waveTime, waveSplash);
  fruitTreeEffects.update(dt, !interiorState && world.group.visible, player, renderer.camera);
  beachCollectibles.update(player, !interiorState && world.group.visible);
  collectorView.update(player,!interiorState&&world.group.visible);
  collectionStorageView.update(player,performance.now(),Boolean(interiorState?.cast));
  wildlifeView.update({worldTime:dayNight.worldTime,interior:Boolean(interiorState),blocked:handoffScene||crossingDoor||islandMap.open||!settingsOverlay.hidden||shopMenu.open||homeMenuOpen()||collectingBag.open||npcUi.dialogueOpen||docksidePhone.isOpen||wakeIntro?.playing||missionState?.travisScene});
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
  const roomAtmos = interiorWorld?.atmosphere;
  renderer.setInteriorPostProfile(roomAtmos?.postProfile ?? null);
  const timeState = dayNight.update(dt, roomAtmos?.background, outdoorScene.visible);
  if (roomAtmos?.sunIntensity !== undefined) {
    renderer.sunLight.color.setHex(roomAtmos.sunColor);
    renderer.sunLight.intensity = roomAtmos.sunIntensity;
    if (roomAtmos.sunPosition) renderer.sunLight.position.set(...roomAtmos.sunPosition);
    if (roomAtmos.hemiColor != null) renderer.hemiLight.color.setHex(roomAtmos.hemiColor);
    if (roomAtmos.hemiGroundColor != null) renderer.hemiLight.groundColor.setHex(roomAtmos.hemiGroundColor);
    if (renderer.sunLight.shadow && "intensity" in renderer.sunLight.shadow) {
      renderer.sunLight.shadow.intensity = 0.45;
    }
    renderer.hemiLight.intensity = roomAtmos.hemiIntensity;
  }
  const venueAudible = venueAudio.update({
    player, interiorType: interiorState?.type, inactive: isTabInactive(),
  });
  const setClubMusicPulse = interiorWorld?.homeRoom?.setClubMusicPulse;
  if (setClubMusicPulse) {
    liveClubMusicPulse = interiorState?.type === "badInfluence" ? venueAudio.sampleBeat() : null;
    setClubMusicPulse(captureClubMusicPulse ?? liveClubMusicPulse);
  }
  if (venueAudible !== music.ducked) {
    music.setDucked(venueAudible);
    if (!venueAudible) music.resume(timeState.worldTime, interiorState?.type, isNavigatingWater());
  }
  music.update(timeState.worldTime, interiorState?.type, now, isNavigatingWater(), {
    wantedStars: policeView.wantedStars,
    vehicleSpeed: player.isInVehicle && player.vehicle ? player.vehicle.speed : 0,
    nearCollectible: Boolean(nearbyCollectingPickup()),
    regionId: activeRegionId,
    swimming: Boolean(player.isSwimming),
  });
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
  const targetY = interiorState || player.animState === "falling" ? player.y : hasTerrainGrade(regionMap)
    ? (player.isInVehicle && player.vehicle ? player.vehicle.group.position.y : player.y)
    : (player.isInVehicle && player.vehicle ? (player.vehicle.altitude || 0) : 0);
  if (outdoorScene.visible) {
    const inVeh = player.isInVehicle && player.vehicle;
    const alt = inVeh ? (player.vehicle.altitude || 0) : Math.max(0, player.y);
    if (alt < 1.8 && !player.isSwimming) {
      setMeadowBender(player.x, player.z, inVeh ? 2.55 : 1.25, 1);
    } else {
      clearMeadowBender();
    }
  }
  const storyCinematic = wakeIntro?.playing || travisCinematics?.playing;
  const worker = handoffScene && !storyCinematic && (run?.objective?.curbside ?
    curbsideMissionVisual.actor?.group : docksideLoader?.worker?.group);
  const focusEnabled = Boolean(worker && !islandMap.open && !interiorState);
  if (focusEnabled) {
    worker.getWorldPosition(handoffFocus);
    if (!handoffFocusActive) {
      // Look back along the NPC's walk toward the parked car, instead of
      // orbiting behind the building and crushing into the doorway.
      handoffOriginalAzimuth=renderer.azimuth;
      handoffOriginalElevation=renderer.elevation;
      const dx=player.x-handoffFocus.x,dz=player.z-handoffFocus.z;
      handoffShotAzimuth=Math.hypot(dx,dz)>.3?Math.atan2(dx,dz):renderer.azimuth;
    }
  }
  handoffFocusActive=focusEnabled;
  handoffFocusBlend += ((focusEnabled?1:0)-handoffFocusBlend)*(1-Math.exp(-5*dt));
  if (handoffFocusBlend<.005 || storyCinematic) handoffFocusBlend=0;
  const blend=handoffFocusBlend;
  const cinematic = storyCinematic || handoffScene;
  updateArcadePlay(dt);
  renderer.updateCamera(player.x+(handoffFocus.x-player.x)*blend,player.z+(handoffFocus.z-player.z)*blend,
    dt,player.heading,!player.isInVehicle,vehicleSpeed,targetY+(handoffFocus.y-targetY)*blend,storyCinematic,{
      isBicycle:player.vehicle?.category === "bicycle",
      moveHeading:walk.heading,
      isAiming:Boolean(pointerAim.fireHeld),
      moveSpeed:player.speed||0,
      actorFocus:blend,actorAzimuth:handoffShotAzimuth,
      actorBaseAzimuth:handoffOriginalAzimuth,actorBaseElevation:handoffOriginalElevation,
      interiorFollowDistance:localInteriorFollowDistance(interiorState?.cameraRooms,player),
    });
  applyArcadeCamera();
  sceneDirector?.update(now);
  // Occlusion uses the camera that will actually render this frame.
  interiorWorld?.tick(dt,player,renderer.azimuth,npcUi.conversation?.card?.id,renderer.camera?.position);

  wakeIntro?.update(now, Boolean(initialWelcomeDone && document.getElementById("loadingScreen")?.hidden &&
    missionState?.run?.missionId === WAKE_UP_BROKE && missionState.run.objective?.kind === "intro"));
  if (wakeIntro?.finished && missionState?.run?.missionId === WAKE_UP_BROKE
      && !missionState.wakeUpBroke?.completed && now - lastIntroAck >= 1200
      && net.sendMissionAction("finish_intro", WAKE_UP_BROKE)) lastIntroAck = now;
  travisCinematics?.update(now, missionState);
  if (drawDistance.advanceHaze(dt)) applyDrawDistance(drawDistance.preset);
  // Visits change before the fade commits. Only the scene knows which
  // camera is being presented. Keep clocks and simulation inputs live.
  if (outdoorScene.visible) {
    renderer.setCoastalHaze(drawDistance.hazeDistance);
    island.setTerrainRenderOverview(renderer.mode === "overview");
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
    island.water.update(dt, renderer.camera, renderer.target);
  } else {
    // Water motion uses the previous frame's vehicle visibility and wave time.
    drawDistance.updateVehicles(renderer.target.x, renderer.target.z, worldVehicles.list, activeVehicle);
    island.water.advanceTime(dt);
    if (roomAtmos?.worldSky) skyWeather.update(dt, renderer.camera, { isOverview: renderer.mode === "overview" });
    else skyWeather.advanceTime(dt);
    nightLights.advanceTime(dt, timeState.worldTime);
  }
  ambientPlane.update(dt, { isOverview: renderer.mode === "overview" });
  if (!interiorState && mapWaypoint && hasReachedNavigationDestination(player, mapWaypoint)) setMapWaypoint(null);
  // Visible but unfocused window: keep sim/network at full rate, draw at
  // ~10 FPS so a backgrounded game doesn't burn GPU. Hidden tabs already
  // get no rAF at all from the browser.
  const skipDraw = windowBlurred && now - lastDrawAt < 100;
  if (!skipDraw) {
    if (lastDrawAt && now - lastDrawAt > (graphicsQuality.target === 30 ? 1600 / 30 : 1000 / 30)) longFrameCount++;
    lastDrawAt = now;
    const navDestination = mapWaypoint ?? getEffectiveMissionObjective() ?? companionUi.destination;
    const showRoute = !interiorState && !crossingDoor && !islandMap.open && settingsOverlay.hidden && navDestination &&
      !cinematic && !missionReactionOpen() && !document.body.classList.contains("game-ui-hidden");
    const navRoute = showRoute
      ? missionNav.route(player, navDestination, { connectDestination: true })
      : null;
    if (waypointMarker.group.visible) waypointMarker.tick(dt, player);
    ownedBayMarkers?.update(player, dt, !interiorState && renderer.mode !== "overview");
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
    // On foot, the dashed trail provides all route guidance.
    walkingTrail.update(!player.isInVehicle && !player.isSwimming && renderer.mode !== "overview" ? navRoute : null,
      player.x, player.z);
    if (outdoorScene.visible) animateFerrisWheels(now, nightLights.lampFactor);
    garageDoors.update(dt, worldVehicles.list, activeVehicle, player);
    // Cinema is local presentation, not a change to the shared room simulation.
    // Mask only ambient actors for the rendered frame, including contact shadows,
    // after the scene and draw-distance updates have established normal visibility.
    const missionCinema = wakeIntro?.playing || travisCinematics?.playing ||
      missionState?.travisScene || handoffScene || npcUi.storyOpen ||
      missionReactionOpen() || missionChoiceUI?.isOpen;
    const hiddenBackground = [];
    if (missionCinema && !interiorState && !islandMap.open) {
      const hide = group => {
        if (!group?.visible) return;
        group.visible = false;
        hiddenBackground.push(group);
      };
      for (const npc of npcManager.npcs) {
        // Party actors and the named/staged mission cast stay in the shot.
        if (!npc.companionBusy && !npc.npcId) hide(npcRenderer.entries.get(npc.id)?.built.group);
      }
      for (const [id, entry] of npcRenderer.entries) {
        if (id.startsWith("waterfront_")) hide(entry.built.group);
      }
      for (const vehicle of worldVehicles.list) {
        if (vehicle.netState === VEHICLE_STATE.TRAFFIC && vehicle !== activeVehicle &&
            vehicle.netId !== missionState?.storyVehicleId &&
            vehicle.netId !== missionState?.travisScene?.vehicleId &&
            vehicle.netId !== run?.ride?.vehicleId && vehicle.netId !== run?.curbside?.vehicleId) {
          hide(vehicle.group);
        }
      }
    }
    try {
      if (measureMovement) {
        const { info } = renderer.renderer;
        const autoReset = info.autoReset;
        info.autoReset = false;
        info.reset();
        try {
          renderGameScene();
        } finally {
          // Report all passes, not just the last native-resolution sign pass.
          info.autoReset = autoReset;
        }
      } else {
        renderGameScene();
      }
    } finally {
      for (const group of hiddenBackground) group.visible = true;
    }
    // The markers must project the very same overview pose just drawn.
    // Do not run a second rAF while this world frame is throttled or hidden.
    if (islandMap.open) islandMap.draw(now);
    fpsFrameCount++;
  }
  if (!skipDraw && spawnSettledAt && !renderedAfterSpawn && !interiorTransition.pending) {
    renderedAfterSpawn = true;
    performance.mark("tv:first-drawn-frame-after-spawn");
    tryResolveGameReady();
  }
  if (!skipDraw) {
    if (localNameTag) {
      localNameTag.position.y = player.isInVehicle || interiorState ? 1.75 : 1.49;
      let companionRiding = false;
      if (player.isInVehicle) {
        const vid = player.vehicle?.netId;
        companionRiding = namedNpcBodies.some(b =>
          b.inVehicle && (b.storyPassenger || b.companionId) &&
          npcRenderer.entries.get(b.id)?.seated
        ) || (vid != null && npcManager.npcs.some(n =>
          n.inVehicle && n.vehicleId === vid && !n.dead && n.companionBusy &&
          npcRenderer.entries.get(n.id)?.seated
        ));
      }
      localNameTag.userData.side = companionRiding ? -1 : 0;
    }
    updateNameTags(renderer.camera, player);
    if (characterMenu.open && companionUi.partyMenuOpen) characterMenu.close(false);
    characterMenu.update(now);
    // Occasional, throttled weapon-brandishing reaction when walking near an NPC
    // with a bat, knife, or gun (minor detail; never floods).
    if (!interiorState && !player.isInVehicle && !player.isSwimming && !isFistsWeapon(loadout.selected) &&
      !missionBlocksSocialMessages() && now >= nextWeaponReactionProbe) {
      nextWeaponReactionProbe = now + 650;
      const near = nearestAmbientNpc(4.6);
      if (near && near.routineId !== "police_patrol" && !near.armed) {
        const react = weaponReactionThrottle.tryTrigger(near.id, loadout.selected, now);
        if (react) {
          const rawId = String(near.id).replace(/^town_/, "");
          worldSpeech.npc({ npcId: rawId, kind: "weapon_react", presetId: near.presetId, text: t(react.line) },
            12, { overheadOnly: true });
        }
      }
    }
    const luanaMission = run?.missionId === TRAVIS_CAR_MISSION && run.status === "active" && !interiorState;
    const luanaHandoff = luanaMission && missionState.travisScene?.phase === "travis_enter";
    const speechEnabled = !sceneDirector?.active && (!interiorState || Boolean(interiorState.cast)) && !pendingInteriorDoor && !pendingInteriorExit &&
        settingsOverlay.hidden && !islandMap.open && renderer.mode!=="overview" && (!cinematic || luanaHandoff) &&
        !paintGarage?.active && !shopMenu.open && !homeMenuOpen() && !standMenu.open && !docksidePhone.isOpen &&
        (!isTouchDevice || (touchOwner !== "overlay" && touchOwner !== "choice" && (touchOwner !== "cinematic" || luanaHandoff)));
    if (luanaMission && speechEnabled && !npcUi.dialogueOpen && !npcUi.storyOpen)
      luanaCarBanter.update(now, run, player, luanaCompanion, GAME_LANGUAGE);
    worldSpeech.update(renderer.camera,player,{
      enabled:speechEnabled,
      allowNpc:!interiorState && !missionBlocksSocialMessages() && !companionUi.hasParty,
      allowCompanion:luanaMission || (!missionBlocksSocialMessages() && companionUi.hasParty),
      blockPrimary:npcUi.dialogueOpen || npcUi.storyOpen,
      blockAmbient:!routeChevron.el.hidden,
      primaryAmbient: !isTouchDevice,
      touchObstacles: isTouchDevice ? () => touchSpeechObstacles(document) : null,
    });
  }

  if (!isTouchDevice) vehicleHud.updateSpeed(player.isInVehicle ? player.vehicle?.speed : player.speed);
  vehicleHud.updateVehicle(player.isInVehicle ? player.vehicle : null, hudSettings.vehicle, now, GAME_LANGUAGE);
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

setLoadProgress(88, soloLayout ? "Starting solo..." : "Connecting to the server...");
let soloRoom = null;
if (soloLayout) {
  const { connectSolo } = await import("./solo.js");
  soloRoom = await connectSolo(net, regionMap, activeRegionId, soloLayout, { ephemeral: inSceneDirector });
  // The building viewer can start an isolated playtest even on a map that
  // lacks this business. Leaving the room returns to the normal solo spawn.
  const preview = urlParams.get("interior");
  const type = preview === "sevenEleven" ? "grocery" : preview;
  if (!inSceneDirector && Object.hasOwn(INTERIOR_TYPES,type)) {
    const doorId = "playtest:" + preview;
    soloRoom.doorsById.set(doorId,{doorId,type,x:player.x,z:player.z,exitHeading:player.heading});
    net.sendInteriorEnter(doorId);
    soloRoom.doorsById.delete(doorId);
  }
} else {
  net.connect();
}
if (inMissionStudio && window.frameElement?.id === "missionStudioGame") {
  const { connectMissionStudioView } = await import("./mission-studio-view.js");
  let fast = true, catchLoad=null, catchState=null, savedBoatCamera=null;
  window.addEventListener("message",event=>{
    if(event.origin!==location.origin||event.source!==window.parent||event.data?.type!=="mission-studio:catch")return;
    const previous=catchState;
    catchState=event.data.view;
    if(catchState?.pose && previous?.id!==catchState.id){
      savedBoatCamera??={...renderer.cameraSettings};
      renderer.setCameraSettings({drivingTilt:31,drivingViewHeight:15});
      renderer.azimuth=catchState.pose.heading+Math.PI;
      renderer.elevation=31*Math.PI/180;
      renderer.cameraCollision?.reset();
      docksidePhone?.resetPlaytest();
    }else if(!catchState&&savedBoatCamera){
      renderer.setCameraSettings(savedBoatCamera);
      savedBoatCamera=null;
    }
    if(catchStudioVisual){catchStudioVisual.receive(catchState);return;}
    if(catchState&&!catchLoad)catchLoad=import("./catch-studio-view.js").then(({createCatchStudioView})=>{
      catchStudioVisual=createCatchStudioView({scene:world.group,vehicleById:id=>worldVehicles.get(id),camera:()=>renderer.camera});
      catchStudioVisual.receive(catchState);
    }).catch(error=>{console.error("Catch of the Day presentation",error);catchLoad=null;});
  });
  connectMissionStudioView(({ time, sky, fast: nextFast }) => {
    dayNight.setManualOverride(time === null ? null : time / 24);
    dayNight.previewSky = sky;
    if (fast === nextFast) return;
    fast = nextFast;
    renderControls.setMissionStudioFast(fast);
  });
}
armSpawnWatchdog();
requestAnimationFrame(tick);

if (inSceneDirector && soloRoom && net.soloRoom === soloRoom) {
  const [{ createSceneDirector }, { interiorFloorHeight }] = await Promise.all([
    import("./scene-director.js"), import("../shared/interior-floor-profile.js"),
  ]);
  // Direct only the disposable loopback room. Real venue transition/lighting
  // logic is reused without exposing any new server or online authority.
  const settled = () => !interiorTransition.pending && !pendingInteriorDoor && !pendingInteriorExit;
  const venueMatches = venue => settled() && (venue.doorId
    ? interiorState?.doorId === venue.doorId && Boolean(interiorState.cast)
    : !interiorState);
  async function waitForDirector(check, signal, label) {
    const end = performance.now()+20000;
    while (!check()) {
      signal.throwIfAborted();
      if (performance.now() >= end) throw Error("Director: timed out waiting for " + label);
      await new Promise(resolve=>setTimeout(resolve,40));
    }
    signal.throwIfAborted();
  }
  const streetFloor = (x,z) => Math.max(surfaceHeight(x,z,regionMap) ?? 0,padHeight(regionMap,x,z) ?? 0);
  const place = (actor,x,z,heading=0,y=streetFloor(x,z)) => {
    player.setPosition(x,z,heading,y);
    Object.assign(actor,{x,z,heading,elevY:y,vx:0,vz:0,speed:0});
    soloRoom.grid.upsert(actor.id,x,z);
  };
  sceneDirector = createSceneDirector({renderer,player,dayNight,regionId:activeRegionId,
    ready: signal=>waitForDirector(()=>spawnSettledAt && renderedAfterSpawn,signal,"game load"),
    venueMatches,
    venues:()=>interiorDoors.map(({doorId,label,type,x,z})=>({doorId,label,type,x,z})),
    async openVenue(venue,signal) {
      const door=venue.doorId && interiorDoors.find(d=>d.doorId===venue.doorId);
      if (venue.doorId && !door) throw Error("Director: authored door not found: " + venue.doorId);
      await waitForDirector(settled,signal,"prior door transition");
      const actor=soloRoom.players.get(net.playerId);
      if (!actor || actor.vehicleId!=null || player.isInVehicle)
        throw Error("Director: start the take on foot");
      clearGameplayInput();
      if (venue.doorId && venueMatches(venue)) return;
      if (actor.interior) {
        const {exit}=interiorRoom(actor.interior.type);
        net.flushInteriorInput();
        Object.assign(actor.interior.position,{x:exit.x,z:exit.z});
        pendingInteriorExit=true;
        if (!net.sendInteriorExit()) {
          pendingInteriorExit=false;
          throw Error("Director: failed to leave current venue");
        }
        await waitForDirector(()=>!interiorState && settled(),signal,"venue exit");
      }
      if (door) {
        place(actor,door.x,door.z,door.heading,door.elevY ?? streetFloor(door.x,door.z));
        if (!requestInteriorEntry(door)) throw Error("Director: failed to enter " + door.label);
        await waitForDirector(()=>venueMatches(venue),signal,door.label);
      } else place(actor,...venue.street);
    },
    floorAt:(x,z)=>interiorState ? interiorFloorHeight(interiorState.floorProfile,x,z) : streetFloor(x,z),
    crowd:()=>interiorState
      ? (interiorWorld?.people?.actors ?? []).map(entry=>entry.built.group)
      : [...npcRenderer.entries.values()].map(entry=>entry.built?.group).filter(Boolean),
    lightActor:npc=>{ if(interiorState?.type==="badInfluence") interiorWorld?.homeRoom?.bindActorLighting?.(npc); },
    clearInput:clearGameplayInput,
    clearDialogue:()=>{ npcUi.hideDialogue(); worldSpeech.clear(); },
  });
  window.__TV_DIRECTOR__=sceneDirector.api;
}

// Localhost-only QA hook: lets headless checks teleport/talk/screenshot
// without synthetic walking. Never exposed on the production host.
if (["localhost", "127.0.0.1"].includes(location.hostname) || location.hostname.endsWith(".local") || location.hostname.endsWith(".test")) {
  window.__turboDebug = {
    player, net, npcUi, missionHud, namedNpcBodies, talkToNearestNpc, openContacts,
    ...(inDocksidePlaytest ? { docksideCarMarker, docksideLoader, missionMarker, missionInteractionVisual, curbsideMissionVisual } : {}),
    get handoffLocked(){return handoffLocked;},
    get handoffFocusBlend(){return handoffFocusBlend;},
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
    ...(inSceneDirector ? {
      getClubMusicPulse() { return interiorState?.type === "badInfluence" ? liveClubMusicPulse : null; },
      setClubMusicPulseForCapture(pulse) {
        if (pulse == null) { captureClubMusicPulse = null; return; }
        if (![pulse.bass,pulse.accent].every(v=>Number.isFinite(v)&&v>=0&&v<=1) ||
            pulse.bands?.length!==VENUE_EQ_BAND_COUNT ||
            !Array.from(pulse.bands).every(v=>Number.isFinite(v)&&v>=0&&v<=1))
          throw new Error("Invalid club music pulse");
        captureClubMusicPulse = {bass:pulse.bass,accent:pulse.accent,bands:Array.from(pulse.bands)};
      },
    } : {}),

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
