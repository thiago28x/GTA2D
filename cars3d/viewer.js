import * as THREE from "three";
import { CAR_CATALOG, CAR_ORDER, buildCar } from "./builders.js";
import { VEHICLE_SPECS, getVehicleSpec } from "../shared/vehicle-catalog.js";
import { VehicleSuspension } from "../game3d/suspension.js";
import {
  applySeatedRiderTransform,
  getSeatedRiderPose,
  isSeatedOpenVehicle,
} from "../game3d/seated-rider.js";
import { buildNpc, generateRandomNpcConfig } from "../npcs3d/index.js";
import { PixelCarRenderer } from "./renderer.js";
import { createPixelMaterial, createRoadCheckerTexture } from "./textures.js";

const canvas = document.getElementById("viewport");
const renderer = new PixelCarRenderer(canvas, {
  pixelScale: 3,
  outlineStrength: 0.85,
  frustumHalfH: 9.2,
  sunAngle: 120,
  background: "#76777a",
});

const els = {
  carTitle: document.getElementById("carTitle"),
  hudHint: document.getElementById("hudHint"),
  focusSelect: document.getElementById("focusSelect"),
  rngPixel: document.getElementById("rngPixel"),
  valPixel: document.getElementById("valPixel"),
  rngOutline: document.getElementById("rngOutline"),
  valOutline: document.getElementById("valOutline"),
  rngSun: document.getElementById("rngSun"),
  valSun: document.getElementById("valSun"),
  carList: document.getElementById("carList"),
};

/**
 * Builds the checkered asphalt road pad + raised sidewalk curb matching the reference showcase.
 */
function buildCheckeredRoadPad() {
  const padGroup = new THREE.Group();
  padGroup.name = "CheckeredRoadPad";

  const roadTex = createRoadCheckerTexture("#727376", "#808184");
  const roadW = 68;
  const roadD = 64;
  roadTex.repeat.set(roadW / 1.9, roadD / 1.9);

  const roadMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(roadW, roadD),
    createPixelMaterial(roadTex)
  );
  roadMesh.rotation.x = -Math.PI * 0.5;
  roadMesh.position.set(19, 0, 0);
  roadMesh.receiveShadow = true;
  padGroup.add(roadMesh);

  const curbMat = createPixelMaterial("#c2c3c6");
  const curbMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, roadD), curbMat);
  curbMesh.position.set(-4.2, 0.07, 0);
  curbMesh.castShadow = true;
  curbMesh.receiveShadow = true;
  padGroup.add(curbMesh);

  const sideTex = createRoadCheckerTexture("#9c9da0", "#acadb0");
  const sideW = 12;
  sideTex.repeat.set(sideW / 1.9, roadD / 1.9);
  const sidewalkMesh = new THREE.Mesh(
    new THREE.BoxGeometry(sideW, 0.12, roadD),
    createPixelMaterial(sideTex)
  );
  sidewalkMesh.position.set(-4.41 - sideW * 0.5, 0.06, 0);
  sidewalkMesh.receiveShadow = true;
  padGroup.add(sidewalkMesh);

  return padGroup;
}

const roadPad = buildCheckeredRoadPad();
renderer.scene.add(roadPad);

// Arrange the 26 cars in two clean parallel rows, then the special vehicles
// (#27-58) in rows of 8 with wider spacing so rotors, wings, masts and
// trailers don't overlap their neighbours.
const PER_ROW = 13;
const ROW_SPACING_X = 7.2;
const CAR_SPACING_Z = 2.55;
const SPECIAL_PER_ROW = 8;
const SPECIAL_SPACING_X = 8.4;
const SPECIAL_SPACING_Z = 4.0;
const carEntries = [];

