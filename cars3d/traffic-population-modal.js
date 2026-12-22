// Map 1 (Vice Key) traffic population chart + editor: expected share of every
// vehicle in ambient traffic, per 100 cars, computed from the real spawn
// rules on the actual map (lane-length spawn points, painted zones, rarity
// weights). Dragging a bar sets that car's target share; the rarity weight is
// reverse-solved and saved as a traffic override via the dev server.
// Boats, planes and famous/movie cars are locked at 0 — only the allowlisted
// fast cars (TRAFFIC_ENABLEABLE) can be dragged into the population.
import { CAR_CATALOG } from "./builders.js";
import {
  VEHICLE_IDS, VEHICLE_SPECS, isPremiumVehicle,
} from "../shared/vehicle-catalog.js";
import { buildRoadLaneGraph, samplePathAt } from "../shared/traffic-ai.js";
import { trafficPopulation, trafficSettings } from "../shared/traffic-settings.js";
import { vehicleSpawnZoneAt, vehicleZoneWeight } from "../shared/vehicle-zones.js";
import { ZONE_TYPES } from "../shared/island-zones.js";
import {
  TRAFFIC_ENABLEABLE, TRAFFIC_OVERRIDES,
} from "../shared/vehicle-traffic-overrides.js";
import {
  computeTrafficShares, solveTrafficWeight,
} from "../shared/traffic-population.js";

const MAP_URL = "./data/island-maps/vice-key-1.json";
const SAVE_URL = "/__save-traffic-population";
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

export function installTrafficPopulationModal({ onPick } = {}) {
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
  let scaleMax = 10;
  const rowEls = new Map();

  const isEnableable = (id) => TRAFFIC_ENABLEABLE.includes(id);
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
      .filter((row) => (zerosEl.checked || row.per100 > 0 || isEnableable(row.id))
        && (!term || row.name.toLowerCase().includes(term)
          || row.category.toLowerCase().includes(term)))
      .sort((a, b) => sortEl.value === "name" ? a.name.localeCompare(b.name)
        : sortEl.value === "category"
          ? a.category.localeCompare(b.category) || b.per100 - a.per100
          : b.per100 - a.per100 || a.name.localeCompare(b.name));
    chartEl.replaceChildren(...rows.map((row, index) => {
      const editable = isEditable(row.id);
      const el = document.createElement("div");
      el.className = "tpm-row" + (editable ? "" : " tpm-locked");
      el.title = editable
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
        save();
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

  async function open() {
    if (!dialog.open) dialog.showModal();
    render();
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
    }
  }

  dialog.querySelector(".tpm-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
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
