import { vehicleRetailPrice } from "../shared/economy-balance.js";
// Map 1 (Vice Key) traffic population chart + editor: expected share of every
// vehicle in ambient traffic, per 100 cars, computed from the real spawn
// rules on the actual map (lane-length spawn points, painted zones, rarity
// weights). Dragging a bar sets that car's target share; the rarity weight is
// reverse-solved and saved as a traffic override via the dev server.
// Any land vehicle can be dragged into the population; watercraft and
// aircraft are excluded from the population list entirely.
import { CAR_CATALOG } from "./builders.js";
import {
  VEHICLE_IDS, VEHICLE_SPECS, isPremiumVehicle,
} from "../shared/vehicle-catalog.js";
import { buildRoadLaneGraph, samplePathAt } from "../shared/traffic-ai.js";
import { trafficPopulation, trafficSettings } from "../shared/traffic-settings.js";
import { vehicleSpawnZoneAt, vehicleZoneWeight } from "../shared/vehicle-zones.js";
import { ZONE_TYPES } from "../shared/island-zones.js";
import {
  TRAFFIC_OVERRIDES, canEnableInTraffic,
} from "../shared/vehicle-traffic-overrides.js";
import {
  computeTrafficShares, solveTrafficWeight,
} from "../shared/traffic-population.js";

const MAP_URL = "./data/island-maps/vice-key-1.json";
const SAVE_URL = "/__save-traffic-population";
const PRICE_SAVE_URL = "/__save-vehicle-price";
// Prices span $180..$2.9M, so price bars use a log scale.
const PRICE_MIN = 100;
const PRICE_MAX = 10000000;
const priceFraction = (price) => price > 0
  ? Math.max(0, Math.min(1, Math.log(price / PRICE_MIN) / Math.log(PRICE_MAX / PRICE_MIN)))
  : 0;
const fractionPrice = (fraction) => {
  const raw = PRICE_MIN * Math.pow(PRICE_MAX / PRICE_MIN, fraction);
  const step = raw < 1000 ? 10 : raw < 10000 ? 50 : raw < 100000 ? 250
    : raw < 1000000 ? 1000 : 5000;
  return Math.round(raw / step) * step;
};
const formatPrice = (price) => price === null || price === undefined
  ? "premium" : "$" + price.toLocaleString("en-US");
const catalogById = new Map(CAR_CATALOG.map((car) => [car.id, car]));

async function loadMapBuckets() {
  const map = await (await fetch(MAP_URL)).json();
  const graph = buildRoadLaneGraph(map, []);
  const settings = trafficSettings(map.traffic, map.roads?.paths);
  const { population } = trafficPopulation(graph.lanes, map.traffic, map.roads?.paths);

  // Spawn-point distribution: lane picked by length x road weight, position
  // uniform along the middle 90% of the lane (findOpenLaneSpot).
  const zoneWeight = new Map();
  let totalWeight = 0;
  for (const lane of graph.lanes) {
    const weight = (settings.roads[lane.roadId ?? lane.corridor] ?? 1) * lane.length;
    if (weight <= 0) continue;
    const samples = Math.max(4, Math.round(lane.length));
    for (let i = 0; i < samples; i++) {
      const point = samplePathAt(lane, lane.length * (0.05 + 0.9 * (i + 0.5) / samples));
      const zone = vehicleSpawnZoneAt(map.zones, point.x, point.z) ?? "unpainted";
      zoneWeight.set(zone, (zoneWeight.get(zone) || 0) + weight / samples);
      totalWeight += weight / samples;
    }
  }
  const buckets = [...zoneWeight.entries()].map(([zone, weight]) => ({
    zoneId: zone === "unpainted" ? null : zone,
    zone,
    weight: weight / totalWeight,
  }));
  const zones = buckets
    .map(({ zone, weight }) => ({
      label: ZONE_TYPES.find((z) => z.id === zone)?.label ?? "Unpainted",
      color: ZONE_TYPES.find((z) => z.id === zone)?.color ?? "#5b6b82",
      pct: weight * 100,
    }))
    .sort((a, b) => b.pct - a.pct);
  return { buckets, zones, population };
}

