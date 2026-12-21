// Map 1 (Vice Key) traffic population chart: expected share of every vehicle
// in ambient traffic, per 100 cars. Computed from the real spawn rules —
// lane-length-weighted spawn points on the actual map, zone at each point,
// then rarityWeight x zone weight among traffic-pool, non-premium vehicles
// (same math as pickWeightedVehicle in shared/vehicle-catalog.js).
import { CAR_CATALOG } from "./builders.js";
import {
  VEHICLE_IDS, VEHICLE_SPECS, isPremiumVehicle,
} from "../shared/vehicle-catalog.js";
import { buildRoadLaneGraph, samplePathAt } from "../shared/traffic-ai.js";
import { trafficPopulation, trafficSettings } from "../shared/traffic-settings.js";
import { vehicleSpawnZoneAt, vehicleZoneWeight } from "../shared/vehicle-zones.js";
import { ZONE_TYPES } from "../shared/island-zones.js";

const MAP_URL = "./data/island-maps/vice-key-1.json";
const catalogById = new Map(CAR_CATALOG.map((car) => [car.id, car]));

async function computePopulation() {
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

  const share = new Map(VEHICLE_IDS.map((id) => [id, 0]));
  for (const [zone, weight] of zoneWeight) {
    const zoneId = zone === "unpainted" ? null : zone;
    const candidates = [];
    let candidateWeight = 0;
    for (const id of VEHICLE_IDS) {
      const spec = VEHICLE_SPECS[id];
      if (isPremiumVehicle(id) || !spec.pools?.includes("traffic")) continue;
      const w = Math.max(0, Number(spec.rarityWeight) || 0) * vehicleZoneWeight(spec, zoneId);
      if (w > 0) { candidates.push([id, w]); candidateWeight += w; }
    }
    if (!candidateWeight) continue;
    for (const [id, w] of candidates) {
      share.set(id, share.get(id) + (weight / totalWeight) * (w / candidateWeight));
    }
  }

  const rows = VEHICLE_IDS.map((id) => {
    const spec = VEHICLE_SPECS[id];
    const catalog = catalogById.get(id);
    return {
      id,
      name: catalog?.label.replace(/^\d+\.\s*/, "") ?? spec.name,
      category: spec.category,
      color: catalog?.color ?? "#8fa3bf",
      per100: (share.get(id) || 0) * 100,
      premium: isPremiumVehicle(id),
      inTrafficPool: Boolean(spec.pools?.includes("traffic")),
    };
  });
  const zones = [...zoneWeight.entries()]
    .map(([id, weight]) => ({
      id,
      label: ZONE_TYPES.find((zone) => zone.id === id)?.label ?? "Unpainted",
      color: ZONE_TYPES.find((zone) => zone.id === id)?.color ?? "#5b6b82",
      pct: (weight / totalWeight) * 100,
    }))
    .sort((a, b) => b.pct - a.pct);
  return { rows, zones, population, laneCount: graph.lanes.length };
}

export function installTrafficPopulationModal({ onPick } = {}) {
  const dialog = document.createElement("dialog");
  dialog.className = "traffic-population-modal";
  dialog.innerHTML = `
    <div class="tpm-head">
      <div>
        <h2>Map 1 Traffic Population — Vice Key</h2>
        <p class="tpm-sub">Expected cars per 100 ambient traffic cars, from the real spawn
        rules on the actual map (lane length, painted zones, rarity weights).</p>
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
    </div>
    <div class="tpm-chart" role="list"></div>
    <p class="tpm-foot">Traffic respawns keep their model, so spawn share = population share.
    Premium, boat/air and parked-only vehicles never enter ambient traffic (0.00).
    Spawn-gap spacing is ignored — it does not favor any model.</p>`;
  document.body.appendChild(dialog);

  const metaEl = dialog.querySelector(".tpm-meta");
  const chartEl = dialog.querySelector(".tpm-chart");
  const searchEl = dialog.querySelector(".tpm-search");
  const sortEl = dialog.querySelector(".tpm-sort");
  const zerosEl = dialog.querySelector(".tpm-zeros");
  let data = null;
  let loading = null;

  function render() {
    if (!data) { chartEl.textContent = "Computing from map 1 roads and zones…"; return; }
    const term = searchEl.value.trim().toLowerCase();
    const rows = data.rows
      .filter((row) => (zerosEl.checked || row.per100 > 0)
        && (!term || row.name.toLowerCase().includes(term)
          || row.category.toLowerCase().includes(term)))
      .sort((a, b) => sortEl.value === "name" ? a.name.localeCompare(b.name)
        : sortEl.value === "category"
          ? a.category.localeCompare(b.category) || b.per100 - a.per100
          : b.per100 - a.per100 || a.name.localeCompare(b.name));
    const max = Math.max(...data.rows.map((row) => row.per100), 0.01);
    chartEl.replaceChildren(...rows.map((row, index) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "tpm-row" + (row.per100 === 0 ? " tpm-zero" : "");
      el.title = `${row.name} — ${row.per100.toFixed(2)} per 100 traffic cars`
        + (row.premium ? " (premium, never in traffic)"
          : !row.inTrafficPool ? " (not in traffic pool)" : "");
      el.innerHTML = `
        <span class="tpm-rank">${sortEl.value === "per100" ? index + 1 : ""}</span>
        <span class="tpm-name">${row.name}<small>${row.category}</small></span>
        <span class="tpm-bar"><span style="width:${(row.per100 / max) * 100}%;background:${row.color}"></span></span>
        <span class="tpm-value">${row.per100.toFixed(2)}</span>`;
      el.addEventListener("click", () => { dialog.close(); onPick?.(row.id); });
      return el;
    }));
    if (!rows.length) chartEl.textContent = "No cars match.";
  }

  async function open() {
    if (!dialog.open) dialog.showModal();
    render();
    if (!data) {
      loading ??= computePopulation();
      try {
        data = await loading;
        const inTraffic = data.rows.filter((row) => row.per100 > 0).length;
        metaEl.innerHTML = `
          <span><strong>${data.population}</strong> traffic cars on map 1</span>
          <span><strong>${inTraffic}</strong> of ${data.rows.length} vehicles appear</span>
          <span class="tpm-zones">${data.zones.map((zone) =>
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
  searchEl.addEventListener("input", render);
  sortEl.addEventListener("change", render);
  zerosEl.addEventListener("change", render);
  return { dialog, open };
}
