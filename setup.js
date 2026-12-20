import * as THREE from "three";
import { API_URL, requireAuth } from "./game3d/auth.js";
import { buildNpc } from "./npcs3d/builders.js";
import { NPC_PRESETS_BY_ID } from "./npcs3d/presets.js";
import { PLAYER_MESH_IDS } from "./data/player-meshes.js";
import {
  SKIN_TONES, HAIR_COLORS, TOP_COLORS, BOTTOM_COLORS, HAIR_STYLES, TOP_STYLES,
  decodePlayerLook, encodePlayerLook, resolveLookConfig,
} from "./shared/player-look.js";

const { token, user } = await requireAuth({ allowNotOnboarded: true });
const returnToLanding = new URLSearchParams(location.search).get("return") === "landing";

const presets = PLAYER_MESH_IDS.map((id) => NPC_PRESETS_BY_ID[id]).filter(Boolean);
const savedLook = decodePlayerLook(user.playerMesh);
let selectedIdx = Math.max(0, presets.findIndex((p) => p.id === savedLook?.presetId));
// Customization overrides; kept when cycling bodies, null = preset default.
const overrides = {
  skin: savedLook?.skin ?? null,
  hairColor: savedLook?.hairColor ?? null,
  topColor: savedLook?.topColor ?? null,
  bottomColor: savedLook?.bottomColor ?? null,
  hair: savedLook?.hair ?? null,
  topStyle: savedLook?.topStyle ?? null,
};

const usernameInput = document.getElementById("usernameInput");
const lookCounter = document.getElementById("lookCounter");
const setupMsg = document.getElementById("setupMsg");
const saveBtn = document.getElementById("saveBtn");
usernameInput.value = user.username || "";
if (user.onboarded) {
  document.querySelector(".preview-col h1").textContent = "Change Your Look";
  saveBtn.textContent = "Save Changes";
}

// Three.js 3D preview. Best-effort: if WebGL is unavailable the
// controls below must still work, so a renderer failure never blocks selection.
const canvas = document.getElementById("previewCanvas");
let renderer = null;
let scene = null;
let camera = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(36, 1, 0.1, 30);
  camera.position.set(0, 1.35, 3.1);
  camera.lookAt(0, 0.9, 0);

  scene.add(new THREE.AmbientLight(0xffffff, 0.85));
  const dir = new THREE.DirectionalLight(0xfff4dd, 1.1);
  dir.position.set(2.5, 4, 3);
  scene.add(dir);

  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.85, 0.14, 24),
    new THREE.MeshLambertMaterial({ color: 0xd8c49a })
  );
  pedestal.position.y = -0.07;
  scene.add(pedestal);
} catch {
  renderer = null;
  scene = null;
  camera = null;
}

let npcBuilt = null;
let npcGroup = null;
function resize() {
  if (!renderer) return;
  const w = canvas.clientWidth || 300;
  const h = canvas.clientHeight || 300;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
resize();
window.addEventListener("resize", resize);

function effective(field) {
  return overrides[field] ?? presets[selectedIdx][field];
}

function refreshControls() {
  for (const el of document.querySelectorAll("[data-swatch-field]")) {
    el.classList.toggle("active", effective(el.dataset.swatchField) === el.dataset.swatchValue);
  }
  for (const el of document.querySelectorAll("[data-step-value]")) {
    const field = el.dataset.stepValue;
    const options = field === "hair" ? HAIR_STYLES : TOP_STYLES;
    el.textContent = options.find(([id]) => id === effective(field))?.[1] ?? effective(field);
  }
}

function select(idx) {
  selectedIdx = (idx + presets.length) % presets.length;
  const p = presets[selectedIdx];
  lookCounter.textContent = `${selectedIdx + 1} / ${presets.length}`;
  refreshControls();
  if (!scene) return;
  const angle = npcGroup?.rotation.y ?? 0;
  if (npcGroup) scene.remove(npcGroup);
  npcBuilt?.dispose?.();
  npcBuilt = buildNpc(resolveLookConfig(encodePlayerLook(p.id, overrides), NPC_PRESETS_BY_ID));
  npcBuilt.setPose?.("idle", 0);
  npcGroup = npcBuilt.group;
  npcGroup.rotation.y = angle;
  scene.add(npcGroup);
}

// --- Customization controls (mobile-first: big swatches + steppers) ---
const customizeEl = document.getElementById("customize");
const tabBar = document.createElement("div");
tabBar.className = "tabs";
const panels = {};
for (const [id, label] of [["hair", "Skin & Hair"], ["outfit", "Outfit & Colors"]]) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = label;
  btn.dataset.tab = id;
  btn.addEventListener("click", () => showPanel(id));
  tabBar.appendChild(btn);
  const panel = document.createElement("div");
  panel.className = "panel";
  panel.hidden = true;
  panels[id] = panel;
}
const resetBtn = document.createElement("button");
resetBtn.type = "button";
resetBtn.textContent = "Reset";
resetBtn.addEventListener("click", () => {
  for (const field of Object.keys(overrides)) overrides[field] = null;
  select(selectedIdx);
});
tabBar.appendChild(resetBtn);
customizeEl.append(tabBar, panels.hair, panels.outfit);
function showPanel(id) {
  for (const [pid, panel] of Object.entries(panels)) panel.hidden = pid !== id;
  for (const btn of tabBar.querySelectorAll("[data-tab]")) {
    btn.classList.toggle("active", btn.dataset.tab === id);
  }
}
showPanel("hair");

