/**
 * Context-aware Dealership, Garage & Afterhours Upgrade overlay.
 * - Uses Turbo Vice paper/cream CSS tokens (css/garage-ui.css)
 * - Pure DOM construction + textContent (no dynamic innerHTML)
 * - Hidden by default via [hidden] (non-blocking)
 * - No duplicate paint menu (live repaint runs through the in-world Pay 'n Spray)
 */

import { VEHICLE_SPECS } from "../shared/vehicle-catalog.js";
import { supportsLiveAfterhoursDecal } from "../shared/afterhours-decals.js";
import { afterhoursDecalThumb } from "../cars3d/afterhours-decal-painter.js";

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
  getRegionId,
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
  let statusIsError = false;
  let busy = false;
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
    const token = getAuthToken ? getAuthToken() : null;
    const headers = {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
    const res = await fetch(`${apiUrl}${path}`, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.message || data.error || `HTTP ${res.status}`);
      err.code = data.error || `HTTP_${res.status}`;
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function refresh() {
    const regionId = getRegionId ? getRegionId() : "vice-key-1";
    state = await api(`/api/vehicles?regionId=${encodeURIComponent(regionId)}`);
    if (!selectedVehicleId || !state.vehicles?.some((v) => v.id === selectedVehicleId)) {
      selectedVehicleId = state.vehicles?.[0]?.id || null;
    }
    render();
  }

  async function runAction(intentId, fn) {
    if (busy) return;
    busy = true;
    statusIsError = false;
    render();
    try {
      const res = await fn();
      if (intentId) clearIntentKey(intentId);
      if (res && Number.isFinite(res.money) && onMoneyChanged) {
        onMoneyChanged(res.money);
      }
      await refresh();
    } catch (err) {
      statusIsError = true;
      statusText = err.message || "Request failed";
      // Keep intent key on transient 5xx/network errors; rotate on definitive 4xx rejections.
      if (intentId && err.status && err.status >= 400 && err.status < 500 && err.code !== "CHECKOUT_PENDING") {
        clearIntentKey(intentId);
      }
    } finally {
      busy = false;
      render();
    }
  }

  function renderStatusBanner() {
    if (!statusText) return;
    const banner = el("div", `vk-garage-status${statusIsError ? " is-error" : ""}`, statusText);
    banner.id = "vkGarageStatus";
    body.appendChild(banner);
  }

  function renderDealership() {
    const dealerships = state?.dealerships || [];
    const loc = dealerships.find((d) => d.id === activeLocationId) || dealerships[0] || null;
    eyebrow.textContent = "Dealership";
    titleEl.textContent = loc?.label || "Vice Key Auto Sales";
    renderStatusBanner();

    const catalog = state?.catalog || [];
    const garages = state?.garages || [];
    const defaultGarage = garages.find((g) => g.hasAccess) || garages[0] || null;

    if (!catalog.length) {
      body.appendChild(el("p", "vk-garage-note", "No dealership vehicles available right now."));
      return;
    }

    if (defaultGarage) {
      body.appendChild(
        el("p", "vk-garage-note", `New purchases are delivered to: ${defaultGarage.label}`)
      );
    }

    for (const item of catalog) {
      const card = el("div", "vk-garage-card");
      const info = el("div", "vk-garage-card-info");
      info.appendChild(el("div", "vk-garage-card-title", `${item.name} — $${item.price.toLocaleString()}`));
      info.appendChild(el("div", "vk-garage-card-meta", item.description));

      const btn = el("button", "vk-garage-btn is-primary", "Buy Car");
      btn.type = "button";
      btn.disabled = busy;
      btn.dataset.buyModel = item.modelId;
      btn.addEventListener("click", () => {
        const intentId = `buy:${loc?.id || "dealer"}:${item.modelId}`;
        runAction(intentId, async () => {
          const res = await api("/api/dealership/buy", {
            method: "POST",
            body: JSON.stringify({
              dealershipId: loc?.id,
              modelId: item.modelId,
              garageId: defaultGarage?.id,
              idempotencyKey: getIntentKey(intentId),
            }),
          });
          selectedVehicleId = res.vehicle?.id || selectedVehicleId;
          statusIsError = false;
          statusText = `Purchased ${item.name}! Stored at ${defaultGarage?.label || "your garage"}.`;
          return res;
        });
      });

      card.append(info, btn);
      body.appendChild(card);
    }
  }

  function renderGarage() {
    const garages = state?.garages || [];
    const garage = garages.find((g) => g.id === activeLocationId) || garages[0] || null;
    eyebrow.textContent = garage?.garage?.buyable ? "Private Garage" : "Shared Public Garage";
    titleEl.textContent = garage?.label || "Garage";
    renderStatusBanner();

    if (!garage) {
      body.appendChild(el("p", "vk-garage-note", "No authored garage found at this location."));
      return;
    }

    const summary = el(
      "p",
      "vk-garage-note",
      `Capacity: ${garage.garage.capacity} slots · Allowed: ${garage.garage.allowedKinds.join(", ")}`
    );
    body.appendChild(summary);

    if (!garage.hasAccess && garage.garage.buyable) {
      const buyCard = el("div", "vk-garage-card");
      const info = el("div", "vk-garage-card-info");
      info.appendChild(el("div", "vk-garage-card-title", `Purchase Garage Access — $${garage.garage.price.toLocaleString()}`));
      info.appendChild(el("div", "vk-garage-card-meta", "Buy private storage slots at this address."));
      const buyBtn = el("button", "vk-garage-btn is-primary", "Buy Garage");
      buyBtn.type = "button";
      buyBtn.disabled = busy;
      buyBtn.addEventListener("click", () => {
        const intentId = `garage:${garage.id}`;
        runAction(intentId, async () => {
          const res = await api(`/api/garages/${encodeURIComponent(garage.id)}/buy`, {
            method: "POST",
            body: JSON.stringify({ idempotencyKey: getIntentKey(intentId) }),
          });
          statusIsError = false;
          statusText = `Garage access unlocked for ${garage.label}!`;
          return res;
        });
      });
      buyCard.append(info, buyBtn);
      body.appendChild(buyCard);
      return;
    }

    const vehicles = state?.vehicles || [];
    if (!vehicles.length) {
      body.appendChild(el("p", "vk-garage-note", "You don't own any vehicles yet. Visit Vice Key Auto Sales to buy your first car."));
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
      meta.appendChild(el("span", null, `Status: ${v.status === "spawned" ? "Out in world" : "Stored"}`));
      const swatch = el("span", "vk-garage-swatch");
      swatch.style.backgroundColor = v.paint || "#888888";
      meta.appendChild(swatch);
      const upgradeNames = Object.values(v.upgrades || {}).filter(id=>id!=="decal:stock")
        .map(id=>state.upgrades?.find(u=>u.id===id)?.label || id);
      meta.appendChild(el("span", null, `Upgrades: ${upgradeNames.length ? upgradeNames.join(", ") : "Stock"}`));
      info.append(title, meta);

      const actions = el("div", "vk-garage-actions");
      if (v.status === "stored") {
        const retBtn = el("button", "vk-garage-btn is-teal", "Retrieve");
        retBtn.type = "button";
        retBtn.disabled = busy;
        retBtn.dataset.retrieveId = v.id;
        retBtn.addEventListener("click", () => {
          runAction(null, async () => {
            const res = await api(`/api/garages/${encodeURIComponent(garage.id)}/retrieve`, {
              method: "POST",
              body: JSON.stringify({ vehicleId: v.id }),
            });
            statusIsError = false;
            statusText = `Retrieved ${vehicleName(res.vehicle?.modelId || v.modelId)} outside ${garage.label}.`;
            return res;
          });
        });
        actions.appendChild(retBtn);
      } else {
        const storeBtn = el("button", "vk-garage-btn", "Store");
        storeBtn.type = "button";
        storeBtn.disabled = busy;
        storeBtn.dataset.storeId = v.id;
        storeBtn.addEventListener("click", () => {
          runAction(null, async () => {
            const res = await api(`/api/garages/${encodeURIComponent(garage.id)}/store`, {
              method: "POST",
              body: JSON.stringify({ vehicleId: v.id }),
            });
            statusIsError = false;
            statusText = `Stored ${vehicleName(res.vehicle?.modelId || v.modelId)} inside ${garage.label}.`;
            return res;
          });
        });
        actions.appendChild(storeBtn);
      }

      card.append(info, actions);
      body.appendChild(card);
    }

    const selected = vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0];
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
            statusIsError = false;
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

  function render() {
    if (root.hidden) return;
    body.replaceChildren();
    if (activeMode === "dealership") renderDealership();
    else renderGarage();
  }

  function open({ mode = "garage", locationId = null } = {}) {
    activeMode = mode === "dealership" ? "dealership" : "garage";
    activeLocationId = locationId;
    statusText = "";
    statusIsError = false;
    root.hidden = false;
    onOpened?.();
    render();
    refresh().catch((err) => {
      statusIsError = true;
      statusText = err.message || "Could not load vehicle data.";
      render();
    });
  }

  function close() {
    if (root.hidden) return;
    root.hidden = true;
    onClosed?.();
  }

  return {
    open,
    close,
    refresh,
    isOpen: () => !root.hidden,
  };
}
