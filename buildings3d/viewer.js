import { GROCERY_TILE_COLORS } from "./variations.js";
import { soloEconomy } from "../game3d/solo-economy.js";
import { InteriorMenu, interiorFeedback } from "../game3d/interior-menu.js";
import { playerLoadout } from "../shared/weapons.js";
import { createVisit, interactInside } from "../shared/interior-service.js";
import { interactionAt, residentColliders } from "../shared/interior-life.js";
import { buildServiceInterior } from "../game3d/service-interior.js";
import { createInteriorFurnitureEditor } from "./interior-furniture-editor.js";
import { createExteriorFurnitureEditor } from "./exterior-furniture-editor.js";
import { InteriorWorld } from "../game3d/interior-world.js";
import { UserPlayer } from "../game3d/player.js";
import { resolveLookConfig } from "../shared/player-look.js";
import { SERVICE_INTERIORS, isServiceInterior, isLandmarkInterior } from "../shared/service-interiors.js";
import { interiorRoom, INTERIOR_TYPES, isHomeInterior } from "../shared/interiors.js";
import { updateNameTags } from "../game3d/nametag.js";
import { curatedHomePalettes, randomBuildingSeed, seedCuratedHome } from "./building-options.js";
import {
  PALETTES,
  PRESETS,
  generateRecipeFromSeed,
  buildProceduralHouse,
} from "./generator.js";
import { PixelBuildingRenderer } from "./renderer.js";
import { BuildingStudioSelection, editableBuildingSign } from "./studio-selection.js";
import { addOwnedPreviewStage, releasePreviewStage, createStudioRecipeUpdateQueue } from "./studio-draw-queue.js";
import { createBuildingParkingPreview } from "./parking-preview.js";
import { STREET_PROP_ROSTER, streetPropById } from "./street-props.js";
import { buildNpc } from "../npcs3d/builders.js";
import { NPC_PRESETS_BY_ID } from "../npcs3d/presets.js";
import { BUILDING_CATALOG_CATEGORIES, buildingCatalogCategory } from "./recipes.js";
import { HARBOR_ASSETS } from "../shared/rust-harbor.js";
import { buildHarborAsset } from "./archetypes/rustHarbor.js";
import { HARBOR_SHELVES, harborShelfLabel } from "../game3d/editor-menu-groups.js";
import { MANGROVE_ASSETS } from "../shared/mangrove-assets.js";
import { buildMangroveAsset } from "./archetypes/mangroveBay.js";
import { detailHouseRecipe, DETAILED_HOME_ARCHETYPES } from "./house-details.js";
import { PIER_PRESETS } from "../shared/island-math.js";
import { createPierObject } from "../game3d/pier.js";
import { createBoatRamp } from "../game3d/boat-ramp.js";
import { createBoatHull } from "./archetypes/redbanMarina.js";
import * as THREE from "three";
import {currentLanguage} from "../shared/ui-locale.js";
import {createFurnitureStudio} from "./furniture-studio.js";
import {AERO_AQUARIUM_ID,aeroAquariumPlan,getAeroAquariumAtmosphere,buildAeroAquariumInterior} from "./aquarium-aero-preview.js";

const canvas = document.getElementById("viewport");
const renderer = new PixelBuildingRenderer(canvas);

const els = {
  title: document.getElementById("houseTitle"),
  presetSelect: document.getElementById("presetSelect"),
  buildingMenu: document.getElementById("buildingMenu"),
  buildingMenuList: document.getElementById("buildingMenuList"),
  openBuildingMenu: document.getElementById("openBuildingMenu"),
  closeBuildingMenu: document.getElementById("closeBuildingMenu"),
  buildingMenuSearch: document.getElementById("buildingMenuSearch"),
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
  wrapYard: document.getElementById("wrapYard"),
  rngPixel: document.getElementById("rngPixel"),
  valPixel: document.getElementById("valPixel"),
  rngOutline: document.getElementById("rngOutline"),
  valOutline: document.getElementById("valOutline"),
  rngSun: document.getElementById("rngSun"),
  valSun: document.getElementById("valSun"),
  copyJsonBtn: document.getElementById("copyJsonBtn"),
};

