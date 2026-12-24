import { COLLECTING_ITEMS } from "../shared/collecting-items.js";
import { BAG_SLOTS, bagStackSize } from "../shared/collecting-bag.js";
import { bagText, collectingItemName } from "./collecting-ui-copy.js";


// Pixel backpack matching the HUD heart: same dark outline (#1c1821), red
// family (#e03c3c), one pale highlight pixel cluster, crisp edges, hard
// drop shadow. Drawn from a pixel grid so it stays chunky at any size.
const BAG_PIXELS = [
  ".....KKKK.....",
  "....K....K....",
  "...KKKKKKKK...",
  "..KBBBBBBBBK..",
  ".KBWWBBBBBBBK.",
  ".KBBBBBBBBBBK.",
  ".KDDDDDDDDDDK.",
  ".KBBBBBBBBBBK.",
  "KKBBKKKKKKBBKK",
  "KBKBKPPPPKBKBK",
  "KBKBKPPPPKBKBK",
  "KKBBKPPPPKBBKK",
  ".KBBKKKKKKBBK.",
  "..KKKKKKKKKK..",
];
const BAG_PALETTE = { K: "#1c1821", B: "#2ea88a", D: "#1d7a63", W: "#fff3d6", P: "#f2c14e" };
function bagIconSvg(size) {
  let rects = "";
  BAG_PIXELS.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const fill = BAG_PALETTE[row[x]];
      if (fill) rects += '<rect x="' + x + '" y="' + y + '" width="1" height="1" fill="' + fill + '"/>';
    }
  });
  return '<svg viewBox="0 0 14 14" width="' + size + '" height="' + size + '" shape-rendering="crispEdges" ' +
    'aria-hidden="true" style="display:block;filter:drop-shadow(2px 2px 0 #1c1821)">' + rects + "</svg>";
}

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
    '<b style="font-size:20px;display:flex;align-items:center;gap:8px">' + bagIconSvg(24) + '<span data-bag-title>Bag</span></b><span data-slots style="opacity:.75;font-weight:700"></span></div>' +
    '<div data-grid style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px"></div>' +
    '<div data-bag-keys style="margin-top:12px;opacity:.65;font-size:13px">B / Esc</div></div>';
  document.body.appendChild(root);
  const grid = root.querySelector("[data-grid]");
  const slotsEl = root.querySelector("[data-slots]");

  const bagButton = document.createElement("button");
  bagButton.type = "button";
  bagButton.className = "collecting-bag-button";
  bagButton.innerHTML = bagIconSvg(30);
  bagButton.id = "collectingBagButton";
  bagButton.style.cssText =
    "width:38px;height:38px;flex:0 0 auto;padding:4px;border:0;border-radius:8px;" +
    "background:transparent;line-height:1;cursor:pointer;pointer-events:auto;" +
    "display:flex;align-items:center;justify-content:center;transition:transform .12s";
  bagButton.style.position = "relative";
  const bagStyle = document.createElement("style");
  bagStyle.textContent =
    "@keyframes bag-store-pulse{0%{transform:scale(1)}30%{transform:scale(1.38) rotate(-4deg)}" +
    "55%{transform:scale(.9) rotate(3deg)}78%{transform:scale(1.16)}100%{transform:scale(1)}}" +
    "@keyframes bag-store-arrow{0%{opacity:0;transform:translate(-50%,-16px)}25%{opacity:1}" +
    "70%{opacity:1;transform:translate(-50%,0)}100%{opacity:0;transform:translate(-50%,5px)}}" +
    ".collecting-bag-button.bag-storing{animation:bag-store-pulse .55s ease-out}" +
    ".bag-store-arrow{position:absolute;left:50%;top:-14px;pointer-events:none;" +
    "animation:bag-store-arrow .55s ease-out forwards}";
  document.head.appendChild(bagStyle);
  function animateStored() {
    bagButton.classList.remove("bag-storing");
    void bagButton.offsetWidth; // restart animation on rapid pickups
    bagButton.classList.add("bag-storing");
    const arrow = document.createElement("span");
    arrow.className = "bag-store-arrow";
    arrow.innerHTML =
      '<svg viewBox="0 0 9 7" width="18" height="14" shape-rendering="crispEdges" aria-hidden="true" ' +
      'style="display:block;filter:drop-shadow(2px 2px 0 #1c1821)">' +
      '<path fill="#1c1821" d="M3 0h3v3h3L4.5 7 0 3h3V0z"/>' +
      '<path fill="#f2c14e" d="M4 1h1v3h2L4.5 6 2 4h2V1z"/></svg>';
    bagButton.appendChild(arrow);
    setTimeout(() => { arrow.remove(); bagButton.classList.remove("bag-storing"); }, 600);
  }
  bagButton.addEventListener("mouseenter", () => { bagButton.style.transform = "scale(1.15)"; });
  bagButton.addEventListener("mouseleave", () => { bagButton.style.transform = ""; });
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
    root.querySelector("[data-bag-title]").textContent=label;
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
    const grew = quantity > (inventory.get(itemId) || 0);
    if (quantity) inventory.set(itemId, quantity); else inventory.delete(itemId);
    if (grew) animateStored();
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
    root.querySelector("[data-bag-title]").textContent = bagText("bag");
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
