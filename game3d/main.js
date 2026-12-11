import {
  buildIslandTerrain,
  getMainRoadZ,
  CROSS_STREETS_X,
  NORTH_ROAD_Z,
  SOUTH_ROAD_Z,
  BRIDGE_EXTENT,
} from "./island.js";
import { populateIslandWorld } from "./world.js";
import { PlayerCar, DrivableVehicle } from "./car.js";
import { CAR_SPECS } from "../cars3d/builders.js";
import { UserPlayer } from "./player.js";
import { PixelGameRenderer } from "./renderer.js";
import { NetClient } from "./net.js";
import { RemotePlayersManager } from "./remote-players.js";
import { DayNightController } from "./day-night.js";
import { buildRoadLaneGraph, spawnTrafficFleet, stepTraffic } from "../shared/traffic-ai.js";
import { TrafficRenderer } from "./traffic-renderer.js";
import { NpcManager } from "../shared/npc-manager.js";
import { NpcRenderer } from "./npc-renderer.js";
import {
  WEAPONS,
  WEAPONS_BY_ID,
  createLoadout,
  selectWeapon,
  getAmmo,
  fireWeapon,
  reloadWeapon,
} from "../shared/weapons.js";
import { WeaponWheelUI } from "./weapon-wheel.js";
import { ShootingFxManager } from "./shooting-fx.js";
import { SkidmarkManager } from "./skidmarks.js";
import { DamageVfxManager } from "./vfx-damage.js";
import { resolveVehiclePairCollision } from "../shared/vehicle-physics.js";
import {
  applyDirectDamage,
  applyImpactDamage,
  createDamageState,
  stepDamageAndExplosions,
} from "../shared/vehicle-damage.js";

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
const interactPrompt = document.getElementById("interactPrompt");
const settingsOverlay = document.getElementById("settingsOverlay");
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

// Initialize 3D Pixel-Art Game Renderer
const renderer = new PixelGameRenderer(canvas);
const DEFAULT_CAMERA_SETTINGS = { followSpeed: 1.2, drivingViewHeight: 12.5, walkingViewHeight: 12.5, drivingTilt: 25 };
let cameraSettings = DEFAULT_CAMERA_SETTINGS;
try {
  cameraSettings = { ...DEFAULT_CAMERA_SETTINGS, ...JSON.parse(localStorage.getItem("viceKeyCameraSettings") || "{}") };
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
    localStorage.setItem("viceKeyCameraSettings", JSON.stringify(cameraSettings));
  });
}
const dayNight = new DayNightController({
  scene: renderer.scene,
  sunLight: renderer.sunLight,
  ambientLight: renderer.hemiLight,
  renderer,
});
let localTimeOverride = false;

// Build 2x-wide Coastal Island Terrain, Roads, Bridges & Piers
const island = buildIslandTerrain();
renderer.scene.add(island.group);

// Populate Island with Procedural 3D Buildings (all 7 reference styles) & Trees
const world = populateIslandWorld(island.poleColliders);
renderer.scene.add(world.group);

// Spawn Drivable Retro 3D Sports Coupe + wrap all parked island cars as drivable vehicles
const car = new PlayerCar();
renderer.scene.add(car.group);

const drivableVehicles = [
  car,
  ...world.parkedCars.map(
    (pc) =>
      new DrivableVehicle({
        id: pc.id,
        carId: pc.carId,
        colorHex: pc.colorHex,
        name: pc.name,
        x: pc.x,
        z: pc.z,
        heading: pc.heading,
        speed: 0,
        groundY: 0.06,
        built: pc.built,
      })
  ),
];

let lastUsedVehicle = car;

const player = new UserPlayer();
renderer.scene.add(player.group);
player.spawnNextToVehicle(car, world.colliders);
renderer.target.set(player.x, 0.6, player.z);
renderer.desiredTarget.set(player.x, 0.6, player.z);

const remotePlayers = new RemotePlayersManager(renderer.scene);

