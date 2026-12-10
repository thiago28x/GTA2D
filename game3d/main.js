import {
  buildIslandTerrain,
  getMainRoadZ,
  CROSS_STREETS_X,
  NORTH_ROAD_Z,
  SOUTH_ROAD_Z,
  BRIDGE_EXTENT,
} from "./island.js";
import { populateIslandWorld } from "./world.js";
import { PlayerCar } from "./car.js";
import { PixelGameRenderer } from "./renderer.js";
import { NetClient } from "./net.js";
import { RemotePlayersManager } from "./remote-players.js";
import { DayNightController } from "./day-night.js";
import { buildRoadLaneGraph, spawnTrafficFleet, stepTraffic } from "../shared/traffic-ai.js";
import { TrafficRenderer } from "./traffic-renderer.js";

const canvas = document.getElementById("gameCanvas");
const minimapCanvas = document.getElementById("minimap");
const mmCtx = minimapCanvas.getContext("2d");

const btnFollow = document.getElementById("btnFollow");
const btnOverview = document.getElementById("btnOverview");
const selPixel = document.getElementById("selPixel");
const speedOut = document.getElementById("speedOut");
const statsOut = document.getElementById("statsOut");
const netStatus = document.getElementById("netStatus");
const worldClock = document.getElementById("worldClock");
const worldTimeSelect = document.getElementById("worldTimeSelect");

// Initialize 3D Pixel-Art Game Renderer
const renderer = new PixelGameRenderer(canvas);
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

// Spawn Drivable Retro 3D Sports Coupe
const car = new PlayerCar();
renderer.scene.add(car.group);

const remotePlayers = new RemotePlayersManager(renderer.scene);

// Ambient road traffic: pure-JS simulation + 3D car meshes.
const trafficGraph = buildRoadLaneGraph();
const trafficVehicles = spawnTrafficFleet(24, trafficGraph);
const trafficRenderer = new TrafficRenderer(renderer.scene);
trafficRenderer.sync(trafficVehicles);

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
    }
  },
  onSnapshot(msg, pendingInputs) {
    if (!localTimeOverride) dayNight.setWorldTime(msg.worldTime);
    car.reconcile(msg.self, pendingInputs, world.colliders);
    remotePlayers.applySnapshot(msg.players);
  },
});
net.connect();

statsOut.textContent = `${world.buildingCount} Buildings • ${world.parkedCarCount} Parked • ${trafficVehicles.length} Traffic`;

// Input state
const input = {
  up: false,
  down: false,
  left: false,
  right: false,
  brake: false,
};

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
  const k = e.key.toLowerCase();
  if (k === "w" || k === "arrowup") input.up = true;
  if (k === "s" || k === "arrowdown") input.down = true;
  if (k === "a" || k === "arrowleft") input.left = true;
  if (k === "d" || k === "arrowright") input.right = true;
  if (k === " ") input.brake = true;
  if (k === "m") {
    setCameraMode(renderer.mode === "follow" ? "overview" : "follow");
  }
});

window.addEventListener("keyup", (e) => {
  const k = e.key.toLowerCase();
  if (k === "w" || k === "arrowup") input.up = false;
  if (k === "s" || k === "arrowdown") input.down = false;
  if (k === "a" || k === "arrowleft") input.left = false;
  if (k === "d" || k === "arrowright") input.right = false;
  if (k === " ") input.brake = false;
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

  const [px, py] = worldToMap(car.x, car.z);

  mmCtx.save();
  mmCtx.translate(px, py);
  mmCtx.rotate(-car.heading + Math.PI);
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

  car.update(dt, input, world.colliders);

  stepTraffic(trafficVehicles, trafficGraph, dt, [
    { id: "player", x: car.x, z: car.z, heading: car.heading, speed: car.speed },
  ]);
  trafficRenderer.sync(trafficVehicles);

  if (net.isOnline) {
    netSendAccum += dt;
    while (netSendAccum >= NET_INPUT_STEP) {
      net.sendInput(input, NET_INPUT_STEP);
      netSendAccum -= NET_INPUT_STEP;
    }
  } else {
    netSendAccum = 0;
  }

  remotePlayers.update(dt);
  const timeState = dayNight.update(dt);
  const minutes = Math.floor(timeState.worldTime * 24 * 60) % (24 * 60);
  worldClock.textContent = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  renderer.updateCamera(car.x, car.z, dt);
  renderer.render();

  speedOut.textContent = Math.round(Math.abs(car.speed) * 2.4);
  drawMinimapOverlay();
}

requestAnimationFrame(tick);