// Populate the placement groups without changing the original zoning IDs.
for (const cat of BUILDING_CATALOG_CATEGORIES) {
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
    if (buildingCatalogCategory(preset) !== cat.id) continue;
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
// Rust Harbor assets (docks/warehouses/industry etc.) are spec-built, not
// recipes, so they were missing from this viewer while the map editor had
// them. Same shelf grouping as the editor palette.
{
  const shelfOrder = [...HARBOR_SHELVES.map(([label]) => label), "Signs & street details"];
  const buckets = new Map(shelfOrder.map((label) => [label, []]));
  for (const [id, spec] of Object.entries(HARBOR_ASSETS)) {
    buckets.get(harborShelfLabel(spec.kind)).push([id, spec]);
  }
  for (const label of shelfOrder) {
    const items = buckets.get(label);
    if (!items.length) continue;
    const groupEl = document.createElement("optgroup");
    groupEl.label = label;
    const categoryEl = document.createElement("section");
    categoryEl.className = "building-menu-category";
    const headingEl = document.createElement("h3");
    headingEl.textContent = `${label} (${items.length})`;
    const listEl = document.createElement("div");
    listEl.className = "building-menu-list";
    categoryEl.append(headingEl, listEl);
    for (const [id, spec] of items) {
      const value = `rh:${id}`;
      const opt = document.createElement("option");
      opt.value = value;
      opt.textContent = spec.name;
      groupEl.appendChild(opt);
      const buildingButton = document.createElement("button");
      buildingButton.type = "button";
      buildingButton.dataset.building = value;
      buildingButton.textContent = spec.name;
      buildingButton.addEventListener("click", () => {
        els.presetSelect.value = value;
        els.presetSelect.dispatchEvent(new Event("change"));
      });
      listEl.appendChild(buildingButton);
    }
    els.presetSelect.appendChild(groupEl);
    els.buildingMenuList.appendChild(categoryEl);
  }
}
// Remaining editor catalogs that were also missing here: Mangrove Bay,
// detailed-home variants, and piers/docks.
function addViewerGroup(label, items) {
  if (!items.length) return;
  const groupEl = document.createElement("optgroup");
  groupEl.label = label;
  const categoryEl = document.createElement("section");
  categoryEl.className = "building-menu-category";
  const headingEl = document.createElement("h3");
  headingEl.textContent = `${label} (${items.length})`;
  const listEl = document.createElement("div");
  listEl.className = "building-menu-list";
  categoryEl.append(headingEl, listEl);
  for (const { value, text } of items) {
    const opt = document.createElement("option");
    opt.value = value;
    opt.textContent = text;
    groupEl.appendChild(opt);
    const buildingButton = document.createElement("button");
    buildingButton.type = "button";
    buildingButton.dataset.building = value;
    buildingButton.textContent = text;
    buildingButton.addEventListener("click", () => {
      els.presetSelect.value = value;
      els.presetSelect.dispatchEvent(new Event("change"));
    });
    listEl.appendChild(buildingButton);
  }
  els.presetSelect.appendChild(groupEl);
  els.buildingMenuList.appendChild(categoryEl);
}
addViewerGroup("Mangrove Bay",
  Object.entries(MANGROVE_ASSETS).map(([id, spec]) => ({ value: `mb:${id}`, text: spec.name })));
addViewerGroup("Detailed homes",
  Object.entries(PRESETS)
    .filter(([, base]) => DETAILED_HOME_ARCHETYPES.has(base.archetype))
    .map(([key, base]) => ({
      value: `detailed:${key}`,
      text: base.label + (base.npcProperty ? " · NPC property" : " (detailed)"),
    })));
addViewerGroup("Piers & Docks", [
  ...Object.entries(PIER_PRESETS).map(([type, spec]) => ({ value: type, text: spec.label })),
  { value: "dock:boatRamp", text: "Concrete Boat Launch" },
  { value: "dock:skiff", text: "Moored Fishing Skiff (decorative)" },
]);
const randomOption = new Option("Random recipe (unsaved)", "");
randomOption.disabled = true;
els.presetSelect.appendChild(randomOption);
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

// Filter building catalog buttons by model/preset name. Hides categories
// that have no visible buttons and restores everything when the query clears.
function filterBuildingMenu(query = "") {
  const term = query.trim().toLowerCase();
  els.buildingMenuList.querySelectorAll(".building-menu-category").forEach((category) => {
    let anyVisible = false;
    category.querySelectorAll(".building-menu-list button[data-building]").forEach((button) => {
      const match = term === "" || button.textContent.toLowerCase().includes(term);
      button.classList.toggle("hidden", !match);
      if (match) anyVisible = true;
    });
    category.classList.toggle("hidden", !anyVisible);
  });
}

els.openBuildingMenu.addEventListener("click", () => setBuildingMenuOpen(true));
els.closeBuildingMenu.addEventListener("click", () => setBuildingMenuOpen(false));
setBuildingMenuOpen(true);
syncBuildingMenuSelection(els.presetSelect.value);

// Filter building catalog as user types in the search box
els.buildingMenuSearch.addEventListener("input", (e) => {
  filterBuildingMenu(e.target.value);
});

// Re-filter when preset selection changes, so the search resets
els.presetSelect.addEventListener("change", () => {
  els.buildingMenuSearch.value = "";
  filterBuildingMenu("");
});

function paletteChoices(recipe) {
  const curated = curatedHomePalettes(recipe);
  return curated ? curated.map((p, i) => [String(i), p]) : Object.entries(PALETTES);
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
const selection = new BuildingStudioSelection(els.presetSelect.value);
let currentBuild = null;
const recipeUpdates = createStudioRecipeUpdateQueue({
  requestFrame: fn => requestAnimationFrame(fn), cancelFrame: id => cancelAnimationFrame(id),
  isCurrent: recipe => recipe === currentRecipe && selection.kind === "recipe",
  apply: ({rebuild, fit}) => rebuild ? rebuildHouse(!fit) : showHouseView(!fit),
});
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
  const zoom = Math.max(0.05, Math.min(2.8, (7.2 * Math.min(1, aspect)) / radius));
  renderer.setView(zoom, center.y, center.x, center.z);
}

let exteriorMotionTimer = null;
let motionGroup = null;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
function syncExteriorMotion() {
  const group = currentBuild?.group;
  const active = !!group?.userData.previewMotion && !!group.parent && group.visible
    && !document.hidden && !reducedMotion.matches && !document.body.matches(".interior-mode, .furniture-mode");
  if (active && motionGroup === group && exteriorMotionTimer !== null) return;
  if (exteriorMotionTimer !== null) clearInterval(exteriorMotionTimer);
  exteriorMotionTimer = null;
  motionGroup = null;
  if (!active) return;
  motionGroup = group;
  // One timer only for the currently displayed animated recipe.
  exteriorMotionTimer = setInterval(() => renderer.render(), group.userData.previewMotionInterval ?? 50);
}
reducedMotion.addEventListener("change", syncExteriorMotion);

function showHouseView(keepView = false) {
  renderer.scene.add(currentBuild.group, scaleReferenceNpc.group);
  syncExteriorMotion();
  setVisible(els.scaleSection, true);
  const bounds = new THREE.Box3().setFromObject(currentBuild.group);
  placeScaleReference(bounds);
  bounds.union(new THREE.Box3().setFromObject(scaleReferenceNpc.group));
  // Same-model edits (vary/palette/toggles) keep the user's zoom + angle;
  // only switching models refits the camera.
  if (!keepView) fitViewToBounds(bounds);
  parkingPreview.refresh();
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

  // A visible sign input must actually target the rendered sign.
  const sign = editableBuildingSign(recipe);
  setVisible(els.signSection, !!sign);
  if (sign) els.signTextInput.value = sign.target.signText || sign.fallback;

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
  setVisible(els.wrapYard, true);
  els.chkYard.checked = Boolean(recipe.features?.yardBase);

  const choices = paletteChoices(recipe);
  els.paletteSelect.replaceChildren(...choices.map(([key, p]) => new Option(p.name, key)));
  const palEntry = choices.find(([, p]) => p.name === recipe.palette.name);
  if (palEntry) els.paletteSelect.value = palEntry[0];
}

let currentProp = null;
const parkingPreview = createBuildingParkingPreview({
  section: document.getElementById("parkingStudio"),
  renderer,
  getBuilding: () => currentBuild?.group,
  getPresetKey: () => selection.parkingKey,
  canPreview: () => selection.kind === "recipe" && !document.body.matches(".interior-mode, .furniture-mode"),
});

function syncStudioControls() {
  const recipe = selection.kind === "recipe";
  const canVary = recipe || selection.kind === "harbor";
  els.randomStyleBtn.disabled = !canVary;
  els.seedInput.disabled = !canVary;
  els.paletteSelect.disabled = !recipe;
  document.getElementById("palettePrevBtn").disabled = !recipe;
  document.getElementById("paletteNextBtn").disabled = !recipe;
  els.copyJsonBtn.disabled = !selection.canExportRecipe;
  els.saveBuildingScaleBtn.disabled = !selection.canSaveScale;
  if (!recipe) {
    setVisible(els.scaleSection, false);
    setVisible(els.signSection, false);
    for (const wrap of [els.wrapSideWing, els.wrapCarport, els.wrapAwning, els.wrapShutters,
      els.wrapAC, els.wrapSkylight, els.wrapChimney, els.wrapAntenna, els.wrapTank, els.wrapYard]) setVisible(wrap, false);
  }
}

function clearProp() {
  if (currentProp) {
    scaleReferenceNpc.group.removeFromParent();
    renderer.scene.remove(currentProp);
    releasePreviewStage(currentProp);
    currentProp = null;
  }
}

let currentHarbor = null; // { prefix, id, spec, seed, label, build } spec-built asset

let exteriorEditor = null;

function showHarbor(prefix, id, seed = 1, keepView = false) {
  exteriorEditor?.configure(null, null);
  const spec = prefix === "mb" ? MANGROVE_ASSETS[id] : HARBOR_ASSETS[id];
  if (!spec) return;
  currentHarbor = {
    prefix, id, spec, seed,
    label: prefix === "mb" ? "Mangrove Bay" : harborShelfLabel(spec.kind),
    build: prefix === "mb" ? buildMangroveAsset : buildHarborAsset,
  };
  clearProp();
  els.propSelect.value = "";
  if (currentBuild) renderer.scene.remove(currentBuild.group);
  syncExteriorMotion();
  setVisible(els.scaleSection, false);
  setVisible(els.signSection, false);
  for (const wrap of [els.wrapSideWing, els.wrapCarport, els.wrapAwning, els.wrapShutters,
    els.wrapAC, els.wrapSkylight, els.wrapChimney, els.wrapAntenna, els.wrapTank, els.wrapYard]) {
    setVisible(wrap, false);
  }
  els.paletteSelect.disabled = true;

  const display = new THREE.Group();
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(spec.w + 6, 0.14, spec.d + 6),
    new THREE.MeshLambertMaterial({ color: "#9aa0a3" })
  );
  slab.position.y = -0.07;
  slab.receiveShadow = true;
  addOwnedPreviewStage(display, slab);
  display.add(currentHarbor.build(spec, seed));
  display.add(scaleReferenceNpc.group);
  scaleReferenceNpc.group.position.set(spec.w / 2 + 1.2, 0, spec.d / 2 + 1.2);
  currentProp = display;
  parkingPreview.refresh();
  renderer.scene.add(display);
  if (!keepView) fitViewToBounds(new THREE.Box3().setFromObject(display));
  els.seedInput.value = seed;
  els.title.textContent = `${spec.name} — ${currentHarbor.label}`;
  syncStudioControls();
  renderer.render();
}

