import * as THREE from "three";
import { CAR_CATALOG, CAR_ORDER, buildCar } from "./builders.js";
import { PixelCarRenderer } from "./renderer.js";
import { createPixelMaterial, createRoadCheckerTexture } from "./textures.js";

const canvas = document.getElementById("viewport");
const renderer = new PixelCarRenderer(canvas, {
  pixelScale: 3,
  outlineStrength: 0.85,
  frustumHalfH: 4.1,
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
 * Builds the checkered asphalt road pad + raised sidewalk curb matching cars.png.
 */
function buildCheckeredRoadPad() {
  const padGroup = new THREE.Group();
  padGroup.name = "CheckeredRoadPad";

  // Main checkered asphalt road pad
  const roadTex = createRoadCheckerTexture("#727376", "#808184");
  const roadW = 28;
  const roadD = 28;
  roadTex.repeat.set(roadW / 1.9, roadD / 1.9);

  const roadMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(roadW, roadD),
    createPixelMaterial(roadTex)
  );
  roadMesh.rotation.x = -Math.PI * 0.5;
  roadMesh.position.set(2.5, 0, 0);
  roadMesh.receiveShadow = true;
  padGroup.add(roadMesh);

  // Raised sidewalk curb running along Z behind the parked cars
  const curbMat = createPixelMaterial("#c2c3c6");
  const curbMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, roadD), curbMat);
  curbMesh.position.set(-2.72, 0.07, 0);
  curbMesh.castShadow = true;
  curbMesh.receiveShadow = true;
  padGroup.add(curbMesh);

  // Checkered light-grey sidewalk plaza behind the curb
  const sideTex = createRoadCheckerTexture("#9c9da0", "#acadb0");
  const sideW = 10;
  sideTex.repeat.set(sideW / 1.9, roadD / 1.9);
  const sidewalkMesh = new THREE.Mesh(
    new THREE.BoxGeometry(sideW, 0.12, roadD),
    createPixelMaterial(sideTex)
  );
  sidewalkMesh.position.set(-2.93 - sideW * 0.5, 0.06, 0);
  sidewalkMesh.receiveShadow = true;
  padGroup.add(sidewalkMesh);

  // Subtle white/light-grey checkered plaza accent stripe like top of cars.png
  const stripeTex = createRoadCheckerTexture("#d9dade", "#9e9fa3");
  stripeTex.repeat.set(sideW / 1.9, 1);
  const stripeMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(sideW, 1.9),
    createPixelMaterial(stripeTex)
  );
  stripeMesh.rotation.x = -Math.PI * 0.5;
  stripeMesh.position.set(-2.93 - sideW * 0.5, 0.123, -4.6);
  stripeMesh.receiveShadow = true;
  padGroup.add(stripeMesh);

  return padGroup;
}

const roadPad = buildCheckeredRoadPad();
renderer.scene.add(roadPad);

// Spawn all 5 cars lined up side-by-side from bottom-left (+Z) to top-right (-Z)
const CAR_SPACING = 2.35;
const carEntries = [];

CAR_ORDER.forEach((carId, idx) => {
  const built = buildCar(carId);
  const zPos = (2 - idx) * CAR_SPACING;
  built.group.position.set(0, 0, zPos);
  renderer.scene.add(built.group);
  carEntries.push({
    ...built,
    index: idx,
    zPos,
  });
});

// Populate focus selector & interactive legend
const allOpt = document.createElement("option");
allOpt.value = "all";
allOpt.textContent = "All 5 Cars (Lineup)";
els.focusSelect.appendChild(allOpt);

CAR_CATALOG.forEach((item, idx) => {
  const opt = document.createElement("option");
  opt.value = String(idx);
  opt.textContent = item.label;
  els.focusSelect.appendChild(opt);

  const btn = document.createElement("button");
  btn.className = "car-chip";
  btn.dataset.carIndex = String(idx);
  btn.innerHTML = `<span class="swatch" style="background:${item.color}"></span><span>${item.label}</span>`;
  btn.addEventListener("click", () => focusTarget(String(idx)));
  els.carList.appendChild(btn);
});

function focusTarget(val) {
  els.focusSelect.value = val;
  document.querySelectorAll(".car-chip").forEach((chip) => {
    chip.classList.toggle("active", chip.dataset.carIndex === val);
  });

  if (val === "all") {
    els.carTitle.textContent = "Cozy Pixel Cars (1–5 Lineup)";
    renderer.setFocus(new THREE.Vector3(0, 0.45, 0), 1.0);
  } else {
    const idx = Number(val);
    const entry = carEntries[idx];
    if (!entry) return;
    els.carTitle.textContent = entry.meta.label;
    renderer.setFocus(new THREE.Vector3(0, 0.52, entry.zPos), 2.15);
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