export function installTrafficPopulationModal({ onPick, getSelectedCarId } = {}) {
  const dialog = document.createElement("dialog");
  dialog.className = "traffic-population-modal";
  dialog.innerHTML = `
    <div class="tpm-head">
      <div>
        <h2>Map 1 Traffic Population — Vice Key</h2>
        <p class="tpm-sub">Expected cars per 100 ambient traffic cars, from the real spawn
        rules on the actual map. <strong>Drag a bar</strong> to change a car's population —
        others rescale live, and the change saves to the game. Fast cars at 0.00 can be
        dragged in; boats, planes and famous cars stay out.</p>
      </div>
      <button type="button" class="tpm-close" aria-label="Close">✕</button>
    </div>
    <div class="tpm-meta"></div>
    <div class="tpm-controls">
      <input type="search" class="tpm-search" placeholder="Search cars..." aria-label="Search cars" />
      <label>Sort
        <select class="tpm-sort">
          <option value="per100">Most common</option>
          <option value="name">Name</option>
          <option value="category">Category</option>
        </select>
      </label>
      <label class="tpm-check"><input type="checkbox" class="tpm-zeros" checked /> Show 0.00 cars</label>
      <span class="tpm-modes" role="tablist" aria-label="Editor mode">
        <button type="button" class="tpm-mode tpm-mode-active" data-mode="population">Population</button>
        <button type="button" class="tpm-mode" data-mode="prices">Prices</button>
      </span>
      <button type="button" class="tpm-reset">Reset all</button>
      <span class="tpm-status" role="status"></span>
    </div>
    <div class="tpm-chart" role="list"></div>
    <p class="tpm-foot">Edits apply to ambient traffic on every map (zones still filter where
    each car can spawn); parked cars are untouched. Traffic respawns keep their model, so
    spawn share = population share. Spawn-gap spacing is ignored — it favors no model.</p>`;
  document.body.appendChild(dialog);

  const metaEl = dialog.querySelector(".tpm-meta");
  const chartEl = dialog.querySelector(".tpm-chart");
  const searchEl = dialog.querySelector(".tpm-search");
  const sortEl = dialog.querySelector(".tpm-sort");
  const zerosEl = dialog.querySelector(".tpm-zeros");
  const statusEl = dialog.querySelector(".tpm-status");
  let mapData = null;
  let loading = null;
  // Working copy of overrides; saved on drag end / reset.
  let overrides = structuredClone(TRAFFIC_OVERRIDES);
  let mode = "population";
  const prices = Object.fromEntries(
    VEHICLE_IDS.map((id) => [id, VEHICLE_SPECS[id].price ?? null]));
  let scaleMax = 10;
  const rowEls = new Map();

  const isEnableable = (id) => canEnableInTraffic(VEHICLE_SPECS[id]);
  const isEditable = (id) => {
    const spec = VEHICLE_SPECS[id];
    return isEnableable(id) || Boolean(overrides[id])
      || (spec.pools?.includes("traffic") && !isPremiumVehicle(id));
  };
  // Spawn weight of a vehicle in a zone. trialWeight overrides its rarity
  // weight (used by the drag solver); null means current effective weight.
  function spawnWeight(id, trialWeight, zoneId) {
    const spec = VEHICLE_SPECS[id];
    const override = overrides[id];
    const eligible = override?.traffic || isEnableable(id) && trialWeight !== null
      || (spec.pools?.includes("traffic") && !isPremiumVehicle(id));
    if (!eligible) return 0;
    const rarity = trialWeight !== null && trialWeight !== undefined
      ? trialWeight
      : override ? Number(override.weight) || 0 : Number(spec.rarityWeight) || 0;
    if (!(rarity > 0)) return 0;
    // vehicleZoneWeight consults saved overrides for pool eligibility; an
    // enableable car being dragged in is not saved yet, so mirror its
    // category zone rule directly in that case.
    const zoneMultiplier = override?.traffic || spec.pools?.includes("traffic")
      ? vehicleZoneWeight(spec, zoneId)
      : vehicleZoneWeight({ ...spec, pools: ["traffic"] }, zoneId);
    return rarity * zoneMultiplier;
  }
  const currentShares = () => computeTrafficShares(
    VEHICLE_IDS, mapData.buckets, (id, zoneId) => spawnWeight(id, null, zoneId));

  function updateBars() {
    if (mode === "prices") {
      for (const [id, els] of rowEls) {
        const pct = priceFraction(prices[id]) * 100;
        els.bar.style.width = `${pct}%`;
        if (els.handle) els.handle.style.left = `${pct}%`;
        const retail=vehicleRetailPrice(prices[id]);
        els.value.textContent = formatPrice(prices[id]);
        els.category.textContent=retail===null?VEHICLE_SPECS[id].category:
          VEHICLE_SPECS[id].category+" · Model-based retail "+formatPrice(retail);
        els.row.title=retail===null?"No cash retail offer": "Appraisal "+formatPrice(prices[id])+" → retail "+formatPrice(retail)+" (where sold)";
        els.row.classList.toggle("tpm-zero", !prices[id]);
      }
      return null;
    }
    const shares = currentShares();
    for (const [id, els] of rowEls) {
      const per100 = (shares.get(id) || 0) * 100;
      const pct = Math.min(100, (per100 / scaleMax) * 100);
      els.bar.style.width = `${pct}%`;
      if (els.handle) els.handle.style.left = `${pct}%`;
      els.value.textContent = per100.toFixed(2);
      els.row.classList.toggle("tpm-zero", per100 === 0);
    }
    return shares;
  }

  function render() {
    rowEls.clear();
    if (!mapData) { chartEl.textContent = "Computing from map 1 roads and zones…"; return; }
    const shares = currentShares();
    const term = searchEl.value.trim().toLowerCase();
    const rows = VEHICLE_IDS
      .map((id) => ({
        id,
        name: catalogById.get(id)?.label.replace(/^\d+\.\s*/, "") ?? VEHICLE_SPECS[id].name,
        category: VEHICLE_SPECS[id].category,
        color: catalogById.get(id)?.color ?? "#8fa3bf",
        per100: (shares.get(id) || 0) * 100,
      }))
      .filter((row) => (mode === "prices"
          || (isEnableable(row.id) && (zerosEl.checked || row.per100 > 0)))
        && (!term || row.name.toLowerCase().includes(term)
          || row.category.toLowerCase().includes(term)))
      .sort((a, b) => sortEl.value === "name" ? a.name.localeCompare(b.name)
        : sortEl.value === "category"
          ? a.category.localeCompare(b.category)
            || (mode === "prices" ? (prices[b.id] ?? -1) - (prices[a.id] ?? -1) : b.per100 - a.per100)
          : mode === "prices" ? (prices[b.id] ?? -1) - (prices[a.id] ?? -1)
          : b.per100 - a.per100 || a.name.localeCompare(b.name));
    chartEl.replaceChildren(...rows.map((row, index) => {
      const editable = mode === "prices" ? prices[row.id] !== null : isEditable(row.id);
      const el = document.createElement("div");
      el.className = "tpm-row" + (editable ? "" : " tpm-locked");
      el.title = mode === "prices"
        ? editable ? `${row.name} — drag the bar to set its price (log scale)`
          : `${row.name} — premium, no price`
        : editable
          ? `${row.name} — drag the bar to set its population`
          : `${row.name} — locked out of ambient traffic`;
      el.innerHTML = `
        <span class="tpm-rank">${sortEl.value === "per100" ? index + 1 : ""}</span>
        <button type="button" class="tpm-name" title="Focus ${row.name}">${row.name}<small>${row.category}</small></button>
        <span class="tpm-bar${editable ? " tpm-draggable" : ""}"><span style="background:${row.color}"></span>${editable ? '<i class="tpm-handle"></i>' : ""}</span>
        <span class="tpm-value"></span>`;
      el.querySelector(".tpm-name").addEventListener("click", () => {
        dialog.close();
        onPick?.(row.id);
      });
      if (editable) attachDrag(el.querySelector(".tpm-bar"), row.id);
      rowEls.set(row.id, {
        row: el,
        bar: el.querySelector(".tpm-bar > span"),
        handle: el.querySelector(".tpm-handle"),
        value: el.querySelector(".tpm-value"),
        category: el.querySelector(".tpm-name small"),
      });
      return el;
    }));
    if (!rows.length) chartEl.textContent = "No cars match.";
    updateBars();
  }

  function attachDrag(track, id) {
    track.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      track.setPointerCapture(event.pointerId);
      const apply = (clientX) => {
        const rect = track.getBoundingClientRect();
        const fraction = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        if (mode === "prices") {
          prices[id] = fractionPrice(fraction);
          updateBars();
          return;
        }
        const targetPer100 = fraction * scaleMax;
        const weight = solveTrafficWeight(
          VEHICLE_IDS, id, targetPer100 / 100, mapData.buckets,
          (otherId, trialWeight, zoneId) => spawnWeight(otherId, trialWeight, zoneId));
        if (weight <= 0) {
          if (isEnableable(id)) delete overrides[id];
          else overrides[id] = { weight: 0 };
        } else {
          overrides[id] = isEnableable(id) ? { weight, traffic: true } : { weight };
        }
        updateBars();
      };
      apply(event.clientX);
      const move = (e) => apply(e.clientX);
      const up = () => {
        track.removeEventListener("pointermove", move);
        track.removeEventListener("pointerup", up);
        track.removeEventListener("pointercancel", up);
        if (mode === "prices") savePrice(id);
        else save();
      };
      track.addEventListener("pointermove", move);
      track.addEventListener("pointerup", up);
      track.addEventListener("pointercancel", up);
    });
  }

  async function save() {
    statusEl.textContent = "Saving…";
    try {
      const res = await fetch(SAVE_URL, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ overrides }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
      statusEl.textContent = "Saved ✓ applies to new traffic spawns";
    } catch (error) {
      statusEl.textContent = `Not saved (${error.message}) — needs the local dev server`;
    }
  }

  async function savePrice(id) {
    statusEl.textContent = "Saving…";
    try {
      const res = await fetch(PRICE_SAVE_URL, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, price: prices[id] }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
      statusEl.textContent = `Saved ✓ ${catalogById.get(id)?.label.replace(/^\d+\.\s*/, "") ?? id} appraisal ${formatPrice(prices[id])}`;
    } catch (error) {
      statusEl.textContent = `Not saved (${error.message}) — needs the local dev server`;
    }
  }

  function setMode(next) {
    mode = next;
    dialog.dataset.mode = mode;
    dialog.querySelectorAll(".tpm-mode").forEach((btn) =>
      btn.classList.toggle("tpm-mode-active", btn.dataset.mode === mode));
    dialog.querySelector("h2").textContent = mode === "prices"
      ? "Vehicle Appraisals & Retail" : "Map 1 Traffic Population — Vice Key";
    dialog.querySelector(".tpm-sub").innerHTML = mode === "prices"
      ? "Edit model appraisals. <strong>Drag a bar</strong> ($100 to $10M) to set the appraisal; "
        + "the retail estimate below the name is 10% of that value, rounded. Only dealer-listed vehicles can be bought."
      : "Expected cars per 100 ambient traffic cars, from the real spawn rules on the "
        + "actual map. <strong>Drag a bar</strong> to change a car's population — others "
        + "rescale live, and the change saves to the game. Any car at 0.00 can be "
        + "dragged in; boats and planes are not listed.";
    sortEl.options[0].textContent = mode === "prices" ? "Most expensive" : "Most common";
    dialog.querySelector(".tpm-reset").style.display = mode === "prices" ? "none" : "";
    zerosEl.closest("label").style.display = mode === "prices" ? "none" : "";
    dialog.querySelector(".tpm-foot").textContent = mode === "prices"
      ? "Appraisals save to shared/vehicle-catalog.js on drag release. The same shared retail rule prices live dealer offers "
        + "when their catalog reloads. Moonlight is premium-only; other unavailable models are estimates, not offers."
      : "Edits apply to ambient traffic on every map (zones still filter where "
        + "each car can spawn); parked cars are untouched. Traffic respawns keep their "
        + "model, so spawn share = population share. Spawn-gap spacing is ignored — it favors no model.";
    statusEl.textContent = "";
    render();
  }
  dialog.querySelectorAll(".tpm-mode").forEach((btn) =>
    btn.addEventListener("click", () => setMode(btn.dataset.mode)));

  function scrollToSelected() {
    const id = getSelectedCarId?.();
    const els = id && rowEls.get(id);
    if (!els) return;
    els.row.scrollIntoView({ block: "center" });
    els.row.classList.add("tpm-selected");
    setTimeout(() => els.row.classList.remove("tpm-selected"), 1600);
  }

  async function open() {
    if (!dialog.open) dialog.showModal();
    render();
    scrollToSelected();
    if (!mapData) {
      loading ??= loadMapBuckets();
      try {
        mapData = await loading;
        const shares = currentShares();
        scaleMax = Math.max(10, Math.max(...shares.values()) * 100 * 1.4);
        const inTraffic = [...shares.values()].filter((v) => v > 0).length;
        metaEl.innerHTML = `
          <span><strong>${mapData.population}</strong> traffic cars on map 1</span>
          <span><strong>${inTraffic}</strong> of ${VEHICLE_IDS.length} vehicles appear</span>
          <span class="tpm-zones">${mapData.zones.map((zone) =>
            `<span class="tpm-zone"><i style="background:${zone.color}"></i>${zone.label} ${zone.pct.toFixed(1)}%</span>`).join("")}</span>`;
      } catch (error) {
        chartEl.textContent = `Could not compute population: ${error.message}`;
        loading = null;
        return;
      }
      render();
      scrollToSelected();
    }
  }

  dialog.querySelector(".tpm-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right
        || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  dialog.querySelector(".tpm-reset").addEventListener("click", async () => {
    overrides = {};
    render();
    await save();
  });
  searchEl.addEventListener("input", render);
  sortEl.addEventListener("change", render);
  zerosEl.addEventListener("change", render);
  return { dialog, open };
}
