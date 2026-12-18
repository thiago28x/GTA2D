import { randomBuildingSeed } from "./building-options.js";
import {
  PALETTES,
  PRESETS,
  BUILDING_CATEGORIES,
  generateRecipeFromSeed,
  buildProceduralHouse,
} from "./generator.js";
import { PixelBuildingRenderer } from "./renderer.js";
import { STREET_PROP_ROSTER, streetPropById } from "./street-props.js";
import { buildNpc } from "../npcs3d/builders.js";
import { NPC_PRESETS_BY_ID } from "../npcs3d/presets.js";
import * as THREE from "three";

const canvas = document.getElementById("viewport");
const renderer = new PixelBuildingRenderer(canvas);

const els = {
  title: document.getElementById("houseTitle"),
  presetSelect: document.getElementById("presetSelect"),
  buildingMenu: document.getElementById("buildingMenu"),
  buildingMenuList: document.getElementById("buildingMenuList"),
  openBuildingMenu: document.getElementById("openBuildingMenu"),
  closeBuildingMenu: document.getElementById("closeBuildingMenu"),
  paletteSelect: document.getElementById("paletteSelect"),
  propSelect: document.getElementById("propSelect"),
  seedInput: document.getElementById("seedInput"),
  randomStyleBtn: document.getElementById("randomStyleBtn"),
  randomAnyBtn: document.getElementById("randomAnyBtn"),
  signSection: document.getElementById("signSection"),
  signTextInput: document.getElementById("signTextInput"),
  chkSideWing: document.getElementById("chkSideWing"),
  chkCarport: document.getElementById("chkCarport"),
  chkAwning: document.getElementById("chkAwning"),
  chkShutters: document.getElementById("chkShutters"),
  chkAC: document.getElementById("chkAC"),
  chkSkylight: document.getElementById("chkSkylight"),
  chkChimney: document.getElementById("chkChimney"),
  chkAntenna: document.getElementById("chkAntenna"),
  chkTank: document.getElementById("chkTank"),
  chkYard: document.getElementById("chkYard"),
  scaleSection: document.getElementById("scaleSection"),
  rngBuildingScale: document.getElementById("rngBuildingScale"),
  valBuildingScale: document.getElementById("valBuildingScale"),
  saveBuildingScaleBtn: document.getElementById("saveBuildingScaleBtn"),
  buildingScaleStatus: document.getElementById("buildingScaleStatus"),
  wrapSideWing: document.getElementById("wrapSideWing"),
  wrapCarport: document.getElementById("wrapCarport"),
  wrapAwning: document.getElementById("wrapAwning"),
  wrapShutters: document.getElementById("wrapShutters"),
  wrapAC: document.getElementById("wrapAC"),
  wrapSkylight: document.getElementById("wrapSkylight"),
  wrapChimney: document.getElementById("wrapChimney"),
  wrapAntenna: document.getElementById("wrapAntenna"),
  wrapTank: document.getElementById("wrapTank"),
  rngPixel: document.getElementById("rngPixel"),
  valPixel: document.getElementById("valPixel"),
  rngOutline: document.getElementById("rngOutline"),
  valOutline: document.getElementById("valOutline"),
  rngSun: document.getElementById("rngSun"),
  valSun: document.getElementById("valSun"),
  copyJsonBtn: document.getElementById("copyJsonBtn"),
};

// Populate preset dropdown grouped by BUILDING_CATEGORIES (defaulting to Ref #6)
for (const cat of BUILDING_CATEGORIES) {
  const groupEl = document.createElement("optgroup");
  groupEl.label = cat.label;
  const categoryEl = document.createElement("section");
  categoryEl.className = "building-menu-category";
  const headingEl = document.createElement("h3");
  headingEl.textContent = cat.label;
  const listEl = document.createElement("div");
  listEl.className = "building-menu-list";
  categoryEl.append(headingEl, listEl);

  for (const [key, preset] of Object.entries(PRESETS)) {
    if (preset.category !== cat.id) continue;
    const opt = document.createElement("option");
    opt.value = key;
    opt.textContent = preset.label;
    groupEl.appendChild(opt);

    const buildingButton = document.createElement("button");
    buildingButton.type = "button";
    buildingButton.dataset.building = key;
    buildingButton.textContent = preset.label;
    buildingButton.addEventListener("click", () => {
      els.presetSelect.value = key;
      els.presetSelect.dispatchEvent(new Event("change"));
    });
    listEl.appendChild(buildingButton);
  }
  if (groupEl.children.length > 0) {
    els.presetSelect.appendChild(groupEl);
    els.buildingMenuList.appendChild(categoryEl);
  }
}
els.presetSelect.value = "ref6";

