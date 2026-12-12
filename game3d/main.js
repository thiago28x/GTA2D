import * as THREE from "three";
import { buildIslandTerrain } from "./island.js";
import {
  getBridgeExtent,
  getCrossStreetsX,
  getIslandHalfLen,
  getMainRoadZ,
  getNorthRoadBaseZ,
  getNorthRoadZ,
  getSouthRoadZ,
} from "../shared/island-math.js";
import { DEFAULT_REGION_ID, getRegion } from "../shared/regions.js";
import { fetchRegionMap } from "../shared/island-map-schema.js";
import { batchStaticCity } from "./static-batches.js";
import { populateIslandWorld } from "./world.js";
import { WorldVehiclesManager } from "./world-vehicles.js";
import { NET_DEFAULTS, PLAYER_MODE, VEHICLE_STATE } from "../shared/protocol.js";
import { CAR_SPECS } from "../cars3d/builders.js";
import { UserPlayer } from "./player.js";
import { PixelGameRenderer } from "./renderer.js";
import { DrawDistanceManager } from "./culling.js";
import { NetClient, NET_STATE } from "./net.js";
import { MissionHUD } from "./mission-ui.js";
import { MissionMarker } from "./mission-world.js";
import { MissionNav } from "./mission-nav.js";
import { createChat } from "./chat.js";
import { RemotePlayersManager } from "./remote-players.js";
import { createNameTag, updateNameTags } from "./nametag.js";
import { redirectToLanding } from "./auth.js";
import { DayNightController } from "./day-night.js";
import { SkyWeatherSystem } from "./sky.js";
// Road traffic & parked cars are server-authoritative via WorldVehiclesManager
import { NpcManager } from "../shared/npc-manager.js";
import { NpcRenderer } from "./npc-renderer.js";
import {
  WEAPONS,
  WEAPONS_BY_ID,
  createLoadout,
  selectWeapon,
  getAmmo,
  getWeaponBloom,
  fireWeapon,
  reloadWeapon,
  isDriveByWeapon,
  isMeleeWeapon,
  resolveExplosion,
} from "../shared/weapons.js";
import { WeaponWheelUI } from "./weapon-wheel.js";
import { ShootingFxManager } from "./shooting-fx.js";
import { SkidmarkManager } from "./skidmarks.js";
import { DamageVfxManager } from "./vfx-damage.js";
import { NightLighting } from "./night-lights.js";
import { resolveVehiclePairCollision } from "../shared/vehicle-physics.js";
import {
  applyDirectDamage,
  applyImpactDamage,
  createDamageState,
  stepDamageAndExplosions,
} from "../shared/vehicle-damage.js";
import { setLoadProgress, nextFrame } from "./loading.js";

const canvas = document.getElementById("gameCanvas");
const minimapCanvas = document.getElementById("minimap");
const mmCtx = minimapCanvas.getContext("2d");

const gameConfig = window.__GAME_CONFIG__ || { version: "0.1.0", devMode: false };
const isLocalhost = location.hostname === "localhost" || location.hostname === "127.0.0.1";
const isDev = Boolean(gameConfig.devMode && isLocalhost);

const devMenuContainer = document.getElementById("devMenuContainer");
const btnDevMenu = document.getElementById("btnDevMenu");
const devMenu = document.getElementById("devMenu");
const btnThirdPerson = document.getElementById("btnThirdPerson");
const btnFollow = document.getElementById("btnFollow");
const btnOverview = document.getElementById("btnOverview");
const gameVersionOut = document.getElementById("gameVersionOut");
const devVersionBadge = document.getElementById("devVersionBadge");

if (gameVersionOut) gameVersionOut.textContent = `v${gameConfig.version}`;
if (devVersionBadge) devVersionBadge.textContent = `v${gameConfig.version}`;
if (devMenuContainer) devMenuContainer.hidden = !isDev;
const selPixel = document.getElementById("selPixel");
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
const orientationBlocker = document.getElementById("orientationBlocker");
const orientationStatus = document.getElementById("orientationStatus");
const mobileStick = document.getElementById("mobileStick");
const mobileStickKnob = document.getElementById("mobileStickKnob");
const mobileFireButton = document.getElementById("mobileFire");
const mobileActionButton = document.getElementById("mobileAction");
const mobileReloadButton = document.getElementById("mobileReload");
const mobileRunButton = document.getElementById("mobileRun");
const mobileBrakeButton = document.getElementById("mobileBrake");
const mobileHornButton = document.getElementById("mobileHorn");
const mobileGyroButton = document.getElementById("mobileGyro");
const mobileGyroCalibrateButton = document.getElementById("mobileGyroCalibrate");
const isTouchDevice = navigator.maxTouchPoints > 0 && window.matchMedia("(pointer: coarse)").matches;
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
const vehicleHudEl = document.getElementById("vehicleHud");
const vehicleHudNameEl = document.getElementById("vehicleHudName");
const vehicleHudStageEl = document.getElementById("vehicleHudStage");
const vehicleHpFillEl = document.getElementById("vehicleHpFill");
const cameraSettingsInputs = {
  followSpeed: document.getElementById("cameraSpeed"),
  drivingViewHeight: document.getElementById("drivingCameraPosition"),
  drivingTilt: document.getElementById("drivingCameraTilt"),
  walkingViewHeight: document.getElementById("walkingCameraPosition"),
};
const cameraSettingsOutputs = {
  followSpeed: document.getElementById("cameraSpeedValue"),
  drivingViewHeight: document.getElementById("drivingCameraPositionValue"),
  drivingTilt: document.getElementById("drivingCameraTiltValue"),
  walkingViewHeight: document.getElementById("walkingCameraPositionValue"),
};
const drawDistanceInput = document.getElementById("drawDistance");
const drawDistanceOutput = document.getElementById("drawDistanceValue");

if (isTouchDevice) {
  document.body.classList.add("touch-device");
  mobileControls.hidden = false;
}

function updateMobileOrientation() {
  if (!isTouchDevice) return;
  const portrait = window.innerWidth <= window.innerHeight;
  document.body.classList.toggle("mobile-portrait-blocked", portrait);
  orientationBlocker.hidden = !portrait;
  if (!portrait && orientationStatus) orientationStatus.textContent = "";
}

async function requestLandscapeMode() {
  if (!isTouchDevice) return;
  if (orientationStatus) orientationStatus.textContent = "Trying to lock landscape orientation...";
  let fullscreenUnavailable = false;
  if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
    try {
      await document.documentElement.requestFullscreen();
    } catch (error) {
      fullscreenUnavailable = true;
      console.info("Fullscreen is unavailable; trying orientation lock directly.", error);
    }
  }
  if (screen.orientation?.lock) {
    try {
      await screen.orientation.lock("landscape");
      if (orientationStatus) orientationStatus.textContent = "Landscape mode enabled.";
      return;
    } catch (error) {
      console.info("Landscape orientation lock is unavailable.", error);
    }
  }
  if (orientationStatus) {
    orientationStatus.textContent = fullscreenUnavailable
      ? "This browser cannot lock the screen. Rotate your phone manually to continue."
      : "Rotate your phone manually to continue.";
  }
}