CAR_ORDER.forEach((carId, idx) => {
  const built = buildCar(carId, { forwardAxis: "z" });
  const spec = getVehicleSpec(carId);
  let xPos;
  let zPos;
  if (idx < PER_ROW * 2) {
    const row = Math.floor(idx / PER_ROW);
    const col = idx % PER_ROW;
    xPos = row * ROW_SPACING_X;
    zPos = ((PER_ROW - 1) * 0.5 - col) * CAR_SPACING_Z;
  } else {
    const sIdx = idx - PER_ROW * 2;
    const row = Math.floor(sIdx / SPECIAL_PER_ROW);
    const col = sIdx % SPECIAL_PER_ROW;
    xPos = 2 * ROW_SPACING_X + row * SPECIAL_SPACING_X;
    zPos = ((SPECIAL_PER_ROW - 1) * 0.5 - col) * SPECIAL_SPACING_Z;
  }
  const homeHeading = Math.PI * 0.5;
  built.group.position.set(xPos, 0, zPos);
  built.group.rotation.y = homeHeading;
  renderer.scene.add(built.group);
  carEntries.push({
    ...built,
    carId,
    spec,
    suspension: new VehicleSuspension(spec.suspension),
    index: idx,
    homeX: xPos,
    homeZ: zPos,
    homeHeading,
    xPos,
    zPos,
    x: xPos,
    z: zPos,
    groundY: 0,
    heading: homeHeading,
    speed: 0,
    prevSpeed: 0,
  });
});

// Expand shadow frustum to cover the full 2-row lineup
renderer.sunLight.shadow.camera.left = -42;
renderer.sunLight.shadow.camera.right = 42;
renderer.sunLight.shadow.camera.top = 42;
renderer.sunLight.shadow.camera.bottom = -42;
renderer.sunLight.shadow.camera.updateProjectionMatrix();

const allOpt = document.createElement("option");
allOpt.value = "all";
allOpt.textContent = `All ${CAR_ORDER.length} Vehicles (Lineup)`;
els.focusSelect.appendChild(allOpt);

/**
 * Renders the authoritative catalog stats on each studio chip so it's obvious
 * at a glance which models are wired into gameplay (and which are missing).
 */
// Thresholds follow the catalog's actual rarityWeight distribution (quartiles):
// 3.8 / 2.5 / 1.5. Higher weight means the model spawns more often.
function rarityClass(weight) {
  if (weight >= 3.8) return "rar-high";
  if (weight >= 2.5) return "rar-mid";
  if (weight >= 1.5) return "rar-low";
  return "rar-min";
}

function catalogStatsHtml(carId) {
  const spec = VEHICLE_SPECS[carId];
  if (!spec || spec.id !== carId) {
    return `<span class="car-chip-stats tier-missing">NOT IN VEHICLE CATALOG</span>`;
  }

  const pools = Array.isArray(spec.pools) && spec.pools.length ? spec.pools.join(" / ") : "none";
  return [
    `<span class="car-chip-stats ${rarityClass(spec.rarityWeight)}">rarity ${spec.rarityWeight}</span>`,
    `<span class="car-chip-stats">${spec.category} &middot; HP ${spec.maxHp} &middot; ${spec.mass}t</span>`,
    `<span class="car-chip-pools">${pools}</span>`,
  ].join("");
}

CAR_CATALOG.forEach((item, idx) => {
  const opt = document.createElement("option");
  opt.value = String(idx);
  opt.textContent = item.label;
  els.focusSelect.appendChild(opt);

  const btn = document.createElement("button");
  btn.className = "car-chip";
  btn.dataset.carIndex = String(idx);
  btn.innerHTML = [
    `<span class="swatch" style="background:${item.color}"></span>`,
    `<span class="car-chip-body">`,
    `<span class="car-chip-label">${item.label}</span>`,
    catalogStatsHtml(item.id),
    `</span>`,
  ].join("");
  btn.addEventListener("click", () => {
    btn.blur();
    focusTarget(String(idx));
  });
  els.carList.appendChild(btn);
});

const driveKeys = {
  up: false,
  down: false,
  left: false,
  right: false,
  brake: false,
};

let activeEntry = null;
let riderNpc = null;
let riderAnimPhase = 0;

function clearRider() {
  if (!riderNpc) return;
  renderer.scene.remove(riderNpc.group);
  riderNpc.dispose();
  riderNpc = null;
}

function resetEntryPose(entry) {
  if (!entry) return;
  entry.x = entry.homeX;
  entry.z = entry.homeZ;
  entry.heading = entry.homeHeading;
  entry.speed = 0;
  entry.prevSpeed = 0;
  entry.suspension.pitch = 0;
  entry.suspension.pitchVel = 0;
  entry.suspension.roll = 0;
  entry.suspension.rollVel = 0;
  entry.suspension.bounceY = 0;
  entry.suspension.bounceVel = 0;
  entry.suspension.steerVisual = 0;
  entry.suspension.kickstandT = 0;
  entry.suspension.applyToMesh(entry.bodyGroup, "x");
  entry.suspension.animateKickstand(entry.kickstand, 0, 1);
  entry.group.position.set(entry.x, entry.groundY, entry.z);
  entry.group.rotation.y = entry.heading;
}