function setBuildingMenuOpen(isOpen) {
  els.buildingMenu.classList.toggle("hidden", !isOpen);
  els.buildingMenu.setAttribute("aria-hidden", String(!isOpen));
  els.openBuildingMenu.classList.toggle("hidden", isOpen);
  els.openBuildingMenu.setAttribute("aria-expanded", String(isOpen));
}

function syncBuildingMenuSelection(key) {
  els.buildingMenuList.querySelectorAll("[data-building]").forEach((button) => {
    if (button.dataset.building === key) {
      button.setAttribute("aria-current", "true");
    } else {
      button.removeAttribute("aria-current");
    }
  });
}

els.openBuildingMenu.addEventListener("click", () => setBuildingMenuOpen(true));
els.closeBuildingMenu.addEventListener("click", () => setBuildingMenuOpen(false));
setBuildingMenuOpen(true);
syncBuildingMenuSelection(els.presetSelect.value);

for (const [key, pal] of Object.entries(PALETTES)) {
  const opt = document.createElement("option");
  opt.value = key;
  opt.textContent = pal.name;
  els.paletteSelect.appendChild(opt);
}

// Street props roster, grouped by category; empty value = back to the house
{
  const houseOpt = document.createElement("option");
  houseOpt.value = "";
  houseOpt.textContent = "— House (no prop) —";
  els.propSelect.appendChild(houseOpt);
  for (const section of STREET_PROP_ROSTER) {
    const group = document.createElement("optgroup");
    group.label = section.category;
    for (const item of section.items) {
      const opt = document.createElement("option");
      opt.value = item.id;
      opt.textContent = item.label;
      group.appendChild(opt);
    }
    els.propSelect.appendChild(group);
  }
}

let currentRecipe = structuredClone(PRESETS.ref6);
let currentBuild = null;
const SCALE_STORAGE_KEY = "buildings3d.saved-scales";

function setBuildingScaleStatus(message, isError = false) {
  els.buildingScaleStatus.textContent = message;
  els.buildingScaleStatus.classList.toggle("error", isError);
}

function readBuildingScaleOverrides() {
  const saved = window.localStorage.getItem(SCALE_STORAGE_KEY);
  if (saved === null) return {};
  const overrides = JSON.parse(saved);
  if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) {
    throw new Error("Saved scale data is not a building map.");
  }
  return overrides;
}

function loadSavedBuildingScale(recipe, presetKey) {
  try {
    const savedScale = readBuildingScaleOverrides()[presetKey];
    if (savedScale === undefined) {
      setBuildingScaleStatus("");
      return;
    }
    if (!Number.isFinite(savedScale) || savedScale < 0.5 || savedScale > 2) {
      throw new RangeError(`Saved scale for ${presetKey} must be between 50% and 200%.`);
    }
    recipe.modelScale = savedScale;
    setBuildingScaleStatus(`Loaded saved scale (${Math.round(savedScale * 100)}%).`);
  } catch (error) {
    setBuildingScaleStatus(`Could not load saved scale: ${error.message}`, true);
  }
}

loadSavedBuildingScale(currentRecipe, els.presetSelect.value);

const scaleReferenceNpc = buildNpc(NPC_PRESETS_BY_ID.jason_coastal);
scaleReferenceNpc.setPose("idle", 0);
scaleReferenceNpc.group.name = "BuildingScaleReference";

function placeScaleReference(bounds) {
  scaleReferenceNpc.group.position.set(bounds.max.x + 0.7, 0, bounds.max.z + 0.7);
}

function fitViewToBounds(bounds) {
  const center = bounds.getCenter(new THREE.Vector3());
  const radius = bounds.getSize(new THREE.Vector3()).length() / 2 + 0.6;
  const aspect = renderer.canvas.clientWidth / Math.max(1, renderer.canvas.clientHeight);
  const zoom = Math.max(0.55, Math.min(2.4, (5.8 * Math.min(1, aspect)) / radius));
  renderer.setView(zoom, center.y, center.x, center.z);
}

function showHouseView() {
  renderer.scene.add(currentBuild.group, scaleReferenceNpc.group);
  setVisible(els.scaleSection, true);
  const bounds = new THREE.Box3().setFromObject(currentBuild.group);
  placeScaleReference(bounds);
  bounds.union(new THREE.Box3().setFromObject(scaleReferenceNpc.group));
  fitViewToBounds(bounds);
}

function setVisible(el, show) {
  el.classList.toggle("hidden", !show);
}

