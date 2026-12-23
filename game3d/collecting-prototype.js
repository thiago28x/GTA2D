// Collecting prototype (rough, client-only): 10 items scattered around the
// player, walk-over pickup, a bag with stacking, and an inventory menu (B).
// Deliberately NOT the real system — no server, no persistence, no economy.
// See docs/collecting-system-plan.md for the actual design; this file exists
// so the pickup feel can be tested before categories/sinks are decided.

import * as THREE from "three";
import { COLLECTING_ITEMS } from "../shared/collecting-items.js";
import { BAG_SLOTS, bagStackSize } from "../shared/collecting-bag.js";
import { bagText, collectingItemName } from "./collecting-ui-copy.js";

export const PROTOTYPE_ITEMS = Object.freeze([
  { id: "mango", label: "Mango", icon: "🥭", color: "#f59e0b" },
  { id: "keyLime", label: "Key Lime", icon: "🍋‍🟩", color: "#84cc16" },
  { id: "coconut", label: "Coconut", icon: "🥥", color: "#a16207" },
  { id: "conch", label: "Conch Shell", icon: "🐚", color: "#f9a8d4" },
  { id: "seaGlass", label: "Sea Glass", icon: "💎", color: "#2dd4bf" },
  { id: "honeycomb", label: "Honeycomb", icon: "🍯", color: "#facc15" },
  { id: "sparkPlug", label: "Spark Plug", icon: "🔩", color: "#94a3b8" },
  { id: "hubcap", label: "Hubcap", icon: "🛞", color: "#cbd5e1" },
  { id: "postcard", label: "Vintage Postcard", icon: "🏝️", color: "#38bdf8" },
  { id: "doubloon", label: "Gold Doubloon", icon: "🪙", color: "#eab308" },
]);


const PICKUP_RADIUS = 1.7;
const DRAW_RADIUS = 12; // reveals nearby finds, not distant beacons
const WORLD_COUNT = 10; // items alive in the world at once
const RESPAWN_MS = 4000;

function iconTexture(icon) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.font = "96px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(icon, 64, 70);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * @param {object} opts
 * @param {THREE.Scene} opts.scene
 * @param {() => {x:number, z:number, isInVehicle:boolean}} opts.getPlayer
 * @param {(text:string) => void} [opts.onToast]
 * @param {() => void} [opts.onPickupSound]
 */
