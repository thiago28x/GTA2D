import * as THREE from "three";
import { buildCar } from "../cars3d/builders.js";
import {
  NPC_BEARDS,
  NPC_BODY_ORDER,
  NPC_BOTTOM_STYLES,
  NPC_GLASSES,
  NPC_HAIRS,
  NPC_HATS,
  NPC_TOP_STYLES,
} from "./archetypes.js";
import { buildNpc } from "./builders.js";
import { buildCasinoGown } from "./casino-look.js";
import { applyNpcEmote, NPC_EMOTES } from "./emotes.js";
import {addStudioHomeOptions,applyStudioHome,clearStudioHome,studioHomeClip} from "./studio-home-routines.js";
import { addStudioRoutineOptions, applyStudioRoutine, clearStudioRoutine, studioRoutineClip } from "./studio-routines.js";
import {
  NPC_PALETTES,
  NPC_STUDIO_PRESETS,
  generateRandomNpcConfig,
  normalizeNpcConfig,
  serializeNpcOneLine,
} from "./presets.js";
import { PixelNpcRenderer } from "./renderer.js";
import { createNpcStudioScheduler, npcStudioConfigChangeNeedsRebuild } from "./studio-scheduler.js";
import { createCachedSolidMaterial, createCoastalGroundTexture } from "./textures.js";

const buildStudioNpc=(config,options)=>buildCasinoGown(config,options)??buildNpc(config,options);

const canvas = document.getElementById("viewport");
const renderer = new PixelNpcRenderer(canvas, {
  pixelScale: 3,
  outlineStrength: 0.78,
  frustumHalfH: 2.6,
  sunAngle: 130,
  background: "#6aad3b",
});

let studioLoop = null;
renderer.onInvalidate = () => studioLoop?.invalidate();

const els = {
  hudTitle: document.getElementById("hudTitle"),
  hudSub: document.getElementById("hudSub"),
  jsonOutput: document.getElementById("jsonOutput"),
  btnCopyJson: document.getElementById("btnCopyJson"),
  chkPlaceholder: document.getElementById("chkPlaceholder"),
  slotLegend: document.getElementById("slotLegend"),
  chkShowCar: document.getElementById("chkShowCar"),
  presetSelect: document.getElementById("presetSelect"),
  btnRandom: document.getElementById("btnRandom"),
  btnNextPreset: document.getElementById("btnNextPreset"),
  skinSwatches: document.getElementById("skinSwatches"),
  selTop: document.getElementById("selTop"),
  selBottom: document.getElementById("selBottom"),
  selHair: document.getElementById("selHair"),
  selBeard: document.getElementById("selBeard"),
  selHat: document.getElementById("selHat"),
  selGlasses: document.getElementById("selGlasses"),
  colTop: document.getElementById("colTop"),
  colPattern: document.getElementById("colPattern"),
  colUnder: document.getElementById("colUnder"),
  colBottom: document.getElementById("colBottom"),
  colShoes: document.getElementById("colShoes"),
  colHair: document.getElementById("colHair"),
  colHat: document.getElementById("colHat"),
  btnPlayPause: document.getElementById("btnPlayPause"),
  selEmote: document.getElementById("selEmote"),
  btnReplayEmote: document.getElementById("btnReplayEmote"),
  chkLoopEmote: document.getElementById("chkLoopEmote"),
  rngPixel: document.getElementById("rngPixel"),
  valPixel: document.getElementById("valPixel"),
  rngOutline: document.getElementById("rngOutline"),
  valOutline: document.getElementById("valOutline"),
  rngSun: document.getElementById("rngSun"),
  valSun: document.getElementById("valSun"),
};

/**
 * Coastal island sidewalk + asphalt crosswalk pad matching the main game screenshot.
 */