function showDock(value) {
  currentHarbor = null;
  clearProp();
  els.propSelect.value = "";
  if (currentBuild) renderer.scene.remove(currentBuild.group);
  syncExteriorMotion();
  setVisible(els.scaleSection, false);
  setVisible(els.signSection, false);
  els.paletteSelect.disabled = true;
  const display = new THREE.Group();
  const water = new THREE.Mesh(new THREE.PlaneGeometry(34, 26),
    new THREE.MeshLambertMaterial({ color: "#3a919c" }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.35;
  water.receiveShadow = true;
  addOwnedPreviewStage(display, water);
  let label, model;
  if (PIER_PRESETS[value]) {
    const spec = PIER_PRESETS[value];
    model = createPierObject(spec.length, spec.width);
    label = spec.label;
  } else if (value === "dock:boatRamp") {
    model = createBoatRamp();
    label = "Concrete Boat Launch";
  } else {
    model = createBoatHull({ length: 3.6, beam: 1.22, hullColor: "#ded9be",
      trimColor: "#45796f", deckColor: "#9f8159" });
    label = "Moored Fishing Skiff (decorative)";
  }
  display.add(model);
  display.add(scaleReferenceNpc.group);
  scaleReferenceNpc.group.position.set(3.2, 0, 3.2);
  currentProp = display;
  parkingPreview.refresh();
  renderer.scene.add(display);
  fitViewToBounds(new THREE.Box3().setFromObject(model)
    .expandByVector(new THREE.Vector3(1.2, 0.2, 1.2)));
  els.title.textContent = `${label} — Piers & Docks`;
  syncStudioControls();
}

function showProp(id) {
  const def = streetPropById.get(id);
  if (!def) return;
  recipeUpdates.flush();
  // A pending recipe rebuild clears the prop dropdown; restore the actual
  // selected overlay after applying that draft.
  els.propSelect.value = id;
  selection.showProp(id);
  currentHarbor = null;
  clearProp();
  if (currentBuild) renderer.scene.remove(currentBuild.group);
  syncExteriorMotion();
  setVisible(els.scaleSection, false);
  syncStudioControls();

  const display = new THREE.Group();
  if (def.surface === "water") {
    scaleReferenceNpc.group.removeFromParent();
    const model = def.make();
    const water = new THREE.Mesh(new THREE.PlaneGeometry(10, 8),
      new THREE.MeshLambertMaterial({ color: "#3a919c" }));
    water.rotation.x = -Math.PI / 2;
    water.receiveShadow = true;
    display.add(model);
    addOwnedPreviewStage(display, water);
    currentProp = display;
    parkingPreview.refresh();
    renderer.scene.add(display);
    fitViewToBounds(new THREE.Box3().setFromObject(model).expandByVector(new THREE.Vector3(0.35, 0.05, 0.35)));
    els.title.textContent = `${def.label} — ${def.category}`;
    return;
  }

  // Sidewalk slab so the prop reads at street scale
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.14, 3.4),
    new THREE.MeshLambertMaterial({ color: "#c9ced4" })
  );
  slab.position.y = -0.07;
  slab.receiveShadow = true;
  addOwnedPreviewStage(display, slab);
  const road = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.1, 1.3),
    new THREE.MeshLambertMaterial({ color: "#3c4149" })
  );
  road.position.set(0, -0.09, 2.35);
  road.receiveShadow = true;
  addOwnedPreviewStage(display, road);
  display.add(def.make());
  display.add(scaleReferenceNpc.group);
  scaleReferenceNpc.group.position.set(2.15, 0, 0.45);
  currentProp = display;
  parkingPreview.refresh();
  renderer.scene.add(display);

  fitViewToBounds(new THREE.Box3().setFromObject(display));
  els.title.textContent = `${def.label} — ${def.category}`;
}

els.propSelect.addEventListener("change", () => {
  if (els.propSelect.value) {
    exteriorEditor?.configure(null, null);
    showProp(els.propSelect.value);
  } else {
    clearProp();
    selection.clearProp();
    currentHarbor = null;
    if (selection.baseKind !== "recipe") {
      // Rebuild the retained spec/dock from the actual selected key and seed.
      els.presetSelect.value = selection.baseKey;
      els.presetSelect.dispatchEvent(new Event("change"));
      return;
    }
    syncUIFromRecipe(currentRecipe);
    if (currentBuild) {
      showHouseView();
      exteriorEditor?.configure(currentBuild.group, selection.recipeKey ?? currentRecipe.presetKey);
    }
    syncStudioControls();
  }
});

function rebuildHouse(keepView = false) {
  recipeUpdates.cancel();
  clearProp();
  currentHarbor = null;
  els.paletteSelect.disabled = false;
  els.propSelect.value = "";
  if (currentBuild) {
    renderer.scene.remove(currentBuild.group);
    currentBuild.dispose();
  }
  currentBuild = buildProceduralHouse({
    ...currentRecipe,
    ...(selection.recipeKey ? { presetKey: selection.recipeKey } : {}),
    studioPreview: true,
  });
  showHouseView(keepView);
  exteriorEditor?.configure(currentBuild.group, selection.kind === "recipe" ? (selection.recipeKey ?? currentRecipe.presetKey) : null);
  syncStudioControls();
}

