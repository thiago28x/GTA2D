import { isPremiumVehicle, VEHICLE_IDS, VEHICLE_SPECS } from "../shared/vehicle-catalog.js";
import {
  GENERIC_PARKING_SPAWN_CHANCE,
  MAX_PARKING_SPOTS_PER_OBJECT,
  PARKING_CATEGORIES,
  PARKING_SPOT_PRESETS,
  getAllowedVehicleIdsForSpot,
  getDefaultParkingSpotsForAssetType,
  getEffectiveParkingSpots as effectiveSpotsForRecord,
  parkingSpotStyle,
} from "../shared/parking-spots.js";

const markup = `<div class="section-title">Parking Spots</div>
<div class="inspector-options" style="padding:8px;border-radius:6px;margin-bottom:8px;">
  <div class="parking-row" style="align-items:center;justify-content:space-between;margin-top:0">
    <span id="parkingSourceBadge" style="font-size:10px;color:#9eb3c9">No spots</span>
    <label style="display:flex;gap:4px;align-items:center;font-size:10px;color:#a9bacd;cursor:pointer">
      <input type="checkbox" id="chkShowAllParking" /> Show all on map
    </label>
  </div>
  <div class="parking-row">
    <select id="selParkingPreset" style="flex:1;min-width:110px"></select>
    <button id="btnAddParkingSpot" type="button">+ Add Spot</button>
  </div>
  <div class="parking-row">
    <button id="btnResetParkingDefaults" type="button" hidden style="flex:1">Reset to recipe defaults</button>
    <button id="btnClearParkingSpots" type="button" class="danger" hidden>Clear all</button>
  </div>
  <div id="parkingSpotList" class="parking-spot-list"></div>
  <div id="parkingSpotEditor" hidden style="border-top:1px solid #314155;padding-top:7px;margin-top:6px">
    <div class="parking-row" style="margin-top:0">
      <button id="btnPlaceParkingSpot" type="button" style="flex:1" title="Click on the map ground/apron to position this spot">Place on map</button>
      <button id="btnDupParkingSpot" type="button">Duplicate</button>
      <button id="btnDelParkingSpot" type="button" class="danger">Delete</button>
    </div>
    <div class="fields" style="margin:6px 0">
      <label style="grid-column:1 / -1">Label <input type="text" id="inSpotLabel" maxlength="60" placeholder="Parking Bay" /></label>
      <label>Local X (m) <input type="number" id="inSpotX" min="-80" max="80" step="0.1" /></label>
      <label>Local Z (m) <input type="number" id="inSpotZ" min="-80" max="80" step="0.1" /></label>
      <label>Heading (°) <input type="number" id="inSpotHeading" min="-360" max="360" step="5" /></label>
      <label>Spawn % <input type="number" id="inSpotChance" min="0" max="100" step="5" /></label>
      <label style="grid-column:1 / -1">Respawn delay (s, 0 = never) <input type="number" id="inSpotRespawn" min="0" max="600" step="5" /></label>
    </div>
    <div class="parking-group-label">Service &amp; Utility Categories</div>
    <div id="parkingCatsService" class="parking-chip-grid"></div>
    <div class="parking-group-label">General Vehicle Categories</div>
    <div id="parkingCatsGeneral" class="parking-chip-grid"></div>
    <div class="parking-group-label">Specific Vehicles (unioned with categories)</div>
    <div id="parkingModelTags" class="parking-model-tags"></div>
    <div class="parking-row">
      <input type="text" id="inSpotModelSearch" placeholder="Filter vehicle…" style="flex:1;min-width:90px" list="parkingModelDatalist" />
      <datalist id="parkingModelDatalist"></datalist>
      <button id="btnAddSpotModel" type="button">+ Add</button>
    </div>
    <div id="parkingSpotSummary" style="font-size:11px;color:#b9d0e3;margin-top:6px"></div>
    <div id="parkingPreviewState" style="font-size:11px;color:#b9d0e3;margin-top:4px"></div>
  </div>
  <div id="parkingSaveState" role="status" style="font-size:11px;margin-top:6px;border-top:1px solid #314155;padding-top:6px"></div>
</div>`;