export function createCollectingPrototype({ scene, getPlayer, onToast, onPickupSound }) {
  const inventory = new Map(); // Server-owned collectible inventory.
  const bag = new Map(); // itemId -> count
  const world = []; // { item, group, sprite, ring, x, z, phase }
  const respawns = []; // timestamps
  const group = new THREE.Group();
  scene.add(group);

  // ---- inventory menu (B / bag button) ----
  const root = document.createElement("div");
  root.style.cssText =
    "position:fixed;inset:0;z-index:85;display:none;align-items:center;justify-content:center;" +
    "background:rgba(4,10,16,.55);font-family:system-ui,sans-serif";
  root.innerHTML =
    '<div style="background:rgba(10,18,28,.96);border:1px solid rgba(255,255,255,.25);border-radius:16px;' +
    'padding:18px;width:min(430px,92vw);color:#fff">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">' +
    '<b style="font-size:20px">🎒 Bag</b><span data-slots style="opacity:.75;font-weight:700"></span></div>' +
    '<div data-grid style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px"></div>' +
    '<div style="margin-top:12px;opacity:.65;font-size:13px">B / Esc</div></div>';
  document.body.appendChild(root);
  const grid = root.querySelector("[data-grid]");
  const slotsEl = root.querySelector("[data-slots]");

  const bagButton = document.createElement("button");
  bagButton.type = "button";
  bagButton.textContent = "🎒";
  bagButton.title = "Bag (B)";
  bagButton.style.cssText =
    "position:fixed;right:14px;bottom:96px;z-index:60;width:48px;height:48px;border-radius:50%;" +
    "border:1px solid rgba(255,255,255,.4);background:rgba(10,18,28,.8);font-size:22px;cursor:pointer";
  document.body.appendChild(bagButton);

  function syncInventory(rows = []) {
    inventory.clear();
    for (const { itemId, quantity } of rows) if (bagStackSize(itemId) && quantity > 0) inventory.set(itemId, quantity);
    if (isOpen) renderBag();
  }
  function setItemQuantity(itemId, quantity) {
    if (!bagStackSize(itemId) || !Number.isSafeInteger(quantity) || quantity < 0) return;
    inventory.set(itemId, quantity);
    if (isOpen) renderBag();
  }
  function renderBag() {
    const stacks = [];
    for (const [id, quantity] of inventory) {
      const size = bagStackSize(id);
      for (let remaining = quantity; remaining > 0; remaining -= size) stacks.push([id, Math.min(size, remaining)]);
    }
    const used = stacks.length;
    slotsEl.textContent = used + " / " + BAG_SLOTS + " slots";
    root.querySelector("b").textContent = bagText("bag");
    grid.innerHTML = "";
    for (let i = 0; i < BAG_SLOTS; i++) {
      const cell = document.createElement("div");
      cell.style.cssText =
        "aspect-ratio:1;border-radius:12px;border:1px solid rgba(255,255,255,.18);" +
        "background:rgba(255,255,255,.05);display:flex;flex-direction:column;align-items:center;" +
        "justify-content:center;gap:2px;text-align:center;padding:4px";
      const entry = stacks[i];
      if (entry) {
        const item = COLLECTING_ITEMS[entry[0]];
        cell.innerHTML =
          '<div style="font-size:30px;line-height:1">' + item.icon + "</div>" +
          '<div style="font-size:11px;font-weight:700;line-height:1.15">' + collectingItemName(entry[0]) + "</div>" +
          '<div style="font-size:12px;font-weight:800;color:' + item.color + '">×' + entry[1] + "</div>";
      }
      grid.appendChild(cell);
    }
    if (bag.size) {
      const test = document.createElement("div");
      test.style.cssText = "grid-column:1/-1;font-size:13px;opacity:.7";
      test.textContent = bagText("test") + ": " + [...bag].map(([id, quantity]) => {
        const item = PROTOTYPE_ITEMS.find(it => it.id === id);
        return item.icon + " ×" + quantity;
      }).join("  ");
      grid.appendChild(test);
    }
  }

  let isOpen = false;
  function setOpen(open) {
    isOpen = open;
    root.style.display = open ? "flex" : "none";
    if (open) renderBag();
  }
  bagButton.addEventListener("click", () => setOpen(!isOpen));
  root.addEventListener("click", (e) => { if (e.target === root) setOpen(false); });
  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (k === "b" && !e.repeat && !e.ctrlKey && !e.metaKey) setOpen(!isOpen);
    else if (k === "escape" && isOpen) setOpen(false);
  });

  // ---- world items ----
  function scatterPoint() {
    const p = getPlayer();
    const angle = Math.random() * Math.PI * 2;
    const dist = 6 + Math.random() * 44; // 6–50m from the player: findable, not on top of you
    return { x: p.x + Math.cos(angle) * dist, z: p.z + Math.sin(angle) * dist };
  }

  function spawn() {
    const item = PROTOTYPE_ITEMS[Math.floor(Math.random() * PROTOTYPE_ITEMS.length)];
    const { x, z } = scatterPoint();
    const holder = new THREE.Group();
    holder.position.set(x, 0, z);

    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: iconTexture(item.icon), transparent: true, depthWrite: false,
    }));
    sprite.scale.set(0.9, 0.9, 1);
    sprite.position.y = 0.85;
    holder.add(sprite);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.55, 32),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(item.color), transparent: true, opacity: 0.85,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    holder.add(ring);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.3, 2.6, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(item.color), transparent: true, opacity: 0.16,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    beam.position.y = 1.3;
    holder.add(beam);

    group.add(holder);
    world.push({ item, holder, sprite, ring, x, z, phase: Math.random() * Math.PI * 2 });
  }

  for (let i = 0; i < WORLD_COUNT; i++) spawn();

  function collect(entry) {
    const count = bag.get(entry.item.id) || 0;
    if (!count && bag.size >= BAG_SLOTS) {
      onToast?.("🎒 Bag full — press B");
      return false;
    }
    bag.set(entry.item.id, count + 1);
    onToast?.(entry.item.icon + " " + entry.item.label + " ×" + (count + 1) + "  ·  B = bag");
    onPickupSound?.();
    if (isOpen) renderBag();
    return true;
  }

  let toastCooldownUntil = 0;
  function update(now, outdoor = true) {
    // Outdoor pickups must not render, respawn, or collect in an interior.
    group.visible = outdoor;
    if (!outdoor) return;
    const p = getPlayer();
    for (let i = respawns.length - 1; i >= 0; i--) {
      if (now >= respawns[i]) { respawns.splice(i, 1); spawn(); }
    }
    for (let i = world.length - 1; i >= 0; i--) {
      const entry = world[i];
      const distance = Math.hypot(p.x - entry.x, p.z - entry.z);
      entry.holder.visible = distance <= DRAW_RADIUS;
      if (!entry.holder.visible) continue;
      const bob = Math.sin(now / 420 + entry.phase);
      entry.sprite.position.y = 0.85 + bob * 0.14;
      const pulse = 1 + Math.sin(now / 300 + entry.phase) * 0.16;
      entry.ring.scale.set(pulse, pulse, 1);
      if (p.isInVehicle) continue;
      if (distance > PICKUP_RADIUS) continue;
      if (!collect(entry)) {
        if (now < toastCooldownUntil) continue;
        toastCooldownUntil = now + 2500;
        continue;
      }
      group.remove(entry.holder);
      world.splice(i, 1);
      respawns.push(now + RESPAWN_MS);
    }
  }

  return { update, bag, syncInventory, setItemQuantity, get open() { return isOpen; } };
}