function buildCoastalStage() {
  const stage = new THREE.Group();
  stage.name = "CoastalStage";

  // 1) Coastal green grass backdrop
  const grassTex = createCoastalGroundTexture("#72b539", "#69aa33", 16);
  grassTex.repeat.set(22, 22);
  const grassMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshLambertMaterial({ map: grassTex })
  );
  grassMesh.rotation.x = -Math.PI * 0.5;
  grassMesh.position.set(0, -0.16, 0);
  grassMesh.receiveShadow = true;
  stage.add(grassMesh);

  // 2) Raised beige sidewalk plaza (z from -4.2 to +1.8)
  const sidewalkTex = createCoastalGroundTexture("#dcd1a9", "#d2c79f", 16);
  sidewalkTex.repeat.set(16, 4);
  const sidewalkMesh = new THREE.Mesh(
    new THREE.BoxGeometry(34, 0.14, 6.4),
    new THREE.MeshLambertMaterial({ map: sidewalkTex })
  );
  sidewalkMesh.position.set(0, -0.07, -1.2);
  sidewalkMesh.receiveShadow = true;
  stage.add(sidewalkMesh);

  // Sidewalk curb lip along z = +2.05
  const curbMesh = new THREE.Mesh(
    new THREE.BoxGeometry(34, 0.15, 0.34),
    createCachedSolidMaterial("#bcb59f")
  );
  curbMesh.position.set(0, -0.075, 2.08);
  curbMesh.receiveShadow = true;
  curbMesh.castShadow = true;
  stage.add(curbMesh);

  // 3) Dark charcoal asphalt street (z > 2.2)
  const asphaltTex = createCoastalGroundTexture("#4a4d55", "#44474f", 16);
  asphaltTex.repeat.set(16, 5);
  const roadMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 9.0),
    new THREE.MeshLambertMaterial({ map: asphaltTex })
  );
  roadMesh.rotation.x = -Math.PI * 0.5;
  roadMesh.position.set(0, -0.14, 6.7);
  roadMesh.receiveShadow = true;
  stage.add(roadMesh);

  // Crisp white curb edge line
  const whiteLine = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 0.14),
    createCachedSolidMaterial("#e2dec9")
  );
  whiteLine.rotation.x = -Math.PI * 0.5;
  whiteLine.position.set(0, -0.135, 2.55);
  whiteLine.receiveShadow = true;
  stage.add(whiteLine);

  // Yellow dashed centerline
  const yellowMat = createCachedSolidMaterial("#e5b739");
  for (let x = -14; x <= 14; x += 3.2) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.18), yellowMat);
    dash.rotation.x = -Math.PI * 0.5;
    dash.position.set(x, -0.134, 6.2);
    dash.receiveShadow = true;
    stage.add(dash);
  }

  // Crosswalk zebra stripes near x = 0
  const stripeMat = createCachedSolidMaterial("#e6e1c8");
  for (let z = 3.0; z <= 8.6; z += 0.92) {
    const zebra = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.48), stripeMat);
    zebra.rotation.x = -Math.PI * 0.5;
    zebra.position.set(-2.6, -0.133, z);
    zebra.receiveShadow = true;
    stage.add(zebra);
  }

  return stage;
}

const stage = buildCoastalStage();
renderer.scene.add(stage);

// Optional scale-reference car from cars3d/ parked along the street curb
const referenceCar = buildCar("tanCompactSedan", { forwardAxis: "z" });
referenceCar.group.position.set(2.8, -0.14, 3.6);
referenceCar.group.rotation.y = Math.PI * 0.5;
renderer.scene.add(referenceCar.group);

// Studio state
let viewMode = "single"; // "single" | "archetypes" | "crowd"
let animState = "walk";
let activeEmote = null;
let emoteTime = 0;
let isPlaying = true;
let debugPlaceholder = false;
const linkedPreset=NPC_STUDIO_PRESETS.findIndex(p=>"#"+p.id===location.hash);
let currentPresetIndex=linkedPreset<0?1:linkedPreset;
let currentConfig = normalizeNpcConfig(NPC_STUDIO_PRESETS[currentPresetIndex]);
let activeNpcEntries = [];
let npcGroup = new THREE.Group();
npcGroup.name = "ActiveNPCs";
renderer.scene.add(npcGroup);

function clearActiveNpcs() {
  for (const entry of activeNpcEntries) {
    npcGroup.remove(entry.npc.group);
    clearStudioRoutine(entry);
    clearStudioHome(entry);
    entry.npc.dispose();
  }
  activeNpcEntries = [];
}