// Event handlers
els.rngBuildingScale.addEventListener("input", () => {
  if (selection.kind !== "recipe") return;
  const percentage = Number(els.rngBuildingScale.value);
  const modelScale = percentage / 100;
  currentRecipe.modelScale = modelScale;
  els.valBuildingScale.textContent = String(percentage);
  setBuildingScaleStatus(selection.canSaveScale ? "Unsaved scale changes." : "Random recipe scale is preview-only; export the recipe to keep it.");
  if (currentBuild) {
    currentBuild.group.scale.setScalar(modelScale);
    recipeUpdates.request(currentRecipe, { fit: true });
  }
});

els.saveBuildingScaleBtn.addEventListener("click", () => {
  if (!selection.canSaveScale) return;
  try {
    const overrides = readBuildingScaleOverrides();
    const presetKey = selection.recipeKey;
    overrides[presetKey] = currentRecipe.modelScale ?? 1;
    window.localStorage.setItem(SCALE_STORAGE_KEY, JSON.stringify(overrides));
    setBuildingScaleStatus(
      `Saved ${els.presetSelect.options[els.presetSelect.selectedIndex].textContent} in this browser.`
    );
  } catch (error) {
    setBuildingScaleStatus(`Could not save scale: ${error.message}`, true);
  }
});

const LAST_MODEL_KEY = "buildings3d.lastModel";
function saveLastModel() {
  if (!selection.baseKey) return;
  try {
    window.localStorage.setItem(LAST_MODEL_KEY, JSON.stringify({
      value: selection.baseKey,
      seed: Math.max(1, parseInt(els.seedInput.value, 10) || 1),
    }));
  } catch { /* private mode */ }
}

els.presetSelect.addEventListener("change", () => {
  const key = els.presetSelect.value;
  if (!key) return;
  recipeUpdates.cancel();
  selection.selectPreset(key);
  if (key.startsWith("rh:") || key.startsWith("mb:")) {
    syncBuildingMenuSelection(key);
    showHarbor(key.slice(0, 2), key.slice(3), Math.max(1, parseInt(els.seedInput.value, 10) || 1));
    saveLastModel();
    return;
  }
  if (key.startsWith("pier:") || key.startsWith("dock:")) {
    syncBuildingMenuSelection(key);
    showDock(key);
    saveLastModel();
    return;
  }
  if (key.startsWith("detailed:")) {
    const baseKey = key.slice("detailed:".length);
    currentRecipe = detailHouseRecipe(PRESETS[baseKey],
      Math.max(1, parseInt(els.seedInput.value, 10) || 1));
    loadSavedBuildingScale(currentRecipe, key);
    syncBuildingMenuSelection(key);
    syncUIFromRecipe(currentRecipe);
    rebuildHouse();
    els.title.textContent = `${currentRecipe.label} (detailed)`;
    saveLastModel();
    return;
  }
  currentRecipe = structuredClone(PRESETS[key]);
  loadSavedBuildingScale(currentRecipe, key);
  syncBuildingMenuSelection(key);
  syncUIFromRecipe(currentRecipe);
  rebuildHouse();
  saveLastModel();
});

els.paletteSelect.addEventListener("change", () => {
  if (selection.kind !== "recipe") return;
  const selected = paletteChoices(currentRecipe).find(([key]) => key === els.paletteSelect.value)?.[1];
  if (!selected) return;
  currentRecipe.palette = curatedHomePalettes(currentRecipe)
    ? { ...currentRecipe.palette, ...selected, roofTrim: selected.trim } : structuredClone(selected);
  recipeUpdates.request(currentRecipe, { rebuild: true });
});

function stepPalette(direction) {
  if (selection.kind !== "recipe") return;
  const count = els.paletteSelect.options.length;
  if (!count) return;
  const next = (els.paletteSelect.selectedIndex + direction + count) % count;
  els.paletteSelect.selectedIndex = next;
  els.paletteSelect.dispatchEvent(new Event("change"));
}
document.getElementById("palettePrevBtn").addEventListener("click", () => stepPalette(-1));
document.getElementById("paletteNextBtn").addEventListener("click", () => stepPalette(1));

els.signTextInput.addEventListener("input", () => {
  if (selection.kind !== "recipe") return;
  const sign = editableBuildingSign(currentRecipe);
  if (!sign) return;
  sign.target.signText = els.signTextInput.value || sign.fallback;
  recipeUpdates.request(currentRecipe, { rebuild: true });
});

els.randomStyleBtn.addEventListener("click", () => {
  if (selection.kind === "prop" || selection.kind === "dock") return;
  const seed = randomBuildingSeed();
  if (currentHarbor) { showHarbor(currentHarbor.prefix, currentHarbor.id, seed, true); saveLastModel(); return; }
  if (els.presetSelect.value.startsWith("detailed:")) {
    els.seedInput.value = seed;
    currentRecipe = detailHouseRecipe(
      PRESETS[els.presetSelect.value.slice("detailed:".length)], seed);
    syncUIFromRecipe(currentRecipe);
    saveLastModel();
    rebuildHouse(true);
    els.title.textContent = `${currentRecipe.label} (detailed)`;
    return;
  }
  const modelScale = currentRecipe.modelScale ?? 1;
  const curated = curatedHomePalettes(currentRecipe);
  if (curated) {
    currentRecipe = seedCuratedHome(PRESETS[selection.parkingKey] || currentRecipe, seed);
    currentRecipe.modelScale = modelScale;
    syncUIFromRecipe(currentRecipe);
    saveLastModel();
    rebuildHouse(true);
    return;
  }
  if (currentRecipe.archetype === "cherryPoppers" || currentRecipe.archetype === "floridaSuburban" ||
      currentRecipe.burger?.format === "express") {
    currentRecipe.seed = seed;
    syncUIFromRecipe(currentRecipe);
    saveLastModel();
    rebuildHouse(true);
    return;
  }
  currentRecipe = generateRecipeFromSeed(seed, currentRecipe.archetype);
  currentRecipe.modelScale = modelScale;
  syncUIFromRecipe(currentRecipe);
  saveLastModel();
  rebuildHouse(true);
});

els.randomAnyBtn.addEventListener("click", () => {
  const seed = randomBuildingSeed();
  selection.selectRandom();
  setBuildingScaleStatus("Random recipe (preview only).");
  els.presetSelect.value = "";
  syncBuildingMenuSelection("");
  parkingPreview.clearRandomDraft();
  currentRecipe = generateRecipeFromSeed(seed, null);
  syncUIFromRecipe(currentRecipe);
  rebuildHouse();
  syncHomeLink();
});

