import {
  PALETTES,
  PRESETS,
  BUILDING_CATEGORIES,
  generateRecipeFromSeed,
  buildProceduralHouse,
} from "./generator.js";
import { PixelBuildingRenderer } from "./renderer.js";

const canvas = document.getElementById("viewport");
const renderer = new PixelBuildingRenderer(canvas);

const els = {
  title: document.getElementById("houseTitle"),
  presetSelect: document.getElementById("presetSelect"),
  paletteSelect: document.getElementById("paletteSelect"),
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
  for (const [key, preset] of Object.entries(PRESETS)) {
    if ((preset.category || "houses") !== cat.id) continue;
    const opt = document.createElement("option");
    opt.value = key;
    opt.textContent = preset.label;
    groupEl.appendChild(opt);
  }
  if (groupEl.children.length > 0) {
    els.presetSelect.appendChild(groupEl);
  }
}
els.presetSelect.value = "ref6";

for (const [key, pal] of Object.entries(PALETTES)) {
  const opt = document.createElement("option");
  opt.value = key;
  opt.textContent = pal.name;
  els.paletteSelect.appendChild(opt);
}

let currentRecipe = structuredClone(PRESETS.ref6);
let currentBuild = null;

function setVisible(el, show) {
  el.classList.toggle("hidden", !show);
}

function syncUIFromRecipe(recipe) {
  const arch = recipe.archetype || "bungalow";
  els.title.textContent = recipe.label;
  els.seedInput.value = recipe.seed;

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

function rebuildHouse() {
  if (currentBuild) {
    renderer.scene.remove(currentBuild.group);
    currentBuild.dispose();
  }
  currentBuild = buildProceduralHouse(currentRecipe);
  renderer.scene.add(currentBuild.group);
  renderer.render();
}

// Event handlers
els.presetSelect.addEventListener("change", () => {
  const key = els.presetSelect.value;
  currentRecipe = structuredClone(PRESETS[key]);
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
  const seed = Math.floor(1 + Math.random() * 99998);
  currentRecipe = generateRecipeFromSeed(seed, currentRecipe.archetype);
  syncUIFromRecipe(currentRecipe);
  rebuildHouse();
});

els.randomAnyBtn.addEventListener("click", () => {
  const seed = Math.floor(1 + Math.random() * 99998);
  currentRecipe = generateRecipeFromSeed(seed, null);
  syncUIFromRecipe(currentRecipe);
  rebuildHouse();
});

els.seedInput.addEventListener("change", () => {
  const seed = Math.max(1, parseInt(els.seedInput.value, 10) || 1);
  currentRecipe = generateRecipeFromSeed(seed, currentRecipe.archetype);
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