function rebuildSceneNpcs(refocus = false) {
  clearActiveNpcs();
  const options = { debugPlaceholder, articulated: true };

  if (viewMode === "single") {
    const npc = buildStudioNpc(currentConfig, options);
    npc.group.position.set(0, 0, 0.25);
    npcGroup.add(npc.group);
    activeNpcEntries.push({ npc, phaseOffset: 0, baseX: 0, baseZ: 0.25 });

    referenceCar.group.visible = els.chkShowCar.checked && !activeEmote?.homePreview;
    referenceCar.group.position.set(1.85, -0.14, 3.35);

    els.hudTitle.textContent = currentConfig.name || "Custom Citizen";
    els.hudSub.textContent =
      `Corpo: ${currentConfig.body} • Top: ${currentConfig.topStyle} • Pernas: ${currentConfig.bottomStyle}` +
      (debugPlaceholder ? " • [SLOTS PLACEHOLDER]" : "");

    if (refocus) {
      renderer.setFocus(new THREE.Vector3(0.45, 0.72, 0.95), 1.0, 2.95);
    }
  } else if (viewMode === "archetypes") {
    const spacing = 1.65;
    NPC_BODY_ORDER.forEach((bodyType, i) => {
      const cfg = normalizeNpcConfig({ ...currentConfig, body: bodyType });
      const npc = buildNpc(cfg, options);
      const x = (i - (NPC_BODY_ORDER.length - 1) / 2) * spacing;
      npc.group.position.set(x, 0, 0.2);
      npcGroup.add(npc.group);
      activeNpcEntries.push({ npc, phaseOffset: i * 0.9, baseX: x, baseZ: 0.2 });
    });

    referenceCar.group.visible = els.chkShowCar.checked && !activeEmote?.homePreview;
    referenceCar.group.position.set(2.6, -0.14, 3.45);

    els.hudTitle.textContent = "4 Arquétipos — Regular • Mulher • Grande • Glam";
    els.hudSub.textContent =
      "Mesma configuração e mesmo rig de animação aplicados às 4 bases" +
      (debugPlaceholder ? " • [SLOTS PLACEHOLDER]" : "");

    if (refocus) {
      renderer.setFocus(new THREE.Vector3(0.25, 0.75, 0.95), 1.0, 3.6);
    }
  } else {
    // Crowd mode: all townspeople lined up along the coastal sidewalk in staggered rows!
    const cols = 12;
    const spacingX = 1.55;
    const spacingZ = 1.65;
    NPC_STUDIO_PRESETS.forEach((preset, idx) => {
      const row = Math.floor(idx / cols);
      const col = idx % cols;
      const itemsInRow = Math.min(cols, NPC_STUDIO_PRESETS.length - row * cols);
      const x = (col - (itemsInRow - 1) * 0.5) * spacingX;
      const z = -2.4 + row * spacingZ;
      const npc = buildStudioNpc(preset, options);
      npc.group.position.set(x, 0, z);
      // Slight varied facing toward street / sidewalk for lively crowd feel
      npc.group.rotation.y = ((idx % 5) - 2) * 0.14;
      npcGroup.add(npc.group);
      activeNpcEntries.push({
        npc,
        phaseOffset: idx * 0.65,
        baseX: x,
        baseZ: z,
      });
    });

    referenceCar.group.visible = els.chkShowCar.checked && !activeEmote?.homePreview;
    referenceCar.group.position.set(4.5, -0.14, 3.7);

    els.hudTitle.textContent = `${NPC_STUDIO_PRESETS.length} Cidadãos Modulares (Crowd Showcase)`;
    els.hudSub.textContent =
      "Todos gerados de 4 bases + 1 linha de configuração cada" +
      (debugPlaceholder ? " • [SLOTS PLACEHOLDER]" : "");

    if (refocus) {
      renderer.setFocus(new THREE.Vector3(0, 0.65, -0.5), 1.0, 7.6);
    }
  }

  els.jsonOutput.textContent = serializeNpcOneLine(currentConfig);
  updatePoseAll(simTime);
}

// Populate UI dropdowns & swatches
function fillSelect(selectEl, items, labels = {}) {
  selectEl.innerHTML = "";
  for (const value of items) {
    const opt = document.createElement("option");
    opt.value = value;
    opt.textContent = labels[value] || value;
    selectEl.appendChild(opt);
  }
}

