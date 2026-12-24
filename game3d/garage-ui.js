import { gameText as t, translateGameMarkup, GAME_LANGUAGE } from "./game-ui-locale.js";
/**
 * Context-aware Dealership, Garage & Afterhours Upgrade overlay.
 * - Uses Turbo Vice paper/cream CSS tokens (css/garage-ui.css)
 * - Pure DOM construction + textContent (no dynamic innerHTML)
 * - Hidden by default via [hidden] (non-blocking)
 * - No duplicate paint menu (live repaint runs through the in-world Pay 'n Spray)
 */

import { activateMenuButton } from "./menu-keys.js";
import { garageMessage } from "../shared/garage-messages.js";
import { seasonalCarOffer } from "../shared/seasonal-car-offers.js";
import { VEHICLE_SPECS } from "../shared/vehicle-catalog.js";
import { supportsLiveAfterhoursDecal } from "../shared/afterhours-decals.js";
import { afterhoursDecalThumb } from "../cars3d/afterhours-decal-painter.js";

const awaitingSeasonalGarage = v => !v.garageId && !!seasonalCarOffer(v.modelId) && (["seasonal","showroom"].includes(v.acquisitionType)||seasonalCarOffer(v.modelId).endsAt!==null);
const vehicleName = (modelId) => VEHICLE_SPECS[modelId]?.name || modelId;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function makeKey(prefix) {
  const rand = typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const safePrefix = prefix.replace(/[^A-Za-z0-9:_-]/g, "_").slice(0, 64);
  return `${safePrefix}-${rand}`;
}

