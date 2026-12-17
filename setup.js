import * as THREE from "three";
import { API_URL, requireAuth } from "./game3d/auth.js";
import { buildNpc } from "./npcs3d/builders.js";
import { NPC_PRESETS_BY_ID } from "./npcs3d/presets.js";
import { PLAYER_MESH_IDS } from "./data/player-meshes.js";
import { npcCardForBodyPreset } from "./shared/npc-registry.js";
import { portraitElement } from "./game3d/npc-ui.js";

const { token, user } = await requireAuth({ allowNotOnboarded: true });
const returnToLanding = new URLSearchParams(location.search).get("return") === "landing";

const presets = PLAYER_MESH_IDS.map((id) => NPC_PRESETS_BY_ID[id]).filter(Boolean);
let selectedIdx = Math.max(0, presets.findIndex((p) => p.id === user.playerMesh));

const usernameInput = document.getElementById("usernameInput");
const meshLabel = document.getElementById("meshLabel");
const meshPortrait = document.getElementById("meshPortrait");
const setupMsg = document.getElementById("setupMsg");
const saveBtn = document.getElementById("saveBtn");
const presetGrid = document.getElementById("presetGrid");
usernameInput.value = user.username || "";
if (user.onboarded) {
  document.querySelector(".preview-col h1").textContent = "Change Your Character";
  saveBtn.textContent = "Save Changes";
}

// Three.js 3D preview
const canvas = document.getElementById("previewCanvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 30);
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

let npcBuilt = null;
let npcGroup = null;
function resize() {
  const w = canvas.clientWidth || 300;
  const h = canvas.clientHeight || 300;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
resize();
window.addEventListener("resize", resize);

const displayName = (p) => p.name.replace(/^\d+\.\s*/, "");

// Avatar slot: cast cards show the registry portrait, crowd presets get a
// color/initials tile in the exact same slot so the grid stays uniform.
function avatarSlot(p) {
  const slot = document.createElement("span");
  slot.className = "preset-avatar";
  slot.setAttribute("aria-hidden", "true");
  const card = npcCardForBodyPreset(p.id);
  slot.appendChild(portraitElement(
    { name: displayName(p), portrait: card?.portrait ?? null },
    "preset-avatar-img",
    p.topColor || "#2eb8a6",
  ));
  return slot;
}

const buttons = presets.map((p, idx) => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "preset-btn";
  const txt = document.createElement("span");
  txt.className = "preset-name";
  txt.textContent = displayName(p);
  btn.append(avatarSlot(p), txt);
  btn.addEventListener("click", () => select(idx));
  presetGrid.appendChild(btn);
  return btn;
});

function ensureCardVisible(btn) {
  const top = btn.offsetTop - presetGrid.offsetTop;
  const bottom = top + btn.offsetHeight;
  if (top < presetGrid.scrollTop) presetGrid.scrollTop = top - 4;
  else if (bottom > presetGrid.scrollTop + presetGrid.clientHeight) {
    presetGrid.scrollTop = bottom - presetGrid.clientHeight + 4;
  }
}

function select(idx) {
  selectedIdx = (idx + presets.length) % presets.length;
  const p = presets[selectedIdx];
  meshLabel.textContent = displayName(p);
  buttons.forEach((b, i) => b.classList.toggle("active", i === selectedIdx));
  ensureCardVisible(buttons[selectedIdx]);
  // Corner portrait badge on the preview stage for cast characters.
  const card = npcCardForBodyPreset(p.id);
  if (card?.portrait) {
    meshPortrait.replaceChildren(portraitElement(
      { name: displayName(p), portrait: card.portrait }, "mesh-portrait-img"));
    meshPortrait.hidden = false;
  } else {
    meshPortrait.replaceChildren();
    meshPortrait.hidden = true;
  }
  if (npcGroup) scene.remove(npcGroup);
  npcBuilt?.dispose?.();
  npcBuilt = buildNpc(p);
  npcBuilt.setPose?.("idle", 0);
  npcGroup = npcBuilt.group;
  scene.add(npcGroup);
}

select(selectedIdx);

document.getElementById("prevBtn").addEventListener("click", () => select(selectedIdx - 1));
document.getElementById("nextBtn").addEventListener("click", () => select(selectedIdx + 1));
document.getElementById("randBtn").addEventListener("click", () => {
  select(Math.floor(Math.random() * presets.length));
});

let tPrev = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - tPrev) / 1000);
  tPrev = now;
  if (npcGroup) npcGroup.rotation.y += dt * 0.9;
  renderer.render(scene, camera);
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
        playerMesh: presets[selectedIdx].id,
        username,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setupMsg.textContent = body.message || body.error || "Could not save character.";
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