function syncUIFromRecipe(recipe) {
  const arch = recipe.archetype || "bungalow";
  els.title.textContent = recipe.label;
  els.seedInput.value = recipe.seed;
  const modelScale = recipe.modelScale ?? 1;
  els.rngBuildingScale.value = String(Math.round(modelScale * 100));
  els.valBuildingScale.textContent = String(Math.round(modelScale * 100));

  // Show/hide archetype-specific controls cleanly
  setVisible(
    els.signSection,
    arch === "roadsideStand" || arch === "redbanMarina" || arch === "commercialHall" || arch === "civicStation"
  );
  if (arch === "roadsideStand") {
    els.signTextInput.value = recipe.stand?.signText || "HONEY";
  } else if (arch === "redbanMarina") {
    els.signTextInput.value = recipe.marina?.signText || "REDBAN";
  } else if (arch === "commercialHall") {
    els.signTextInput.value = recipe.commercial?.signText || "MARKET";
  } else if (arch === "civicStation") {
    els.signTextInput.value = recipe.civic?.signText || "POLICE";
  }

  setVisible(els.wrapSideWing, arch === "bungalow");
  setVisible(els.wrapCarport, arch === "bungalow");
  setVisible(els.wrapShutters, arch === "bungalow");
  setVisible(els.wrapTank, arch === "bungalow");
  setVisible(els.wrapAwning, arch === "bungalow" || arch === "porchCottage" || arch === "roadsideStand");
  setVisible(els.wrapAC, arch !== "roadsideStand");
  setVisible(els.wrapSkylight, arch === "bungalow" || arch === "stiltHouse");
  setVisible(els.wrapChimney, arch === "bungalow" || arch === "porchCottage");
  setVisible(els.wrapAntenna, arch === "bungalow" || arch === "porchCottage");

  els.chkSideWing.checked = Boolean(recipe.sideWing?.enabled);
  els.chkCarport.checked = Boolean(recipe.carport?.enabled);
  els.chkAwning.checked = Boolean(recipe.features?.doorAwning);
  els.chkShutters.checked = Boolean(recipe.features?.shutteredBay);
  els.chkAC.checked = Boolean(recipe.features?.acUnit);
  els.chkSkylight.checked = Boolean(recipe.features?.skylight);
  els.chkChimney.checked = Boolean(recipe.features?.chimney);
  els.chkAntenna.checked = Boolean(recipe.features?.tvAntenna);
  els.chkTank.checked = Boolean(recipe.features?.waterTank);
  els.chkYard.checked = Boolean(recipe.features?.yardBase);

  const palEntry = Object.entries(PALETTES).find(([, p]) => p.name === recipe.palette.name);
  if (palEntry) els.paletteSelect.value = palEntry[0];
}

let currentProp = null;

function clearProp() {
  if (currentProp) {
    renderer.scene.remove(currentProp);
    currentProp = null;
  }
}

function showProp(id) {
  const def = streetPropById.get(id);
  if (!def) return;
  clearProp();
  if (currentBuild) renderer.scene.remove(currentBuild.group);
  setVisible(els.scaleSection, false);

  // Sidewalk slab so the prop reads at street scale
  const display = new THREE.Group();
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.14, 3.4),
    new THREE.MeshLambertMaterial({ color: "#c9ced4" })
  );
  slab.position.y = -0.07;
  slab.receiveShadow = true;
  display.add(slab);
  const road = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.1, 1.3),
    new THREE.MeshLambertMaterial({ color: "#3c4149" })
  );
  road.position.set(0, -0.09, 2.35);
  road.receiveShadow = true;
  display.add(road);
  display.add(def.make());
  display.add(scaleReferenceNpc.group);
  scaleReferenceNpc.group.position.set(2.15, 0, 0.45);
  currentProp = display;
  renderer.scene.add(display);

  fitViewToBounds(new THREE.Box3().setFromObject(display));
  els.title.textContent = `${def.label} — ${def.category}`;
}

els.propSelect.addEventListener("change", () => {
  if (els.propSelect.value) {
    showProp(els.propSelect.value);
  } else {
    clearProp();
    if (currentBuild) showHouseView();
    els.title.textContent = currentRecipe.label;
  }
});

function rebuildHouse() {
  clearProp();
  els.propSelect.value = "";
  if (currentBuild) {
    renderer.scene.remove(currentBuild.group);
    currentBuild.dispose();
  }
  currentBuild = buildProceduralHouse(currentRecipe);
  showHouseView();
}