function swatchRow(parent, label, field, colors) {
  const wrap = document.createElement("div");
  const lab = document.createElement("label");
  lab.className = "opt-label";
  lab.textContent = label;
  const row = document.createElement("div");
  row.className = "swatches";
  for (const color of colors) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "swatch";
    btn.style.background = color;
    btn.dataset.swatchField = field;
    btn.dataset.swatchValue = color;
    btn.setAttribute("aria-label", `${label} ${color}`);
    btn.addEventListener("click", () => {
      overrides[field] = color === presets[selectedIdx][field] ? null : color;
      select(selectedIdx);
    });
    row.appendChild(btn);
  }
  wrap.append(lab, row);
  parent.appendChild(wrap);
}
function stepperRow(parent, label, field, options) {
  const wrap = document.createElement("div");
  const lab = document.createElement("label");
  lab.className = "opt-label";
  lab.textContent = label;
  const row = document.createElement("div");
  row.className = "stepper";
  const value = document.createElement("div");
  value.className = "step-value";
  value.dataset.stepValue = field;
  const step = (dir) => {
    const ids = options.map(([id]) => id);
    const cur = ids.indexOf(effective(field));
    const next = ids[(cur + dir + ids.length) % ids.length];
    overrides[field] = next === presets[selectedIdx][field] ? null : next;
    select(selectedIdx);
  };
  const prev = document.createElement("button");
  prev.type = "button"; prev.textContent = "\u25C0"; prev.setAttribute("aria-label", `${label} previous`);
  prev.addEventListener("click", () => step(-1));
  const next = document.createElement("button");
  next.type = "button"; next.textContent = "\u25B6"; next.setAttribute("aria-label", `${label} next`);
  next.addEventListener("click", () => step(1));
  row.append(prev, value, next);
  wrap.append(lab, row);
  parent.appendChild(wrap);
}
swatchRow(panels.hair, "Skin", "skin", SKIN_TONES);
swatchRow(panels.hair, "Hair color", "hairColor", HAIR_COLORS);
stepperRow(panels.hair, "Hair style", "hair", HAIR_STYLES);
stepperRow(panels.outfit, "Outfit", "topStyle", TOP_STYLES);
swatchRow(panels.outfit, "Top color", "topColor", TOP_COLORS);
swatchRow(panels.outfit, "Bottom color", "bottomColor", BOTTOM_COLORS);

select(selectedIdx);

document.getElementById("prevBtn").addEventListener("click", () => select(selectedIdx - 1));
document.getElementById("nextBtn").addEventListener("click", () => select(selectedIdx + 1));
document.getElementById("randBtn").addEventListener("click", () => {
  select(Math.floor(Math.random() * presets.length));
});
window.addEventListener("keydown", (e) => {
  if (e.target === usernameInput) return;
  if (e.key === "ArrowLeft") select(selectedIdx - 1);
  if (e.key === "ArrowRight") select(selectedIdx + 1);
});

const PART_FIELDS = {
  hair: ["hairColor", HAIR_COLORS, "hair"],
  skin: ["skin", SKIN_TONES, "hair"],
  top: ["topColor", TOP_COLORS, "outfit"],
  bottom: ["bottomColor", BOTTOM_COLORS, "outfit"],
};
function cyclePartColor(part) {
  const spec = PART_FIELDS[part];
  if (!spec) return;
  const [field, colors, panel] = spec;
  const next = colors[(colors.indexOf(effective(field)) + 1) % colors.length];
  overrides[field] = next === presets[selectedIdx][field] ? null : next;
  showPanel(panel);
  select(selectedIdx);
}
let lastInteract = 0;
let pointerDown = null;
canvas.addEventListener("pointerdown", (e) => {
  pointerDown = { x: e.clientX, y: e.clientY, moved: 0 };
  lastInteract = performance.now();
});
canvas.addEventListener("pointermove", (e) => {
  if (!pointerDown || !npcGroup) return;
  const dx = e.clientX - pointerDown.x;
  pointerDown.moved += Math.abs(dx) + Math.abs(e.clientY - pointerDown.y);
  if (Math.abs(dx) > 2) {
    npcGroup.rotation.y += dx * 0.012;
    pointerDown.x = e.clientX;
    pointerDown.y = e.clientY;
    lastInteract = performance.now();
  }
});
canvas.addEventListener("pointerup", (e) => {
  const wasTap = pointerDown && pointerDown.moved < 8;
  pointerDown = null;
  lastInteract = performance.now();
  if (!wasTap || !scene || !camera || !npcGroup) return;
  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1,
  );
  const hits = new THREE.Raycaster();
  hits.setFromCamera(ndc, camera);
  for (const hit of hits.intersectObject(npcGroup, true)) {
    let node = hit.object;
    while (node && !node.userData.part) node = node.parent;
    if (node?.userData.part) {
      cyclePartColor(node.userData.part);
      return;
    }
  }
});

let tPrev = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - tPrev) / 1000);
  tPrev = now;
  if (npcGroup && !pointerDown && now - lastInteract > 2500) {
    npcGroup.rotation.y += dt * 0.6;
  }
  if (renderer) renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

saveBtn.addEventListener("click", async () => {
  setupMsg.textContent = "";
  const username = usernameInput.value.trim();
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    setupMsg.textContent = "Username must be 3-20 letters, numbers or _.";
    return;
  }
  saveBtn.disabled = true;
  saveBtn.textContent = "Spawning...";
  try {
    const res = await fetch(`${API_URL}/me/setup`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        playerMesh: encodePlayerLook(presets[selectedIdx].id, overrides),
        username,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setupMsg.textContent = body.message || body.error || "Could not save look.";
      saveBtn.disabled = false;
      saveBtn.textContent = "Enter Game";
      return;
    }
    location.replace(returnToLanding ? "landing.html" : "lobby.html");
  } catch {
    setupMsg.textContent = "Cannot reach the server.";
    saveBtn.disabled = false;
    saveBtn.textContent = "Enter Game";
  }
});