function mountRandomNpc(entry) {
  clearRider();
  if (!entry || !isSeatedOpenVehicle(entry)) return;
  const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  const cfg = generateRandomNpcConfig(seed);
  riderNpc = buildNpc(cfg);
  riderAnimPhase = 0;
  const pose = getSeatedRiderPose(entry, entry.speed, 0);
  if (pose) {
    riderNpc.setPose(pose.state, 0, pose);
  }
  renderer.scene.add(riderNpc.group);
  applySeatedRiderTransform(riderNpc.group, entry);
}

function stepStudioDrive(entry, dt) {
  const spec = entry.spec || {};
  const maxSpeed = spec.maxSpeed ?? 22;
  const reverseMax = spec.reverseMax ?? -8;
  const accel = spec.accel ?? 18;
  const brakeDecel = spec.brakeDecel ?? 30;
  const drag = spec.drag ?? 6.5;
  const turnRate = spec.turnRate ?? 2.4;

  const throttle = (driveKeys.up ? 1 : 0) - (driveKeys.down ? 1 : 0);
  const steer = (driveKeys.left ? 1 : 0) - (driveKeys.right ? 1 : 0);

  entry.prevSpeed = entry.speed;

  if (driveKeys.brake) {
    const decel = brakeDecel * dt;
    if (Math.abs(entry.speed) <= decel) {
      entry.speed = 0;
    } else {
      entry.speed -= Math.sign(entry.speed) * decel;
    }
  } else if (throttle > 0) {
    if (entry.speed < 0) {
      entry.speed += brakeDecel * dt;
    } else {
      entry.speed = Math.min(maxSpeed, entry.speed + accel * dt);
    }
  } else if (throttle < 0) {
    if (entry.speed > 0) {
      entry.speed -= brakeDecel * dt;
    } else {
      entry.speed = Math.max(reverseMax, entry.speed - accel * 0.7 * dt);
    }
  } else if (Math.abs(entry.speed) > 0.01) {
    const loss = drag * dt;
    if (Math.abs(entry.speed) <= loss) {
      entry.speed = 0;
    } else {
      entry.speed -= Math.sign(entry.speed) * loss;
    }
  } else {
    entry.speed = 0;
  }

  const absSpeed = Math.abs(entry.speed);
  if (steer !== 0 && absSpeed > 0.08) {
    const dir = entry.speed >= 0 ? 1 : -1;
    const speedFactor = Math.min(1, 0.35 + absSpeed / 8);
    entry.heading += steer * turnRate * speedFactor * dir * dt;
  }

  entry.x = Math.max(-10, Math.min(50, entry.x + Math.sin(entry.heading) * entry.speed * dt));
  entry.z = Math.max(-30, Math.min(30, entry.z + Math.cos(entry.heading) * entry.speed * dt));

  entry.suspension.update(dt, {
    speed: entry.speed,
    prevSpeed: entry.prevSpeed,
    steer,
    throttle,
    brake: driveKeys.brake,
  });
  entry.suspension.applyToMesh(entry.bodyGroup, "x");
  entry.suspension.animateWheels(entry.wheels, entry.speed, dt);
  entry.suspension.animateKickstand(entry.kickstand, entry.speed, dt);

  entry.group.position.set(entry.x, entry.groundY, entry.z);
  entry.group.rotation.y = entry.heading;

  if (riderNpc) {
    const pose = getSeatedRiderPose(entry, entry.speed, steer);
    if (pose) {
      const rate = pose.isIdle ? 1.8 : 3.2 + Math.min(4.0, pose.speed * 0.14);
      riderAnimPhase = (riderAnimPhase + dt * rate) % (Math.PI * 2);
      riderNpc.setPose(pose.state, riderAnimPhase, pose);
    }
    applySeatedRiderTransform(riderNpc.group, entry);
  }
}