const TOP_LABELS = {
  tshirt: "Camiseta (Manga Curta)",
  tank: "Regata (Braços Pele)",
  hibiscus: "Hibisco",
  sunsetPalm: "Palmeiras ao pôr do sol",
  hawaiian: "Havaiana (Estampada)",
  openShirt: "Camisa Aberta",
  longsleeve: "Manga Longa",
  jacket: "Jaqueta Aberta",
  striped: "Listrada",
  police: "Farda Policial",
  turnoutCoat: "Jaqueta de Bombeiro",
  clubCorset: "Corpete de Balada",
  laceDress: "Vestido de Renda",
  halter: "Frente Única",
  leopardDress: "Vestido Oncinha",
  raveSuit: "Body Neon",
  leatherVest: "Colete de Couro",
  dress: "Vestido",
  shirtless: "Sem Camisa",
};

const BOTTOM_LABELS = {
  shorts: "Shorts / Bermuda",
  pants: "Calça Comprida",
  skirt: "Saia",
  turnoutPants: "Calça de Bombeiro",
  swim: "Sunga / Praia",
  flareJeans: "Jeans Flare",
  sarong: "Canga",
};

const HAIR_LABELS = {
  none: "Careca / Nenhum",
  short: "Curto",
  parted: "Lateral / Topete",
  spiky: "Espetado",
  afro: "Afro",
  bun: "Coque",
  ponytail: "Rabo de Cavalo",
  bob: "Chanel / Bob",
  long: "Longo",
};

const HAT_LABELS = {
  none: "Nenhum",
  cap: "Boné",
  bucketHat: "Bucket Hat",
  sunHat: "Chapéu de Sol",
  beanie: "Gorro / Beanie",
  policeCap: "Quepe Policial",
  fireHelmet: "Capacete de Bombeiro",
  visor: "Viseira",
};

const GLASSES_LABELS = {
  none: "Nenhum",
  sunglasses: "Óculos Escuros",
  aviator: "Aviador",
  round: "Redondo",
};

const BEARD_LABELS = {
  none: "Sem Barba",
  stubble: "Por Fazer",
  mustache: "Bigode",
  full: "Barba Cheia",
};

fillSelect(els.selEmote, ["", ...NPC_EMOTES.map(clip => clip.id)], {
  "": "Sem emote",
  ...Object.fromEntries(NPC_EMOTES.map(clip => [clip.id, clip.label])),
});
addStudioRoutineOptions(els.selEmote);
addStudioHomeOptions(els.selEmote);
fillSelect(els.selTop, NPC_TOP_STYLES, TOP_LABELS);
fillSelect(els.selBottom, NPC_BOTTOM_STYLES, BOTTOM_LABELS);
fillSelect(els.selHair, NPC_HAIRS, HAIR_LABELS);
fillSelect(els.selBeard, NPC_BEARDS, BEARD_LABELS);
fillSelect(els.selHat, NPC_HATS, HAT_LABELS);
fillSelect(els.selGlasses, NPC_GLASSES, GLASSES_LABELS);

// Preset selector (all townspeople)
document.getElementById("presetTitle").textContent = `Cidadãos (${NPC_STUDIO_PRESETS.length} Presets)`;
NPC_STUDIO_PRESETS.forEach((p, idx) => {
  const opt = document.createElement("option");
  opt.value = String(idx);
  opt.textContent = p.name;
  els.presetSelect.appendChild(opt);
});

// Skin tone swatches
NPC_PALETTES.skin.forEach((hex) => {
  const btn = document.createElement("button");
  btn.className = "swatch-btn";
  btn.style.background = hex;
  btn.dataset.skin = hex;
  btn.title = hex;
  btn.addEventListener("click", () => {
    currentConfig = normalizeNpcConfig({ ...currentConfig, skin: hex });
    syncControlsFromConfig();
    scheduleConfigChange();
  });
  els.skinSwatches.appendChild(btn);
});

function syncControlsFromConfig() {
  document.querySelectorAll("[data-body]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.body === currentConfig.body);
  });
  document.querySelectorAll("[data-skin]").forEach((btn) => {
    btn.classList.toggle(
      "active",
      btn.dataset.skin.toLowerCase() === currentConfig.skin.toLowerCase()
    );
  });

  els.selTop.value = currentConfig.topStyle;
  els.selBottom.value = currentConfig.bottomStyle;
  els.selHair.value = currentConfig.hair;
  els.selBeard.value = currentConfig.beard;
  els.selHat.value = currentConfig.hat;
  els.selGlasses.value = currentConfig.glasses;

  els.colTop.value = currentConfig.topColor;
  els.colPattern.value = currentConfig.patternColor;
  els.colUnder.value = currentConfig.undershirtColor;
  els.colBottom.value = currentConfig.bottomColor;
  els.colShoes.value = currentConfig.shoesColor;
  els.colHair.value = currentConfig.hairColor;
  els.colHat.value = currentConfig.hatColor;
}