els.seedInput.addEventListener("change", () => {
  if (selection.kind === "prop" || selection.kind === "dock") return;
  const seed = Math.max(1, parseInt(els.seedInput.value, 10) || 1);
  saveLastModel();
  if (currentHarbor) { showHarbor(currentHarbor.prefix, currentHarbor.id, seed, true); saveLastModel(); return; }
  if (els.presetSelect.value.startsWith("detailed:")) {
    els.presetSelect.dispatchEvent(new Event("change"));
    return;
  }
  const modelScale = currentRecipe.modelScale ?? 1;
  currentRecipe = curatedHomePalettes(currentRecipe)
    ? seedCuratedHome(PRESETS[selection.parkingKey] || currentRecipe, seed)
    : currentRecipe.burger?.format === "express" || currentRecipe.archetype === "floridaSuburban"
      ? { ...currentRecipe, seed } : generateRecipeFromSeed(seed, currentRecipe.archetype);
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
    if (selection.kind !== "recipe") return;
    setter(checkbox.checked);
    recipeUpdates.request(currentRecipe, { rebuild: true });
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
    const quadrant = Number(btn.dataset.iso);
    if (document.body.classList.contains("furniture-mode")) {
      renderer.azimuth = Math.PI / 4 + quadrant * Math.PI / 2;
      renderer.elevation = .58;
      furniture.fit();
    } else if (room.group.visible) {
      renderer.azimuth = Math.PI / 4 + quadrant * Math.PI / 2;
      renderer.elevation = Math.PI / 4;
      if (!following) fitRoom();
    } else {
      renderer.snapIso(quadrant, ["waveMall", "cherryPoppers", "pelicanBank", "gatorGals", "melons", "tacoTantrum", "partialOceanView", "vacancyIssues", "pondHopperAir", "noQuestionsStorage", "suddenFoam", "sofaKingTired", "almostNewAuto"].includes(currentRecipe.archetype) ? renderer.zoom : 1);
    }
  });
});

els.copyJsonBtn.addEventListener("click", async () => {
  if (!selection.canExportRecipe) return;
  const json = currentHarbor
    ? JSON.stringify({ assetType: `house:${currentHarbor.prefix}-${currentHarbor.id}`, ...currentHarbor.spec }, null, 2)
    : JSON.stringify(parkingPreview.recipeForExport(currentRecipe), null, 2);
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

// Initial build: reopen the last viewed model when there is one.
{
  let last = null;
  try { last = JSON.parse(window.localStorage.getItem(LAST_MODEL_KEY) || "null"); } catch { /* private mode */ }
  const known = last?.value && [...els.presetSelect.options].some((o) => o.value === last.value);
  if (known && last.value !== els.presetSelect.value) {
    if (Number.isFinite(last.seed)) els.seedInput.value = Math.max(1, last.seed);
    els.presetSelect.value = last.value;
    els.presetSelect.dispatchEvent(new Event("change"));
  } else {
    syncUIFromRecipe(currentRecipe);
    rebuildHouse();
  }
}

// Reuse the game room and keep the current exterior intact while browsing.
const room = new InteriorWorld(renderer.scene);
const interiorList = document.getElementById("interiorMenuList");
const buildingsTab = document.getElementById("buildingsTab");
const interiorsTab = document.getElementById("interiorsTab");
const panel = document.querySelector(".panel");
const heading = panel.querySelector("h1");
const furnitureTab = document.getElementById("furnitureTab");
const furnitureMenu = document.getElementById("furnitureMenu");
const locale = currentLanguage();
const tr = (en, pt, es) => locale === "pt" ? pt : locale === "es" ? es : en;
const furnitureLabel = tr("Furniture", "Mobília", "Muebles");
furnitureTab.textContent = furnitureLabel;
document.getElementById("furnitureVariantLabel").textContent = tr("In-game variant", "Variante do jogo", "Variante del juego");
document.getElementById("fitFurniture").textContent = tr("Fit view", "Enquadrar", "Encuadrar");
document.getElementById("zoomFurnitureOut").setAttribute("aria-label", tr("Zoom out", "Afastar", "Alejar"));
document.getElementById("zoomFurnitureIn").setAttribute("aria-label", tr("Zoom in", "Aproximar", "Acercar"));
const furniture = createFurnitureStudio({renderer, drawer: els.buildingMenu, panel, title: els.title, setMenuOpen: setBuildingMenuOpen, tr});
const exteriorBackground = renderer.scene.background;
const exteriorLightState = {
  hemiIntensity: renderer.hemiLight.intensity,
  hemiColor: renderer.hemiLight.color.clone(),
  hemiGroundColor: renderer.hemiLight.groundColor.clone(),
  sunIntensity: renderer.sunLight.intensity,
  sunColor: renderer.sunLight.color.clone(),
};
const roomBackground = new THREE.Color("#242333");
const konbiniLabel = "セブンイレブン";
let lastInterior = "bar";
let exteriorView;

renderer.onAfterRender = updateNameTags;

const followButton = document.getElementById("followPlayer");
const held = new Set();
const movementCodes = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight",
  "ShiftLeft", "ShiftRight",
]);
let player;
let obstacles;
let frameId = null;
let previousTime = null;
let following = false;

function setFollow(enabled) {
  following = enabled;
  followButton.setAttribute("aria-pressed", String(enabled));
}

function toggleFollow() {
  if (following) return frameInterior();
  setFollow(true);
  renderer.setView(Math.max(1.5, renderer.zoom), 0.9+(player.elevY||0), player.x, player.z);
}

// Exercise the same shop and dialogue logic with a disposable wallet.
// Cycle once per page load, keeping the same swatch while browsing rooms.
let previewTileColor;
function groceryPreviewColor() {
  if (previewTileColor !== undefined) return previewTileColor;
  const key = "buildings3d.groceryTileIndex";
  const count = GROCERY_TILE_COLORS.length;
  try {
    const index = (Number(sessionStorage.getItem(key)) + 1) % count;
    sessionStorage.setItem(key, String(index));
    previewTileColor = GROCERY_TILE_COLORS[index];
  } catch {
    previewTileColor = GROCERY_TILE_COLORS[Math.floor(Math.random() * count)];
  }
  return previewTileColor;
}

const previewStore = soloEconomy(6000);
const preview = { id:"preview", money:6000, law:{hp:40}, armor:0, loadout:playerLoadout() };
const visitPrompt = document.getElementById("visitPrompt");
const playInteriorButton=document.getElementById("playInterior");
playInteriorButton.onclick = () => {
  if(location.hash.slice(1)===AERO_AQUARIUM_ID)return;
  const url = new URL("../game.html",location.href);
  url.search = new URLSearchParams({offline:"1",interior:lastInterior});
  window.open(url,"_blank","noopener");
};
const menu = new InteriorMenu(sendPreviewAction);
let previewTalk = null;

function showPreviewLine(actor,line,remaining) {
  previewTalk = {actor,remaining,until:performance.now()+(remaining.length ? 7000 : 3600)};
  visitPrompt.textContent = actor.name + " · " + line + (remaining.length ? " · E Next" : " · E Close");
  visitPrompt.hidden = false;
}