// Ambient road traffic: pure-JS simulation + 3D car meshes.
const trafficGraph = buildRoadLaneGraph();
const trafficVehicles = spawnTrafficFleet(24, trafficGraph);
for (const tv of trafficVehicles) {
  tv.damage = createDamageState(tv.maxHp ?? 60, { isNpc: true, graceHits: 0 });
}
const trafficRenderer = new TrafficRenderer(renderer.scene);
trafficRenderer.sync(trafficVehicles, 0.016);

// Skidmarks & Vehicle Damage / Explosion VFX
const skidmarks = new SkidmarkManager(renderer.scene);
const damageVfx = new DamageVfxManager(renderer.scene);
let explosionShakeTimer = 0;
let explosionShakeMag = 0;

// Autonomous island NPCs: sidewalk stroll, street chat, police patrol, drive-to-store & reactions.
const npcManager = new NpcManager({
  pois: world.pois,
  colliders: world.colliders,
  drivableVehicles,
});
npcManager.spawnDefaultPopulation({ strollers: 18, police: 3, drivers: 5 });
const npcRenderer = new NpcRenderer(renderer.scene);
npcRenderer.sync(npcManager.npcs);

const net = new NetClient({
  onStatusChange({ status, detail, rttMs, playerCount }) {
    if (!netStatus) return;
    netStatus.className = `net-badge ${status}`;
    if (status === "online") {
      const rtt = rttMs !== null ? ` • ${rttMs}ms` : "";
      netStatus.textContent = `Online (${playerCount})${rtt}`;
    } else if (status === "connecting") {
      netStatus.textContent = "Connecting...";
    } else {
      remotePlayers.clear();
      netStatus.textContent = detail ? `Offline (${detail})` : "Offline (Solo)";
    }
  },
  onWelcome(msg) {
    if (msg.self) {
      car.x = msg.self.x;
      car.z = msg.self.z;
      car.heading = msg.self.heading;
      car.speed = msg.self.speed || 0;
      car.syncTransform();
      if (!player.isInVehicle) {
        player.spawnNextToVehicle(car, world.colliders);
      }
    }
  },
  onSnapshot(msg, pendingInputs) {
    if (!localTimeOverride) dayNight.setWorldTime(msg.worldTime);
    if (player.isInVehicle && player.vehicle === car) {
      car.reconcile(msg.self, pendingInputs, world.colliders);
    }
    remotePlayers.applySnapshot(msg.players);
  },
});
net.connect();

function updateStatsHud() {
  statsOut.textContent = `${world.buildingCount} Buildings • ${drivableVehicles.length} Vehicles • ${trafficVehicles.length} Traffic • ${npcManager.npcs.length} NPCs`;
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
  if (open) {
    input.up = input.down = input.left = input.right = input.brake = input.sprint = false;
    document.getElementById("cameraSpeed").focus();
  } else {
    canvas.focus({ preventScroll: true });
  }
}

document.getElementById("closeSettings").addEventListener("click", () => setSettingsOpen(false));
settingsOverlay.addEventListener("click", (event) => {
  if (event.target === settingsOverlay) setSettingsOpen(false);
});

const IDLE_VEHICLE_INPUT = {
  up: false,
  down: false,
  left: false,
  right: false,
  brake: true,
};

const FOOT_CONTROLS_HINT =
  "WASD: Move • LMB / Space: Shoot • R: Reload • Tab / Q / 1-5: Weapons • F / E: Car • RMB Drag: Orbit";
const VEHICLE_CONTROLS_HINT =
  "WASD / Arrows: Drive • Space: Brake • F / E: Exit Car • M: Map View • RMB Drag: Orbit";

function updateControlsHud() {
  if (controlsHint) {
    controlsHint.textContent = player.isInVehicle ? VEHICLE_CONTROLS_HINT : FOOT_CONTROLS_HINT;
  }
}

function getAllEnterableVehicles() {
  return [...drivableVehicles, ...trafficVehicles].filter((v) => v && !v.damage?.exploded);
}

