import * as THREE from "three";
import { CAR_CATALOG, CAR_ORDER, buildCar } from "./builders.js";
import { VEHICLE_SPECS } from "../shared/vehicle-catalog.js";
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
  const built = buildCar(carId);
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
  built.group.position.set(xPos, 0, zPos);
  renderer.scene.add(built.group);
  carEntries.push({
    ...built,
    index: idx,
    xPos,
    zPos,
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
  btn.addEventListener("click", () => focusTarget(String(idx)));
  els.carList.appendChild(btn);
});

function focusTarget(val) {
  els.focusSelect.value = val;
  document.querySelectorAll(".car-chip").forEach((chip) => {
    chip.classList.toggle("active", chip.dataset.carIndex === val);
  });

  if (val === "all") {
    els.carTitle.textContent = `Cozy Pixel Vehicles (1–${CAR_ORDER.length} Roster)`;
    renderer.setFocus(new THREE.Vector3(19, 0.5, 0), 0.36);
  } else {
    const idx = Number(val);
    const entry = carEntries[idx];
    if (!entry) return;
    els.carTitle.textContent = entry.meta.label;
    // Big specials (helicopter rotor, seaplane wingspan) need a wider frame
    const size = Math.max(entry.meta.length, entry.meta.width, entry.meta.height * 1.15);
    const zoom = size > 3.5 ? 1.8 : size > 2.4 ? 2.6 : 3.3;
    renderer.setFocus(new THREE.Vector3(entry.xPos, Math.max(0.65, entry.meta.height * 0.45), entry.zPos), zoom);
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