// Event bindings
document.querySelectorAll("[data-mode]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (viewMode === btn.dataset.mode) return;
    viewMode = btn.dataset.mode;
    if(viewMode!=="single" && activeEmote?.homePreview)selectEmote(null);
    document.querySelectorAll("[data-mode]").forEach((b) => {
      b.classList.toggle("active", b === btn);
    });
    studioLoop.queueRebuild(true);
  });
});

els.chkPlaceholder.addEventListener("change", () => {
  debugPlaceholder = els.chkPlaceholder.checked;
  els.slotLegend.style.display = debugPlaceholder ? "grid" : "none";
  studioLoop.queueRebuild(false);
});

els.chkShowCar.addEventListener("change", () => {
  referenceCar.group.visible = els.chkShowCar.checked && !activeEmote?.homePreview;
  studioLoop.invalidate();
});

els.presetSelect.addEventListener("change", () => {
  currentPresetIndex = Number(els.presetSelect.value);
  currentConfig = normalizeNpcConfig(NPC_STUDIO_PRESETS[currentPresetIndex]);
  syncControlsFromConfig();
  scheduleConfigChange();
});

els.btnNextPreset.addEventListener("click", () => {
  currentPresetIndex = (currentPresetIndex + 1) % NPC_STUDIO_PRESETS.length;
  els.presetSelect.value = String(currentPresetIndex);
  currentConfig = normalizeNpcConfig(NPC_STUDIO_PRESETS[currentPresetIndex]);
  syncControlsFromConfig();
  scheduleConfigChange();
});

els.btnRandom.addEventListener("click", () => {
  const seed = Math.floor(Math.random() * 1e9);
  currentConfig = generateRandomNpcConfig(seed);
  syncControlsFromConfig();
  scheduleConfigChange();
});

document.querySelectorAll("[data-body]").forEach((btn) => {
  btn.addEventListener("click", () => {
    currentConfig = normalizeNpcConfig({ ...currentConfig, body: btn.dataset.body });
    syncControlsFromConfig();
    scheduleConfigChange();
  });
});

const fieldBindings = [
  [els.selTop, "topStyle"],
  [els.selBottom, "bottomStyle"],
  [els.selHair, "hair"],
  [els.selBeard, "beard"],
  [els.selHat, "hat"],
  [els.selGlasses, "glasses"],
  [els.colTop, "topColor"],
  [els.colPattern, "patternColor"],
  [els.colUnder, "undershirtColor"],
  [els.colBottom, "bottomColor"],
  [els.colShoes, "shoesColor"],
  [els.colHair, "hairColor"],
  [els.colHat, "hatColor"],
];

for (const [el, key] of fieldBindings) {
  el.addEventListener("input", () => {
    currentConfig = normalizeNpcConfig({
      ...currentConfig,
      name: "Custom Citizen",
      [key]: el.value,
    });
    scheduleConfigChange();
  });
}

function scheduleConfigChange() {
  els.jsonOutput.textContent = serializeNpcOneLine(currentConfig);
  if (npcStudioConfigChangeNeedsRebuild(viewMode)) studioLoop.queueRebuild(false);
}

function setPlaying(playing) {
  isPlaying = playing;
  els.btnPlayPause.textContent = playing ? "Pausar" : "Tocar";
  studioLoop?.invalidate();
}