function getAllSimulatedVehicles() {
  return [...drivableVehicles, ...trafficVehicles];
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

function hijackTrafficVehicle(trafficCar) {
  const idx = trafficVehicles.indexOf(trafficCar);
  if (idx !== -1) {
    trafficVehicles.splice(idx, 1);
  }
  // Carry over damage ratio into player-controlled drivable vehicle with forgiving bumper grace
  const hpRatio = trafficCar.damage
    ? trafficCar.damage.hp / Math.max(1, trafficCar.damage.maxHp)
    : 1;
  const hijacked = new DrivableVehicle({
    id: `hijacked_${trafficCar.id}`,
    carId: trafficCar.carId || "redHatchback",
    colorHex: trafficCar.colorHex ?? null,
    name: getVehicleDisplayName(trafficCar),
    x: trafficCar.x,
    z: trafficCar.z,
    heading: trafficCar.heading,
    speed: trafficCar.speed || 0,
    groundY: 0.04,
    isNpc: false,
  });
  hijacked.damage.hp = Math.round(hijacked.damage.maxHp * hpRatio);
  if (trafficCar.damage?.stage === "burning") {
    hijacked.damage.stage = "burning";
    hijacked.damage.burnTimer = trafficCar.damage.burnTimer;
  }
  renderer.scene.add(hijacked.group);
  drivableVehicles.push(hijacked);
  trafficRenderer.sync(trafficVehicles, 0.016);
  updateStatsHud();
  return hijacked;
}

function toggleVehicleInteraction() {
  if (player.isInVehicle) {
    lastUsedVehicle = player.vehicle;
    player.exitVehicle(world.colliders, getAllEnterableVehicles());
  } else {
    const nearby = player.findNearbyVehicle(getAllEnterableVehicles());
    if (!nearby) return;
    const isTraffic = trafficVehicles.includes(nearby);
    const targetVehicle = isTraffic ? hijackTrafficVehicle(nearby) : nearby;
    npcManager.notifyVehicleStolen(targetVehicle.id, { x: player.x, z: player.z });
    player.enterVehicle(targetVehicle);
    lastUsedVehicle = targetVehicle;
  }
  updateControlsHud();
}

updateControlsHud();

// Weapons, loadout, radial wheel & shooting FX
const loadout = createLoadout({ selected: "pistol" });
const shootingFx = new ShootingFxManager(renderer.scene);

let reloadState = null; // { weaponId, elapsed, duration }
const pointerAim = {
  clientX: window.innerWidth * 0.5,
  clientY: window.innerHeight * 0.5,
  hasPointer: false,
  fireHeld: false,
};

let audioCtx = null;
function playVehicleSound(kind = "bump", intensity = 1.0) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const now = audioCtx.currentTime;
    const gain = audioCtx.createGain();
    gain.connect(audioCtx.destination);

    if (kind === "explosion") {
      const dur = 0.65;
      const bufSize = Math.floor(audioCtx.sampleRate * dur);
      const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp((-i / bufSize) * 3.2);
      }
      const noise = audioCtx.createBufferSource();
      noise.buffer = buf;
      const lp = audioCtx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(520, now);
      lp.frequency.exponentialRampToValueAtTime(75, now + dur);
      gain.gain.setValueAtTime(Math.min(0.32, 0.24 * intensity), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(lp);
      lp.connect(gain);
      noise.start(now);

      const sub = audioCtx.createOscillator();
      sub.type = "sine";
      sub.frequency.setValueAtTime(110, now);
      sub.frequency.exponentialRampToValueAtTime(28, now + 0.42);
      const subGain = audioCtx.createGain();
      subGain.gain.setValueAtTime(0.22, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      sub.connect(subGain);
      subGain.connect(audioCtx.destination);
      sub.start(now);
      sub.stop(now + 0.45);
      return;
    }

    // Crisp arcade bump thud
    const osc = audioCtx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(125 + Math.min(80, intensity * 30), now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    gain.gain.setValueAtTime(Math.min(0.14, 0.06 + intensity * 0.04), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + 0.13);
  } catch {
    // Ignore WebAudio restrictions
  }
}

function playWeaponSound(weaponId, kind = "shot") {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === "suspended") audioCtx.resume();

    const now = audioCtx.currentTime;
    const gain = audioCtx.createGain();
    gain.connect(audioCtx.destination);

    if (kind === "reload") {
      const osc = audioCtx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.08);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.095);
      return;
    }

    if (kind === "empty") {
      const osc = audioCtx.createOscillator();
      osc.type = "square";
      osc.frequency.setValueAtTime(260, now);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.05);
      return;
    }

    if (weaponId === "fists") {
      const osc = audioCtx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.08);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.095);
      return;
    }

    // Short filtered noise burst for firearms
    const duration = weaponId === "shotgun" ? 0.16 : weaponId === "rifle" ? 0.11 : 0.08;
    const bufferSize = Math.floor(audioCtx.sampleRate * duration);
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp((-i / bufferSize) * 4.5);
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value =
      weaponId === "shotgun" ? 950 : weaponId === "rifle" ? 1600 : weaponId === "smg" ? 2100 : 1400;

    gain.gain.setValueAtTime(weaponId === "shotgun" ? 0.16 : 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    noise.start(now);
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
    btn.textContent = `${weapon.wheelSlot}`;
    btn.title = `${weapon.wheelSlot}: ${weapon.name}`;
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
          weaponStatusEl.textContent = "EXIT CAR TO SHOOT";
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
    if (reloadState && reloadState.weaponId !== weaponId) {
      reloadState = null;
    }
    updateWeaponHud();
  },
});

