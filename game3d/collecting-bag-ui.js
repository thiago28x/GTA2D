import { COLLECTING_ITEMS } from "../shared/collecting-items.js";
import { BAG_SLOTS, bagStackSize, bagPhysicalStackSize } from "../shared/collecting-bag.js";
import { bagText, collectingItemName, collectionSinkName } from "./collecting-ui-copy.js";
import { collectionDiscoveries, collectionXp } from "./collection-venue-ui.js";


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
export function createCollectingBag({canOpen=()=>true,buttonDock=null,onLocateSink=null}={}) {
  const inventory = new Map();
  let progress = {}, learned = new Set(), activeTab = "bag", selected = null, family = "";
  // ---- inventory menu (B / bag button) ----
  const root = document.createElement("div");
  root.style.cssText =
    "position:fixed;inset:0;z-index:85;display:none;align-items:center;justify-content:center;" +
    "background:rgba(4,10,16,.55);font-family:system-ui,sans-serif";
  root.innerHTML =
    '<section class="collect-bag-panel" role="dialog" aria-modal="true" aria-label="Bag">' +
    '<header class="collect-bag-head"><b style="font-size:20px;display:flex;align-items:center;gap:8px">' + bagIconSvg(24) + '<span data-bag-title>Bag</span></b><span data-slots></span><button type="button" data-bag-close aria-label="Close">×</button></header>' +
    '<nav class="collect-bag-tabs"><button type="button" data-bag-tab="bag"></button><button type="button" data-bag-tab="compendium"></button></nav>' +
    '<div data-progress class="collect-bag-progress"></div>' +
    '<div data-filter class="collect-bag-filter" hidden><select aria-label="Category"></select></div>' +
    '<div data-grid class="collect-bag-grid"></div><div data-details class="collect-bag-details"></div>' +
    '<small data-bag-keys class="collect-bag-keys">B / Esc</small></section>';
  document.body.appendChild(root);
  const grid = root.querySelector("[data-grid]");
  const slotsEl = root.querySelector("[data-slots]");
  const details = root.querySelector("[data-details]");
  const filter = root.querySelector("[data-filter]");
  const category = filter.querySelector("select");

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
    "animation:bag-store-arrow .55s ease-out forwards}" +
    `.collect-bag-panel{width:min(500px,94vw);max-height:90dvh;display:flex;flex-direction:column;background:#101b25;border:1px solid #536975;border-radius:15px;color:#fff;box-shadow:0 12px 52px #0009;padding:14px;gap:8px;overflow:hidden}
    .collect-bag-head{display:flex;align-items:center;gap:8px}.collect-bag-head [data-slots]{margin-left:auto;font-size:12px;color:#b6c6c8;font-weight:700}
    body.th-game .collect-bag-panel button,.collect-bag-panel button{clip-path:none;transform:none;box-shadow:none;text-transform:none;letter-spacing:normal;font:inherit;border:1px solid #455f6b;color:#e7f4f1;background:#21323b;border-radius:8px;cursor:pointer}
    .collect-bag-head button{font-size:24px!important;width:36px;height:36px;padding:0}
    .collect-bag-tabs{display:flex;gap:6px}.collect-bag-tabs button{flex:1;min-height:36px;font-size:13px!important;font-weight:800!important}
    .collect-bag-tabs button[aria-selected=true]{background:#276955!important;color:#e1ffed!important;border-color:#54bd9e!important}
    .collect-bag-progress{display:flex;gap:10px;flex-wrap:wrap;font-size:12px;color:#c1d0cf}
    .collect-bag-progress b{color:#83ead4}.collect-bag-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:minmax(64px,max-content);align-content:start;gap:6px;overflow:auto;overscroll-behavior:contain;min-height:0}.collect-bag-grid.is-compendium{grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(42px,max-content)}
    .collect-bag-cell{min-height:64px;aspect-ratio:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:5px;word-break:normal;overflow-wrap:anywhere}
    button.collect-bag-cell{font-size:11px!important;text-align:center}.collect-bag-cell[aria-pressed=true]{border-color:#60d5ba!important;background:#1d5347!important}
    .collect-bag-grid.is-compendium .collect-bag-cell{display:grid;grid-template-columns:30px minmax(0,1fr);grid-template-rows:auto auto;gap:1px 6px;align-content:center;justify-items:start;aspect-ratio:auto;min-height:42px;text-align:left;padding:5px 6px;line-height:1.2}
    .collect-bag-grid.is-compendium .icon{grid-row:1/3;align-self:center;justify-self:center}
    .collect-bag-grid.is-compendium .collect-bag-cell strong{font-size:12px;overflow-wrap:break-word}
    .collect-bag-cell small{line-height:1.15}.collect-bag-cell:not(button){border:1px dashed #40535b;border-radius:8px;opacity:.45}.collect-bag-cell .icon{font-size:25px;line-height:1}.collect-bag-cell small{color:#80dfc6;font-size:11px;font-weight:800}
    .collect-bag-cell.unknown{opacity:.5}.collect-bag-details{min-height:45px;color:#c6d1cf;font-size:12px;border-top:1px solid #3a4d56;padding-top:7px}
    .collect-bag-details b{color:#f4e9cb}.collect-bag-details p{margin:3px 0}.collect-bag-destinations{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}
    body.th-game .collect-bag-panel .collect-bag-destinations button,.collect-bag-destinations button{padding:4px 7px;font-size:11px;min-height:28px;font-weight:700;color:#9cf3db;border-color:#3d8d7a}
    .collect-bag-keys{color:#8c9b9b;font-size:11px}
    .collect-bag-filter select{color:#e9f4ed;background:#263c43;border:1px solid #526b75;padding:6px 9px;border-radius:6px;width:100%;font:inherit}
    .collect-bag-panel [hidden]{display:none!important}
    @media(max-height:480px){.collect-bag-panel{max-height:94dvh;padding:8px;gap:5px}.collect-bag-grid{grid-template-columns:repeat(6,minmax(0,1fr));grid-auto-rows:minmax(48px,max-content)}.collect-bag-grid.is-compendium{grid-template-columns:repeat(2,minmax(0,1fr))}.collect-bag-cell{min-height:48px}.collect-bag-cell .icon{font-size:19px}.collect-bag-details{min-height:30px;font-size:11px}.collect-bag-tabs button{min-height:28px}}
    `;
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
    root.querySelector("[data-bag-close]").setAttribute("aria-label",bagText("close"));
    for (const btn of root.querySelectorAll("[data-bag-tab]")) btn.textContent=bagText(btn.dataset.bagTab);
  }
  refreshCopy();

  function syncInventory(rows = []) {
    inventory.clear();
    for (const { itemId, quantity } of rows) if (bagStackSize(itemId) && !COLLECTING_ITEMS[itemId]?.retired && !COLLECTING_ITEMS[itemId]?.observationOnly && quantity > 0) { inventory.set(itemId, quantity); learned.add(itemId); }
    if (isOpen) renderBag();
  }
  function setItemQuantity(itemId, quantity) {
    if (!bagStackSize(itemId) || !Number.isSafeInteger(quantity) || quantity < 0) return;
    const grew = quantity > (inventory.get(itemId) || 0);
    if (quantity) inventory.set(itemId, quantity); else inventory.delete(itemId);
    if (grew) { learned.add(itemId); animateStored(); }
    if (isOpen) renderBag();
  }
  function syncProgress(value) {
    if (!value || typeof value!=="object")return;
    progress=value; learned=collectionDiscoveries(progress);
    if(isOpen)renderBag();
  }
  function discover(itemId) {
    if (!Object.hasOwn(COLLECTING_ITEMS,itemId)) return;
    learned.add(itemId); if(isOpen)renderBag();
  }
  function discovered(id) { return learned.has(id) || inventory.has(id); }
  function categoryOf(item){ return item.subtype==="birdPhoto"?"photo":item.subtype==="fish"?"fish":item.family; }
  function catalogEntries() {
    return Object.entries(COLLECTING_ITEMS).filter(([id,item])=>!item.previewOnly && !item.retired && !item.observationOnly &&
      (discovered(id)||((item.sinks??[]).length>0 && item.family!=="clothing" && !item.legacyOnly && !item.retired && !item.observationOnly)));
  }
  function addText(parent,tag,value,cls="") {
    const el=document.createElement(tag);el.textContent=value;if(cls)el.className=cls;parent.append(el);return el;
  }
  function renderDetails() {
    details.replaceChildren();
    const item=COLLECTING_ITEMS[selected];
    if(!item){addText(details,"span",bagText("selectItem"));return;}
    const name=collectingItemName(selected);
    addText(details,"b",name+" · "+bagText(item.rarity??"common"));
    if(item.sourceLabel)addText(details,"p",bagText("source")+": "+item.sourceLabel);
    const sinks=[...new Set((item.sinks??[]).map(s=>s.id))];
    if(!sinks.length)return;
    if(!onLocateSink){addText(details,"p",bagText("destination")+": "+sinks.map(collectionSinkName).join(" · "));return;}
    const group=addText(details,"div","","collect-bag-destinations");
    for(const id of sinks){
      const button=addText(group,"button",collectionSinkName(id)+" · "+bagText("locate"));
      button.type="button";
      button.onclick=()=>{
        if(onLocateSink(id))setOpen(false);
        else{button.textContent=collectionSinkName(id)+" · "+bagText("notLocated");button.disabled=true;}
      };
    }
  }
  function renderCell(id,quantity,seen=true) {
    const cell=document.createElement("button");cell.type="button";
    cell.className="collect-bag-cell"+(seen?"":" unknown");cell.dataset.itemId=id;
    cell.setAttribute("aria-pressed",String(selected===id));
    const item=COLLECTING_ITEMS[id];
    addText(cell,"span",seen?(item.icon||"◆"):"?", "icon");
    addText(cell,"strong",collectingItemName(id));
    addText(cell,"small",quantity!==null?"×"+quantity:(seen?"✓":bagText("unknown")));
    cell.onclick=()=>{
      selected=id;renderDetails();
      for(const el of grid.querySelectorAll("[data-item-id]"))el.setAttribute("aria-pressed",String(el.dataset.itemId===id));
    };
    grid.append(cell);
  }
  function renderBag() {
    const stacks=[];
    for (const [id,quantity] of inventory) {
      const size=bagPhysicalStackSize(id);if(!size)continue;
      for(let remaining=quantity;remaining>0;remaining-=size)stacks.push([id,Math.min(size,remaining)]);
    }
    slotsEl.textContent=stacks.length+" / "+BAG_SLOTS+" "+bagText("slots");
    root.querySelector("[data-bag-title]").textContent=bagText("bag");
    for (const btn of root.querySelectorAll("[data-bag-tab]")) btn.setAttribute("aria-selected",String(btn.dataset.bagTab===activeTab));
    const entries=catalogEntries(),xp=collectionXp(progress),progressEl=root.querySelector("[data-progress]");
    progressEl.replaceChildren();
    for(const [label,value] of [[bagText("discovered"),entries.filter(([id])=>discovered(id)).length+"/"+entries.length],[bagText("collector"),xp.collectorText],[bagText("mechanicTrack"),xp.mechanicText]]) {
      const group=addText(progressEl,"span",label+": ");addText(group,"b",String(value));
    }
    grid.replaceChildren();grid.classList.toggle("is-compendium",activeTab==="compendium");
    filter.hidden=activeTab!=="compendium";
    if(activeTab==="bag"){
      for(const [id,qty] of stacks)renderCell(id,qty);
      for(let i=stacks.length;i<BAG_SLOTS;i++){const blank=document.createElement("div");blank.className="collect-bag-cell";grid.append(blank);}
    }else{
      const families=[...new Set(entries.map(([,item])=>categoryOf(item)))].sort();
      category.replaceChildren();
      for(const f of ["",...families]){const option=document.createElement("option");option.value=f;option.textContent=f?bagText(f):bagText("collection");category.append(option);}
      if(!families.includes(family))family="";
      category.value=family;
      const filtered=entries.filter(([,item])=>!family||categoryOf(item)===family);
      for(const [id] of filtered.sort((a,b)=>Number(discovered(b[0]))-Number(discovered(a[0]))||collectingItemName(a[0]).localeCompare(collectingItemName(b[0]))))renderCell(id,null,discovered(id));
    }
    renderDetails();
  }
  root.querySelector("[data-bag-close]").onclick=()=>setOpen(false);
  for(const btn of root.querySelectorAll("[data-bag-tab]"))btn.onclick=()=>{activeTab=btn.dataset.bagTab;selected=null;renderBag();};
  category.onchange=()=>{family=category.value;selected=null;renderBag();};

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

  return { syncInventory, setItemQuantity, syncProgress, discover, close:()=>setOpen(false),
    get inventory() { return [...inventory].map(([itemId,quantity])=>({itemId,quantity})); },
    get progress() { return progress; },
    setButtonVisible(visible) { if (bagButton.hidden === visible) bagButton.hidden=!visible; },
    get open() { return isOpen; } };
}
