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

const canvas = document.getElementById("gameCanvas");
const minimapCanvas = document.getElementById("minimap");
const mmCtx = minimapCanvas.getContext("2d");

const btnFollow = document.getElementById("btnFollow");
const btnOverview = document.getElementById("btnOverview");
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
const trafficRenderer = new TrafficRenderer(renderer.scene);
trafficRenderer.sync(trafficVehicles);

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
  "WASD / Arrows: Move • Shift: Sprint • F / E: Enter Car • M: Map View • Drag/Scroll: Orbit/Zoom";
const VEHICLE_CONTROLS_HINT =
  "WASD / Arrows: Drive • Space: Brake • F / E: Exit Car • M: Map View • Drag/Scroll: Orbit/Zoom";

function updateControlsHud() {
  if (controlsHint) {
    controlsHint.textContent = player.isInVehicle ? VEHICLE_CONTROLS_HINT : FOOT_CONTROLS_HINT;
  }
}

function getAllEnterableVehicles() {
  return [...drivableVehicles, ...trafficVehicles];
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
  const hijacked = new DrivableVehicle({
    id: `hijacked_${trafficCar.id}`,
    carId: trafficCar.carId || "redHatchback",
    name: getVehicleDisplayName(trafficCar),
    x: trafficCar.x,
    z: trafficCar.z,
    heading: trafficCar.heading,
    speed: trafficCar.speed || 0,
    groundY: 0.04,
  });
  renderer.scene.add(hijacked.group);
  drivableVehicles.push(hijacked);
  trafficRenderer.sync(trafficVehicles);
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

function setCameraMode(mode) {
  renderer.setMode(mode);
  btnFollow.classList.toggle("active", mode === "follow");
  btnOverview.classList.toggle("active", mode === "overview");
}

btnFollow.addEventListener("click", () => setCameraMode("follow"));
btnOverview.addEventListener("click", () => setCameraMode("overview"));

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
  if (k === " ") input.brake = true;
  if (k === "shift") input.sprint = true;
  if ((k === "f" || k === "e") && !e.repeat) {
    toggleVehicleInteraction();
  }
  if (k === "m" && !e.repeat) {
    setCameraMode(renderer.mode === "follow" ? "overview" : "follow");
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

  // Update driven vehicle + coasting unoccupied vehicles with dynamic inter-vehicle collisions
  for (let i = 0; i < drivableVehicles.length; i++) {
    const v = drivableVehicles[i];
    const isDriven = v === activeVehicle;
    if (!isDriven && npcManager.isVehicleControlledByNpc(v.id)) continue;
    if (!isDriven && Math.abs(v.speed) < 0.01) continue;

    const collidersForVehicle = world.colliders.slice();
    for (let j = 0; j < drivableVehicles.length; j++) {
      if (j === i) continue;
      collidersForVehicle.push(drivableVehicles[j].getCollider());
    }
    v.update(dt, isDriven ? input : IDLE_VEHICLE_INPUT, collidersForVehicle);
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
  trafficRenderer.sync(trafficVehicles);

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
  const timeState = dayNight.update(dt);
  const minutes = Math.floor(timeState.worldTime * 24 * 60) % (24 * 60);
  worldClock.textContent = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  renderer.updateCamera(player.x, player.z, dt, player.heading, !player.isInVehicle);
  renderer.render();

  if (player.isInVehicle) {
    speedOut.textContent = Math.round(Math.abs(player.vehicle.speed) * 2.4);
    if (speedUnit) speedUnit.textContent = "MPH";
  } else {
    speedOut.textContent =
      player.animState === "run" ? "SPRINT" : player.animState === "walk" ? "WALK" : "ON FOOT";
    if (speedUnit) speedUnit.textContent = "";
  }
  drawMinimapOverlay();
}

requestAnimationFrame(tick);