updateWeaponHud();

function startReload(weaponId = loadout.selected) {
  const weapon = WEAPONS_BY_ID[weaponId];
  const ammo = getAmmo(loadout, weaponId);
  if (!weapon || !ammo || weapon.infiniteAmmo) return false;
  if (reloadState && reloadState.weaponId === weaponId) return false;
  if (ammo.mag >= weapon.magSize || ammo.reserve <= 0) return false;
  reloadState = {
    weaponId,
    elapsed: 0,
    duration: Math.max(0.15, weapon.reloadSec),
  };
  playWeaponSound(weaponId, "reload");
  updateWeaponHud();
  return true;
}

function buildCombatTargets() {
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

function attemptFire(usePointerAim = true) {
  if (!settingsOverlay.hidden || weaponWheel.isOpen) return false;
  if (player.isInVehicle || renderer.mode === "overview") return false;
  if (reloadState) return false;

  const weaponId = loadout.selected;
  const weapon = WEAPONS_BY_ID[weaponId];
  if (!weapon) return false;

  let aimHeading = player.heading;
  if (usePointerAim && pointerAim.hasPointer) {
    const aimWorld = renderer.screenToWorld(pointerAim.clientX, pointerAim.clientY, 1.0);
    if (aimWorld) {
      const dx = aimWorld.x - player.x;
      const dz = aimWorld.z - player.z;
      if (dx * dx + dz * dz > 0.04) {
        aimHeading = Math.atan2(dx, dz);
        player.heading = aimHeading;
        player.syncTransform();
      }
    }
  }

  const muzzleOffset = weaponId === "fists" ? 0.35 : 0.6;
  const origin = {
    x: player.x + Math.sin(aimHeading) * muzzleOffset,
    z: player.z + Math.cos(aimHeading) * muzzleOffset,
  };

  const result = fireWeapon(
    loadout,
    weaponId,
    origin,
    aimHeading,
    buildCombatTargets(),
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

  playWeaponSound(weaponId, "shot");

  const muzzle3d = { x: origin.x, y: 1.08, z: origin.z };
  for (let i = 0; i < result.tracers.length; i++) {
    const tr = result.tracers[i];
    shootingFx.spawnShot(
      muzzle3d,
      { x: tr.to.x, y: 1.0, z: tr.to.z },
      tr.hit,
      {
        muzzleFlash: i === 0 ? weapon.fx.muzzleFlash : "none",
        tracer: weapon.id !== "fists",
        tracerColor: weapon.fx.tracerColor || "#ffe394",
        shake: i === 0 ? weapon.fx.shake : 0,
        impact: Boolean(tr.hit || tr.blockerId),
      }
    );
  }

  // Apply damage & reactions to hit NPCs and vehicles
  for (let i = 0; i < result.hits.length; i++) {
    const hit = result.hits[i];
    if (hit.targetType === "npc" && hit.ref) {
      const npc = hit.ref;
      npc.hp = (npc.hp ?? 100) - hit.damage;
      if (npc.hp <= 0) {
        npc.hp = 0;
        npc.dead = true;
        npc.reaction = null;
        npc.respawnTimer = 15;
      } else {
        const dx = npc.x - player.x;
        const dz = npc.z - player.z;
        const len = Math.hypot(dx, dz) || 1;
        npc.reaction = {
          type: "panic",
          timer: 4.0,
          dirX: dx / len,
          dirZ: dz / len,
        };
      }
    } else if (hit.targetType === "vehicle" && hit.ref) {
      const veh = hit.ref;
      applyDirectDamage(veh, hit.damage);
      damageVfx.triggerCollisionSparks(hit.x ?? veh.x, hit.z ?? veh.z, 0.75);
      if (veh.suspension) {
        veh.suspension.triggerImpact(0.55);
      } else {
        trafficRenderer.triggerImpact(veh.id, 0.65);
      }
    }
  }

  if (weaponId !== "fists") {
    alertNearbyNpcs(player.x, player.z, 18);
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

if (btnThirdPerson) btnThirdPerson.addEventListener("click", () => setCameraMode("thirdPerson"));
if (btnFollow) btnFollow.addEventListener("click", () => setCameraMode("follow"));
if (btnOverview) btnOverview.addEventListener("click", () => setCameraMode("overview"));

selPixel.addEventListener("change", () => {
  renderer.setPixelScale(Number(selPixel.value));
});

worldTimeSelect.addEventListener("change", () => {
  const selectedTime = worldTimeSelect.value;
  localTimeOverride = selectedTime !== "server";
  if (localTimeOverride) dayNight.setWorldTime(Number(selectedTime));
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    e.preventDefault();
    setSettingsOpen(settingsOverlay.hidden);
    return;
  }
  if (!settingsOverlay.hidden) return;
  const tag = e.target?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

  const k = e.key.toLowerCase();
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
  if (k === "r" && !e.repeat && !player.isInVehicle) {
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
});

window.addEventListener("blur", () => {
  input.up = false;
  input.down = false;
  input.left = false;
  input.right = false;
  input.brake = false;
  input.sprint = false;
  pointerAim.fireHeld = false;
});

window.addEventListener("resize", () => renderer.resize());

// Pre-render static island minimap base onto offscreen canvas for fast per-frame blit
const mmBase = document.createElement("canvas");
mmBase.width = minimapCanvas.width;
mmBase.height = minimapCanvas.height;
const bCtx = mmBase.getContext("2d");

function worldToMap(wx, wz) {
  const mx = ((wx + 165) / 330) * mmBase.width;
  const my = ((wz + 72) / 144) * mmBase.height;
  return [mx, my];
}

function drawStaticMinimap() {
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
    if (x >= -24 && x <= 108) {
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
  for (let x = -BRIDGE_EXTENT; x <= BRIDGE_EXTENT; x += 8) {
    const [mx, my] = worldToMap(x, getMainRoadZ(x));
    if (x === -BRIDGE_EXTENT) bCtx.moveTo(mx, my);
    else bCtx.lineTo(mx, my);
  }
  bCtx.stroke();

  bCtx.lineWidth = 2.2;
  // South & North roads
  for (const rz of [NORTH_ROAD_Z, SOUTH_ROAD_Z]) {
    const [x1, y1] = worldToMap(-86, rz);
    const [x2, y2] = worldToMap(86, rz);
    bCtx.beginPath();
    bCtx.moveTo(x1, y1);
    bCtx.lineTo(x2, y2);
    bCtx.stroke();
  }
  for (const cx of CROSS_STREETS_X) {
    const [x1, y1] = worldToMap(cx, NORTH_ROAD_Z);
    const [x2, y2] = worldToMap(cx, SOUTH_ROAD_Z);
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
  for (const tv of trafficVehicles) {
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
    mmCtx.fillStyle = "#5eead4";
    mmCtx.strokeStyle = "#181c22";
    mmCtx.lineWidth = 1;
    mmCtx.beginPath();
    mmCtx.arc(rx, ry, 2.8, 0, Math.PI * 2);
    mmCtx.fill();
    mmCtx.stroke();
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

  const [px, py] = worldToMap(player.x, player.z);

  mmCtx.save();
  mmCtx.translate(px, py);
  mmCtx.rotate(-player.heading + Math.PI);
  mmCtx.fillStyle = "#ffde59";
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

// Main game loop
const NET_INPUT_STEP = 1 / 20;
let netSendAccum = 0;
let lastTime = performance.now();
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  const activeVehicle = player.isInVehicle ? player.vehicle : null;

  // Update driven vehicle + coasting unoccupied vehicles against static world colliders
  for (let i = 0; i < drivableVehicles.length; i++) {
    const v = drivableVehicles[i];
    const isDriven = v === activeVehicle;
    if (!isDriven && npcManager.isVehicleControlledByNpc(v.id)) continue;
    if (!isDriven && Math.abs(v.speed) < 0.01 && Math.abs(v.bumpVx || 0) < 0.05 && Math.abs(v.bumpVz || 0) < 0.05) {
      continue;
    }

    const res = v.update(dt, isDriven ? input : IDLE_VEHICLE_INPUT, world.colliders);
    if (isDriven && res?.collided && res.impactSpeed > 4.2) {
      damageVfx.triggerCollisionSparks(
        v.x - res.normalX * (v.spec.radius * 0.7),
        v.z - res.normalZ * (v.spec.radius * 0.7),
        Math.min(1.8, res.impactSpeed / 12)
      );
      playVehicleSound("bump", Math.min(1.5, res.impactSpeed / 14));
    }
  }

  // Dynamic mass-weighted vehicle-to-vehicle collisions (player/coasting vs parked & traffic)
  const simVehicles = getAllSimulatedVehicles();
  for (let i = 0; i < drivableVehicles.length; i++) {
    const a = drivableVehicles[i];
    const aActive = a === activeVehicle || Math.abs(a.speed) > 0.6 || Math.abs(a.bumpVx || 0) > 0.4;
    if (!aActive) continue;

    for (let j = 0; j < simVehicles.length; j++) {
      const b = simVehicles[j];
      if (!b || b === a) continue;
      // Avoid double-testing two drivable vehicles
      if (j < drivableVehicles.length && j <= i) continue;

      const pair = resolveVehiclePairCollision(a, b);
      if (!pair.collided) continue;

      if (typeof a.syncTransform === "function") a.syncTransform();
      if (typeof b.syncTransform === "function") b.syncTransform();

      if (pair.impactSpeed > 3.2) {
        const massA = a.spec?.mass ?? a.mass ?? 1.2;
        const massB = b.spec?.mass ?? b.mass ?? 1.2;
        // Heavy trucks shrug off hits while light cars & NPC cars take heavier damage!
        const impactOnA = pair.impactSpeed * Math.min(1.35, massB / Math.max(0.5, massA));
        const impactOnB = pair.impactSpeed * Math.min(1.85, (massA / Math.max(0.5, massB)) * 1.25);

        applyImpactDamage(a, impactOnA);
        applyImpactDamage(b, impactOnB);

        const midX = (a.x + b.x) * 0.5;
        const midZ = (a.z + b.z) * 0.5;
        const fxScale = Math.min(2.0, pair.impactSpeed / 10);
        damageVfx.triggerCollisionSparks(midX, midZ, fxScale);
        if (a.suspension) a.suspension.triggerImpact(fxScale * 0.85);
        if (b.suspension) b.suspension.triggerImpact(fxScale * 1.05);
        else trafficRenderer.triggerImpact(b.id, fxScale * 1.1);

        if (a === activeVehicle || b === activeVehicle) {
          playVehicleSound("bump", fxScale);
        }
      }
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
      player.exitVehicle(world.colliders, getAllEnterableVehicles());
      updateControlsHud();
      updateWeaponHud();
    }
  }

  const allVehicles = getAllEnterableVehicles();
  const playerState = player.update(dt, input, {
    azimuth: renderer.azimuth,
    colliders: world.colliders,
    vehicles: allVehicles,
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

  const trafficObstacles = drivableVehicles.map((v) => ({
    id: v.id,
    x: v.x,
    z: v.z,
    heading: v.heading,
    speed: v.speed,
  }));
  if (!player.isInVehicle) {
    trafficObstacles.push({
      id: "player_foot",
      x: player.x,
      z: player.z,
      heading: player.heading,
      speed: player.speed,
    });
  }
  stepTraffic(trafficVehicles, trafficGraph, dt, trafficObstacles);
  // Ensure any recycled traffic vehicle has fresh NPC damage state
  for (let i = 0; i < trafficVehicles.length; i++) {
    const tv = trafficVehicles[i];
    if (!tv.damage) {
      tv.damage = createDamageState(tv.maxHp ?? 60, { isNpc: true, graceHits: 0 });
    }
  }
  trafficRenderer.sync(trafficVehicles, dt);

  damageVfx.syncVehicles(getAllSimulatedVehicles(), dt);
  damageVfx.update(dt);

  npcManager.update(dt, {
    player,
    trafficVehicles,
    activePlayerVehicleId: activeVehicle ? activeVehicle.id : null,
  });
  npcRenderer.sync(npcManager.npcs);

  if (net.isOnline) {
    netSendAccum += dt;
    while (netSendAccum >= NET_INPUT_STEP) {
      net.sendInput(player.isInVehicle ? input : IDLE_VEHICLE_INPUT, NET_INPUT_STEP);
      netSendAccum -= NET_INPUT_STEP;
    }
  } else {
    netSendAccum = 0;
  }

  remotePlayers.update(dt);

  // Automatic weapon fire while left mouse button is held
  if (pointerAim.fireHeld && !player.isInVehicle && !weaponWheel.isOpen && settingsOverlay.hidden) {
    const equipped = WEAPONS_BY_ID[loadout.selected];
    if (equipped && equipped.auto) {
      attemptFire(true);
    }
  }

  // Timed reload progress
  if (reloadState) {
    reloadState.elapsed += dt;
    if (reloadState.elapsed >= reloadState.duration) {
      reloadWeapon(loadout, reloadState.weaponId);
      reloadState = null;
    }
    updateWeaponHud();
  }

  shootingFx.update(dt);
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
  const minutes = Math.floor(timeState.worldTime * 24 * 60) % (24 * 60);
  worldClock.textContent = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  renderer.updateCamera(player.x, player.z, dt, player.heading, !player.isInVehicle);
  renderer.render();

  if (player.isInVehicle) {
    speedOut.textContent = Math.round(Math.abs(player.vehicle.speed) * 2.4);
    if (speedUnit) speedUnit.textContent = "MPH";
    updateVehicleHud(player.vehicle);
  } else {
    speedOut.textContent =
      player.animState === "run" ? "SPRINT" : player.animState === "walk" ? "WALK" : "ON FOOT";
    if (speedUnit) speedUnit.textContent = "";
    updateVehicleHud(null);
  }
  drawMinimapOverlay();
}

requestAnimationFrame(tick);
