import { COLLECTING_ITEMS } from "../shared/collecting-items.js";
import { BAG_SLOTS, bagStackSize } from "../shared/collecting-bag.js";
import { bagText, collectingItemName } from "./collecting-ui-copy.js";

// Server-owned collectible inventory; no client-only world drops.
export function createCollectingBag({canOpen=()=>true,buttonDock=null}={}) {
  const inventory = new Map();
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
    '<div data-bag-keys style="margin-top:12px;opacity:.65;font-size:13px">B / Esc</div></div>';
  document.body.appendChild(root);
  const grid = root.querySelector("[data-grid]");
  const slotsEl = root.querySelector("[data-slots]");

  const bagButton = document.createElement("button");
  bagButton.type = "button";
  bagButton.className = "collecting-bag-button";
  bagButton.textContent = "🎒";
  bagButton.id = "collectingBagButton";
  bagButton.style.cssText =
    "width:48px;height:48px;flex:0 0 auto;padding:0;border-radius:50%;" +
    "border:1px solid rgba(255,255,255,.4);background:rgba(10,18,28,.8);font-size:22px;line-height:1;cursor:pointer;" +
    "pointer-events:auto";
  // Sit in the vitals row, left of any companion party card and the heart /
  // health bar. Flex order (not a fixed offset) keeps the bag clear of the
  // optional companion HUD when it appears, and it inherits the top-right
  // HUD's hidden states (cutscenes, mobile chat).
  const hudRow = document.querySelector(".hud-hp-row");
  if (hudRow) hudRow.prepend(bagButton);
  else {
    bagButton.style.cssText += ";position:fixed;right:14px;bottom:96px;z-index:60";
    document.body.appendChild(bagButton);
  }
  function refreshCopy(){
    const label=bagText("bag");
    bagButton.title=label+(buttonDock?"":" (B)");
    bagButton.setAttribute("aria-label",label);
    root.querySelector("b").textContent=label;
    root.querySelector("[data-bag-keys]").hidden=Boolean(buttonDock);
  }
  refreshCopy();

  function syncInventory(rows = []) {
    inventory.clear();
    for (const { itemId, quantity } of rows) if (bagStackSize(itemId) && quantity > 0) inventory.set(itemId, quantity);
    if (isOpen) renderBag();
  }
  function setItemQuantity(itemId, quantity) {
    if (!bagStackSize(itemId) || !Number.isSafeInteger(quantity) || quantity < 0) return;
    if (quantity) inventory.set(itemId, quantity); else inventory.delete(itemId);
    if (isOpen) renderBag();
  }
  function renderBag() {
    const stacks = [];
    for (const [id, quantity] of inventory) {
      const size = bagStackSize(id);
      for (let remaining = quantity; remaining > 0; remaining -= size) stacks.push([id, Math.min(size, remaining)]);
    }
    const used = stacks.length;
    slotsEl.textContent = used + " / " + BAG_SLOTS + " " + bagText("slots");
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
  }

  let isOpen = false;
  function setOpen(open) {
    if(open && !canOpen())return false;
    isOpen = open;
    root.style.display = open ? "flex" : "none";
    if (open) renderBag();
    return true;
  }
  bagButton.addEventListener("click", () => setOpen(!isOpen));
  root.addEventListener("click", (e) => { if (e.target === root) setOpen(false); });
  window.addEventListener("turbo-language-change",()=>{
    refreshCopy();
    if(isOpen)renderBag();
  });
  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (k === "b" && !e.repeat && !e.ctrlKey && !e.metaKey) setOpen(!isOpen);
    else if (k === "escape" && isOpen) setOpen(false);
  });

  return { syncInventory, setItemQuantity, close:()=>setOpen(false),
    setButtonVisible(visible) { if (bagButton.hidden === visible) bagButton.hidden=!visible; },
    get open() { return isOpen; } };
}