// Event handlers
els.rngBuildingScale.addEventListener("input", () => {
  const percentage = Number(els.rngBuildingScale.value);
  const modelScale = percentage / 100;
  currentRecipe.modelScale = modelScale;
  els.valBuildingScale.textContent = String(percentage);
  setBuildingScaleStatus("Unsaved scale changes.");
  if (currentBuild) {
    currentBuild.group.scale.setScalar(modelScale);
    showHouseView();
  }
});

els.saveBuildingScaleBtn.addEventListener("click", () => {
  try {
    const overrides = readBuildingScaleOverrides();
    const presetKey = els.presetSelect.value;
    overrides[presetKey] = currentRecipe.modelScale ?? 1;
    window.localStorage.setItem(SCALE_STORAGE_KEY, JSON.stringify(overrides));
    setBuildingScaleStatus(
      `Saved ${els.presetSelect.options[els.presetSelect.selectedIndex].textContent} in this browser.`
    );
  } catch (error) {
    setBuildingScaleStatus(`Could not save scale: ${error.message}`, true);
  }
});

els.presetSelect.addEventListener("change", () => {
  const key = els.presetSelect.value;
  currentRecipe = structuredClone(PRESETS[key]);
  loadSavedBuildingScale(currentRecipe, key);
  syncBuildingMenuSelection(key);
  syncUIFromRecipe(currentRecipe);
  rebuildHouse();
});

els.paletteSelect.addEventListener("change", () => {
  currentRecipe.palette = structuredClone(PALETTES[els.paletteSelect.value]);
  rebuildHouse();
});

els.signTextInput.addEventListener("input", () => {
  if (currentRecipe.stand) {
    currentRecipe.stand.signText = els.signTextInput.value || "SHOP";
    rebuildHouse();
  } else if (currentRecipe.marina) {
    currentRecipe.marina.signText = els.signTextInput.value || "REDBAN";
    rebuildHouse();
  }
});

els.randomStyleBtn.addEventListener("click", () => {
  const seed = randomBuildingSeed();
  const modelScale = currentRecipe.modelScale ?? 1;
  currentRecipe = generateRecipeFromSeed(seed, currentRecipe.archetype);
  currentRecipe.modelScale = modelScale;
  syncUIFromRecipe(currentRecipe);
  rebuildHouse();
});

els.randomAnyBtn.addEventListener("click", () => {
  const seed = randomBuildingSeed();
  currentRecipe = generateRecipeFromSeed(seed, null);
  syncUIFromRecipe(currentRecipe);
  rebuildHouse();
});

els.seedInput.addEventListener("change", () => {
  const seed = Math.max(1, parseInt(els.seedInput.value, 10) || 1);
  const modelScale = currentRecipe.modelScale ?? 1;
  currentRecipe = generateRecipeFromSeed(seed, currentRecipe.archetype);
  currentRecipe.modelScale = modelScale;
  syncUIFromRecipe(currentRecipe);
  rebuildHouse();
});

const toggleMap = [
  [els.chkSideWing, (v) => { if (currentRecipe.sideWing) currentRecipe.sideWing.enabled = v; }],
  [els.chkCarport, (v) => { if (currentRecipe.carport) currentRecipe.carport.enabled = v; }],
  [els.chkAwning, (v) => (currentRecipe.features.doorAwning = v)],
  [els.chkShutters, (v) => (currentRecipe.features.shutteredBay = v)],
  [els.chkAC, (v) => (currentRecipe.features.acUnit = v)],
  [els.chkSkylight, (v) => (currentRecipe.features.skylight = v)],
  [els.chkChimney, (v) => (currentRecipe.features.chimney = v)],
  [els.chkAntenna, (v) => (currentRecipe.features.tvAntenna = v)],
  [els.chkTank, (v) => (currentRecipe.features.waterTank = v)],
  [els.chkYard, (v) => (currentRecipe.features.yardBase = v)],
];

for (const [checkbox, setter] of toggleMap) {
  checkbox.addEventListener("change", () => {
    setter(checkbox.checked);
    rebuildHouse();
  });
}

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

els.copyJsonBtn.addEventListener("click", async () => {
  const json = JSON.stringify(currentRecipe, null, 2);
  try {
    await navigator.clipboard.writeText(json);
    els.copyJsonBtn.textContent = "Copied!";
    setTimeout(() => (els.copyJsonBtn.textContent = "Copy Recipe JSON"), 1400);
  } catch {
    console.log(json);
    els.copyJsonBtn.textContent = "Logged to Console";
    setTimeout(() => (els.copyJsonBtn.textContent = "Copy Recipe JSON"), 1400);
  }
});

window.addEventListener("resize", () => {
  renderer.resize();
  renderer.render();
});

// Initial build
syncUIFromRecipe(currentRecipe);
rebuildHouse();