function selectEmote(clip) {
  const returning=activeEmote?.homePreview && !clip?.homePreview;
  activeEmote = clip;
  referenceCar.group.visible = els.chkShowCar.checked && !activeEmote?.homePreview;
  emoteTime = 0;
  els.selEmote.value = clip?.id ?? "";
  els.btnReplayEmote.disabled = els.chkLoopEmote.disabled = !clip;
  document.querySelectorAll("[data-anim]").forEach(btn => {
    btn.classList.toggle("active", !clip && btn.dataset.anim === animState);
  });
  if (clip) setPlaying(true);
  if(clip?.homePreview && viewMode!=="single"){
    viewMode="single";
    document.querySelectorAll("[data-mode]").forEach(b=>b.classList.toggle("active",b.dataset.mode==="single"));
    rebuildSceneNpcs(false);
  }
  updatePoseAll(simTime);
  if(clip?.homePreview){
    const preview=activeNpcEntries[0]?.homeStudio;
    if(preview)renderer.setFocus(new THREE.Vector3(0,.83,.57),1,Math.max(1.84,preview.span*.52));
  }else if(returning && viewMode==="single")renderer.setFocus(new THREE.Vector3(.45,.72,.95),1,2.95);

  studioLoop.invalidate();
}

document.querySelectorAll("[data-anim]").forEach((btn) => {
  btn.addEventListener("click", () => {
    animState = btn.dataset.anim;
    selectEmote(null);
  });
});

els.selEmote.addEventListener("change", () => {
  selectEmote(NPC_EMOTES.find(clip => clip.id === els.selEmote.value) ?? studioRoutineClip(els.selEmote.value) ?? studioHomeClip(els.selEmote.value));
});
els.btnReplayEmote.addEventListener("click", () => selectEmote(activeEmote));

els.btnPlayPause.addEventListener("click", () => {
  if (!isPlaying && activeEmote && emoteTime >= activeEmote.duration) emoteTime = 0;
  setPlaying(!isPlaying);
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

document.querySelectorAll("[data-light]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-light]").forEach((b) => {
      b.classList.toggle("active", b === btn);
    });
    renderer.setLightingPreset(btn.dataset.light);
  });
});

document.querySelectorAll("[data-iso]").forEach((btn) => {
  btn.addEventListener("click", () => {
    renderer.snapIso(Number(btn.dataset.iso));
  });
});

els.btnCopyJson.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(els.jsonOutput.textContent);
    els.btnCopyJson.textContent = "Copiado!";
    setTimeout(() => {
      els.btnCopyJson.textContent = "Copiar";
    }, 1200);
  } catch {
    els.btnCopyJson.textContent = "Erro";
  }
});

window.addEventListener("resize", () => {
  renderer.resize();
});

// Animation loop
let simTime = 0;


function updatePoseAll(t,dt=0) {
  for (let i=0;i<activeNpcEntries.length;i++) {
    const entry=activeNpcEntries[i];
    if(activeEmote?.homePreview && i===0){clearStudioRoutine(entry);applyStudioHome(entry,activeEmote,emoteTime,dt);continue;}
    clearStudioHome(entry);
    if(activeEmote?.previewRoutine&&i<4){applyStudioRoutine(entry,activeEmote,emoteTime);continue;}
    clearStudioRoutine(entry);
    if (activeEmote && !activeEmote.previewRoutine && !activeEmote.homePreview) applyNpcEmote(entry.npc, activeEmote, emoteTime);
    else entry.npc.setPose(animState, t * 5.2 + entry.phaseOffset);
  }
}

function advanceAnimation(dt) {
  simTime += dt;
  if (activeEmote) {
    emoteTime += dt;
    if (emoteTime >= activeEmote.duration) {
      if (els.chkLoopEmote.checked) emoteTime %= activeEmote.duration;
      else {
        emoteTime = activeEmote.duration;
        setPlaying(false);
      }
    }
  }
  updatePoseAll(simTime,dt);
}

// The roster and current body counts are sourced from actual authored data.
document.querySelector('[data-mode="archetypes"]').textContent = `${NPC_BODY_ORDER.length} Corpos`;
document.querySelector('[data-mode="crowd"]').textContent = `${NPC_STUDIO_PRESETS.length} NPCs`;
studioLoop = createNpcStudioScheduler({
  requestFrame: (fn) => requestAnimationFrame(fn), cancelFrame: (id) => cancelAnimationFrame(id),
  render: () => renderer.render(), rebuild: rebuildSceneNpcs,
  advance: advanceAnimation, playing: () => isPlaying,
});
document.addEventListener("visibilitychange", () => studioLoop.setVisible(!document.hidden));
studioLoop.setVisible(!document.hidden);

// Initial boot
els.presetSelect.value = String(currentPresetIndex);
syncControlsFromConfig();
studioLoop.queueRebuild(true);