function setDriveKey(code, key, pressed) {
  const k = key.toLowerCase();
  if (k === "w" || code === "ArrowUp") {
    driveKeys.up = pressed;
    return true;
  }
  if (k === "s" || code === "ArrowDown") {
    driveKeys.down = pressed;
    return true;
  }
  if (k === "a" || code === "ArrowLeft") {
    driveKeys.left = pressed;
    return true;
  }
  if (k === "d" || code === "ArrowRight") {
    driveKeys.right = pressed;
    return true;
  }
  if (code === "Space") {
    driveKeys.brake = pressed;
    return true;
  }
  return false;
}

window.addEventListener("keydown", (e) => {
  if (!activeEntry) return;
  const tag = e.target?.tagName;
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
  if (e.key.toLowerCase() === "r" && !e.repeat) {
    resetEntryPose(activeEntry);
    if (riderNpc) {
      applySeatedRiderTransform(riderNpc.group, activeEntry);
    }
    return;
  }
  if (setDriveKey(e.code, e.key, true)) {
    e.preventDefault();
  }
});

window.addEventListener("keyup", (e) => {
  setDriveKey(e.code, e.key, false);
});

window.addEventListener("blur", () => {
  driveKeys.up = false;
  driveKeys.down = false;
  driveKeys.left = false;
  driveKeys.right = false;
  driveKeys.brake = false;
});

function focusTarget(val) {
  els.focusSelect.value = val;
  document.querySelectorAll(".car-chip").forEach((chip) => {
    chip.classList.toggle("active", chip.dataset.carIndex === val);
  });

  if (activeEntry && String(activeEntry.index) !== val) {
    resetEntryPose(activeEntry);
  }

  if (val === "all") {
    activeEntry = null;
    clearRider();
    carEntries.forEach((e) => {
      e.group.visible = true;
    });
    els.carTitle.textContent = `Cozy Pixel Vehicles (1–${CAR_ORDER.length} Roster)`;
    if (els.hudHint) els.hudHint.textContent = "Drag to orbit • Scroll to zoom";
    renderer.setFocus(new THREE.Vector3(19, 0.5, 0), 0.36);
  } else {
    const idx = Number(val);
    const entry = carEntries[idx];
    if (!entry) return;
    activeEntry = entry;
    carEntries.forEach((e) => {
      e.group.visible = e.index === idx;
    });
    mountRandomNpc(entry);
    els.carTitle.textContent = entry.meta.label;
    if (els.hudHint) {
      els.hudHint.textContent = "WASD / Arrows drive • Space brake • R reset • Drag orbit • Scroll zoom";
    }
    // Big specials (helicopter rotor, seaplane wingspan) need a wider frame
    const size = Math.max(entry.meta.length, entry.meta.width, entry.meta.height * 1.15);
    const zoom = size > 3.5 ? 1.8 : size > 2.4 ? 2.6 : 3.3;
    renderer.setFocus(new THREE.Vector3(entry.x, Math.max(0.65, entry.meta.height * 0.45), entry.z), zoom);
  }
}

els.focusSelect.addEventListener("change", () => {
  focusTarget(els.focusSelect.value);
});

els.rngPixel.addEventListener("input", () => {
  const v = Number(els.rngPixel.value);
  els.valPixel.textContent = v;
  renderer.setPixelScale(v);
});

els.rngOutline.addEventListener("input", () => {
  const v = Number(els.rngOutline.value);
  els.valOutline.textContent = v;
  renderer.setOutlineStrength(v / 100);
});

els.rngSun.addEventListener("input", () => {
  const v = Number(els.rngSun.value);
  els.valSun.textContent = v;
  renderer.setSunAngle(v);
});

document.querySelectorAll("[data-iso]").forEach((btn) => {
  btn.addEventListener("click", () => {
    renderer.snapIso(Number(btn.dataset.iso));
  });
});

window.addEventListener("resize", () => {
  renderer.resize();
  renderer.render();
});

focusTarget("all");
renderer.render();

let lastFrameAt = performance.now();
function animateStudio(now) {
  requestAnimationFrame(animateStudio);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameAt) / 1000));
  lastFrameAt = now;

  if (!activeEntry) return;
  stepStudioDrive(activeEntry, dt);
  renderer.target.x += (activeEntry.x - renderer.target.x) * Math.min(1, dt * 10);
  renderer.target.z += (activeEntry.z - renderer.target.z) * Math.min(1, dt * 10);
  renderer._updateCamera();
  renderer.render();
}
requestAnimationFrame(animateStudio);