function sendPreviewAction(action,actorId) {
  const visit = preview.interior;
  if (!visit) return false;
  interactInside(previewStore,preview,{actorId,action,visitId:visit.visitId,txId:crypto.randomUUID()}).then(result => {
    if (preview.interior !== visit) return;
    if (result.playerMesh) player._setAppearance(resolveLookConfig(result.playerMesh, NPC_PRESETS_BY_ID) || result.playerMesh);
    if (result.actorId) room.people.respond(actorId,player);
    if (action !== "talk") return menu.receive(result);
    const actor = visit.cast.find(a => a.id === actorId);
    if (actor) showPreviewLine(actor,interiorFeedback(result),result.remaining ?? []);
  }).catch(() => {
    if (preview.interior === visit && action !== "talk") menu.receive({ ok: false, code: "TX_FAILED" });
  });
  return true;
}

function previewInteraction() {
  if (!room.type || !room.people || !player) return;
  if (previewTalk) {
    const {actor,remaining:[line,...rest]} = previewTalk;
    previewTalk = null;
    if (line) showPreviewLine(actor,line,rest);
    return;
  }
  const hit = interactionAt(room.type,room.people.cast,player);
  if (!hit || hit.kind === "exit") return;
  if (hit.kind === "talk") return sendPreviewAction("talk",hit.actor.id);
  held.clear();
  room.people.respond(hit.actor.id,player);
  menu.show(room.type,hit.actor,preview,true);
}
visitPrompt.onclick = previewInteraction;

function previewHint(now) {
  if (!room.type || !room.people || !player) { visitPrompt.hidden = true; return; }
  const hit = interactionAt(room.type,room.people.cast,player);
  if (previewTalk && now < previewTalk.until && hit?.actor === previewTalk.actor) return;
  previewTalk = null;
  visitPrompt.hidden = !hit || hit.kind === "exit" || menu.open;
  if (!visitPrompt.hidden) {
    const label = (hit.kind === "talk" ? "E · Talk to " : "E · Shop with ") + hit.actor.name;
    if (visitPrompt.textContent !== label) visitPrompt.textContent = label;
  }
}

function spawnPlayer() {
  held.clear();
  const { exit, spawn } = interiorRoom(room.type);
  const start = room.type==="tidalWaveMall"||isHomeInterior(room.type) ? spawn : exit;
  player.setPosition(start.x, start.z, spawn.heading);
}

const furnishingActorOrigins=new Map();
function installFurniturePreview(plan,editMeshes,visit=preview.interior) {
  const type=plan.furnitureLayoutId,base=interiorRoom(type);
  const authoredCast=createVisit(type,"preview").cast;
  visit.cast=authoredCast.map(actor=>{
    if(!actor.furnitureId)return actor;
    const original=base.props.find(p=>p.editId===actor.furnitureId);
    const placed=plan.props.find(p=>p.editId===actor.furnitureId);
    return !original||!placed?actor:{...actor,x:actor.x+placed.x-original.x,z:actor.z+placed.z-original.z};
  });
  visit.obstacles=[...plan.colliders,...residentColliders(visit.cast)];
  obstacles=visit.obstacles;
  room.show(type,visit.cast,{
    previewPlan:plan,previewBuilder:parent=>buildServiceInterior(plan,parent,{editMeshes}),
  });
  furnishingActorOrigins.clear();
  for(const entry of room.people.actors)if(entry.actor.furnitureId)
    furnishingActorOrigins.set(entry.actor.furnitureId,{entry,x:entry.actor.x,z:entry.actor.z});
}
exteriorEditor = createExteriorFurnitureEditor({
  canvas, renderer, tr,
  topView() {
    if (!currentBuild) return;
    renderer.azimuth = 0;
    renderer.elevation = Math.PI / 2 - 0.001;
    fitViewToBounds(new THREE.Box3().setFromObject(currentBuild.group));
  },
});
if (currentBuild && selection.kind === "recipe" && !currentProp && !currentHarbor) {
  exteriorEditor.configure(currentBuild.group, selection.recipeKey ?? currentRecipe?.presetKey);
}
const layoutEditor=createInteriorFurnitureEditor({canvas,renderer,tr,
  topView(){
    setFollow(false);
    renderer.azimuth=0;
    renderer.elevation=Math.PI/2-.001;
    fitRoom();
  },
  rebuild(plan,editMeshes){
    if(!preview.interior||room.type!==plan.furnitureLayoutId)return;
    held.clear();setFollow(false);menu.close();previewTalk=null;visitPrompt.hidden=true;
    installFurniturePreview(plan,editMeshes);
  },
  moveActor(id,dx,dz){
    const origin=furnishingActorOrigins.get(id);
    if(!origin)return;
    const {entry,x,z}=origin;
    entry.actor.x=x+dx;entry.actor.z=z+dz;
    entry.built.group.position.x=entry.actor.x;
    entry.built.group.position.z=entry.actor.z;
  },
});

function animateInterior(now) {
  frameId = null;
  if (document.hidden || !room.group.visible) return;
  const dt = previousTime === null ? 0 : Math.min(0.08, Math.max(0, (now - previousTime) / 1000));
  previousTime = now;
  const input = {
    up: held.has("KeyW") || held.has("ArrowUp"),
    down: held.has("KeyS") || held.has("ArrowDown"),
    left: held.has("KeyA") || held.has("ArrowLeft"),
    right: held.has("KeyD") || held.has("ArrowRight"),
    sprint: held.has("ShiftLeft") || held.has("ShiftRight"),
  };
  if(!layoutEditor.active)player.update(dt, input, { azimuth: renderer.azimuth, colliders: obstacles });
  room.tick(dt, player, renderer.azimuth);
  if(!layoutEditor.active)previewHint(now);
  if (following) renderer.setView(renderer.zoom, 0.9+(player.elevY||0), player.x, player.z);
  renderer.renderNow();
  frameId = requestAnimationFrame(animateInterior);
}
function stopInteriorLoop() {
  if (frameId !== null) cancelAnimationFrame(frameId);
  frameId = null;
  previousTime = null;
}
function resumeInteriorLoop() {
  if (document.hidden || !room.group.visible || frameId !== null) return;
  frameId = requestAnimationFrame(animateInterior);
}

function startWalk() {
  if (!player) {
    player = new UserPlayer({ npcConfig: "luana_caminos" });
    player.interiorMode = true;
    player.setHolstered(true);
    renderer.scene.add(player.group);
  }
  spawnPlayer();
  preview.interior.position = player;
  preview.law.hp = 40;
  previewTalk = null;
  obstacles = preview.interior.obstacles;
  stopInteriorLoop();
  renderer.setContinuous(true);
  resumeInteriorLoop();
}