document.getElementById("requestLandscape").addEventListener("click", requestLandscapeMode);
window.addEventListener("resize", updateMobileOrientation);
window.addEventListener("orientationchange", updateMobileOrientation);
screen.orientation?.addEventListener?.("change", updateMobileOrientation);
updateMobileOrientation();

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
const renderer = new PixelGameRenderer(canvas);
const DEFAULT_CAMERA_SETTINGS = { followSpeed: 2.2, drivingViewHeight: 10.5, walkingViewHeight: 6.2, drivingTilt: 18 };
let cameraSettings = DEFAULT_CAMERA_SETTINGS;
try {
  cameraSettings = { ...DEFAULT_CAMERA_SETTINGS, ...JSON.parse(localStorage.getItem("viceKeyCameraSettingsV2") || "{}") };
} catch {
  cameraSettings = { ...DEFAULT_CAMERA_SETTINGS };
}
renderer.setCameraSettings(cameraSettings);
for (const [key, control] of Object.entries(cameraSettingsInputs)) {
  control.value = cameraSettings[key];
  cameraSettingsOutputs[key].value = key === "followSpeed"
    ? `${Number(cameraSettings[key]).toFixed(1)}x`
    : key === "drivingTilt"
      ? `${Number(cameraSettings[key]).toFixed(0)}°`
      : `${Number(cameraSettings[key]).toFixed(1)} m`;
  control.addEventListener("input", () => {
    cameraSettings[key] = Number(control.value);
    cameraSettingsOutputs[key].value = key === "followSpeed"
      ? `${cameraSettings[key].toFixed(1)}x`
      : key === "drivingTilt"
        ? `${cameraSettings[key].toFixed(0)}°`
        : `${cameraSettings[key].toFixed(1)} m`;
    renderer.setCameraSettings(cameraSettings);
    localStorage.setItem("viceKeyCameraSettingsV2", JSON.stringify(cameraSettings));
  });
}

