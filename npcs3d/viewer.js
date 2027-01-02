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
import { buildCasualChicStyleA, STYLE_A_PRESET } from "./casual-chic-style-a.js";
import { buildGothGirlStyleB, GOTH_GIRL_STYLE_B_PRESET } from "./goth-girl-style-b.js";
import { buildPoolPartyDivaStyleC } from "./pool-party-diva-style-c.js";
import { buildDiva3, DIVA3_PRESET } from "./diva3.js";
import { applyNpcEmote, NPC_EMOTES } from "./emotes.js";
import {addStudioHomeOptions,applyStudioHome,clearStudioHome,studioHomeClip} from "./studio-home-routines.js";
import { addStudioRoutineOptions, applyStudioRoutine, clearStudioRoutine, studioRoutineClip } from "./studio-routines.js";
import {
  NPC_PALETTES,
  NPC_STUDIO_PRESETS,
  generateRandomNpcConfig,
  normalizeNpcConfig,
  // serializeNpcOneLine, // JSON output disabled.
} from "./presets.js";
import { PixelNpcRenderer } from "./renderer.js";
import { createNpcStudioScheduler, npcStudioConfigChangeNeedsRebuild } from "./studio-scheduler.js";
import { createCachedSolidMaterial, createCoastalGroundTexture } from "./textures.js";

const STUDIO_EXTRA_PRESETS = [
  STYLE_A_PRESET,
  GOTH_GIRL_STYLE_B_PRESET,
  DIVA3_PRESET,
  {
    id: "pool_party_diva_style_c",
    name: "Pool Party Diva (Style C)",
    body: "glam",
    bustShape: "contoured",
    skin: "#cc8d5e",
    topStyle: "bikiniTop",
    topColor: "#e95284",
    patternColor: "#f0cc5b",
    bottomStyle: "sarong",
    bottomColor: "#3abbb3",
    shoesStyle: "wedges",
    shoesColor: "#cfa165",
    hair: "bun",
    hairColor: "#432533",
    glasses: "none",
    earrings: true,
    makeup: "glam",
    lipColor: "#ea4e82",
    handbagColor: "#40c9bf",
  },
];
const ALL_STUDIO_PRESETS = [...NPC_STUDIO_PRESETS, ...STUDIO_EXTRA_PRESETS];

const isStyleA = config => config?.id === STYLE_A_PRESET.id;
const isStyleB = config => config?.id === GOTH_GIRL_STYLE_B_PRESET.id;
const isDiva3 = config => config?.id === DIVA3_PRESET.id;
const isConceptStyle = config => isStyleA(config) || isStyleB(config) || isDiva3(config);
const buildStudioNpc = (config, options) => {
  if (isStyleA(config)) return buildCasualChicStyleA(config, options);
  if (isStyleB(config)) return buildGothGirlStyleB(config, options);
  if (isDiva3(config)) return buildDiva3(config, options);
  if (config?.id === "pool_party_diva_style_c") {
    return buildPoolPartyDivaStyleC({ ...options, config });
  }
  return buildCasinoGown(config, options) ?? buildNpc(config, options);
};

