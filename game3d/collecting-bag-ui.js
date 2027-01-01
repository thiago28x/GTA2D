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
  root.className = "collect-bag-overlay";
  root.style.display = "none";
  root.innerHTML =
    '<section class="collect-bag-panel" role="dialog" aria-modal="true" aria-label="Bag">' +
    '<header class="collect-bag-head"><b style="font-size:20px;display:flex;align-items:center;gap:8px">' + bagIconSvg(24) + '<span data-bag-title>Bag</span></b><span data-slots></span><button type="button" data-bag-close aria-label="Close">×</button></header>' +
    '<nav class="collect-bag-tabs"><button type="button" data-bag-tab="bag"></button><button type="button" data-bag-tab="compendium"></button></nav>' +
    '<div data-progress class="collect-bag-progress"></div>' +
    '<div class="collect-bag-content"><div class="collect-bag-browser"><div data-filter class="collect-bag-filter" hidden><select aria-label="Category"></select></div>' +
    '<div data-grid class="collect-bag-grid"></div></div><div data-details class="collect-bag-details"></div></div>' +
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
    `
    .collect-bag-overlay{position:fixed;inset:0;z-index:85;display:flex;align-items:center;justify-content:center;background:rgba(23,20,43,.45);padding:16px;font:13px/1.35 var(--th-body);color:var(--th-ink);box-sizing:border-box}
    .collect-bag-panel,.collect-bag-panel *{box-sizing:border-box}
    .collect-bag-panel{position:relative;width:min(650px,100%);max-height:90dvh;display:flex;flex-direction:column;background:var(--th-cream);border:3px solid var(--th-ink);box-shadow:var(--th-shadow);padding:22px 14px 12px;gap:10px;overflow:hidden}
    .collect-bag-panel::before{content:"";position:absolute;top:0;left:0;right:0;height:8px;background:var(--th-checker);border-bottom:2px solid var(--th-ink)}
    .collect-bag-head{display:flex;align-items:center;gap:10px;flex:none}
    .collect-bag-head [data-bag-title]{font-family:var(--th-display);font-weight:900;font-style:italic;text-transform:uppercase;font-size:24px;line-height:1;color:var(--th-ink);text-shadow:2px 2px 0 var(--th-yellow)}
    .collect-bag-head [data-slots]{margin-left:auto;font-size:12px;font-weight:900;white-space:nowrap;background:var(--th-white);border:2px solid var(--th-ink);padding:4px 8px}
    body.th-game .collect-bag-panel button,.collect-bag-panel button{clip-path:none;transform:none;box-shadow:none;text-transform:none;letter-spacing:normal;font:inherit;border:2px solid var(--th-ink);color:var(--th-ink);background:var(--th-white);border-radius:4px;cursor:pointer;transition:background .12s}
    body.th-game .collect-bag-head button,.collect-bag-head button{font-size:24px;font-weight:900;background:var(--th-yellow);width:36px;height:36px;flex:none;padding:0;line-height:1;box-shadow:var(--th-shadow-sm)}
    body.th-game .collect-bag-head button:hover,.collect-bag-head button:hover{background:var(--th-pink-soft)}
    .collect-bag-tabs{display:flex;gap:8px;flex:none}
    body.th-game .collect-bag-tabs button,.collect-bag-tabs button{flex:1;min-height:35px;padding:5px 10px;font-family:var(--th-display);font-style:italic;text-transform:uppercase;font-size:13px;font-weight:900;background:#f0e6d8;border-radius:0;clip-path:var(--th-slant)}
    body.th-game .collect-bag-tabs button[aria-selected=true],.collect-bag-tabs button[aria-selected=true]{background:var(--th-teal);color:var(--th-ink)}
    body.th-game .collect-bag-tabs button:not([aria-selected=true]):hover{background:var(--th-yellow)}
    .collect-bag-progress{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;flex:none}
    .collect-bag-progress>span{display:flex;flex-direction:column;gap:2px;min-width:0;padding:6px 8px;border:1.5px solid var(--th-ink);background:#fce0df;color:var(--th-muted);font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.035em}
    .collect-bag-progress>span:nth-child(2){background:#d9f0e5}.collect-bag-progress>span:nth-child(3){background:#ffebbc}
    .collect-bag-progress b{color:var(--th-ink);font-size:12px;font-weight:900;text-transform:none;letter-spacing:0}
    .collect-bag-content{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(0,1fr);gap:10px;min-height:0;flex:1}
    .collect-bag-browser{display:flex;flex-direction:column;gap:6px;min-height:0;min-width:0}
    .collect-bag-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:85px;align-content:start;gap:6px;overflow:auto;overscroll-behavior:contain;min-height:0;padding:1px 3px 3px 1px;scrollbar-width:thin;scrollbar-color:var(--th-pink) var(--th-paper)}
    .collect-bag-grid.is-compendium{grid-template-columns:1fr;grid-auto-rows:minmax(46px,max-content);max-height:340px}
    .collect-bag-cell{min-width:0;min-height:58px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:4px;overflow-wrap:anywhere}
    body.th-game .collect-bag-cell,.collect-bag-cell{font-size:11px;text-align:center;padding:4px}
    body.th-game button.collect-bag-cell:hover,button.collect-bag-cell:hover{background:#ffedcf}
    body.th-game button.collect-bag-cell[aria-pressed=true],button.collect-bag-cell[aria-pressed=true]{border-color:var(--th-ink);background:#d9f0e5;box-shadow:2px 2px 0 var(--th-teal-dark);outline:2px solid var(--th-teal);outline-offset:-4px}
    .collect-bag-grid.is-compendium .collect-bag-cell{display:grid;grid-template-columns:30px minmax(0,1fr) auto;grid-template-rows:auto;align-items:center;gap:6px;min-height:42px;text-align:left;padding:5px 8px;line-height:1.2}
    .collect-bag-grid.is-compendium .icon{justify-self:center}
    .collect-bag-grid.is-compendium .collect-bag-cell strong{font-size:12px}
    .collect-bag-cell strong{font-weight:800;line-height:1.2}
    .collect-bag-grid:not(.is-compendium) .collect-bag-cell strong{flex:none;display:-webkit-box;max-width:100%;font-size:10px;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:normal}
    .collect-bag-grid:not(.is-compendium) .collect-bag-cell small{flex:none}
    .collect-bag-cell small{line-height:1.15;color:var(--th-teal-dark);font-size:10px;font-weight:900}
    .collect-bag-cell:not(button){border:2px dashed #c6b89d;border-radius:4px;background:#f7ecd9}
    .collect-bag-cell .icon{flex:none;font-size:24px;line-height:1}
    .collect-bag-cell.unknown{background:#f6ecd9;color:var(--th-muted)}
    .collect-bag-cell.unknown .icon{font-family:var(--th-display);font-size:21px;color:#978da9}
    .collect-bag-cell.unknown small{color:var(--th-muted)}
    .collect-bag-details{min-width:0;overflow:auto;min-height:0;color:var(--th-muted);font-size:12px;border:2px solid var(--th-ink);background:var(--th-paper);padding:12px;scrollbar-width:thin}
    .collect-bag-details-top{display:flex;align-items:center;gap:8px;margin-bottom:8px}
    .collect-bag-detail-icon{width:42px;height:42px;flex:none;display:grid;place-items:center;font-size:27px;background:#f0dce8;border:2px solid var(--th-ink);border-radius:4px}
    .collect-bag-details b{display:block;color:var(--th-ink);font-size:15px;line-height:1.25;font-weight:900}
    .collect-bag-details .collect-rarity{display:inline-block;color:var(--th-muted);font-size:10px;font-weight:900;text-transform:uppercase;letter-spacing:.05em}
    .collect-bag-details .collect-rarity.rare{color:#b22258}.collect-bag-details .collect-rarity.uncommon{color:var(--th-teal-dark)}
    .collect-bag-details p{margin:6px 0;line-height:1.35}
    .collect-bag-details p strong{display:block;font-size:10px;color:var(--th-ink);font-weight:900;text-transform:uppercase;letter-spacing:.05em}
    .collect-bag-destinations{display:flex;flex-direction:column;gap:5px;margin-top:4px}
    body.th-game .collect-bag-panel .collect-bag-destinations button,.collect-bag-destinations button{padding:5px 7px;font-size:11px;min-height:30px;font-weight:900;color:var(--th-ink);background:#d9f0e5;text-align:left}
    body.th-game .collect-bag-destinations button:hover{background:var(--th-yellow)}
    .collect-bag-keys{color:var(--th-muted);font-size:10px;text-align:right;font-weight:800;flex:none}
    .collect-bag-filter select{color:var(--th-ink);background:var(--th-white);border:2px solid var(--th-ink);border-radius:0;padding:5px 8px;width:100%;font:inherit;font-weight:800}
    .collect-bag-panel [hidden]{display:none!important}
    body.th-game.touch-device .collect-bag-overlay{padding:max(var(--hud-edge),env(safe-area-inset-top)) max(var(--hud-edge),env(safe-area-inset-right)) max(var(--hud-edge),env(safe-area-inset-bottom)) max(var(--hud-edge),env(safe-area-inset-left))}
    body.th-game.touch-device .collect-bag-panel{width:min(690px,100%);max-height:100%;padding:calc(var(--hud-pad) + 8px) var(--hud-pad) var(--hud-pad);gap:var(--hud-gap)}
    body.th-game.touch-device .collect-bag-head [data-bag-title]{font-size:20px}
    body.th-game.touch-device .collect-bag-head button{width:32px;height:32px}
    body.th-game.touch-device .collect-bag-tabs button{min-height:30px}
    body.th-game.touch-device .collect-bag-progress>span{padding:var(--hud-pad-sm);gap:0}
    body.th-game.touch-device .collect-bag-content{gap:var(--hud-gap)}
    body.th-game.touch-device .collect-bag-details{padding:var(--hud-pad)}
    body.th-game.touch-device .collect-bag-keys{display:none}
    body.th-game.touch-device .collect-bag-grid{gap:var(--hud-gap);grid-auto-rows:62px}
    body.th-game.touch-device .collect-bag-cell{min-height:44px}
    body.th-game.touch-device .collect-bag-cell .icon{font-size:21px}
    body.th-game.touch-device .collect-bag-grid.is-compendium .collect-bag-cell{min-height:36px;padding:var(--hud-pad-sm)}
    body.th-game.touch-device .collect-bag-grid:not(.is-compendium) .collect-bag-cell strong{display:block;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;font-size:10px}
    body.th-game.touch-device .collect-bag-grid.is-compendium{grid-auto-rows:minmax(36px,max-content)}
    @media(max-width:500px) and (orientation:portrait){
      body.th-game.touch-device .collect-bag-content{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) auto}
      body.th-game.touch-device .collect-bag-details{max-height:188px}
      body.th-game.touch-device .collect-bag-grid.is-compendium{max-height:44dvh}
      body.th-game.touch-device .collect-bag-destinations{flex-direction:row;flex-wrap:wrap}
    }
    @media(prefers-reduced-motion:reduce){.collect-bag-panel button{transition:none}}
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
    const top=addText(details,"div","","collect-bag-details-top");
    addText(top,"span",item.icon||"◆","collect-bag-detail-icon");
    const heading=addText(top,"div","");
    addText(heading,"b",name);
    addText(heading,"span",bagText(item.rarity??"common"),"collect-rarity "+(item.rarity??"common"));
    if(item.sourceLabel){const source=addText(details,"p","");addText(source,"strong",bagText("source"));addText(source,"span",item.sourceLabel);}
    const sinks=[...new Set((item.sinks??[]).map(s=>s.id))];
    if(!sinks.length)return;
    if(!onLocateSink){addText(details,"p",bagText("destination")+": "+sinks.map(collectionSinkName).join(" · "));return;}
    const dest=addText(details,"p","");addText(dest,"strong",bagText("destination"));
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
      if(quantity>0)stacks.push([id,quantity]);
    }
    slotsEl.textContent=stacks.length+" / "+BAG_SLOTS+" "+bagText("slots");
    root.querySelector("[data-bag-title]").textContent=bagText("bag");
    for (const btn of root.querySelectorAll("[data-bag-tab]")) btn.setAttribute("aria-selected",String(btn.dataset.bagTab===activeTab));
    const entries=catalogEntries(),xp=collectionXp(progress),progressEl=root.querySelector("[data-progress]");
    progressEl.replaceChildren();
    for(const [label,value] of [[bagText("discovered"),entries.filter(([id])=>discovered(id)).length+"/"+entries.length],[bagText("collector"),xp.collectorText],[bagText("mechanicTrack"),xp.mechanicText],[bagText("charismaTrack"),xp.charismaText]]) {
      const group=addText(progressEl,"span",label+": ");addText(group,"b",String(value));
    }
    grid.replaceChildren();grid.classList.toggle("is-compendium",activeTab==="compendium");
    filter.hidden=activeTab!=="compendium";
    if(activeTab==="bag"){
      if(!stacks.some(([id])=>id===selected))selected=stacks[0]?.[0]??null;
      for(const [id,qty] of stacks)renderCell(id,qty);
      for(let i=stacks.length;i<Math.max(12,Math.ceil(stacks.length/4)*4);i++){const blank=document.createElement("div");blank.className="collect-bag-cell";grid.append(blank);}
    }else{
      const families=[...new Set(entries.map(([,item])=>categoryOf(item)))].sort();
      category.replaceChildren();
      for(const f of ["",...families]){const option=document.createElement("option");option.value=f;option.textContent=f?bagText(f):bagText("collection");category.append(option);}
      if(!families.includes(family))family="";
      category.value=family;
      const filtered=entries.filter(([,item])=>!family||categoryOf(item)===family);
      filtered.sort((a,b)=>Number(discovered(b[0]))-Number(discovered(a[0]))||collectingItemName(a[0]).localeCompare(collectingItemName(b[0])));
      if(!filtered.some(([id])=>id===selected))selected=filtered[0]?.[0]??null;
      for(const [id] of filtered)renderCell(id,null,discovered(id));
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

  return { syncInventory, setItemQuantity, syncProgress, discover, openBag:()=>setOpen(true), close:()=>setOpen(false),
    get inventory() { return [...inventory].map(([itemId,quantity])=>({itemId,quantity})); },
    get progress() { return progress; },
    setButtonVisible(visible) { if (bagButton.hidden === visible) bagButton.hidden=!visible; },
    get open() { return isOpen; } };
}