let savedDrawDistance = 2;
try {
  const parsed = Number(localStorage.getItem("viceKeyDrawDistanceV1"));
  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 4) savedDrawDistance = Math.round(parsed);
} catch { /* keep default */ }
const drawDistance = new DrawDistanceManager(savedDrawDistance);
function applyDrawDistanceLevel(level) {
  const preset = drawDistance.setLevel(level);
  renderer.setDrawDistanceFog(preset.fogStart, preset.fogEnd);
  if (drawDistanceInput) drawDistanceInput.value = String(preset.id);
  if (drawDistanceOutput) drawDistanceOutput.value = `${preset.label} (${preset.buildingDist} m)`;
}
applyDrawDistanceLevel(savedDrawDistance);
if (drawDistanceInput) {
  drawDistanceInput.addEventListener("input", () => {
    const level = Number(drawDistanceInput.value);
    applyDrawDistanceLevel(level);
    try { localStorage.setItem("viceKeyDrawDistanceV1", String(level)); } catch {}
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
const activeRegion = getRegion(requestedRegionId) || getRegion(DEFAULT_REGION_ID);
const activeRegionId = activeRegion.id;

setLoadProgress(38, `Loading ${activeRegion.name}...`);
const regionMap = await fetchRegionMap(activeRegionId);
if (mapNameOut) mapNameOut.textContent = regionMap.name || activeRegion.name;

setLoadProgress(42, `Building ${activeRegion.name}...`);
await nextFrame();
const island = buildIslandTerrain(regionMap);
renderer.scene.add(island.group);
drawDistance.addMany(island.cullables);
dayNight.setWaterSystem(island.water);

// Populate Island with Procedural 3D Buildings & Trees (plus authored map edits)
// Parked cars + road traffic come from the authoritative server VehicleRegistry.
setLoadProgress(56, "Populating the city...");
await nextFrame();
const world = populateIslandWorld(island.poleColliders, {
  spawnLocalParkedCars: false,
  map: regionMap,
});
batchStaticCity(island, world);
renderer.scene.add(world.group);
drawDistance.addMany(world.cullables);

const worldVehicles = new WorldVehiclesManager(renderer.scene, regionMap);
let lastUsedVehicle = null;

setLoadProgress(70, "Spawning your character...");
await nextFrame();
const authUser = window.__AUTH__?.user || null;
let profileMoney = authUser?.money ?? 0;
const player = new UserPlayer({ npcConfig: authUser?.playerMesh || null, map: regionMap });
if (authUser?.username) {
  player.group.add(createNameTag(authUser.username, { level: authUser.level, y: 1.75 }));
}
renderer.scene.add(player.group);
player.setPosition(-6, getMainRoadZ(-6, regionMap) + 2.2, Math.PI * 0.5);
renderer.target.set(player.x, 0.6, player.z);
renderer.desiredTarget.set(player.x, 0.6, player.z);

const remotePlayers = new RemotePlayersManager(renderer.scene, regionMap);

function updateProfilePanel() {
  const username = authUser?.username || "Driver";
  document.getElementById("profileUsername").textContent = username;
  document.getElementById("profileRole").textContent = authUser?.role || "Player account";
  document.getElementById("profileLevel").textContent = String(authUser?.level ?? 1);
  document.getElementById("profileMoney").textContent =
    `$${new Intl.NumberFormat("en-US").format(Number(profileMoney) || 0)}`;
  document.getElementById("profileCharacter").textContent =
    authUser?.playerMesh ? authUser.playerMesh.split("_").join(" ") : "Default";
}
updateProfilePanel();

function updatePeoplePanel() {
  if (settingsOverlay.hidden || peoplePanel.hidden) return;
  peopleList.replaceChildren();
  const players = [...remotePlayers.players.values()];
  if (!players.length) {
    const empty = document.createElement("div");
    empty.className = "people-empty";
    empty.textContent = "No other players online.";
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
    level.textContent = `Level ${player.level ?? 1}`;
    identity.append(username, level);

    const status = document.createElement("span");
    status.textContent = player.mode === PLAYER_MODE.IN_VEHICLE ? "In vehicle" : "In city";
    card.append(identity, status);
    peopleList.append(card);
  }
}

// Skidmarks & Vehicle Damage / Explosion VFX
const skidmarks = new SkidmarkManager(renderer.scene);
const damageVfx = new DamageVfxManager(renderer.scene);
let explosionShakeTimer = 0;
let explosionShakeMag = 0;

// Drivers are assigned once the first vehicle snapshots arrive.
setLoadProgress(80, "Waking the locals...");
await nextFrame();
const npcManager = new NpcManager({
  pois: world.pois,
  colliders: world.colliders,
  drivableVehicles: worldVehicles.list,
  map: regionMap,
});
npcManager.spawnDefaultPopulation({ strollers: 18, police: 3, drivers: 0 });
const npcRenderer = new NpcRenderer(renderer.scene);
npcRenderer.sync(npcManager.npcs);

// Warm sodium street lamps + car headlights / brake lights at night.
const nightLights = new NightLighting(renderer.scene, regionMap);
world.colliders.push(...nightLights.colliders);

let initialWelcomeDone = false;
let pendingVehicleActionUntil = 0;
let expectedVehicleMode = null;
let missionState = null;
const missionMarker = new MissionMarker(renderer.scene);
const missionNav = new MissionNav();
const missionHud = new MissionHUD({
  list: document.getElementById("missionList"),
  banner: document.getElementById("missionHud"),
  onAction(action, missionId) {
    if (net.sendMissionAction(action, missionId) && action === "start") setSettingsOpen(false);
  },
});

function applyMissionState(state, notify = false) {
  const currentId = state?.run?.missionId;
  const paid = notify && currentId && state.run.status === "succeeded"
    && missionState?.run?.status === "reward_pending";
  missionState = state;
  missionHud.update(state, { paid });
  missionMarker.update(state?.run);
  if (Number.isFinite(state?.money) && state.money !== profileMoney) {
    profileMoney = state.money;
    updateProfilePanel();
  }
}

const net = new NetClient({
  token: window.__AUTH__?.token || "",
  onAuthClosed(code) {
    redirectToLanding(
      code === 4002 ? "You logged in from another place." : "Session ended or account banned. Please log in again.",
      code === 4001
    );
  },
  onLobbyRedirect(_code, message) {
    try {
      if (message) sessionStorage.setItem("vk_lobby_msg", message);
    } catch {}
    location.replace("lobby.html");
  },
  onStatusChange({ status, detail, rttMs, playerCount }) {
    // No server means there is no saved checkpoint to restore: the default
    // spawn is already the final one, so loading can complete.
    if (status === "offline") {
      markSpawnSettled("offline");
      if (missionState) applyMissionState(null);
    }
    if (!netStatus) return;
    netStatus.className = `net-badge ${status}`;
    if (status === "online") {
      const rtt = rttMs !== null ? ` • ${rttMs}ms` : "";
      netStatus.textContent = `Online (${playerCount})${rtt}`;
    } else if (status === "connecting") {
      netStatus.textContent = "Connecting...";
    } else {
      remotePlayers.clear();
      updatePeoplePanel();
      netStatus.textContent = detail ? `Offline (${detail})` : "Offline (Solo)";
    }
  },
  onPlayerMeta(msg) {
    remotePlayers.applyMetaList(msg.players);
    updatePeoplePanel();
  },
  onVehicleMeta(msg) {
    worldVehicles.applyMetaList(msg.vehicles);
    updateStatsHud();
  },
  onChat(msg) {
    chat.addMessage(msg);
  },
  onMissionState(msg) {
    applyMissionState(msg, true);
  },
  onWelcome(msg) {
    if (Number.isFinite(msg.money)) {
      profileMoney = msg.money;
      updateProfilePanel();
    }
    applyMissionState(msg.missions ?? null);
    const firstWelcome = !initialWelcomeDone;
    if (msg.worldClock) {
      dayNight.syncServerClock(msg.worldClock);
    }
    if (msg.vehicles) {
      worldVehicles.clear();
      lastUsedVehicle = null;
      worldVehicles.applyMetaList(msg.vehicles);
    }
    if (msg.playerMesh && msg.playerMesh !== player.npcConfig?.id) {
      player._setAppearance(msg.playerMesh);
    }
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
  onSnapshot(msg, pendingInputs) {
    worldVehicles.updateInterest(msg.vehicles, msg.removedVehicles);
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
    });
    npcManager.syncDrivers(player.vehicle?.id, player.isEnteringVehicle);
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
const chat = createChat({ net });
setLoadProgress(88, "Connecting to the server...");
net.connect();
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
armSpawnWatchdog();

function updateStatsHud() {
  const vehCount = worldVehicles.metadata.size;
  statsOut.textContent = `${world.buildingCount} Bldgs • ${vehCount} Vehicles • ${npcManager.npcs.length} NPCs`;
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
};

function setSettingsOpen(open) {
  settingsOverlay.hidden = !open;
  sfxTone({ type: "triangle", f0: open ? 520 : 760, f1: open ? 780 : 520, dur: 0.07, vol: 0.03 });
  if (open) {
    updatePeoplePanel();
    input.up = input.down = input.left = input.right = input.brake = input.sprint = false;
    settingsTabs.find((tab) => tab.getAttribute("aria-selected") === "true")?.focus();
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
  if (focus) tab.focus();
}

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
  "WASD: Move • LMB / Space: Shoot • R: Reload • Tab / Q / 1-0: Weapons • F / E: Car • C: Chat • RMB Drag: Orbit";
const DRIVEBY_CONTROLS_HINT =
  "WASD / Arrows: Drive • LMB: Drive-By Shoot • R: Reload • Tab / Q / 1-0: Weapons • Space: Brake • F / E: Exit";
const VEHICLE_CONTROLS_HINT =
  "WASD / Arrows: Drive • Space: Brake • H: Horn • F / E: Exit Car • M: Map View • C: Chat • RMB Drag: Orbit";

function updateControlsHud() {
  const canShootInVeh = player.isDriveByVehicle;
  if (controlsHint) {
    controlsHint.textContent = !player.isInVehicle
      ? FOOT_CONTROLS_HINT
      : canShootInVeh
        ? DRIVEBY_CONTROLS_HINT
        : VEHICLE_CONTROLS_HINT;
  }
  if (isTouchDevice) {
    const inVehicle = player.isInVehicle;
    mobileActionButton.textContent = inVehicle ? "EXIT" : "ENTER";
    mobileActionButton.setAttribute("aria-label", inVehicle ? "Exit vehicle" : "Enter nearby vehicle");
    mobileFireButton.hidden = inVehicle && !canShootInVeh;
    mobileReloadButton.hidden = inVehicle && !canShootInVeh;
    mobileRunButton.hidden = inVehicle;
    mobileBrakeButton.hidden = !inVehicle;
    mobileHornButton.hidden = !inVehicle;
  }
}

function getAllEnterableVehicles() {
  return worldVehicles.list.filter(
    (v) =>
      v &&
      !v.damage?.exploded &&
      !v.sinking &&
      v.netState !== VEHICLE_STATE.SINKING &&
      (!v.driverNetId || v.driverNetId === net.netId)
  );
}

function getAllSimulatedVehicles() {
  return worldVehicles.list;
}

function updateVehicleHud(vehicle) {
  if (!vehicleHudEl) return;
  if (!vehicle || !vehicle.damage) {
    vehicleHudEl.hidden = true;
    return;
  }
  vehicleHudEl.hidden = false;
  const d = vehicle.damage;
  const pct = Math.max(0, Math.min(100, Math.round((d.hp / Math.max(1, d.maxHp)) * 100)));
  if (vehicleHudNameEl) {
    vehicleHudNameEl.textContent = getVehicleDisplayName(vehicle);
  }
  if (vehicleHpFillEl) {
    vehicleHpFillEl.style.width = `${pct}%`;
    if (d.stage === "burning" || d.stage === "wrecked") {
      vehicleHpFillEl.style.background = "linear-gradient(90deg, #ff3b2f, #ff7a29)";
    } else if (d.stage === "heavy_smoke") {
      vehicleHpFillEl.style.background = "linear-gradient(90deg, #ff6b2b, #f6a63b)";
    } else if (d.stage === "smoke") {
      vehicleHpFillEl.style.background = "linear-gradient(90deg, #e8b931, #f6d55c)";
    } else {
      vehicleHpFillEl.style.background = "linear-gradient(90deg, #43d17a, #7ee88b)";
    }
  }
  if (vehicleHudStageEl) {
    vehicleHudStageEl.className = "vehicle-hud-stage";
    if (d.stage === "burning") {
      vehicleHudStageEl.classList.add("danger");
      vehicleHudStageEl.textContent = "ON FIRE! PRESS F/E TO BAIL";
    } else if (d.stage === "heavy_smoke") {
      vehicleHudStageEl.classList.add("danger");
      vehicleHudStageEl.textContent = `CRITICAL ${pct}%`;
    } else if (d.stage === "smoke") {
      vehicleHudStageEl.classList.add("warn");
      vehicleHudStageEl.textContent = `DAMAGED ${pct}%`;
    } else {
      vehicleHudStageEl.textContent = `${pct}%`;
    }
  }
}

function getVehicleDisplayName(vehicle) {
  if (!vehicle) return "vehicle";
  if (vehicle.name) return vehicle.name;
  if (vehicle.carId && CAR_SPECS[vehicle.carId]?.name) {
    return CAR_SPECS[vehicle.carId].name;
  }
  return "vehicle";
}

function toggleVehicleInteraction() {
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
    const isWatercraft = nearby.spec?.category === "watercraft";
    const isOpenTwoWheel =
      nearby.carId === "bicycle" ||
      nearby.carId === "bmxBike" ||
      nearby.carId === "scooter" ||
      nearby.carId === "harleyCruiser" ||
      nearby.carId === "dirtBike" ||
      nearby.carId === "sportBike" ||
      nearby.carId === "quadBike";
    const approach = { x: player.x, z: player.z };
    const deferEjection = Math.abs(nearby.speed) > 0 && npcManager.isVehicleControlledByNpc(nearby.id);
    const mountSide = Math.sign((player.x - nearby.x) * Math.cos(nearby.heading)
      - (player.z - nearby.z) * Math.sin(nearby.heading)) || 1;
    if (!deferEjection) npcManager.notifyVehicleStolen(nearby.id, approach);
    lastUsedVehicle = nearby;
    pendingVehicleActionUntil = performance.now() + 900;
    expectedVehicleMode = PLAYER_MODE.IN_VEHICLE;
    net.sendVehicleEnter(nearby.netId);
    player.enterVehicle(nearby, {
      animate: true,
      onComplete: () => {
        if (deferEjection) npcManager.notifyVehicleStolen(nearby.id, approach, mountSide);
        if (!isWatercraft && !isOpenTwoWheel) sfxDoor(true);
        if (wasTraffic) sfxAlarmChirp();
        sfxEngineStart();
        updateControlsHud();
        updateWeaponHud();
      },
    });
  }
  updateControlsHud();
}

updateControlsHud();

// Weapons, loadout, radial wheel & shooting FX
const loadout = createLoadout({ selected: "pistol" });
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
  morning: {
    id: "morning",
    title: "Miami Sunrise Loop",
    src: new URL("../assets/music/morning/Miami Sunrise Loop.mp3", import.meta.url).href,
  },
  day: {
    id: "day",
    title: "Palm & Pastel",
    src: new URL("../assets/music/day/Palm & Pastel.mp3", import.meta.url).href,
  },
  night: {
    id: "night",
    title: "Midnight Coastal Drive",
    src: new URL("../assets/music/night/Midnight Coastal Drive.mp3", import.meta.url).href,
  },
};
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
  if (minutes >= 4 * 60 + 3 && minutes < 12 * 60) return MUSIC_TRACKS.morning;
  if (minutes >= 12 * 60 && minutes < 20 * 60 + 47) return MUSIC_TRACKS.day;
  return MUSIC_TRACKS.night;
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
  const shouldCrossfade = Boolean(outgoing && !outgoing.paused);
  incoming.volume = shouldCrossfade ? 0 : musicVolume;
  activeMusicPlayer = incoming;
  playMusic(incoming);

  if (shouldCrossfade) {
    musicFade = { from: outgoing, to: incoming, startedAt: performance.now() };
  } else if (outgoing) {
    outgoing.pause();
    outgoing.volume = 0;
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
  const track = musicTrackForTime(time);
  if (musicTrackLabel) musicTrackLabel.textContent = track.title;
  const changed = selectedMusicTrack?.id !== track.id;
  selectedMusicTrack = track;
  if (changed && musicUnlocked && musicEnabled) startMusicTrack(track);
  return changed;
}

function setMusicEnabled(enabled) {
  musicEnabled = enabled;
  musicToggle.textContent = `Music: ${musicEnabled ? "On" : "Off"}`;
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
  reverseBeepTimer: 0,
  brakeWasHeld: false,
  horn: null,
  sirenPhase: 0,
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
  oscSaw.connect(engineFilter);
  oscSquare.connect(squareGain);
  squareGain.connect(engineFilter);
  oscSub.connect(subGain);
  subGain.connect(engineFilter);
  oscSaw.start();
  oscSquare.start();
  oscSub.start();

  // Police siren (distance-gated in updateSfx, kept very quiet).
  const sirenOsc = audioCtx.createOscillator();
  sirenOsc.type = "triangle";
  sirenOsc.frequency.value = 760;
  const sirenGain = audioCtx.createGain();
  sirenGain.gain.value = 0;
  sirenOsc.connect(sirenGain);
  sirenGain.connect(sfxMaster);
  sirenOsc.start();

  sfxLoops = {
    engine: { oscSaw, oscSquare, oscSub, filter: engineFilter, gain: engineGain },
    wind: makeLoopNoise("bandpass", 700, 0.5),
    road: makeLoopNoise("lowpass", 190, 0.6),
    screech: makeLoopNoise("bandpass", 950, 9),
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
function sfxEngineStart() {
  for (let i = 0; i < 3; i++) {
    sfxTone({ type: "sawtooth", f0: 68, f1: 112, dur: 0.09, vol: 0.055, delay: i * 0.13, filterFreq: 520 });
  }
  sfxTone({ type: "sawtooth", f0: 82, f1: 235, dur: 0.34, vol: 0.075, delay: 0.4, filterFreq: 900 });
  sfxTone({ type: "sawtooth", f0: 235, f1: 88, dur: 0.42, vol: 0.06, delay: 0.74, filterFreq: 760 });
}
function sfxEngineStop() {
  sfxTone({ type: "sawtooth", f0: 96, f1: 34, dur: 0.45, vol: 0.06, filterFreq: 480 });
  sfxNoise({ dur: 0.08, vol: 0.03, delay: 0.42, freq: 1400, filterType: "bandpass", q: 4 });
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
function sfxFootstep(running) {
  sfxState.stepSide *= -1;
  sfxNoise({
    dur: 0.07, vol: running ? 0.045 : 0.028, freq: 380 + sfxState.stepSide * 45, freqEnd: 150,
  });
}
function sfxUiClick() {
  sfxTone({ type: "triangle", f0: 660, f1: 520, dur: 0.05, vol: 0.032 });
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
function updateSfx(dt) {
  if (!audioCtx || !sfxLoops || isTabInactive()) return;
  const now = audioCtx.currentTime;
  const ramp = (param, value, timeConstant = 0.08) => {
    param.setTargetAtTime(Math.max(0, value), now, timeConstant);
  };
  sfxState.crashCooldown = Math.max(0, sfxState.crashCooldown - dt);
  sfxState.scrapeCooldown = Math.max(0, sfxState.scrapeCooldown - dt);

  const vehicle = player.isInVehicle ? player.vehicle : null;
  if (vehicle) {
    const speed = vehicle.speed || 0;
    const absSpeed = Math.abs(speed);
    const maxSpeed = vehicle.spec?.maxSpeed || 24;
    const speedNorm = Math.min(1, absSpeed / maxSpeed);
    const throttle = input.up ? 1 : input.down ? (speed > 0.5 ? 0.25 : 0.85) : 0;
    const steering = input.left || input.right;

    // Fake gearbox: RPM climbs inside each gear, drops on shift.
    let gear = 1;
    while (gear < 5 && speedNorm > SFX_GEAR_EDGES[gear]) gear++;
    if (gear !== sfxState.gear) {
      if (throttle > 0 && absSpeed > 2) sfxGearShift();
      sfxState.gear = gear;
    }
    const gearLo = SFX_GEAR_EDGES[gear - 1];
    const gearHi = SFX_GEAR_EDGES[gear];
    const gearProgress = Math.min(1, Math.max(0, (speedNorm - gearLo) / (gearHi - gearLo)));
    const targetRpm = speed < -0.5
      ? 0.3 + Math.min(1, absSpeed / 9) * 0.55
      : throttle > 0
        ? 0.34 + gearProgress * 0.66
        : 0.18 + speedNorm * 0.42;
    sfxState.rpm += (targetRpm - sfxState.rpm) * Math.min(1, dt * (throttle > 0 ? 5.5 : 3.2));

    const wobble = Math.sin(now * 47) * 1.6 + Math.sin(now * 31) * 1.1; // idle roughness
    const freq = 47 + sfxState.rpm * 172 + (absSpeed < 0.4 ? wobble : 0);
    const engine = sfxLoops.engine;
    engine.oscSaw.frequency.setTargetAtTime(freq, now, 0.045);
    engine.oscSquare.frequency.setTargetAtTime(freq * 2.01, now, 0.045);
    engine.oscSub.frequency.setTargetAtTime(freq * 0.5, now, 0.045);
    engine.filter.frequency.setTargetAtTime(320 + sfxState.rpm * 980 + throttle * 420, now, 0.07);
    ramp(engine.gain.gain, 0.042 + throttle * 0.052 + speedNorm * 0.034, 0.07);

    ramp(sfxLoops.wind.gain.gain, speedNorm * speedNorm * 0.13, 0.12);
    sfxLoops.wind.filter.frequency.setTargetAtTime(420 + speedNorm * 1350, now, 0.12);
    ramp(sfxLoops.road.gain.gain, speedNorm * 0.05, 0.1);

    // Tire screech: hard steering / handbrake at speed, or fast heading change.
    let headingRate = 0;
    if (dt > 0) {
      let dHeading = vehicle.heading - sfxState.prevHeading;
      dHeading = Math.atan2(Math.sin(dHeading), Math.cos(dHeading));
      headingRate = Math.abs(dHeading / dt);
    }
    let screech = 0;
    if (steering && absSpeed > 8.5) screech = Math.min(0.13, ((absSpeed - 8.5) / 15) * 0.13);
    if (input.brake && absSpeed > 11) screech = Math.max(screech, 0.1);
    if (headingRate > 1.25 && absSpeed > 8) screech = Math.max(screech, 0.11);
    ramp(sfxLoops.screech.gain.gain, screech, screech > 0 ? 0.05 : 0.14);
    sfxLoops.screech.filter.frequency.setTargetAtTime(880 + speedNorm * 260, now, 0.08);

    // Brake squeal on the press, reverse beeper while backing up.
    if (input.brake && !sfxState.brakeWasHeld && absSpeed > 10) sfxBrakeSqueal();
    sfxState.brakeWasHeld = !!input.brake;
    if (speed < -1.2) {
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
    ramp(sfxLoops.wind.gain.gain, 0, 0.15);
    ramp(sfxLoops.road.gain.gain, 0, 0.12);
    ramp(sfxLoops.screech.gain.gain, 0, 0.1);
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
  for (const npc of npcManager.npcs) {
    if (npc.routineId !== "police_patrol" || npc.dead) continue;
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
    let lastTick = 0;
    slider.addEventListener("input", () => {
      sfxVolume = Number(slider.value) / 100;
      output.value = `${slider.value}%`;
      try { localStorage.setItem("turboHeatSfxVolume", String(sfxVolume)); } catch { /* ignore */ }
      if (sfxMaster && audioCtx) {
        sfxMaster.gain.setTargetAtTime(sfxVolume, audioCtx.currentTime, 0.03);
      }
      const t = performance.now();
      if (sfxVolume > 0 && t - lastTick > 140) {
        lastTick = t;
        sfxUiClick();
      }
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
  tabHidden = true;
  syncAudioWithTabState();
});
window.addEventListener("pageshow", () => {
  tabHidden = document.hidden;
  windowBlurred = !document.hasFocus();
  syncAudioWithTabState();
});
musicToggle.addEventListener("click", () => setMusicEnabled(!musicEnabled));
document.addEventListener("click", (e) => {
  if (e.target?.closest?.("button")) sfxUiClick();
});
document.addEventListener("change", (e) => {
  if (e.target?.tagName === "SELECT") sfxUiClick();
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

function updateWeaponHud() {
  const weapon = WEAPONS_BY_ID[loadout.selected];
  const ammo = getAmmo(loadout, loadout.selected);
  if (weaponNameEl && weapon) {
    weaponNameEl.textContent = weapon.name;
  }
  if (weaponAmmoEl && weapon && ammo) {
    if (weapon.infiniteAmmo) {
      weaponAmmoEl.innerHTML = "&infin;";
    } else {
      weaponAmmoEl.innerHTML = `${ammo.mag} <span class="reserve">/ ${ammo.reserve}</span>`;
    }
  }
  for (const [id, btn] of weaponSlotButtons.entries()) {
    btn.classList.toggle("active", id === loadout.selected);
  }
  if (weaponReloadBarEl && weaponReloadFillEl) {
    if (reloadState && reloadState.weaponId === loadout.selected) {
      weaponReloadBarEl.classList.add("active");
      const pct = Math.min(100, (reloadState.elapsed / Math.max(0.01, reloadState.duration)) * 100);
      weaponReloadFillEl.style.width = `${pct.toFixed(1)}%`;
      if (weaponStatusEl) weaponStatusEl.textContent = "RELOADING...";
    } else {
      weaponReloadBarEl.classList.remove("active");
      weaponReloadFillEl.style.width = "0%";
      if (weaponStatusEl) {
        if (player.isInVehicle) {
          if (player.isDriveByVehicle) {
            weaponStatusEl.textContent = isDriveByWeapon(loadout.selected)
              ? "DRIVE-BY READY"
              : "USE PISTOL / MAGNUM / SMG";
          } else {
            weaponStatusEl.textContent = "EXIT CAR TO SHOOT";
          }
        } else if (player.isSwimming) {
          weaponStatusEl.textContent = "SWIMMING";
        } else if (weapon && !weapon.infiniteAmmo && ammo && ammo.mag === 0 && ammo.reserve === 0) {
          weaponStatusEl.textContent = "OUT OF AMMO";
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
  selected: loadout.selected,
  getAmmo: (id) => getAmmo(loadout, id),
  onSelect: (weaponId) => {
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

function buildCombatTargets(excludeVehicleId = null) {
  const targets = [];

  for (let i = 0; i < npcManager.npcs.length; i++) {
    const npc = npcManager.npcs[i];
    if (!npc || npc.inVehicle || npc.dead) continue;
    targets.push({
      id: npc.id,
      type: "npc",
      x: npc.x,
      z: npc.z,
      radius: 0.65,
      ref: npc,
    });
  }

  const allVehicles = getAllEnterableVehicles();
  for (let i = 0; i < allVehicles.length; i++) {
    const v = allVehicles[i];
    if (!v) continue;
    if (excludeVehicleId != null && v.id === excludeVehicleId) continue;
    targets.push({
      id: v.id || `vehicle_${i}`,
      type: "vehicle",
      x: v.x,
      z: v.z,
      halfW: v.halfW ?? 0.9,
      halfD: v.halfD ?? 1.85,
      heading: v.heading || 0,
      ref: v,
    });
  }

  for (let i = 0; i < world.colliders.length; i++) {
    const c = world.colliders[i];
    if (!c) continue;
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

function alertNearbyNpcs(originX, originZ, radius = 18) {
  for (let i = 0; i < npcManager.npcs.length; i++) {
    const npc = npcManager.npcs[i];
    if (!npc || npc.inVehicle || npc.dead) continue;
    const dx = npc.x - originX;
    const dz = npc.z - originZ;
    const dist = Math.hypot(dx, dz);
    if (dist > radius) continue;
    const len = dist || 1;
    npc.reaction = {
      type: "panic",
      timer: 3.4,
      dirX: dx / len,
      dirZ: dz / len,
    };
  }
}

function applyCombatHits(hits, sourceX, sourceZ) {
  let anyHit = false;
  let anyKill = false;
  let hitVehicle = false;

  for (let i = 0; i < hits.length; i++) {
    const hit = hits[i];
    anyHit = true;
    if (hit.targetType === "npc" && hit.ref) {
      const npc = hit.ref;
      if (npc.dead) continue;
      npc.hp = (npc.hp ?? 100) - hit.damage;
      const killed = npc.hp <= 0;
      if (killed) anyKill = true;
      sfxHitNpc(killed);
      const dx = npc.x - sourceX;
      const dz = npc.z - sourceZ;
      const len = Math.hypot(dx, dz) || 1;
      const kb = Math.min(1.6, (hit.knockback || 1.0) * 0.22);
      if (kb > 0.15) {
        npc.x += (dx / len) * kb;
        npc.z += (dz / len) * kb;
      }
      if (killed) {
        npc.hp = 0;
        npc.dead = true;
        npc.reaction = null;
        npc.respawnTimer = 15;
      } else {
        npc.reaction = {
          type: "panic",
          timer: 4.0,
          dirX: dx / len,
          dirZ: dz / len,
        };
      }
    } else if (hit.targetType === "vehicle" && hit.ref) {
      hitVehicle = true;
      const veh = hit.ref;
      applyDirectDamage(veh, hit.damage);
      damageVfx.triggerCollisionSparks(hit.point?.x ?? veh.x, hit.point?.z ?? veh.z, 0.75);
      veh.suspension?.triggerImpact?.(0.55);
    }
  }

  if (hitVehicle) sfxHitVehicle();
  if (anyHit) shootingFx.triggerHitMarker(anyKill);
}

function getPointerAimHeading() {
  if (!pointerAim.hasPointer) return player.heading;
  const aimWorld = renderer.screenToWorld(pointerAim.clientX, pointerAim.clientY, 1.0);
  if (!aimWorld) return player.heading;
  const dx = aimWorld.x - player.x;
  const dz = aimWorld.z - player.z;
  if (dx * dx + dz * dz <= 0.04) return player.heading;
  return Math.atan2(dx, dz);
}

function attemptFire(usePointerAim = true) {
  if (!settingsOverlay.hidden || weaponWheel.isOpen) return false;
  if (renderer.mode === "overview" || player.isSwimming) return false;
  if (reloadState) return false;

  const weaponId = loadout.selected;
  const weapon = WEAPONS_BY_ID[weaponId];
  if (!weapon) return false;

  const inDriveBy = player.isInVehicle;
  if (inDriveBy && !player.canDriveBy(weaponId)) return false;

  let aimHeading = player.heading;
  if (usePointerAim && pointerAim.hasPointer) {
    aimHeading = getPointerAimHeading();
    if (!inDriveBy) {
      player.heading = aimHeading;
      player.syncTransform();
    } else {
      player.setAimState({ worldHeading: aimHeading, active: true });
    }
  } else if (inDriveBy) {
    player.setAimState({ worldHeading: aimHeading, active: true });
  }

  const excludeVehId = inDriveBy ? player.vehicle?.id : null;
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
    buildCombatTargets(excludeVehId),
    performance.now(),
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
    applyCombatHits(result.hits, player.x, player.z);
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
      applyCombatHits(splashHits, impact.x, impact.z);
      alertNearbyNpcs(impact.x, impact.z, 34);
    });
    alertNearbyNpcs(player.x, player.z, 26);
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

    applyCombatHits(result.hits, player.x, player.z);
    alertNearbyNpcs(player.x, player.z, weapon.id === "sniper" ? 28 : 18);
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

window.addEventListener("pointermove", (e) => {
  pointerAim.clientX = e.clientX;
  pointerAim.clientY = e.clientY;
  pointerAim.hasPointer = true;
  shootingFx.setReticlePosition(e.clientX, e.clientY);
});

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  pointerAim.clientX = e.clientX;
  pointerAim.clientY = e.clientY;
  pointerAim.hasPointer = true;
  shootingFx.setReticlePosition(e.clientX, e.clientY);
  pointerAim.fireHeld = true;
  attemptFire(true);
});

window.addEventListener("pointerup", (e) => {
  if (e.button === 0) pointerAim.fireHeld = false;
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
  const maxRadius = Math.max(1, rect.width * 0.34);
  let dx = clientX - (rect.left + rect.width * 0.5);
  let dy = clientY - (rect.top + rect.height * 0.5);
  const distance = Math.hypot(dx, dy);
  if (distance > maxRadius) {
    dx *= maxRadius / distance;
    dy *= maxRadius / distance;
  }
  mobileStickKnob.style.transform =
    `translate(-50%, -50%) translate(${dx}px, ${dy}px)`;
  const x = dx / maxRadius;
  const y = dy / maxRadius;
  input.left = x < -0.22;
  input.right = x > 0.22;
  input.up = y < -0.22;
  input.down = y > 0.22;
}

function resetTouchJoystick() {
  activeStickPointer = null;
  input.up = input.down = input.left = input.right = false;
  mobileStickKnob.style.transform = "translate(-50%, -50%)";
}

if (isTouchDevice) {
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
    if (player.isInVehicle) return;
    pointerAim.clientX = window.innerWidth * 0.5;
    pointerAim.clientY = window.innerHeight * 0.45;
    pointerAim.hasPointer = true;
    pointerAim.fireHeld = true;
    attemptFire(true);
  }, () => { pointerAim.fireHeld = false; });
  bindMobileHold(mobileRunButton, () => { input.sprint = true; }, () => { input.sprint = false; });
  bindMobileHold(mobileBrakeButton, () => { input.brake = true; }, () => { input.brake = false; });
  bindMobileHold(mobileHornButton, () => {
    if (player.isInVehicle) sfxHornStart();
  }, () => { sfxHornStop(); });

  mobileAimZone.addEventListener("pointerdown", (event) => {
    if (!settingsOverlay.hidden || activeAimPointer !== null) return;
    event.preventDefault();
    activeAimPointer = event.pointerId;
    renderer.isOrbiting = true;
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
    mobileAimZone.dataset.lastX = String(event.clientX);
    mobileAimZone.dataset.lastY = String(event.clientY);
  });
  const endAim = (event) => {
    if (event.pointerId === activeAimPointer) {
      activeAimPointer = null;
      renderer.isOrbiting = gyroEnabled;
    }
  };
  mobileAimZone.addEventListener("pointerup", endAim);
  mobileAimZone.addEventListener("pointercancel", endAim);
  mobileAimZone.addEventListener("lostpointercapture", endAim);

  mobileActionButton.addEventListener("click", toggleVehicleInteraction);
  mobileReloadButton.addEventListener("click", () => {
    if (!player.isInVehicle) startReload();
  });
  document.getElementById("mobileMenu").addEventListener("click", () => setSettingsOpen(true));
  document.getElementById("mobileChat").addEventListener("click", () => chat.toggle());

  function setGyroStatus(message) {
    if (mobileGyroStatus) mobileGyroStatus.textContent = message;
    mobileGyroButton.title = message;
  }

  function handleGyroOrientation(event) {
    if (!Number.isFinite(event.alpha) || !Number.isFinite(event.beta) || !gyroEnabled) return;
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
    if (!settingsOverlay.hidden || document.body.classList.contains("mobile-portrait-blocked")) return;
    renderer.orbitByAngles(
      -deltaAlpha * Math.PI / 180 * 0.75,
      deltaBeta * Math.PI / 180 * 0.6
    );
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
      mobileGyroButton.textContent = "GYRO OFF";
      mobileGyroButton.setAttribute("aria-pressed", "false");
      mobileGyroButton.setAttribute("aria-label", "Enable gyro camera");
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
    mobileGyroButton.textContent = "GYRO ON";
    mobileGyroButton.setAttribute("aria-pressed", "true");
    mobileGyroButton.setAttribute("aria-label", "Disable gyro camera");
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
  if (btnOverview) btnOverview.classList.toggle("active", mode === "overview");
}

if (btnDevMenu && devMenu) {
  btnDevMenu.addEventListener("click", () => {
    const nextHidden = !devMenu.hidden;
    devMenu.hidden = nextHidden;
    btnDevMenu.setAttribute("aria-expanded", String(!nextHidden));
  });
}

if (isDev && btnMovementStats) btnMovementStats.addEventListener("click", () => {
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
if (btnOverview) btnOverview.addEventListener("click", () => setCameraMode("overview"));

selPixel.addEventListener("change", () => {
  renderer.setPixelScale(Number(selPixel.value));
});

worldTimeSelect.addEventListener("change", () => {
  const selectedTime = worldTimeSelect.value;
  if (selectedTime === "server") dayNight.setManualOverride(null);
  else dayNight.setManualOverride(Number(selectedTime));
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    e.preventDefault();
    if (chat.isVisible) {
      chat.setVisible(false);
    } else {
      setSettingsOpen(settingsOverlay.hidden);
    }
    return;
  }
  if (!settingsOverlay.hidden) return;
  const tag = e.target?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

  const k = e.key.toLowerCase();
  if (k === "c" && !e.repeat) {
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
      attemptFire(false);
    }
  }
  if (k === "r" && !e.repeat && (!player.isInVehicle || player.canDriveBy())) {
    startReload();
  }
  if (k === "shift") input.sprint = true;
  if ((k === "f" || k === "e") && !e.repeat) {
    toggleVehicleInteraction();
    updateWeaponHud();
  }
  if (k === "m" && !e.repeat && isDev) {
    setCameraMode(renderer.mode === "overview" ? "thirdPerson" : "overview");
  }
  if (k === "h" && !e.repeat && player.isInVehicle) {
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
  if (k === "h") sfxHornStop();
});

window.addEventListener("blur", () => {
  for (const release of mobileReleaseHandlers) release();
  if (isTouchDevice) resetTouchJoystick();
  activeAimPointer = null;
  if (gyroEnabled) lastGyroOrientation = null;
  renderer.isOrbiting = gyroEnabled;
  input.up = false;
  input.down = false;
  input.left = false;
  input.right = false;
  input.brake = false;
  input.sprint = false;
  pointerAim.fireHeld = false;
  sfxHornStop();
});

window.addEventListener("resize", () => renderer.resize());

// Pre-render static island minimap base onto offscreen canvas for fast per-frame blit
const mmBase = document.createElement("canvas");
mmBase.width = minimapCanvas.width;
mmBase.height = minimapCanvas.height;
const bCtx = mmBase.getContext("2d");

const mmHalfSpanX = Math.max(165, getBridgeExtent(regionMap) + 12);
const mmHalfSpanZ = Math.max(72, (regionMap?.terrain?.halfWidth ?? 52) + 28);

function worldToMap(wx, wz) {
  const mx = ((wx + mmHalfSpanX) / (mmHalfSpanX * 2)) * mmBase.width;
  const my = ((wz + mmHalfSpanZ) / (mmHalfSpanZ * 2)) * mmBase.height;
  return [mx, my];
}

function drawStaticMinimap() {
  const halfLen = getIslandHalfLen(regionMap);
  const bridgeExtent = getBridgeExtent(regionMap);
  const crossStreetsX = getCrossStreetsX(regionMap);
  const northRoadBaseZ = getNorthRoadBaseZ(regionMap);
  const southRoadZ = getSouthRoadZ(regionMap);
  const scaleX = halfLen / 124;

  bCtx.fillStyle = "#2bb5b8";
  bCtx.fillRect(0, 0, mmBase.width, mmBase.height);

  // Island polygon
  bCtx.fillStyle = "#7dc243";
  bCtx.beginPath();
  island.northPts.forEach(([x, z], idx) => {
    const [mx, my] = worldToMap(x, z);
    if (idx === 0) bCtx.moveTo(mx, my);
    else bCtx.lineTo(mx, my);
  });
  for (let i = island.southPts.length - 1; i >= 0; i--) {
    const [mx, my] = worldToMap(island.southPts[i][0], island.southPts[i][1]);
    bCtx.lineTo(mx, my);
  }
  bCtx.closePath();
  bCtx.fill();

  // North sandy beach highlight
  bCtx.strokeStyle = "#e8d7aa";
  bCtx.lineWidth = 4;
  bCtx.beginPath();
  let started = false;
  for (const [x, z] of island.northPts) {
    if (x >= -24 * scaleX && x <= 108 * scaleX) {
      const [mx, my] = worldToMap(x, z + 3);
      if (!started) {
        bCtx.moveTo(mx, my);
        started = true;
      } else {
        bCtx.lineTo(mx, my);
      }
    }
  }
  bCtx.stroke();

  // Roads
  bCtx.strokeStyle = "#484d57";
  bCtx.lineWidth = 3.5;
  bCtx.beginPath();
  for (let x = -bridgeExtent; x <= bridgeExtent; x += 8) {
    const [mx, my] = worldToMap(x, getMainRoadZ(x, regionMap));
    if (x === -bridgeExtent) bCtx.moveTo(mx, my);
    else bCtx.lineTo(mx, my);
  }
  bCtx.stroke();

  bCtx.lineWidth = 2.2;
  const minCross = crossStreetsX[0] ?? -82;
  const maxCross = crossStreetsX[crossStreetsX.length - 1] ?? 86;
  // South & North roads
  {
    const [sx1, sy1] = worldToMap(minCross - 6, southRoadZ);
    const [sx2, sy2] = worldToMap(maxCross + 6, southRoadZ);
    bCtx.beginPath();
    bCtx.moveTo(sx1, sy1);
    bCtx.lineTo(sx2, sy2);
    bCtx.stroke();

    bCtx.beginPath();
    for (let x = minCross - 6; x <= maxCross + 6; x += 8) {
      const [nx, ny] = worldToMap(x, getNorthRoadZ(x, regionMap));
      if (x === minCross - 6) bCtx.moveTo(nx, ny);
      else bCtx.lineTo(nx, ny);
    }
    bCtx.stroke();
  }
  for (const cx of crossStreetsX) {
    const [x1, y1] = worldToMap(cx, getNorthRoadZ(cx, regionMap));
    const [x2, y2] = worldToMap(cx, southRoadZ);
    bCtx.beginPath();
    bCtx.moveTo(x1, y1);
    bCtx.lineTo(x2, y2);
    bCtx.stroke();
  }

  // Building footprints
  for (const fp of world.footprints) {
    const [mx, my] = worldToMap(fp.x, fp.z);
    bCtx.fillStyle = fp.color;
    bCtx.fillRect(mx - 2.5, my - 2.5, 5, 5);
  }
}

drawStaticMinimap();

function drawMinimapOverlay() {
  mmCtx.drawImage(mmBase, 0, 0);

  mmCtx.fillStyle = "#ffd166";
  for (const tv of worldVehicles.list) {
    if (tv.netState !== VEHICLE_STATE.TRAFFIC) continue;
    const [tx, ty] = worldToMap(tv.x, tv.z);
    mmCtx.fillRect(tx - 1.5, ty - 1.5, 3, 3);
  }

  for (const npc of npcManager.npcs) {
    if (npc.inVehicle) continue;
    const [nx, ny] = worldToMap(npc.x, npc.z);
    mmCtx.fillStyle = npc.reaction
      ? "#ff6b6b"
      : npc.routineId === "police_patrol"
        ? "#60a5fa"
        : "#e2f8e9";
    mmCtx.fillRect(nx - 1.1, ny - 1.1, 2.2, 2.2);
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

  if (!player.isInVehicle && lastUsedVehicle) {
    const [cx, cy] = worldToMap(lastUsedVehicle.x, lastUsedVehicle.z);
    mmCtx.fillStyle = "#3498db";
    mmCtx.strokeStyle = "#181c22";
    mmCtx.lineWidth = 1.2;
    mmCtx.beginPath();
    mmCtx.arc(cx, cy, 3.0, 0, Math.PI * 2);
    mmCtx.fill();
    mmCtx.stroke();
  }

  missionNav.drawMinimap(mmCtx, worldToMap, player, missionState?.run?.objective);
  missionMarker.drawMinimap(mmCtx, worldToMap);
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
  for (let j = 0; j < simVehicles.length; j++) {
    const b = simVehicles[j];
    if (!b || b === activeVehicle) continue;
    const pair = resolveVehiclePairCollision(activeVehicle, b, regionMap, world.colliders, input);
    if (!pair.collided) continue;

    activeVehicle.syncTransform();
    b.syncTransform?.();

    if (pair.impactSpeed > 3.2) {
      const massA = activeVehicle.spec?.mass ?? 1.2;
      const massB = b.spec?.mass ?? 1.2;
      applyImpactDamage(activeVehicle, pair.impactSpeed * Math.min(1.35, massB / Math.max(0.5, massA)));
      applyImpactDamage(b, pair.impactSpeed * Math.min(1.85, (massA / Math.max(0.5, massB)) * 1.25));

      const midX = (activeVehicle.x + b.x) * 0.5;
      const midZ = (activeVehicle.z + b.z) * 0.5;
      const fxScale = Math.min(2.0, pair.impactSpeed / 10);
      damageVfx.triggerCollisionSparks(midX, midZ, fxScale);
      activeVehicle.suspension?.triggerImpact?.(fxScale * 0.85);
      b.suspension?.triggerImpact?.(fxScale * 1.05);
      playVehicleSound("bump", fxScale);
    }
  }
}

// Main game loop
let lastTime = performance.now();
let fpsFrameCount = 0;
let lastClockMinute = -1;
let fpsLastUpdatedAt = lastTime;
function tick(now) {
  requestAnimationFrame(tick);
  // Bound resume after a suspended tab, but keep real movement time at low FPS.
  const movementDt = Math.max(0, Math.min(NET_DEFAULTS.MAX_CATCHUP_SECONDS, (now - lastTime) / 1000));
  const dt = Math.min(0.1, movementDt);
  lastTime = now;
  fpsFrameCount++;
  const fpsElapsed = now - fpsLastUpdatedAt;
  if (fpsElapsed >= 500) {
    fpsCounterEl.textContent = String(Math.round((fpsFrameCount * 1000) / fpsElapsed));
    if (measureMovement) {
      const calls = renderer.renderer.info.render.calls;
      movementStats.textContent = ` | ${calls} draws | ${net.pendingInputs.length} pending | ${correctionCount} corrections | peak ${(peakCorrection * 100).toFixed(1)} cm`;
    }
    fpsFrameCount = 0;
    fpsLastUpdatedAt = now;
  }

  const activeVehicle = player.isInVehicle ? player.vehicle : null;
  const activeInput = player.isEnteringVehicle ? {} : input;

  net.recordInput(activeInput, renderer.azimuth, movementDt);

  // Local prediction for the player-driven vehicle only; all other vehicles interpolate from server snapshots.
  const activeNetId = activeVehicle ? (activeVehicle.netId || 0) : 0;
  const simVehicles = getAllSimulatedVehicles();
  worldVehicles.updateRemote(dt, activeNetId);
  if (activeVehicle) {
    let res;
    const step = 1 / NET_DEFAULTS.TICK_RATE;
    for (let left = movementDt; left > 1e-9; left -= step) {
      const result = activeVehicle.update(Math.min(step, left), activeInput, world.colliders, regionMap);
      predictVehicleContacts(activeVehicle, simVehicles, activeInput);
      if (result.collided && (!res || result.impactSpeed > res.impactSpeed)) res = result;
      if (result.inWater && activeVehicle.category !== "watercraft") {
        res = { ...res, inWater: true };
        break;
      }
    }
    if (res?.inWater && activeVehicle.category !== "watercraft" && !activeVehicle.sinking) {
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

  // Record dual rear-tire skidmarks for the driven vehicle
  if (activeVehicle) {
    skidmarks.recordVehicle(activeVehicle, input, dt);
  }
  skidmarks.update(dt);

  // Step fire countdowns, detonations & radial chain-reaction explosions!
  const explosionEvents = stepDamageAndExplosions(simVehicles, dt);
  for (let i = 0; i < explosionEvents.length; i++) {
    const ev = explosionEvents[i];
    damageVfx.triggerExplosion(ev.x, ev.z, ev.radius);
    playVehicleSound("explosion", 1.2);
    alertNearbyNpcs(ev.x, ev.z, 26);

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
  const playerState = player.update(movementDt, input, {
    azimuth: renderer.azimuth,
    colliders: world.colliders,
    vehicles: worldVehicles.list,
    enterable: allVehicles,
  });

  if (interactPrompt) {
    const nearby = playerState.nearbyVehicle;
    if (nearby) {
      interactPrompt.textContent = `Press F or E to enter ${getVehicleDisplayName(nearby)}`;
      interactPrompt.classList.remove("hidden");
    } else {
      interactPrompt.classList.add("hidden");
    }
  }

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
  npcRenderer.sync(npcManager.npcs, worldVehicles.list);

  remotePlayers.update(dt, (vid) => worldVehicles.get(vid));

  // Smooth aim tracking & automatic weapon fire (on foot and bike/ATV drive-by)
  const canFireNow =
    !weaponWheel.isOpen &&
    settingsOverlay.hidden &&
    renderer.mode !== "overview" &&
    !player.isSwimming &&
    (!player.isInVehicle || player.canDriveBy());

  if (canFireNow && pointerAim.hasPointer) {
    const aimHeading = getPointerAimHeading();
    if (player.isInVehicle) {
      player.setAimState({ worldHeading: aimHeading, active: pointerAim.fireHeld });
    } else if (pointerAim.fireHeld) {
      player.heading = aimHeading;
      player.setAimState({ worldHeading: aimHeading, active: true });
    } else {
      player.setAimState({ active: false });
    }
  } else {
    player.setAimState({ active: false });
  }

  const equipped = WEAPONS_BY_ID[loadout.selected];
  if (pointerAim.fireHeld && canFireNow && equipped && equipped.auto) {
    attemptFire(true);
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

  // Dynamic crosshair reticle
  const activeBloom = equipped ? getWeaponBloom(loadout, equipped.id, performance.now()) : 0;
  shootingFx.setReticleState({
    visible: Boolean(canFireNow && pointerAim.hasPointer && !isTouchDevice),
    spread: (equipped?.spread || 0) + activeBloom,
    isMelee: isMeleeWeapon(loadout.selected),
  });

  updateSfx(dt);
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

  const timeState = dayNight.update(dt);
  updateMusicTrack(timeState.worldTime);
  updateMusicFade();
  nightLights.update(dt, {
    worldTime: timeState.worldTime,
    camera: renderer.camera,
    player,
    input,
    vehicles: worldVehicles.list,
    isNpcControlled: (id) => npcManager.isVehicleControlledByNpc(id),
  });
  const minutes = Math.floor(timeState.worldTime * 24 * 60) % (24 * 60);
  if (minutes !== lastClockMinute) {
    lastClockMinute = minutes;
    worldClock.textContent = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  }
  const vehicleSpeed = player.isInVehicle && player.vehicle ? player.vehicle.speed : 0;
  renderer.updateCamera(player.x, player.z, dt, player.heading, !player.isInVehicle, vehicleSpeed);
  drawDistance.update(renderer.target.x, renderer.target.z, {
    isOverview: renderer.mode === "overview",
    vehicles: worldVehicles.list,
    activeVehicle,
    npcEntries: npcRenderer.entries,
    remotePlayers: remotePlayers.players,
  });
  skyWeather.update(dt, renderer.camera, { isOverview: renderer.mode === "overview" });
  island.water.update(dt, renderer.camera);
  if (measureMovement) renderer.renderer.info.reset();
  renderer.render();
  if (spawnSettledAt && !renderedAfterSpawn) {
    renderedAfterSpawn = true;
    tryResolveGameReady();
  }
  updateNameTags(renderer.camera);

  if (player.isInVehicle) {
    speedOut.textContent = Math.round(Math.abs(player.vehicle.speed) * 2.4);
    if (speedUnit) speedUnit.textContent = "MPH";
    updateVehicleHud(player.vehicle);
  } else {
    speedOut.textContent = player.isSwimming
      ? "SWIMMING"
      : player.animState === "run"
        ? "SPRINT"
        : player.animState === "walk"
          ? "WALK"
          : "ON FOOT";
    if (speedUnit) speedUnit.textContent = "";
    updateVehicleHud(null);
  }
  drawMinimapOverlay();
}

requestAnimationFrame(tick);
