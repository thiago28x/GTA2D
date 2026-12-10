import {
  PALETTES,
  PRESETS,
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
  randomBtn: document.getElementById("randomBtn"),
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
  rngPixel: document.getElementById("rngPixel"),
  valPixel: document.getElementById("valPixel"),
  rngOutline: document.getElementById("rngOutline"),
  valOutline: document.getElementById("valOutline"),
  rngSun: document.getElementById("rngSun"),
  valSun: document.getElementById("valSun"),
  copyJsonBtn: document.getElementById("copyJsonBtn"),
};

// Populate selects
for (const [key, preset] of Object.entries(PRESETS)) {
  const opt = document.createElement("option");
  opt.value = key;
  opt.textContent = preset.label;
  els.presetSelect.appendChild(opt);
}

for (const [key, pal] of Object.entries(PALETTES)) {
  const opt = document.createElement("option");
  opt.value = key;
  opt.textContent = pal.name;
  els.paletteSelect.appendChild(opt);
}

let currentRecipe = structuredClone(PRESETS.ref6);
let currentBuild = null;

function syncUIFromRecipe(recipe) {
  els.title.textContent = recipe.label;
  els.seedInput.value = recipe.seed;
  els.chkSideWing.checked = recipe.sideWing.enabled;
  els.chkCarport.checked = recipe.carport.enabled;
  els.chkAwning.checked = recipe.features.doorAwning;
  els.chkShutters.checked = recipe.features.shutteredBay;
  els.chkAC.checked = recipe.features.acUnit;
  els.chkSkylight.checked = recipe.features.skylight;
  els.chkChimney.checked = recipe.features.chimney;
  els.chkAntenna.checked = recipe.features.tvAntenna;
  els.chkTank.checked = recipe.features.waterTank;
  els.chkYard.checked = recipe.features.yardBase;

  // Match palette key if present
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

els.randomBtn.addEventListener("click", () => {
  const seed = Math.floor(1 + Math.random() * 99998);
  currentRecipe = generateRecipeFromSeed(seed);
  syncUIFromRecipe(currentRecipe);
  rebuildHouse();
});

els.seedInput.addEventListener("change", () => {
  const seed = Math.max(1, parseInt(els.seedInput.value, 10) || 1);
  currentRecipe = generateRecipeFromSeed(seed);
  syncUIFromRecipe(currentRecipe);
  rebuildHouse();
});

const toggleMap = [
  [els.chkSideWing, (v) => (currentRecipe.sideWing.enabled = v)],
  [els.chkCarport, (v) => (currentRecipe.carport.enabled = v)],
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