const canvas = document.getElementById("viewport");
const renderer = new PixelNpcRenderer(canvas, {
  pixelScale: 2,
  outlineStrength: 0.24,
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
  btnPrevPreset: document.getElementById("btnPrevPreset"),
  btnNextPreset: document.getElementById("btnNextPreset"),
  meshStats: document.getElementById("meshStats"),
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

function buildConceptFloor() {
  const floorMat = new THREE.MeshLambertMaterial({ color:"#e1dcca" });
  floorMat.onBeforeCompile = shader => {
    shader.vertexShader = "varying vec2 vConceptGround;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvConceptGround = (modelMatrix * vec4(position, 1.0)).xz;",
    );
    shader.fragmentShader = "varying vec2 vConceptGround;\n" + shader.fragmentShader.replace(
      "#include <color_fragment>",
      `
      #include <color_fragment>
      vec2 ceramicUV = (vConceptGround + vec2(.09,.04)) / .31;
      vec2 seam = min(fract(ceramicUV), 1.0 - fract(ceramicUV));
      vec2 ceramicAA = max(fwidth(ceramicUV), vec2(.003));
      vec2 tile = smoothstep(vec2(.005), vec2(.005) + ceramicAA, seam);
      float studioDepth = dot(vConceptGround - vec2(0.0,.23), vec2(-.43,.90));
      float farFade = 1.0-smoothstep(.18,2.5,studioDepth * -1.0);
      float warmGrad = mix(.84,1.03,smoothstep(-3.2,.65,studioDepth));
      diffuseColor.rgb *= warmGrad * (1.0-(1.0-min(tile.x,tile.y))*.165*farFade);
      `,
    );
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(32, 32), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -.0015;
  floor.receiveShadow = true;
  floor.name = "StyleAConceptCeramicFloor";
  return floor;
}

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
const LAST_CHARACTER_KEY = "turboVice.npcStudio.lastCharacter.v1";
const linkedPreset = ALL_STUDIO_PRESETS.findIndex(p => "#" + p.id === location.hash);
function loadLastCharacter() {
  try {
    const saved = JSON.parse(localStorage.getItem(LAST_CHARACTER_KEY));
    if (!saved || typeof saved.config !== "object" || !saved.config ||
        typeof saved.config.id !== "string") return null;
    const index = ALL_STUDIO_PRESETS.findIndex(p => p.id === saved.presetId);
    if (index < 0) return null;
    // A different explicit preset link takes priority over the last character.
    if (linkedPreset >= 0 && (linkedPreset !== index ||
        saved.config.id !== ALL_STUDIO_PRESETS[linkedPreset].id)) return null;
    return { index, config: normalizeNpcConfig(saved.config) };
  } catch { return null; }
}
const lastCharacter = loadLastCharacter();
let currentPresetIndex = lastCharacter?.index ?? (linkedPreset < 0 ? 1 : linkedPreset);
let currentConfig = lastCharacter?.config ?? normalizeNpcConfig(ALL_STUDIO_PRESETS[currentPresetIndex]);
function saveLastCharacter() {
  try {
    localStorage.setItem(LAST_CHARACTER_KEY, JSON.stringify({
      presetId: ALL_STUDIO_PRESETS[currentPresetIndex].id,
      config: currentConfig,
    }));
  } catch { /* Storage may be unavailable in private/restricted browsing. */ }
}
function syncPresetHash() {
  if (!location.hash || !ALL_STUDIO_PRESETS.some(p => "#" + p.id === location.hash)) return;
  const preset = ALL_STUDIO_PRESETS.find(p => p.id === currentConfig.id);
  const hash = preset ? "#" + preset.id : "";
  if (location.hash !== hash) history.replaceState(history.state, "", location.pathname + location.search + hash);
}
if (isConceptStyle(currentConfig)) animState = "idle";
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

let conceptFloor = null;
let conceptView = false;
let coastalControls = null;
function showReferenceCar() {
  referenceCar.group.visible = !conceptView && els.chkShowCar.checked && !activeEmote?.homePreview;
}
function updateConceptView() {
  const next = viewMode === "single" && isConceptStyle(currentConfig)
    && !activeEmote?.homePreview && !activeEmote?.previewRoutine;
  if (next === conceptView) return;
  conceptView = next;
  if (next && !conceptFloor) {
    conceptFloor = buildConceptFloor();
    renderer.scene.add(conceptFloor);
  }
  if (conceptFloor) conceptFloor.visible = next;
  stage.visible = !next;
  els.chkShowCar.disabled = next;
  els.chkShowCar.title = next ? "A apresentação de referência usa apenas o piso de estúdio." : "";
  if (next) coastalControls = {
    pixel: Number(els.rngPixel.value),
    outline: Number(els.rngOutline.value),
    sun: Number(els.rngSun.value),
  };
  const settings = next ? { pixel:1, outline:62, sun:55 } : coastalControls;
  renderer.setConceptLook(next);
  if (settings) {
    els.rngPixel.value = els.valPixel.textContent = settings.pixel;
    els.rngOutline.value = els.valOutline.textContent = settings.outline;
    els.rngSun.value = els.valSun.textContent = settings.sun;
    renderer.setPixelScale(settings.pixel);
    renderer.setOutlineStrength(settings.outline / 100);
    renderer.setSunAngle(settings.sun);
  }
  showReferenceCar();
}
function focusSingleNpc() {
  if (isDiva3(currentConfig)) {
    renderer.setFocus(new THREE.Vector3(0, .76, .25), 1, .87, { azimuth: -.37, elevation: .16 });
  } else if (isConceptStyle(currentConfig)) {
    renderer.setFocus(new THREE.Vector3(0, .638, .25), 1, .72, { azimuth: -.485, elevation: .23 });
  } else {
    renderer.setFocus(new THREE.Vector3(.45, .72, .95), 1, 2.95);
  }
}

function rebuildSceneNpcs(refocus = false) {
  clearActiveNpcs();
  updateConceptView();
  const options = { debugPlaceholder, articulated: true };

  if (viewMode === "single") {
    const npc = buildStudioNpc(currentConfig, options);
    npc.group.position.set(0, 0, 0.25);
    npcGroup.add(npc.group);
    activeNpcEntries.push({ npc, phaseOffset: 0, baseX: 0, baseZ: 0.25 });

    showReferenceCar();
    referenceCar.group.position.set(1.85, -0.14, 3.35);

    els.hudTitle.textContent = currentConfig.name || "Custom Citizen";
    els.hudSub.textContent =
      `Corpo: ${currentConfig.body} • Top: ${currentConfig.topStyle} • Pernas: ${currentConfig.bottomStyle}` +
      (debugPlaceholder ? " • [SLOTS PLACEHOLDER]" : "");

    if (isConceptStyle(currentConfig)) els.hudSub.textContent = "Protótipo do estúdio · silhueta e roupa fixas · cores editáveis";
    if (refocus) focusSingleNpc();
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

    showReferenceCar();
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

    showReferenceCar();
    referenceCar.group.position.set(4.5, -0.14, 3.7);

    els.hudTitle.textContent = `${NPC_STUDIO_PRESETS.length} Cidadãos Modulares (Crowd Showcase)`;
    els.hudSub.textContent =
      "Todos gerados de 4 bases + 1 linha de configuração cada" +
      (debugPlaceholder ? " • [SLOTS PLACEHOLDER]" : "");

    if (refocus) {
      renderer.setFocus(new THREE.Vector3(0, 0.65, -0.5), 1.0, 7.6);
    }
  }

  els.hudSub.textContent += " • MMB: Pan";

  // els.jsonOutput.textContent = serializeNpcOneLine(currentConfig);
  updateMeshStats();
  updatePoseAll(simTime);
}

// Count only NPC geometry once per rebuild, not every frame or render pass.
function updateMeshStats() {
  let vertices = 0, polygons = 0;
  for (const { npc } of activeNpcEntries) {
    npc.group.traverseVisible(mesh => {
      if (!mesh.isMesh || !mesh.geometry) return;
      const geometry = mesh.geometry;
      const vertexCount = geometry.getAttribute("position")?.count ?? 0;
      const indexCount = geometry.index?.count ?? vertexCount;
      const drawCount = Math.max(0, Math.min(indexCount - geometry.drawRange.start, geometry.drawRange.count));
      const instances = mesh.isInstancedMesh ? mesh.count : 1;
      vertices += vertexCount * instances;
      polygons += Math.floor(drawCount / 3) * instances;
    });
  }
  els.meshStats.textContent = "Vertices: " + vertices.toLocaleString() + " | Polys: " + polygons.toLocaleString();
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
document.getElementById("presetTitle").textContent = `Cidadãos (${ALL_STUDIO_PRESETS.length} Presets)`;
ALL_STUDIO_PRESETS.forEach((p, idx) => {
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

const styleALockedFields = [
  els.selTop, els.selBottom, els.selHair, els.selBeard, els.selHat, els.selGlasses,
  els.colPattern, els.colUnder, els.colHat, ...document.querySelectorAll("[data-body]"),
];
const baseFieldTitles = new Map(styleALockedFields.map(el => [el, el.getAttribute("title")]));
function syncControlsFromConfig() {
  const fixedLook = isConceptStyle(currentConfig);
  for (const el of styleALockedFields) {
    const locked = el === els.colPattern ? isStyleA(currentConfig) : fixedLook;
    el.disabled = locked;
    const title = locked ? "Peça fixa neste protótipo do estúdio. Escolha outro preset para trocar o modelo." : baseFieldTitles.get(el);
    if (title) el.title = title;
    else el.removeAttribute("title");
  }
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
  showReferenceCar();
  studioLoop.invalidate();
});

function selectStudioPreset(index) {
  const wasConcept = isConceptStyle(currentConfig);
  const wasDiva3 = isDiva3(currentConfig);
  currentPresetIndex = index;
  els.presetSelect.value = String(index);
  currentConfig = normalizeNpcConfig(ALL_STUDIO_PRESETS[index]);
  const isConcept = isConceptStyle(currentConfig);
  if (isConcept && !activeEmote) {
    animState = "idle";
    selectEmote(null);
  }
  syncControlsFromConfig();
  scheduleConfigChange(viewMode === "single" && (wasConcept !== isConcept || wasDiva3 !== isDiva3(currentConfig)) && !activeEmote?.homePreview);
}
els.presetSelect.addEventListener("change", () => selectStudioPreset(Number(els.presetSelect.value)));
els.btnPrevPreset.addEventListener("click", () => selectStudioPreset((currentPresetIndex - 1 + ALL_STUDIO_PRESETS.length) % ALL_STUDIO_PRESETS.length));
els.btnNextPreset.addEventListener("click", () => selectStudioPreset((currentPresetIndex + 1) % ALL_STUDIO_PRESETS.length));

els.btnRandom.addEventListener("click", () => {
  const refocus = viewMode === "single" && isConceptStyle(currentConfig) && !activeEmote?.homePreview;
  const seed = Math.floor(Math.random() * 1e9);
  currentConfig = generateRandomNpcConfig(seed);
  syncControlsFromConfig();
  scheduleConfigChange(refocus);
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
    const fixedName = isStyleA(currentConfig)
      ? STYLE_A_PRESET.name
      : isStyleB(currentConfig)
        ? GOTH_GIRL_STYLE_B_PRESET.name
        : "Custom Citizen";
    currentConfig = normalizeNpcConfig({
      ...currentConfig,
      name: fixedName,
      [key]: el.value,
    });
    scheduleConfigChange();
  });
}

function scheduleConfigChange(refocus = false) {
  // els.jsonOutput.textContent = serializeNpcOneLine(currentConfig);
  saveLastCharacter();
  syncPresetHash();
  if (npcStudioConfigChangeNeedsRebuild(viewMode)) studioLoop.queueRebuild(refocus);
}

function setPlaying(playing) {
  isPlaying = playing;
  els.btnPlayPause.textContent = playing ? "Pausar" : "Tocar";
  studioLoop?.invalidate();
}

function selectEmote(clip) {
  const returning=activeEmote?.homePreview && !clip?.homePreview;
  activeEmote = clip;
  updateConceptView();
  showReferenceCar();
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
  }else if(returning && viewMode==="single")focusSingleNpc();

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

document.querySelectorAll("[data-view]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-view]").forEach((b) => {
      b.classList.toggle("active", b === btn);
    });
    renderer.setViewMode(btn.dataset.view);
  });
});

document.querySelectorAll("[data-iso]").forEach((btn) => {
  btn.addEventListener("click", () => {
    renderer.snapIso(Number(btn.dataset.iso));
  });
});

/* JSON output/copy disabled.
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

*/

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
saveLastCharacter();
if (isConceptStyle(currentConfig)) selectEmote(null);
studioLoop.queueRebuild(true);