export function createGarageUI({
  apiUrl = "",
  getAuthToken,
  localApi,
  getRegionId,
  getMoney,
  onMoneyChanged,
  onOpened,
  onClosed,
}) {
  const root = el("div", "vk-garage-overlay");
  root.id = "vkGarageOverlay";
  root.hidden = true;
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");

  const panel = el("div", "vk-garage-panel");
  const checker = el("div", "th-checker-strip");
  const header = el("div", "vk-garage-header");
  const titleWrap = el("div", "vk-garage-title-wrap");
  const eyebrow = el("div", "vk-garage-eyebrow", "Vice Key Motors");
  const titleEl = el("h2", "vk-garage-title th-heading", "Garage");
  titleEl.id = "vkGarageTitle";
  root.setAttribute("aria-labelledby", titleEl.id);
  titleWrap.append(eyebrow, titleEl);

  const closeBtn = el("button", "vk-garage-btn", "Close (Esc)");
  closeBtn.type = "button";
  closeBtn.id = "vkGarageClose";
  closeBtn.addEventListener("click", () => close());
  header.append(titleWrap, closeBtn);

  const body = el("div", "vk-garage-body");
  body.id = "vkGarageBody";
  panel.append(checker, header, body);
  root.appendChild(panel);
  document.body.appendChild(root);

  root.addEventListener("click", (e) => {
    if (e.target === root) close();
  });

  let state = null;
  let activeMode = "garage"; // "dealership" | "garage"
  let activeLocationId = null;
  let selectedVehicleId = null;
  let statusText = "";
  let statusErrorCode = null;
  let busy = false;
  let writing = false;
  let sessionEpoch = 0, readEpoch = 0;
  let primaryAction = null;
  let inflightKeys = new Map(); // intentId -> idempotencyKey

  function getIntentKey(intentId) {
    let key = inflightKeys.get(intentId);
    if (!key) {
      key = makeKey(intentId);
      inflightKeys.set(intentId, key);
    }
    return key;
  }

  function clearIntentKey(intentId) {
    inflightKeys.delete(intentId);
  }

  async function api(path, options = {}) {
    if(localApi)return localApi(path,options);
    const token = getAuthToken ? getAuthToken() : null;
    const headers = {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
    let res, data;
    try {
      res = await fetch(`${apiUrl}${path}`, { ...options, headers });
      data = await res.json();
    } catch {
      throw Object.assign(new Error(garageMessage("NETWORK")), { code: "NETWORK" });
    }
    if (!res.ok) {
      const code = data?.error || (res.status === 401 ? "UNAUTHORIZED" : "UNKNOWN");
      throw Object.assign(new Error(garageMessage(code)), { code, status: res.status });
    }
    return data;
  }

  let syncTimer;
  const waitingForReturn = v => v.garageState === "syncing" || v.garageState === "occupied";
  function scheduleGarageCheck() {
    clearTimeout(syncTimer);
    if (root.hidden || activeMode !== "garage" || !state?.vehicles.some(waitingForReturn)) return;
    syncTimer = setTimeout(() => {
      if (busy || frame) return scheduleGarageCheck();
      refresh().catch(scheduleGarageCheck);
    }, 5000);
  }

  async function refresh() {
    const regionId = getRegionId ? getRegionId() : "vice-key-1";
    const session = sessionEpoch, request = ++readEpoch, token = getAuthToken?.();
    const next = await api(`/api/vehicles?regionId=${encodeURIComponent(regionId)}`);
    if (root.hidden || session !== sessionEpoch || request !== readEpoch || token !== getAuthToken?.()) return;
    if ((statusErrorCode === "VEHICLE_SYNCING" && !next.vehicles.some(v => v.garageState === "syncing")) ||
        (statusErrorCode === "VEHICLE_IN_USE" && !next.vehicles.some(v => v.garageState === "occupied"))) {
      statusErrorCode = null;
    }
    state = next;
    scheduleGarageCheck();
    if (!selectedVehicleId || !state.vehicles?.some((v) => v.id === selectedVehicleId)) {
      selectedVehicleId = state.vehicles?.[0]?.id || null;
    }
    render();
  }

  async function runAction(intentId, fn) {
    if (busy) return;
    busy = writing = true;
    statusText = "";
    statusErrorCode = null;
    render();
    try {
      const res = await fn();
      if (intentId) clearIntentKey(intentId);
      if (res && Number.isFinite(res.money) && onMoneyChanged) {
        onMoneyChanged(res.money);
      }
      if (!root.hidden) await refresh();
    } catch (err) {
      statusErrorCode = err.code || "UNKNOWN";
      if (activeMode === "garage" && !root.hidden && err.code !== "NETWORK") {
        await refresh().catch(() => {});
      }
      // Keep intent key on transient 5xx/network errors; rotate on definitive 4xx rejections.
      if (intentId && err.status && err.status >= 400 && err.status < 500 && err.code !== "CHECKOUT_PENDING") {
        clearIntentKey(intentId);
      }
    } finally {
      busy = writing = false;
      render();
    }
  }

  function renderStatusBanner() {
    const message = statusErrorCode ? garageMessage(statusErrorCode) : statusText;
    if (!message) return;
    const banner = el("div", `vk-garage-status${statusErrorCode ? " is-error" : ""}`, message);
    banner.id = "vkGarageStatus";
    body.appendChild(banner);
  }

  let preview, dealerChoice, dealerPaint, dealerGarageId;
  function renderDealership() {
    const loc = state?.dealerships?.find(d=>d.id===activeLocationId);
    eyebrow.textContent = "Showroom  /  Vehicle sales";
    titleEl.textContent = loc?.label || "Vice Key Auto Sales";
    renderStatusBanner();
    if (!state) return;
    const available = state.garages.filter(g=>g.hasAccess && g.garage.allowedKinds.includes("car"));
    const remaining = g => g.free ?? Math.max(0, g.garage.capacity-state.vehicles.filter(v=>v.garageId===g.id).length);
    let garage = available.find(g=>g.id===dealerGarageId) || available.find(g=>remaining(g)>0) || available[0];
    if (!loc || !garage || !state.catalog.length) {
      body.append(el("p","vk-garage-note","No cars or compatible storage available here."));
      return;
    }
    dealerGarageId = garage.id;
    const storage = el("label","sales-storage");
    storage.append(el("span",null,"Delivery garage"));
    const destination = el("select","sales-destination");
    destination.disabled = busy;
    for (const g of available) {
      const option = el("option",null,t(g.label+" • "+remaining(g)+" of "+g.garage.capacity+" spaces free"));
      option.value=g.id;
      option.selected=g.id===garage.id;
      destination.append(option);
    }
    storage.append(destination);
    const layout=el("div","sales-layout");
    const stage=el("section","sales-stage");
    const controls=el("section","sales-controls");
    const name=el("h2","th-heading");
    const canvas=el("canvas");
    canvas.setAttribute("aria-label","Vehicle preview. Drag to rotate.");
    const hint=el("span","sales-hint","Drag to rotate");
    stage.append(name,canvas,hint);
    layout.append(stage,controls);
    body.append(layout);
    import("./dealer-preview.js").then(({dealerPreview})=>{
      if (!canvas.isConnected) return;
      preview=dealerPreview(canvas);
      preview.show(dealerChoice.modelId,dealerPaint);
    }).catch(()=>{if(canvas.isConnected){try{preview?.dispose();}catch{}preview=null;hint.textContent=t("3D preview unavailable");}});

    const balance=getMoney?.();
    const options=el("div","sales-list");
    const description=el("p");
    const palette=el("div","sales-paint");
    const buy=el("button","vk-garage-btn is-primary");
    buy.setAttribute("aria-keyshortcuts", "E");
    const cash=n=>"$"+n.toLocaleString("en-US");
    const paintLabel=el("strong");
    function choose(item, color=item.defaultPaint){
      dealerChoice=item;
      dealerPaint=color;
      name.textContent=item.name;
      description.textContent=t(item.description);
      paintLabel.textContent=t("Paint included") + "  ·  " + color.toUpperCase();
      const free=remaining(garage);
      const currentCash=getMoney?.(), shortfall=Number.isFinite(currentCash)?Math.max(0,item.price-currentCash):0;
      buy.textContent=free<=0?t("Garage full"):busy?t("Purchasing…"):shortfall>0?t("More cash needed")+"  •  "+cash(shortfall):t("Get & drive")+"  •  "+cash(item.price);
      buy.disabled=busy || free<=0 || shortfall>0;
      buy.dataset.buyModel=item.modelId;
      for (const row of options.children) row.setAttribute("aria-pressed",String(row.dataset.model===item.modelId));
      palette.replaceChildren();
      for (const [label,hex] of [["Factory",item.defaultPaint],["Cream","#fff1d2"],["Midnight","#19172b"],
          ["Cherry","#e12243"],["Lagoon","#03b6aa"],["Mango","#ffad21"],["Orchid","#9355ee"],["Pink","#ff5198"]]){
        const swatch=el("button");
        swatch.title=label;
        swatch.setAttribute("aria-label",label);
        swatch.setAttribute("aria-pressed",String(hex===color));
        swatch.style.backgroundColor=hex;
        swatch.disabled=busy;
        swatch.onclick=()=>choose(item,hex);
        palette.append(swatch);
      }
      try{preview?.show(item.modelId,color);}
      catch{try{preview?.dispose();}catch{}preview=null;hint.textContent=t("3D preview unavailable");}
    }
    for(const item of state.catalog){
      const row=el("button","sales-car");
      row.dataset.model=item.modelId;
      row.disabled=busy;
      row.append(el("strong",null,item.name),el("b",null,cash(item.price)),
        el("small",item.customizable?"supported":"",item.customizable?"✓ Afterhours compatible":"No Afterhours customization"));
      row.onclick=()=>{ choose(item); primaryAction = buy; };
      options.append(row);
    }
    controls.append(el("div","vk-garage-section-title",Number.isFinite(balance) ? "Choose your car  •  Cash "+cash(balance) : "Choose your car"),options,description,paintLabel,palette,
      storage,
      el("p",null,"Drive away from Auto Sales. If the lot is full, your car will be waiting at the garage."),buy);
    choose(state.catalog.find(c=>c.modelId===dealerChoice?.modelId) || state.catalog[0],dealerPaint);
    destination.onchange=()=>{
      garage=available.find(g=>g.id===destination.value) || garage;
      dealerGarageId=garage.id;
      choose(dealerChoice,dealerPaint);
    };
    buy.onclick=()=>{
      const {modelId,name}=dealerChoice;
      const paint=dealerPaint;
      const intentId="buy:"+loc.id+":"+garage.id+":"+modelId+":"+paint;
      runAction(intentId,async()=>{
        const result=await api("/api/dealership/buy",{method:"POST",body:JSON.stringify({
          dealershipId:loc.id,modelId,garageId:garage.id,paint,driveAway:true,expectedCash:dealerChoice.price,idempotencyKey:getIntentKey(intentId)
        })});
        selectedVehicleId=result.vehicle.id;
        if(result.vehicle.status==="spawned") finishClose();
        else statusText=name+" purchased. Pick it up at "+garage.label+".";
        return result;
      });
    };
  }

  function renderGarage() {
    const garages = state?.garages || [];
    const garage = activeLocationId ? garages.find(g => g.id === activeLocationId) : garages[0];
    eyebrow.textContent = garage?.garage?.storageKind==="outdoor" ? "Private Outdoor Parking" : garage?.garage?.buyable ? "Private Garage" : "Shared Public Garage";
    titleEl.textContent = garage?.label || "Garage";
    renderStatusBanner();

    if (!garage) {
      if (!statusErrorCode) body.appendChild(el("p", "vk-garage-note", state ? "This garage is unavailable." : "Checking your cars…"));
      return;
    }

    const reserved = state.vehicles.filter(v => v.garageId === garage.id).length;
    const summary = el("p", "vk-garage-note",
      `${reserved} of ${garage.garage.capacity} spaces reserved. Your cars keep their spaces while you drive. You can recall a parked car here for free.`);
    body.appendChild(summary);

    if (!garage.hasAccess && garage.propertyId) {
      body.appendChild(el("p","vk-garage-note",garageMessage("PROPERTY_DEED_REQUIRED")));
      return;
    }
    if (!garage.hasAccess && garage.garage.buyable) {
      const buyCard = el("div", "vk-garage-card");
      const info = el("div", "vk-garage-card-info");
      info.appendChild(el("div", "vk-garage-card-title", `Purchase Garage Access — $${garage.garage.price.toLocaleString()}`));
      info.appendChild(el("div", "vk-garage-card-meta", "Unlock private parking at this address."));
      const buyBtn = el("button", "vk-garage-btn is-primary", "Unlock garage");
      buyBtn.type = "button";
      buyBtn.setAttribute("aria-keyshortcuts", "E");
      buyBtn.disabled = busy;
      buyBtn.addEventListener("click", () => {
        const intentId = `garage:${garage.id}`;
        runAction(intentId, async () => {
          const res = await api(`/api/garages/${encodeURIComponent(garage.id)}/buy`, {
            method: "POST",
            body: JSON.stringify({ idempotencyKey: getIntentKey(intentId) }),
          });
          statusErrorCode = null;
          statusText = `Garage access unlocked for ${garage.label}!`;
          return res;
        });
      });
      buyCard.append(info, buyBtn);
      body.appendChild(buyCard);
      return;
    }

    const storable = (state?.storableVehicles || []).find((c) => c.garageId === garage.id);
    if (storable) {
      const full = reserved >= garage.garage.capacity;
      const saveCard = el("div", "vk-garage-card");
      const info = el("div", "vk-garage-card-info");
      info.append(el("div", "vk-garage-card-title", `${vehicleName(storable.modelId)} (${storable.kind})`));
      const meta = el("div", "vk-garage-card-meta");
      meta.append(el("span", null, full ? "Garage full · free a bay to store this vehicle" : "Parked here · Save to this garage"));
      if (storable.paint) {
        const swatch = el("span", "vk-garage-swatch");
        swatch.style.backgroundColor = storable.paint;
        meta.append(swatch);
      }
      info.append(meta);
      const actions = el("div", "vk-garage-actions");
      const saveBtn = el("button", "vk-garage-btn is-primary", full ? "Garage full" : "Store in garage");
      saveBtn.type = "button";
      saveBtn.disabled = busy || full;
      saveBtn.dataset.storeNetId = String(storable.netId);
      if (!full) {
        saveBtn.setAttribute("aria-keyshortcuts", "E");
        primaryAction = saveBtn;
      }
      saveBtn.addEventListener("click", () => {
        runAction(null, async () => {
          const res = await api(`/api/garages/${encodeURIComponent(garage.id)}/store`, {
            method: "POST",
            body: JSON.stringify({ netId: storable.netId }),
          });
          if (res?.vehicle?.id) selectedVehicleId = res.vehicle.id;
          statusErrorCode = null;
          statusText = `Saved ${vehicleName(res.vehicle?.modelId || storable.modelId)} to ${garage.label}.`;
          return res;
        });
      });
      actions.append(saveBtn);
      saveCard.append(info, actions);
      body.append(saveCard);
    }

    const vehicles = state?.vehicles || [];
    if (!vehicles.length) {
      if (!storable) {
        body.appendChild(el("p", "vk-garage-note", "Drive a car into this garage to store it, or visit Vice Key Auto Sales."));
      }
      return;
    }

    body.appendChild(el("div", "vk-garage-section-title", "Your Vehicles (click to select)"));

    for (const v of vehicles) {
      const isSelected = v.id === selectedVehicleId;
      const card = el("div", `vk-garage-card is-selectable${isSelected ? " is-selected" : ""}`);
      card.dataset.vehicleId = v.id;
      card.addEventListener("click", (e) => {
        if (e.target?.tagName === "BUTTON") return;
        selectedVehicleId = v.id;
        render();
      });

      const info = el("div", "vk-garage-card-info");
      const title = el("div", "vk-garage-card-title", `${vehicleName(v.modelId)} (${v.kind})`);
      const meta = el("div", "vk-garage-card-meta");
      const home = garages.find(g => g.id === v.garageId);
      const atHome = !v.garageId || v.garageId === garage.id;
      const pendingDelivery = awaitingSeasonalGarage(v);
      const status = pendingDelivery ? "Owned · awaiting garage space" : {
        parked: v.nearHome ? "Parked nearby" : "Parked on the island", driving: "You’re driving this car",
        occupied: "Another player is driving. Recall will be available when they get out.",
        syncing: "Checking your previous session… This list updates automatically.",
      }[v.garageState] || (v.status === "stored" ? "Stored" : "Out on the island");
      meta.appendChild(el("span", null, atHome ? status : status+" • "+(home?.label || "Another garage")));
      const swatch = el("span", "vk-garage-swatch");
      swatch.style.backgroundColor = v.paint || "#888888";
      meta.appendChild(swatch);
      const upgradeNames = Object.values(v.upgrades || {}).filter(id=>typeof id==="string" && id!=="decal:stock")
        .map(id=>state.upgrades?.find(u=>u.id===id)?.label).filter(Boolean);
      const finish = v.upgrades?.build ? "Afterhours build" : "Stock";
      meta.appendChild(el("span", null, `Upgrades: ${upgradeNames.length ? upgradeNames.join(", ") : finish}`));
      info.append(title, meta);

      const actions = el("div", "vk-garage-actions");
      const out = v.status === "spawned";
      const recall = out && v.garageState !== "driving";
      if (pendingDelivery) {
        const canClaim = (getRegionId?.() ?? "vice-key-1") === "vice-key-1" && garage.hasAccess
          && garage.garage.allowedKinds.includes("car") && reserved < garage.garage.capacity;
        const claim = el("button", "vk-garage-btn is-primary", "Assign garage");
        claim.type = "button";
        claim.disabled = busy || !canClaim;
        claim.dataset.claimId = v.id;
        if (isSelected && canClaim) primaryAction = claim;
        claim.onclick = () => runAction(null, async () => {
          const res = await api("/api/shop/seasonal/claim", {
            method:"POST", body:JSON.stringify({sku:v.modelId,garageId:garage.id}),
          });
          statusText = "Car assigned to garage.";
          return res;
        });
        actions.appendChild(claim);
      } else if (atHome && (v.status === "stored" || recall)) {
        const retBtn = el("button", "vk-garage-btn is-teal", recall ? "Recall & drive" : "Retrieve & drive");
        retBtn.type = "button";
        retBtn.setAttribute("aria-keyshortcuts", "E");
        if (isSelected) primaryAction = retBtn;
        retBtn.disabled = busy || waitingForReturn(v);
        retBtn.dataset.retrieveId = v.id;
        retBtn.addEventListener("click", () => {
          runAction(null, async () => {
            const res = await api(`/api/garages/${encodeURIComponent(garage.id)}/retrieve`, {
              method: "POST",
              body: JSON.stringify({ vehicleId: v.id, recall }),
            });
            finishClose();
            return res;
          });
        });
        actions.appendChild(retBtn);
      }
      if (!pendingDelivery && out && !waitingForReturn(v) && (!atHome || v.nearHome !== false)) {
        const drivingHere = v.id === drivenVehicleId || v.garageState === "driving";
        const storeBtn = el("button", `vk-garage-btn${drivingHere ? " is-primary" : ""}`, drivingHere ? "Store here" : "Store");
        storeBtn.type = "button";
        if (drivingHere && isSelected && !primaryAction) {
          storeBtn.setAttribute("aria-keyshortcuts", "E");
          primaryAction = storeBtn;
        }
        storeBtn.disabled = busy;
        storeBtn.dataset.storeId = v.id;
        storeBtn.addEventListener("click", () => {
          runAction(null, async () => {
            const res = await api(`/api/garages/${encodeURIComponent(garage.id)}/store`, {
              method: "POST",
              body: JSON.stringify({ vehicleId: v.id }),
            });
            statusErrorCode = null;
            statusText = `Stored ${vehicleName(res.vehicle?.modelId || v.modelId)} at ${garage.label}.`;
            return res;
          });
        });
        actions.appendChild(storeBtn);
      }

      card.append(info, actions);
      body.appendChild(card);
    }

    const selected = vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0];
    if (awaitingSeasonalGarage(selected)) {
      body.appendChild(el("p","vk-garage-note","Assign an open Vice Key garage space to retrieve this car. It is already yours."));
      return;
    }
    if (selected.status === "stored" && selected.garageId && selected.garageId !== garage.id) {
      body.appendChild(el("p","vk-garage-note","Retrieve it at its home garage, then drive it here to move its space."));
      return;
    }
    if (waitingForReturn(selected) || (selected.garageId === garage.id && selected.nearHome === false)) return;
    if (selected && state.customsEnabled) {
      const launch = el("button","vk-garage-btn is-primary","Afterhours Customs • "+vehicleName(selected.modelId));
      if (!state.catalog.find(c=>c.modelId===selected.modelId)?.customizable) {
        launch.disabled=true;
        launch.textContent="Afterhours unavailable for this model";
      }
      launch.onclick = () => launchShop(selected);
      body.append(launch);
      return;
    }
    const upgrades = (state?.upgrades || []).filter(u=>
      (!u.modelId || u.modelId === selected?.modelId) &&
      (u.slot!=="decal" || supportsLiveAfterhoursDecal(selected?.modelId)));
    if (selected && upgrades.length) {
      body.appendChild(el("div", "vk-garage-section-title", `Afterhours Upgrades — ${vehicleName(selected.modelId)}`));
      let decalHeading = false;
      for (const u of upgrades) {
        if (u.slot === "decal" && !decalHeading) {
          body.appendChild(el("div", "vk-garage-section-title", "Afterhours Pixel Decals"));
          decalHeading = true;
        }
        const installed = selected.upgrades?.[u.slot] === u.id || (u.tier==="stock" && !selected.upgrades?.[u.slot]);
        const uCard = el("div", "vk-garage-card");
        const uInfo = el("div", "vk-garage-card-info");
        uInfo.appendChild(el("div", "vk-garage-card-title", u.id==="decal:stock" ? "Remove pixel decal" : u.slot==="decal" ? u.label : `${u.label} — $${u.price.toLocaleString()}`));
        uInfo.appendChild(el("div", "vk-garage-card-meta", u.description));
        const uBtn = el("button", `vk-garage-btn${installed ? "" : " is-primary"}`, installed ? "Installed" : "Install");
        uBtn.type = "button";
        uBtn.disabled = busy || installed;
        uBtn.dataset.upgradeId = u.id;
        uBtn.addEventListener("click", () => {
          const intentId = `upg:${selected.id}:${u.id}`;
          runAction(intentId, async () => {
            const res = await api(`/api/vehicles/${encodeURIComponent(selected.id)}/upgrade`, {
              method: "POST",
              body: JSON.stringify({
                garageId: garage.id,
                upgradeId: u.id,
                idempotencyKey: getIntentKey(intentId),
              }),
            });
            statusErrorCode = null;
            statusText = u.id==="decal:stock" ? "Pixel decal removed." : `Installed ${u.label} on ${vehicleName(selected.modelId)}!`;
            return res;
          });
        });
        if (u.sprite) uCard.append(afterhoursDecalThumb(u.sprite,"vk-garage-decal-thumb"));
        uCard.append(uInfo, uBtn);
        body.appendChild(uCard);
      }
      body.appendChild(
        el("p", "vk-garage-note", "Want a repaint? Drive your car to Pay ’n Spray on Juniper Cove Crescent.")
      );
    }
  }

  function customsFrameUrl() {
    const url = new URL("../customs/index.html", import.meta.url);
    url.searchParams.set("lang", GAME_LANGUAGE);
    return url.href;
  }

  let frame;
  async function launchShop(vehicle) {
    if (busy || frame) return;
    if (!state.catalog.find(c=>c.modelId===vehicle.modelId)?.customizable) {
      statusErrorCode = "UNSUPPORTED_CUSTOMS";
      render();
      return;
    }
    const garageId = activeLocationId, epoch = sessionEpoch, token = getAuthToken?.();
    const accountId = window.__AUTH__?.user?.id;
    busy = true;
    try {
      const wallet = await api("/api/shop/wallet");
      if (root.hidden || epoch !== sessionEpoch || activeLocationId !== garageId || token !== getAuthToken?.()) return;
      frame = el("iframe","vk-customs");
      const ownFrame = frame;
      const isCurrent = () => frame === ownFrame && !root.hidden && epoch === sessionEpoch && token === getAuthToken?.() && accountId === window.__AUTH__?.user?.id;
      const guardedApi = async (path, options) => {
        if (!isCurrent()) throw Object.assign(new Error("Session changed"), {code:"UNAUTHORIZED",status:401});
        const result = await api(path,options);
        if (!isCurrent()) throw Object.assign(new Error("Session changed"), {code:"UNAUTHORIZED",status:401});
        return result;
      };
      frame.title = "Afterhours Customs";
      // Same-origin frame keeps the game session connected during previews.
      frame.shop = {
        vehicle, wallet, accountId, isCurrent, close: () => { if (frame === ownFrame) finishClose(); }, api: guardedApi,
        install: async (build,expectedCash,key) => {
          const result = await guardedApi("/api/vehicles/"+vehicle.id+"/upgrade",{
            method:"POST",body:JSON.stringify({garageId,build,expectedCash,idempotencyKey:key})
          });
          onMoneyChanged?.(result.money);
          return result;
        }
      };
      frame.src = customsFrameUrl();
      root.append(frame);
      frame.focus();
    } catch (error) {
      statusErrorCode = error.code || "UNKNOWN";
    } finally {
      busy = false;
      render();
    }
  }

  let drivenVehicleId;
  function renderCustoms() {
    titleEl.textContent = "Afterhours Customs";
    eyebrow.textContent = "Vehicle workshop";
    renderStatusBanner();
    if (!state) return;
    const note = text => body.append(el("p", "vk-garage-note", text));
    if (!state.customsEnabled) {
      note("The live workshop is unavailable on this server.");
      return;
    }
    const owned = state.vehicles || [];
    const active = owned.filter(v => v.status === "spawned" &&
      (drivenVehicleId === undefined || v.id === drivenVehicleId));
    if (!active.length) {
      body.append(el("strong", "vk-garage-card-title", drivenVehicleId === undefined
        ? "Bring a car you own" : "This car isn’t registered to you"));
      note("Afterhours only customizes cars you own. Picking up a car on the street doesn’t make it yours.");
      if (!owned.length) {
        const lowest = Math.min(...(state.catalog || []).map(item => item.price));
        const price = Number.isFinite(lowest) ? " Cars start at $" + lowest.toLocaleString("en-US") + "." : "";
        note("1. Get a car at Vice Key Auto Sales." + price);
        note("2. Drive your new car here from Auto Sales. If the lot was full, pick it up at the public garage.");
      } else if (owned.some(v => v.status === "stored")) {
        note("Select your car at the garage where it’s stored. Choose Afterhours Customs there, or retrieve it and drive back here.");
      } else {
        note("Drive your own car to the workshop and stop by the doors.");
      }
    }
    note("Cash buys regular parts. Heat unlocks premium decals, neons and vinyls. Previews are free.");
    for (const v of active) {
      if (!state.catalog.find(c=>c.modelId===v.modelId)?.customizable) {
        note(vehicleName(v.modelId)+" does not support Afterhours customization.");
        continue;
      }
      const launch = el("button","vk-garage-btn is-primary","Customize "+vehicleName(v.modelId));
      launch.onclick = () => launchShop(v);
      launch.setAttribute("aria-keyshortcuts", "E");
      if (active.length === 1) primaryAction = launch;
      body.append(launch);
    }
  }

  window.addEventListener("turbo-language-change", () => {
    // Keep the live draft and any checkout intact; the next launch uses the new locale.
    render();
  });

  function render() {
    if (root.hidden) return;
    preview?.dispose();
    preview=null;
    body.replaceChildren();
    primaryAction = null;
    if (activeMode === "customs") renderCustoms();
    else if (activeMode === "dealership") renderDealership();
    else renderGarage();
    translateGameMarkup(root);
  }

  function open({ mode = "garage", locationId = null, drivenVehicleId: currentCar } = {}) {
    sessionEpoch++;
    dealerChoice=dealerPaint=dealerGarageId=undefined;
    root.classList.toggle("sales",mode==="dealership");
    drivenVehicleId = currentCar;
    state = null;
    activeMode = mode === "customs" ? mode : mode === "dealership" ? "dealership" : "garage";
    activeLocationId = locationId;
    statusText = "";
    statusErrorCode = null;
    root.hidden = false;
    onOpened?.();
    render();
    refresh().catch((err) => {
      statusErrorCode = err.code || "UNKNOWN";
      render();
    });
  }

  function close() {
    if (writing) return;
    if (frame?.shop?.requestExit) return frame.shop.requestExit();
    finishClose();
  }

  function finishClose() {
    if (root.hidden) return;
    sessionEpoch++;
    preview?.dispose();
    preview=null;
    body.replaceChildren();
    frame?.shop?.dispose?.();
    frame?.remove();
    frame = null;
    root.hidden = true;
    clearTimeout(syncTimer);
    onClosed?.();
  }

  return {
    open,
    close,
    confirmMenu() {
      if (busy || frame || root.hidden) return;
      const focused = document.activeElement;
      if (body.contains(focused) && focused.matches("select")) return;
      if (body.contains(focused) && focused.matches("button")) {
        if (focused.getAttribute("aria-keyshortcuts") === "E") activateMenuButton(focused);
        else if (focused.matches(".sales-car, .sales-paint button")) activateMenuButton(primaryAction);
      } else activateMenuButton(primaryAction);
    },
    refresh,
    isOpen: () => !root.hidden,
  };
}