/** The map editor and building studio provide their own viewport and save behavior. */
export function createParkingSpotManager({
  root, canvas, selectedParkingTarget, getTransform, onChange,
  refreshParkingOverlay, refreshParkingPreviewState, setStatus,
  showAllControl = true, placeLabel = "Place on map",
  placePrompt = "Click map… (Esc)",
  placeInstructions = "Click on the building apron or ground to position this parking spot. Press Esc to cancel.",
}) {
  root.innerHTML = markup;
  const $ = (id) => root.querySelector("#" + id);
  $("chkShowAllParking").closest("label").hidden = !showAllControl;
  $("btnPlaceParkingSpot").title = placeInstructions;
  $("btnPlaceParkingSpot").textContent = placeLabel;
  let activeParkingSpotIndex = 0;
  let parkingPlacingSpot = false;
  let showAllParkingSpots = false;

  function atSpotLimit(rec) {
    if (effectiveSpotsForRecord(rec).length < MAX_PARKING_SPOTS_PER_OBJECT) return false;
    setStatus("A building can have up to " + MAX_PARKING_SPOTS_PER_OBJECT + " parking spots.");
    return true;
  }

  function ensureEditableParkingSpots(rec) {
    if (!Array.isArray(rec.parkingSpots)) {
      const defaults = getDefaultParkingSpotsForAssetType(rec.assetType);
      rec.parkingSpots = defaults ? structuredClone(defaults) : [];
    }
    return rec.parkingSpots;
  }

  function setParkingPlaceMode(enabled) {
    parkingPlacingSpot = Boolean(enabled);
    canvas.classList.toggle("parking-placing", parkingPlacingSpot);
    const btn = $("btnPlaceParkingSpot");
    if (btn) {
      btn.classList.toggle("active", parkingPlacingSpot);
      btn.textContent = parkingPlacingSpot ? placePrompt : placeLabel;
    }
    if (parkingPlacingSpot) {
      setStatus(placeInstructions);
    }
  }

  function placeAt(p) {
    const rec = selectedParkingTarget();
    if (!rec) { setParkingPlaceMode(false); return; }
    if (!p) return;
    const spots = ensureEditableParkingSpots(rec);
    const spot = spots[activeParkingSpotIndex];
    if (!spot) { setParkingPlaceMode(false); return; }
    const t = getTransform(rec);
    const dx = p.x - t.pos[0];
    const dz = p.z - t.pos[2];
    const cos = Math.cos(t.rotY), sin = Math.sin(t.rotY);
    const scale = t.scale > 0 ? t.scale : 1;
    // Inverse of localOffsetToWorldSpot:
    // dx = (lx*cos + lz*sin)*scale, dz = (-lx*sin + lz*cos)*scale
    const lx = (dx * cos - dz * sin) / scale;
    const lz = (dx * sin + dz * cos) / scale;
    spot.offset = [
      Math.round(Math.max(-80, Math.min(80, lx)) * 100) / 100,
      Math.round(Math.max(-80, Math.min(80, lz)) * 100) / 100,
    ];
    setParkingPlaceMode(false);
    refreshParkingSpotsUI(rec);
    onChange(rec);
    setStatus(`Moved parking spot to local (${spot.offset[0].toFixed(2)}, ${spot.offset[1].toFixed(2)}).`);
  }

  function buildParkingControlsOnce() {
    const presetSel = $("selParkingPreset");
    if (!presetSel.options.length) {
      presetSel.append(new Option("Generic Spot (35%)", "generic"));
      for (const p of PARKING_SPOT_PRESETS) {
        presetSel.append(new Option(p.label, p.id));
      }
    }
    const svc = $("parkingCatsService");
    const gen = $("parkingCatsGeneral");
    if (!svc.children.length) {
      for (const cat of PARKING_CATEGORIES) {
        const lbl = document.createElement("label");
        lbl.title = cat.label;
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "chk-parking-cat";
        cb.value = cat.id;
        cb.addEventListener("change", updateActiveParkingSpotFromUI);
        lbl.append(cb, ` ${cat.label}`);
        (cat.group === "service" ? svc : gen).append(lbl);
      }
    }
    const dl = $("parkingModelDatalist");
    if (!dl.children.length) {
      for (const id of VEHICLE_IDS) {
        if (isPremiumVehicle(id)) continue;
        const spec = VEHICLE_SPECS[id];
        const opt = document.createElement("option");
        opt.value = id;
        opt.label = spec.name;
        dl.append(opt);
      }
    }
  }

  function spotBadgeText(spot) {
    const cats = spot.allowedCategories || [];
    const models = spot.allowedModels || [];
    if (cats.length && models.length) return `${cats[0]}+${models.length}`;
    if (cats.length) return cats.length === 1 ? cats[0] : `${cats.length} cats`;
    if (models.length) return models.length === 1 ? (VEHICLE_SPECS[models[0]]?.name || models[0]) : `${models.length} models`;
    return "empty";
  }

  function refreshParkingSpotsUI(rec = selectedParkingTarget()) {
    buildParkingControlsOnce();
    const panel = root;
    if (!rec) {
      panel.hidden = true;
      setParkingPlaceMode(false);
      refreshParkingOverlay();
      return;
    }
    panel.hidden = false;
    const hasDefaults = Boolean(getDefaultParkingSpotsForAssetType(rec.assetType));
    const isCustom = Array.isArray(rec.parkingSpots);
    const spots = effectiveSpotsForRecord(rec);
    $("parkingSourceBadge").textContent = isCustom
      ? `${spots.length} custom spot${spots.length === 1 ? "" : "s"}`
      : spots.length
        ? `${spots.length} recipe default${spots.length === 1 ? "" : "s"}`
        : "No spots";
    $("btnResetParkingDefaults").hidden = !hasDefaults || !isCustom;
    $("btnClearParkingSpots").hidden = !spots.length;

    if (activeParkingSpotIndex >= spots.length) activeParkingSpotIndex = Math.max(0, spots.length - 1);

    const list = $("parkingSpotList");
    list.innerHTML = "";
    spots.forEach((spot, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "parking-spot-item" + (i === activeParkingSpotIndex ? " active" : "");
      const swatch = document.createElement("span");
      swatch.className = "parking-spot-swatch";
      swatch.style.background = parkingSpotStyle(spot).color;
      const title = document.createElement("span");
      title.textContent = spot.label || `Spot ${i + 1}`;
      title.style.overflow = "hidden";
      title.style.textOverflow = "ellipsis";
      title.style.whiteSpace = "nowrap";
      const meta = document.createElement("small");
      meta.textContent = `${spotBadgeText(spot)} · ${Math.round((spot.spawnChance ?? GENERIC_PARKING_SPAWN_CHANCE) * 100)}%`;
      btn.append(swatch, title, meta);
      btn.addEventListener("click", () => {
        activeParkingSpotIndex = i;
        setParkingPlaceMode(false);
        refreshParkingSpotsUI(rec);
      });
      list.append(btn);
    });

    const editor = $("parkingSpotEditor");
    const spot = spots[activeParkingSpotIndex];
    if (!spot) {
      editor.hidden = true;
      setParkingPlaceMode(false);
      refreshParkingOverlay();
      return;
    }
    editor.hidden = false;
    $("inSpotLabel").value = spot.label || "";
    $("inSpotX").value = spot.offset[0];
    $("inSpotZ").value = spot.offset[1];
    $("inSpotHeading").value = Math.round(((spot.headingOffset || 0) * 180) / Math.PI);
    $("inSpotChance").value = Math.round((spot.spawnChance ?? GENERIC_PARKING_SPAWN_CHANCE) * 100);
    $("inSpotRespawn").value = spot.respawnDelay || 0;

    const cats = new Set(spot.allowedCategories || []);
    root.querySelectorAll(".chk-parking-cat").forEach((cb) => {
      cb.checked = cats.has(cb.value);
    });

    const tags = $("parkingModelTags");
    tags.innerHTML = "";
    for (const modelId of spot.allowedModels || []) {
      const tag = document.createElement("span");
      tag.className = "parking-model-tag";
      tag.textContent = VEHICLE_SPECS[modelId]?.name || modelId;
      const rm = document.createElement("button");
      rm.type = "button";
      rm.textContent = "×";
      rm.title = `Remove ${modelId}`;
      rm.addEventListener("click", () => {
        const listMut = ensureEditableParkingSpots(rec);
        const cur = listMut[activeParkingSpotIndex];
        if (!cur) return;
        cur.allowedModels = (cur.allowedModels || []).filter((m) => m !== modelId);
        refreshParkingSpotsUI(rec);
        onChange(rec);
      });
      tag.append(rm);
      tags.append(tag);
    }

    const allowedIds = getAllowedVehicleIdsForSpot(spot);
    $("parkingSpotSummary").textContent = allowedIds.length
      ? `Matches ${allowedIds.length} vehicle${allowedIds.length === 1 ? "" : "s"}`
      : "No vehicles allowed — select a category or add a model.";

    refreshParkingPreviewState();
    refreshParkingOverlay();
  }

  function updateActiveParkingSpotFromUI() {
    const rec = selectedParkingTarget();
    if (!rec) return;
    const spots = ensureEditableParkingSpots(rec);
    const spot = spots[activeParkingSpotIndex];
    if (!spot) return;
    const label = $("inSpotLabel").value.trim().slice(0, 60);
    if (label) spot.label = label;
    else delete spot.label;
    const x = Number($("inSpotX").value);
    const z = Number($("inSpotZ").value);
    const headingDeg = Number($("inSpotHeading").value);
    const chancePct = Number($("inSpotChance").value);
    const respawn = Number($("inSpotRespawn").value);
    spot.offset = [
      Number.isFinite(x) ? Math.max(-80, Math.min(80, Math.round(x * 1000) / 1000)) : 0,
      Number.isFinite(z) ? Math.max(-80, Math.min(80, Math.round(z * 1000) / 1000)) : 6,
    ];
    spot.headingOffset = Number.isFinite(headingDeg)
      ? Math.round(((headingDeg * Math.PI) / 180) * 1000) / 1000
      : 0;
    spot.spawnChance = Number.isFinite(chancePct)
      ? Math.max(0, Math.min(1, Math.round(chancePct) / 100))
      : GENERIC_PARKING_SPAWN_CHANCE;
    spot.respawnDelay = Number.isFinite(respawn)
      ? Math.max(0, Math.min(600, Math.round(respawn)))
      : 0;
    spot.allowedCategories = Array.from(root.querySelectorAll(".chk-parking-cat"))
      .filter((cb) => cb.checked)
      .map((cb) => cb.value);
    refreshParkingSpotsUI(rec);
    onChange(rec);
  }

  for (const id of ["inSpotLabel", "inSpotX", "inSpotZ", "inSpotHeading", "inSpotChance", "inSpotRespawn"]) {
    $(id).addEventListener("change", updateActiveParkingSpotFromUI);
  }
  $("chkShowAllParking").addEventListener("change", (e) => {
    showAllParkingSpots = e.currentTarget.checked;
    refreshParkingOverlay();
  });
  $("btnPlaceParkingSpot").addEventListener("click", () => {
    setParkingPlaceMode(!parkingPlacingSpot);
  });
  $("btnAddParkingSpot").addEventListener("click", () => {
    const rec = selectedParkingTarget();
    if (!rec) return;
    if (atSpotLimit(rec)) return;
    const spots = ensureEditableParkingSpots(rec);
    const presetId = $("selParkingPreset").value;
    const preset = PARKING_SPOT_PRESETS.find((p) => p.id === presetId);
    const nextNum = spots.length + 1;
    const existing = new Set(spots.map((s) => s.id));
    let sid = `spot-${nextNum}`;
    while (existing.has(sid)) sid = `spot-${Math.floor(Math.random() * 9999)}`;
    // Reuse the building's first bay when adding a spot after clearing the list.
    const previous = spots.at(-1);
    const firstBay = previous ? null : getDefaultParkingSpotsForAssetType(rec.assetType)?.[0];
    const newSpot = {
      id: sid,
      offset: previous ? [previous.offset[0] + 2.6, previous.offset[1]] : [...(firstBay?.offset ?? [0, 6])],
      headingOffset: firstBay?.headingOffset ?? 0,
      label: preset ? preset.label.replace(/\s*\(\d+%\)$/, "") : `Parking Spot ${nextNum}`,
      allowedCategories: preset ? [...preset.allowedCategories] : ["commercial"],
      allowedModels: preset ? [...preset.allowedModels] : [],
      spawnChance: preset ? preset.spawnChance : GENERIC_PARKING_SPAWN_CHANCE,
      respawnDelay: preset ? preset.respawnDelay : 0,
    };
    spots.push(newSpot);
    activeParkingSpotIndex = spots.length - 1;
    refreshParkingSpotsUI(rec);
    onChange(rec);
  });
  $("btnDupParkingSpot").addEventListener("click", () => {
    const rec = selectedParkingTarget();
    if (!rec) return;
    if (atSpotLimit(rec)) return;
    const spots = ensureEditableParkingSpots(rec);
    const cur = spots[activeParkingSpotIndex];
    if (!cur) return;
    const copy = structuredClone(cur);
    copy.id = `${cur.id}-copy-${Date.now() % 10000}`.slice(0, 64);
    copy.offset = [Math.round((cur.offset[0] + 2.6) * 100) / 100, cur.offset[1]];
    spots.push(copy);
    activeParkingSpotIndex = spots.length - 1;
    refreshParkingSpotsUI(rec);
    onChange(rec);
  });
  $("btnDelParkingSpot").addEventListener("click", () => {
    const rec = selectedParkingTarget();
    if (!rec) return;
    const spots = ensureEditableParkingSpots(rec);
    if (!spots[activeParkingSpotIndex]) return;
    spots.splice(activeParkingSpotIndex, 1);
    activeParkingSpotIndex = Math.max(0, activeParkingSpotIndex - 1);
    setParkingPlaceMode(false);
    refreshParkingSpotsUI(rec);
    onChange(rec);
  });
  $("btnClearParkingSpots").addEventListener("click", () => {
    const rec = selectedParkingTarget();
    if (!rec) return;
    rec.parkingSpots = [];
    activeParkingSpotIndex = 0;
    setParkingPlaceMode(false);
    refreshParkingSpotsUI(rec);
    onChange(rec);
  });
  $("btnResetParkingDefaults").addEventListener("click", () => {
    const rec = selectedParkingTarget();
    if (!rec) return;
    rec.parkingSpots = null;
    activeParkingSpotIndex = 0;
    setParkingPlaceMode(false);
    refreshParkingSpotsUI(rec);
    onChange(rec);
  });
  $("btnAddSpotModel").addEventListener("click", () => {
    const rec = selectedParkingTarget();
    if (!rec) return;
    const raw = $("inSpotModelSearch").value.trim();
    if (!raw) return;
    const match = Object.hasOwn(VEHICLE_SPECS, raw)
      ? raw
      : VEHICLE_IDS.find((id) => VEHICLE_SPECS[id].name.toLowerCase() === raw.toLowerCase()) ||
        VEHICLE_IDS.find((id) => VEHICLE_SPECS[id].name.toLowerCase().includes(raw.toLowerCase()) || id.toLowerCase().includes(raw.toLowerCase()));
    if (match && isPremiumVehicle(match)) {
      setStatus(`${VEHICLE_SPECS[match].name} is premium only and cannot be a parked spawn.`);
      return;
    }
    if (!match) {
      setStatus(`No vehicle found matching "${raw}".`);
      return;
    }
    const spots = ensureEditableParkingSpots(rec);
    const spot = spots[activeParkingSpotIndex];
    if (!spot) return;
    spot.allowedModels = [...new Set([...(spot.allowedModels || []), match])];
    $("inSpotModelSearch").value = "";
    refreshParkingSpotsUI(rec);
    onChange(rec);
  });
  $("inSpotModelSearch").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      $("btnAddSpotModel").click();
    }
  });
  return {
    refresh: refreshParkingSpotsUI,
    setPlaceMode: setParkingPlaceMode,
    placeAt,
    get activeIndex() { return activeParkingSpotIndex; },
    get isPlacing() { return parkingPlacingSpot; },
    get showAll() { return showAllParkingSpots; },
  };
}