window.addEventListener("keydown", (event) => {
  const target = event.target;
  const isEditing = target instanceof HTMLElement
    && (target.isContentEditable || target.matches("input, textarea, select"));
  if (event.code === "KeyI" && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !isEditing) {
    document.body.classList.toggle("ui-hidden");
    if (room.group.visible && !following) fitRoom();
    furniture.fit();
    return;
  }
  if (!room.group.visible || layoutEditor.active || isEditing || event.ctrlKey || event.metaKey || event.altKey) return;
  if (movementCodes.has(event.code)) {
    held.add(event.code);
    if (event.code.startsWith("Arrow")) event.preventDefault();
  } else if (!event.repeat) {
    if (event.code === "Escape") previewTalk = null;
    if (event.code === "KeyE" && !isEditing) previewInteraction();
    if (event.code === "KeyF") toggleFollow();
    if (event.code === "KeyR") frameInterior();
  }
});
window.addEventListener("keyup", event => held.delete(event.code));
window.addEventListener("blur", () => held.clear());
document.addEventListener("focusin", (event) => {
  if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.matches("input, textarea, select"))) held.clear();
});
renderer.onPan = () => setFollow(false);
followButton.onclick = toggleFollow;
document.getElementById("roomView").onclick = frameInterior;
document.getElementById("resetPlayer").onclick = () => {
  spawnPlayer();
  if (!following) frameInterior();
};

function frameInterior() {
  setFollow(false);
  const plan = interiorRoom(room.type);
  renderer.azimuth = plan.previewAzimuth ?? 0;
  renderer.elevation = plan.previewElevation ?? (plan.outline ? .82 : Math.PI / 3);
  fitRoom();
}

for (const btn of [els.openBuildingMenu, els.closeBuildingMenu]) btn.addEventListener("click", () => {
  if (room.group.visible) fitRoom();
  furniture.fit();
});
window.addEventListener("resize", () => furniture.fit());

function fitRoom() {
  const plan = interiorRoom(room.type);
  const wallHeight=plan.aeroWave?6.8:plan.wallHeight;
  const { width, depth, centerX = 0, centerZ = 0 } = plan.viewBounds ?? plan;
  const sin = Math.abs(Math.sin(renderer.azimuth));
  const cos = Math.abs(Math.cos(renderer.azimuth));
  const projectedWidth = (width + .6) * cos + (depth + .6) * sin;
  const projectedHeight = ((width + .6) * sin + (depth + .6) * cos) * Math.sin(renderer.elevation)
    + wallHeight * Math.cos(renderer.elevation);
  const uiHidden = document.body.classList.contains("ui-hidden");
  const menuRight = uiHidden || els.buildingMenu.classList.contains("hidden")
    ? 0
    : els.buildingMenu.getBoundingClientRect().right;
  const panelLeft = uiHidden
    ? canvas.clientWidth
    : document.querySelector(".panel").getBoundingClientRect().left;
  const left = Math.max(0, menuRight);
  const right = Math.max(left, panelLeft);
  const available = Math.max(1, right - left - 24);
  const zoom = 11.6 * Math.min(available / canvas.clientHeight / projectedWidth, .87 / projectedHeight);
  const fittedZoom = Math.max(.25, zoom);
  const screenOffset = (left + right) / 2 - canvas.clientWidth / 2;
  const unitsPerPixel = 11.6 / (fittedZoom * canvas.clientHeight);
  const cameraRightX = Math.cos(renderer.azimuth);
  const cameraRightZ = -Math.sin(renderer.azimuth);
  renderer.setView(
    fittedZoom,
    wallHeight > 4 ? wallHeight*.38 : 1,
    centerX - cameraRightX * screenOffset * unitsPerPixel,
    centerZ - cameraRightZ * screenOffset * unitsPerPixel
  );
}

let catalogMode = "buildings";
let beforeAeroRender = null;
function setAeroPreviewStyle(active) {
  if (active === Boolean(beforeAeroRender)) return;
  if (active) beforeAeroRender = [renderer.pixelScale, renderer.outlineStrength];
  const [scale, ink] = active ? [1, 0] : beforeAeroRender;
  if (!active) beforeAeroRender = null;
  els.rngPixel.value = els.valPixel.textContent = String(scale);
  els.rngOutline.value = els.valOutline.textContent = String(Math.round(ink * 100));
  renderer.setPixelScale(scale);
  renderer.setOutlineStrength(ink);
}
function selectCatalog() {
  const type = location.hash.slice(1);
  const aero = type===AERO_AQUARIUM_ID;
  const konbini = type === "sevenEleven";
  const inside = konbini || aero || Object.hasOwn(INTERIOR_TYPES, type);
  const actualType = konbini ? "grocery" : aero ? "deepEndAquarium" : type;
  const furnishing = type === "furniture" || type.startsWith("furniture:");
  const nextMode = inside ? "interiors" : furnishing ? "furniture" : "buildings";
  if (nextMode === "buildings" && catalogMode === nextMode) return;
  setAeroPreviewStyle(inside && actualType === "tidalWaveMall");
  recipeUpdates.flush();
  menu.close();
  visitPrompt.hidden = true;
  layoutEditor.configure(null);
  exteriorEditor.configure(null, null);
  preview.interior = null;

  if (nextMode !== catalogMode) {
    if (catalogMode === "buildings") {
      const {azimuth,elevation,zoom,target} = renderer;
      exteriorView = {azimuth,elevation,zoom,target:target.clone(),title:els.title.textContent};
    }
    if (catalogMode === "interiors") {
      stopInteriorLoop();
      renderer.setContinuous(false);
      held.clear();
      player.group.visible = false;
      setFollow(false);
      room.hide();
    }
    if (catalogMode === "furniture") furniture.hide();
    els.buildingMenuSearch.value = "";
    filterBuildingMenu("");
    filterInteriorCatalog();
    furniture.filter("");
    catalogMode = nextMode;
  }

  document.body.classList.toggle("interior-mode", inside);
  document.body.classList.toggle("furniture-mode", furnishing);
  setVisible(els.buildingMenuList, !inside && !furnishing);
  setVisible(interiorList, inside);
  setVisible(furnitureMenu, furnishing);
  buildingsTab.setAttribute("aria-pressed", String(nextMode === "buildings"));
  interiorsTab.setAttribute("aria-pressed", String(inside));
  furnitureTab.setAttribute("aria-pressed", String(furnishing));
  els.openBuildingMenu.textContent = inside ? "Interiors" : furnishing ? furnitureLabel : "Buildings";
  renderer.scene.background = inside || furnishing ? roomBackground : exteriorBackground;
  const exterior = currentProp || currentBuild.group;
  exterior.visible = !inside && !furnishing;
  scaleReferenceNpc.group.visible = exterior.visible;
  syncExteriorMotion();

  if (inside) {
    if (!room.group.visible) setBuildingMenuOpen(false);
    lastInterior = type;
    preview.interior = createVisit(actualType, "preview");
    if(aero){
      const cast=landmarkGuestCast(actualType,aeroAquariumPlan);
      Object.assign(preview.interior,{cast,position:{...aeroAquariumPlan.spawn},
        obstacles:[...aeroAquariumPlan.colliders,...residentColliders(cast)]});
    }
    playInteriorButton.hidden=aero;
    playInteriorButton.disabled=aero;
    let placement;
    if (konbini) placement = {presetKey:type};
    else if (actualType === "grocery") placement = {previewTileColor:groceryPreviewColor()};
    else if (aero) placement = {
      previewPlan:aeroAquariumPlan,
      previewAtmosphere:aeroAquariumAtmosphere,
      previewBuilder:parent=>buildAeroAquariumPreview(parent,()=>following),
    };
    const authoredPlan=!placement?interiorRoom(actualType):null;
    const editedPlan=layoutEditor.preview(authoredPlan);
    if(editedPlan?.furnitureLayoutId)installFurniturePreview(editedPlan,null);
    else room.show(actualType, preview.interior.cast, placement);
    layoutEditor.configure(authoredPlan);
    const atmos = room.atmosphere;
    renderer.scene.background = atmos?.background ?? roomBackground;
    // A backdrop-only atmosphere should not replace the preview lights.
    renderer.hemiLight.intensity = atmos?.hemiIntensity ?? exteriorLightState.hemiIntensity;
    if (atmos?.hemiColor != null) renderer.hemiLight.color.setHex(atmos.hemiColor);
    else renderer.hemiLight.color.copy(exteriorLightState.hemiColor);
    if (atmos?.hemiGroundColor != null) renderer.hemiLight.groundColor.setHex(atmos.hemiGroundColor);
    else renderer.hemiLight.groundColor.copy(exteriorLightState.hemiGroundColor);
    renderer.sunLight.intensity = atmos?.sunIntensity ?? exteriorLightState.sunIntensity;
    if (atmos?.sunColor != null) renderer.sunLight.color.setHex(atmos.sunColor);
    else renderer.sunLight.color.copy(exteriorLightState.sunColor);
    startWalk();
    player.group.visible = true;
    heading.textContent = els.title.textContent = konbini ? konbiniLabel
      : aero ? AERO_AQUARIUM_LABEL+" · Studio Only" : INTERIOR_TYPES[type].label + " Interior";
    for (const button of interiorList.querySelectorAll("[data-interior]")) {
      button.setAttribute("aria-current", String(button.dataset.interior === actualType));
    }
    frameInterior();
  } else {
    renderer.hemiLight.intensity = exteriorLightState.hemiIntensity;
    renderer.hemiLight.color.copy(exteriorLightState.hemiColor);
    renderer.hemiLight.groundColor.copy(exteriorLightState.hemiGroundColor);
    renderer.sunLight.intensity = exteriorLightState.sunIntensity;
    renderer.sunLight.color.copy(exteriorLightState.sunColor);
    if (furnishing) {
      heading.textContent = furnitureLabel;
      renderer.azimuth = Math.PI / 7;
      renderer.elevation = .55;
      if (type !== "furniture" && matchMedia("(max-width: 760px)").matches) setBuildingMenuOpen(false);
      furniture.show(type === "furniture" ? furniture.last : type.slice("furniture:".length));
      parkingPreview.refresh();
      return;
    }
    heading.textContent = "3D Pixel Buildings";
    els.title.textContent = exteriorView.title;
    renderer.azimuth = exteriorView.azimuth;
    renderer.elevation = exteriorView.elevation;
    renderer.setView(exteriorView.zoom, exteriorView.target.y, exteriorView.target.x, exteriorView.target.z);
  }
  parkingPreview.refresh();
}

