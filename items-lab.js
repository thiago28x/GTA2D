const $ = id => document.getElementById(id);
const api = "/api/items-lab";
const esc = text => String(text ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[c]);
const categories = { pantry:"Pantry", beach:"Beach finds", salvage:"Auto salvage", treasure:"Treasures", clothing:"Clothing" };
const names = {
  baitShop:"Bait & Tackle", honeyStand:"Honey Stand", fruitStand:"Fruit Stand", outfitters:"Outfitters",
  garage:"Garage District", diner:"Diner", mechanic:"Mechanic", collector:"Collector",
  quiet:"Quiet", carnival:"Carnival", crateDigger:"Crate Digger", foodie:"Foodie", daydreamer:"Daydreamer", competitor:"Competitor",
  gift:"Give as gift", sell:"Sell", collect:"Log find", display:"Display", eat:"Eat",
  serviceCredit:"Service credit", cosmeticUnlock:"Cosmetic unlock", cook:"Cook", wear:"Wear", wardrobeUnlock:"Wardrobe unlock",
};
const codes = {
  ALREADY_CLAIMED: "That drop is already claimed.",
  DROP_EXPIRED: "That drop belongs to an earlier rotation.",
  SPAWN_DISABLED: "That drop is disabled or outside its event window.",
  BAG_FULL: "Bag full. Move a stack into home storage and try again.",
  HOME_FULL: "No space at home. Choose a storage tier or move items back to your bag.",
  STORAGE_NOT_EMPTY: "Your items won't fit at that storage tier.",
  BAG_NOT_EMPTY: "Your items won't fit in that smaller bag.",
  ITEM_NOT_OWNED: "That stack is no longer available.",
  INVALID_WINDOW: "Enter valid UTC dates, with the start before the end.",
};
let state = null, items = {}, busy = false, received = 0, connected = false;
const fmtList = (list, lookup = names) => list.map(v => lookup[v] || v).join(", ");
const pill = (value, cls = "") => '<span class="pill ' + cls + '">' + esc(value) + '</span>';
function icon(item) {
  const swatch = item.group === "conch" ? " swatch-" + esc(item.variant) : "";
  return '<span class="item-icon' + swatch + '" aria-hidden="true">' +
    (item.image ? '<img src="' + esc(item.image) + '" alt="" width="32" height="32">' : esc(item.icon)) + '</span>';
}
function setStatus(text, error = false) {
  $("status").textContent = text;
  $("status").classList.toggle("error", error);
}
function timeLabel(value) {
  return new Date(value).toISOString().replace("T", " ").replace(/\.\d+Z$/, "Z");
}
function tick() {
  if (!state) return;
  const now = state.serverTime + performance.now() - received;
  const left = Math.max(0, Math.ceil((state.rotation.end - now) / 1000));
  $("timer").textContent = String(Math.floor(left / 60)).padStart(2, "0") + ":" + String(left % 60).padStart(2, "0");
  $("clock").textContent = timeLabel(now);
  $("clockLabel").textContent = state.clockOffset ? "Sandbox clock • UTC (advanced)" : "Server clock • UTC";
}
function renderRotation() {
  const { drops, next } = state.rotation;
  $("catalogCount").textContent = state.catalog.length;
  $("availableCount").textContent = drops.filter(d => d.enabled && !d.claimedBy).length;
  $("regions").innerHTML = state.regions.map(region => {
    const current = drops.filter(d => d.region === region.id && (d.enabled || d.claimedBy));
    const later = next.filter(d => d.region === region.id && d.enabled).map(d => items[d.itemId].label);
    return '<article class="card"><div class="card-head"><h3>' + esc(region.label) + '</h3>' +
      pill(current.filter(d => !d.claimedBy).length + " ready / " + region.limit + " slots") + '</div>' +
      (current.map(d => {
        const item = items[d.itemId], id = esc(d.dropId);
        return '<div class="drop' + (d.claimedBy ? " claimed" : "") + '">' +
          '<div class="item-title">' + icon(item) + '<span>' + esc(item.label) + '</span></div>' +
          (d.claimedBy ? pill("Claimed: " + d.claimedBy) : '<div class="claim-buttons">' +
          ["A", "B", "Race"].map(label => '<button type="button" data-op="claim" data-drop="' + id +
            '" data-player="' + label + '" aria-label="' + esc(label === "Race" ? "Race both players for " + item.label : "Claim " + item.label + " as Player " + label) +
            '">' + label + '</button>').join("") + '</div>') + '</div>';
      }).join("") || '<p class="muted">Nothing available this rotation.</p>') +
      '<div class="next-stock"><b>Next:</b> ' + esc(later.join(", ") || "No scheduled drops") + '</div></article>';
  }).join("");
}
function renderPlayers() {
  $("players").innerHTML = Object.entries(state.players).map(([id, p]) => {
    const options = (keys, value, label = String) => keys.map(key => '<option value="' + esc(key) + '"' +
      (String(key) === String(value) ? " selected" : "") + '>' + esc(label(key)) + '</option>').join("");
    const inventory = (location, label) => {
      const { used, capacity, contents } = p[location];
      return '<div><h4>' + label + ' <span class="capacity">' + used + ' / ' + capacity + ' slots</span></h4>' +
        (contents.map(({ itemId, quantity }) => '<div class="inventory-entry"><span>' +
          esc(items[itemId].icon + " " + items[itemId].label) + ' ×' + quantity + '</span>' +
          '<button type="button" data-op="move" data-location="' + location + '" data-item="' + esc(itemId) + '" data-player="' + id + '">' +
          (location === "bag" ? "Stash" : "Take") + '</button></div>').join("") || '<p class="muted">Empty</p>') + '</div>';
    };
    return '<article class="card player"><div class="card-head"><h3>Player ' + id + '</h3>' +
      pill(p.seen.length + " variants found") + '</div><div class="group-controls">' +
      '<label>Bag slots<select data-op="bag" data-player="' + id + '">' + options(state.bagSizes, p.bag.capacity) + '</select></label>' +
      '<label>Home tier<select data-op="tier" data-player="' + id + '">' +
      options(Object.keys(state.storageTiers), p.tier, key => key[0].toUpperCase() + key.slice(1) + " (" + state.storageTiers[key] + ")") +
      '</select></label></div><div class="player-sections">' + inventory("bag", "Bag") + inventory("home", "Home") + '</div></article>';
  }).join("");
}
function renderCatalog() {
  if (!state) return;
  const family = $("family").value, query = $("search").value.trim().toLowerCase();
  const labels = Object.fromEntries(state.regions.map(r => [r.id, r.label]));
  const entries = state.catalog.filter(item => (!family || item.family === family) && (!query ||
    [item.label, item.id, item.variant, item.subtype, item.rarity, item.offerChannel, ...Object.values(item.labels),
     fmtList(item.buyFrom), fmtList(item.sellTo), fmtList(item.favorites), fmtList(item.uses)].join(" ").toLowerCase().includes(query)));
  const info = (label, value) => value ? '<div><dt>' + label + '</dt><dd>' + esc(value) + '</dd></div>' : "";
  $("catalog").innerHTML = entries.map(item => {
    const p = item.policy;
    const row = (p ? '<span>' + esc(p.state) + '</span><button type="button" data-op="toggle" data-item="' + esc(item.id) + '" aria-pressed="' +
      p.enabled + '" aria-label="' + esc((p.enabled ? "Disable" : "Enable") + " spawning for " + item.label) + '">' +
      (p.enabled ? "Spawn on" : "Spawn off") + '</button>' : '<span>No world spawn</span>');
    const storage = item.inventory.kind === "wardrobe" ? "Wardrobe unlock" : "Up to " + item.inventory.max + " per slot";
    return '<article class="card"><div class="item-title">' + icon(item) + '<div><h3>' + esc(item.label) + '</h3><small>' + esc(item.id) + '</small></div></div>' +
      '<div class="tags">' + pill(categories[item.family]) + pill(item.rarity, esc(item.rarity)) +
      (item.variant ? pill(item.variant) : "") + (item.subtype ? pill(item.subtype) : "") +
      (item.previewOnly ? pill("Showroom preview") : "") + '</div><dl>' +
      info("Region", item.spawn && fmtList(item.spawn.regions, labels)) + info("Storage", storage) +
      info("Uses", fmtList(item.uses)) + info("Buy", fmtList(item.buyFrom)) + info("Sell", fmtList(item.sellTo)) +
      info("Loves it", fmtList(item.favorites)) + info("Makes", item.recipeOutput && "Fresh Lime Cooler") +
      (p?.startsAt ? info("UTC", timeLabel(p.startsAt) + " → " + timeLabel(p.endsAt)) : "") +
      '</dl><div class="toggle-row">' + row + '</div></article>';
  }).join("") || '<p class="muted">No matching items.</p>';
}
function fillWindow() {
  const policy = items[$("windowItem").value]?.policy;
  if (!policy?.startsAt) return;
  $("starts").value = policy.startsAt.slice(0, 19);
  $("ends").value = policy.endsAt.slice(0, 19);
}
function receive(next, force = false) {
  const sameLab = state?.runId === next.runId;
  if (sameLab && next.revision < state.revision) return;
  const windowChanged = sameLab && next.catalog.some((item, i) => item.policy?.state !== state.catalog[i]?.policy?.state);
  const changed = !sameLab || next.revision !== state.revision || windowChanged || force;
  state = next;
  received = performance.now();
  items = Object.fromEntries(next.catalog.map(item => [item.id, item]));
  if (changed) {
    const focused = document.activeElement;
    const key = focused?.dataset?.op === "toggle" ? focused.dataset.item : null;
    renderRotation(); renderPlayers(); renderCatalog();
    if (key) [...$("catalog").querySelectorAll("[data-item]")].find(el => el.dataset.item === key)?.focus();
  }
  if (!sameLab) {
    $("windowItem").innerHTML = next.catalog.filter(item => item.policy?.startsAt).map(item =>
      '<option value="' + esc(item.id) + '">' + esc(item.label) + '</option>').join("");
    fillWindow();
  }
  tick();
}
async function read() {
  if (busy) return;
  try {
    const response = await fetch(api);
    if (!response.ok) throw new Error();
    const next = await response.json();
    if (busy) return;
    receive(next);
    if (!connected) setStatus("Ready. All players and rewards shown here are simulated.");
    connected = true;
  } catch {
    connected = false;
    setStatus("Can't reach the local lab. Run bun run playtest:items.", true);
  }
}
async function write(input) {
  const response = await fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
  return response.json();
}
async function perform(input, success) {
  if (busy || !state) return;
  busy = true;
  try {
    if (input.playerId === "Race") {
      const results = await Promise.all(["A", "B"].map(async playerId => ({ playerId, ...await write({ ...input, playerId }) })));
      for (const result of results) if (result.state) receive(result.state);
      const winner = results.find(r => r.ok), loser = results.find(r => !r.ok);
      if (winner && loser) setStatus("Player " + winner.playerId + " won. Player " + loser.playerId + ": " + (codes[loser.code] || loser.code));
      else setStatus(results.map(r => "Player " + r.playerId + ": " + (r.ok ? "claimed" : codes[r.code] || r.code)).join(" "), !winner);
      return;
    }
    const result = await write(input);
    if (result.state) receive(result.state, !result.ok && ["tier", "bag"].includes(input.action));
    setStatus(result.ok ? success : codes[result.code] || "Request could not be applied.", !result.ok);
  } catch {
    setStatus("Connection interrupted. Refresh to check the claim before retrying.", true);
  } finally {
    busy = false;
  }
}
document.addEventListener("click", e => {
  const target = e.target.closest("button");
  if (!target || !state) return;
  const { op, drop, player, item, location } = target.dataset;
  if (target.id === "next") perform({ action:"next" }, "Next rotation loaded. Previous unclaimed drops expired.");
  if (op === "claim") perform({ action:"claim", dropId:drop, playerId:player }, "Claimed by Player " + player + ".");
  if (op === "toggle") {
    const enabled = !items[item]?.policy?.enabled;
    perform({ action:"toggle", itemId:item, enabled }, enabled ? "Spawn enabled. Unclaimed scheduled stock can appear again." : "Spawn disabled. Existing bags are unchanged.");
  }
  if (op === "move") perform({ action:"move", itemId:item, playerId:player, from:location, quantity:"all" },
    location === "bag" ? "Stack moved to home storage." : "Stack returned to the bag.");
});
$("players").addEventListener("change", e => {
  const { op, player } = e.target.dataset;
  if (op === "tier") perform({ action:"tier", playerId:player, tier:e.target.value }, "Test home tier updated.");
  if (op === "bag") perform({ action:"bag", playerId:player, capacity:Number(e.target.value) }, "Test bag capacity updated.");
});
$("family").addEventListener("change", renderCatalog);
$("search").addEventListener("input", renderCatalog);
$("windowItem").addEventListener("change", fillWindow);
$("windowForm").addEventListener("submit", e => {
  e.preventDefault();
  perform({ action:"window", itemId:$("windowItem").value, startsAt:$("starts").value + "Z", endsAt:$("ends").value + "Z" },
    "Limited item window updated in the sandbox.");
});
await read();
setInterval(read, 1200);
setInterval(tick, 250);