function interiorSection(label) {
  const section = document.createElement("section");
  section.className = "building-menu-category";
  const heading = document.createElement("h3");
  heading.textContent = label;
  const buttons = document.createElement("div");
  buttons.className = "building-menu-list";
  section.append(heading, buttons);
  interiorList.append(section);
  return buttons;
}
const venueButtons = interiorSection("Shops, bars & casinos");
const missionButtons = interiorSection("Mission locations");
const smallHomeButtons = interiorSection("Small homes");
const homeButtons = interiorSection("Middle-class homes");
const premiumHomeButtons = interiorSection("Upscale homes");
const storyHomeButtons = interiorSection("Story homes");
for (const [type, { label, storyHome, premiumHome }] of Object.entries({...INTERIOR_TYPES, sevenEleven: {label:konbiniLabel}})) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.interior = type;
  button.textContent = type === "donut" ? "Donut Shop · " + label : label;
  button.onclick = () => {
    if (location.hash === "#" + type) frameInterior();
    else location.hash = type;
  };
  (storyHome ? storyHomeButtons : premiumHome ? premiumHomeButtons : ["ref1", "ref4", "ref6"].includes(type) ? smallHomeButtons : isHomeInterior(type) ? homeButtons : isServiceInterior(type) && type !== "luckyTideCasino" && !isLandmarkInterior(type) ? missionButtons : venueButtons).append(button);
}
const showHomeInterior = document.getElementById("showHomeInterior");
function selectedHome() {
  const key = selection.parkingKey;
  if (key === "sevenEleven" || isHomeInterior(key)) return key;
  return Object.keys(SERVICE_INTERIORS).find(type=>{const ext=SERVICE_INTERIORS[type].exterior;return key&&(ext?.presetKey??ext?.preset)===key;})??null;
}
function syncHomeLink() {
  const type=selectedHome();
  showHomeInterior.hidden = !type;
  showHomeInterior.textContent = type === "sevenEleven" ? "店内を見る"
    : type==="luckyTideCasino"?"View Casino Interior":isLandmarkInterior(type)?"View Landmark Interior":isServiceInterior(type)?"View Mission Interior":"View Ground-Floor Interior";
}
showHomeInterior.onclick = () => {
  const key = selectedHome();
  if (key) location.hash = key;
};
for (const control of [els.presetSelect, els.propSelect]) control.addEventListener("change", syncHomeLink);
syncHomeLink();
function filterInteriorCatalog() {
  const term = els.buildingMenuSearch.value.trim().toLowerCase();
  for (const list of [venueButtons, missionButtons, smallHomeButtons, homeButtons, premiumHomeButtons, storyHomeButtons]) {
    let any = false;
    for (const button of list.children) {
      const matches = button.textContent.toLowerCase().includes(term);
      button.classList.toggle("hidden", !matches);
      any ||= matches;
    }
    list.parentElement.classList.toggle("hidden", !any);
  }
}
els.buildingMenuSearch.addEventListener("input", () => {
  filterInteriorCatalog();
  furniture.filter(els.buildingMenuSearch.value);
});
function syncCatalogSearch() {
  if (catalogMode === "furniture") {
    const label = tr("Search furniture", "Buscar móveis", "Buscar muebles");
    els.buildingMenuSearch.placeholder = label + "…";
    els.buildingMenuSearch.setAttribute("aria-label", label);
  } else {
    const section = room.group.visible ? "interiors" : "buildings";
    els.buildingMenuSearch.placeholder = `Search ${section}…`;
    els.buildingMenuSearch.setAttribute("aria-label", `Search ${section} by name`);
  }
}
buildingsTab.onclick = () => { location.hash = ""; };
interiorsTab.onclick = () => { location.hash = lastInterior; };
furnitureTab.onclick = () => { location.hash = "furniture"; };
window.addEventListener("hashchange", () => { selectCatalog(); syncCatalogSearch(); });
document.addEventListener("visibilitychange", () => {
  syncExteriorMotion();
  if (document.hidden) { held.clear(); stopInteriorLoop(); }
  else if (room.group.visible) resumeInteriorLoop();
});
selectCatalog();
syncCatalogSearch();
