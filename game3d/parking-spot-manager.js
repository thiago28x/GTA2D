import { isPremiumVehicle, VEHICLE_IDS, VEHICLE_SPECS } from "../shared/vehicle-catalog.js";
import {
  GENERIC_PARKING_SPAWN_CHANCE,
  MAX_PARKING_SPOTS_PER_OBJECT,
  PARKING_CATEGORIES,
  PARKING_SPOT_PRESETS,
  PIER_PARKING_CATEGORY_IDS,
  PIER_PARKING_PRESETS,
  isPierParkingModel,
  isPierParkingTarget,

  pierParkingSpot,
  getAllowedVehicleIdsForSpot,
  getDefaultParkingSpotsForAssetType,
  getEffectiveParkingSpots as effectiveSpotsForRecord,
  parkingSpotStyle,
} from "../shared/parking-spots.js";
import { facingPierBerth, findOpenPierBerth, isPierParkingClear, pierParkingPose, pierParkingSize } from "../shared/pier-parking.js";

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
  useExistingMarkup = false, getWaterMap = null, onPlaceModeChange = null,
  showAllControl = true, placeLabel = "Place on map",
  placePrompt = "Click map… (Esc)",
  placeInstructions = "Click on the building apron or ground to position this parking spot. Press Esc to cancel.",
}) {
  if (!useExistingMarkup) root.innerHTML = markup;
  const $ = (id) => root.querySelector("#" + id);
  $("chkShowAllParking").closest("label").hidden = !showAllControl;
  $("btnPlaceParkingSpot").title = placeInstructions;
  $("btnPlaceParkingSpot").textContent = placeLabel;
  let activeParkingSpotIndex = 0;
  let parkingPlaceTarget = null;
  let controlKind = null;
  let lastTarget = null;
  const isPier = rec => Boolean(getWaterMap && isPierParkingTarget(rec));
  const spotsFor = rec => {
    const spots = effectiveSpotsForRecord(rec);
    return isPier(rec) ? spots.map(pierParkingSpot) : spots;
  };
  const setFeedback = message => {
    const banner = $("parkingFeedback");
    if (banner) {
      banner.textContent = message;
      banner.hidden = !message;
    }
    if (message) setStatus(message);
  };
  const hasClearWater = (rec, spot) => {
    const map = getWaterMap();
    return isPierParkingClear(pierParkingPose(getTransform(rec), spot, map), pierParkingSize(spot), map);
  };

  function seedBerth(rec, spot, otherSpots) {
    const berthing = findOpenPierBerth({ id: rec.id, ...getTransform(rec) }, spot, otherSpots, getWaterMap());
    if (!berthing) {
      setFeedback("No clear berth beside this pier fits that vehicle. Try a smaller craft or move the pier.");
      return false;
    }
    Object.assign(spot, berthing);
    return true;
  }
  let showAllParkingSpots = false;

  function atSpotLimit(rec) {
    if (spotsFor(rec).length < MAX_PARKING_SPOTS_PER_OBJECT) return false;
    setFeedback("Each location can have up to " + MAX_PARKING_SPOTS_PER_OBJECT + " spots.");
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
    parkingPlaceTarget = enabled ? selectedParkingTarget() : null;
    const button = $("btnPlaceParkingSpot");
    const label = isPier(selectedParkingTarget()) ? "Place on water" : placeLabel;
    const instructions = isPier(selectedParkingTarget())
      ? "Click open water beside the pier, clear of shore and the deck. Press Esc to cancel."
      : placeInstructions;
    canvas.classList.toggle("parking-placing", Boolean(parkingPlaceTarget));
    button.classList.toggle("active", Boolean(parkingPlaceTarget));
    button.textContent = parkingPlaceTarget ? placePrompt : label;
    button.title = instructions;
    if (parkingPlaceTarget) {
      setFeedback("");
      onPlaceModeChange?.();
      setStatus(instructions);
    }
  }

  function placeAt(p) {
    const rec = selectedParkingTarget();
    if (!rec || rec !== parkingPlaceTarget) { setParkingPlaceMode(false); return false; }
    if (!p) return false;
    const spot = spotsFor(rec)[activeParkingSpotIndex];
    if (!spot) { setParkingPlaceMode(false); return false; }
    const t = getTransform(rec);
    const dx = p.x - t.pos[0], dz = p.z - t.pos[2];
    const cos = Math.cos(t.rotY), sin = Math.sin(t.rotY), scale = t.scale > 0 ? t.scale : 1;
    const lx = (dx * cos - dz * sin) / scale, lz = (dx * sin + dz * cos) / scale;
    const offset = [lx, lz].map(n => Math.round(Math.max(-80, Math.min(80, n)) * 100) / 100);
    if (isPier(rec) && (Math.abs(lx) > 80 || Math.abs(lz) > 80 || !hasClearWater(rec, { ...spot, offset }))) {
      setFeedback("The whole berth needs open water near the pier. Choose another point, or press Esc.");
      return false;
    }
    const target = ensureEditableParkingSpots(rec)[activeParkingSpotIndex];
    target.offset = offset;
    if (isPier(rec)) target.headingOffset = facingPierBerth(t, target, getWaterMap()).headingOffset;
    setParkingPlaceMode(false);
    refreshParkingSpotsUI(rec);
    onChange(rec);
    setStatus(isPier(rec) ? "Moved berth to open water." :
      "Moved parking spot to local (" + offset.map(n => n.toFixed(2)).join(", ") + ").");
    return true;
  }

  function buildParkingControls(water) {
    const kind = water ? "water" : "land";
    if (controlKind === kind) return;
    controlKind = kind;
    const presetSel = $("selParkingPreset");
    presetSel.replaceChildren();
    if (!water) presetSel.append(new Option("Generic Spot (35%)", "generic"));
    for (const preset of (water ? PIER_PARKING_PRESETS : PARKING_SPOT_PRESETS)) {
      presetSel.append(new Option(preset.label, preset.id));
    }
    const svc = $("parkingCatsService"), gen = $("parkingCatsGeneral");
    svc.replaceChildren();
    gen.replaceChildren();
    svc.hidden = svc.previousElementSibling.hidden = water;
    gen.previousElementSibling.textContent = water ? "Boats & Seaplanes" : "General Vehicle Categories";
    for (const cat of PARKING_CATEGORIES) {
      if (water ? !PIER_PARKING_CATEGORY_IDS.includes(cat.id) : cat.group === "water") continue;
      const lbl = document.createElement("label");
      const caption = water && cat.id === "watercraft" ? "Boats & watercraft" : cat.label;
      lbl.title = caption;
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "chk-parking-cat";
      cb.value = cat.id;
      cb.addEventListener("change", updateActiveParkingSpotFromUI);
      lbl.append(cb, " " + caption);
      (cat.group === "service" ? svc : gen).append(lbl);
    }
    const dl = $("parkingModelDatalist");
    dl.replaceChildren();
    $("inSpotModelSearch").value = "";
    for (const id of VEHICLE_IDS) {
      if (water ? !isPierParkingModel(id) : isPremiumVehicle(id)) continue;
      dl.append(new Option(VEHICLE_SPECS[id].name, id));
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
    const modal = root.tagName === "DIALOG";
    if (!rec) {
      if (modal && root.open) root.close();
      else if (!modal) root.hidden = true;
      setParkingPlaceMode(false);
      refreshParkingOverlay();
      return;
    }
    if (!modal) root.hidden = false;
    if (rec !== lastTarget) {
      activeParkingSpotIndex = 0;
      if (parkingPlaceTarget) setParkingPlaceMode(false);
      lastTarget = rec;
      setFeedback("");
    }
    const spots = spotsFor(rec);
    if (activeParkingSpotIndex >= spots.length) activeParkingSpotIndex = Math.max(0, spots.length - 1);
    // Selection and the active overlay still update while the editor's modal is
    // closed. Do not rebuild invisible form rows, model options or run the
    // expensive pier/map preview until the player actually opens the dialog.
    if (modal && !root.open) {
      if (!spots.length && parkingPlaceTarget) setParkingPlaceMode(false);
      refreshParkingOverlay();
      return;
    }
    const water = isPier(rec);
    buildParkingControls(water);
    if (modal) {
      $("parkingDialogTitle").textContent = water ? "Pier Parking Manager" : "Parking Spot Manager";
      $("parkingTargetName").textContent = rec.name || rec.id;
      $("parkingSurfaceNote").hidden = !water;
      $("parkingListTitle").textContent = water ? "Water berths" : "Parking spots";
      $("parkingEmpty").textContent = water ? "Add a berth for boats or seaplanes beside this pier." :
        "Add a parking spot to configure its location and vehicles.";
      $("btnAddParkingSpot").textContent = water ? "+ Add Berth" : "+ Add Spot";
    }
    $("btnPlaceParkingSpot").textContent = water ? "Place on water" : placeLabel;
    const hasDefaults = water || Boolean(getDefaultParkingSpotsForAssetType(rec.assetType));
    const isCustom = Array.isArray(rec.parkingSpots);
    $("parkingSourceBadge").textContent = water
      ? isCustom ? (spots.length ? spots.length + " custom berth" + (spots.length === 1 ? "" : "s") : "Mooring disabled")
        : "Uses automatic mooring rules"
      : isCustom
      ? `${spots.length} custom spot${spots.length === 1 ? "" : "s"}`
      : spots.length
        ? `${spots.length} recipe default${spots.length === 1 ? "" : "s"}`
        : "No spots";
    $("btnResetParkingDefaults").hidden = !hasDefaults || !isCustom;
    $("btnResetParkingDefaults").textContent = water ? "Restore automatic mooring" : "Reset to recipe defaults";
    $("btnClearParkingSpots").hidden = !spots.length && !(water && !isCustom);
    $("btnClearParkingSpots").textContent = water ? "Disable mooring" : "Clear all";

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
    if (modal) $("parkingEmpty").hidden = Boolean(spot);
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
    const direction = $("inSpotHeading");
    direction.readOnly = water;
    direction.title = water ? "Faces open water automatically" : "";
    const facing = water ? facingPierBerth(getTransform(rec), spot, getWaterMap()) : spot;
    direction.value = Math.round(((facing.headingOffset || 0) * 180) / Math.PI);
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
    const current = spotsFor(rec)[activeParkingSpotIndex];
    if (!current) return;
    const spot = { ...current };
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
    spot.headingOffset = isPier(rec) ? facingPierBerth(getTransform(rec), spot, getWaterMap()).headingOffset
      : Number.isFinite(headingDeg)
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
    if (isPier(rec) && !hasClearWater(rec, spot)) {
      setFeedback("The berth does not fit in open water there. Use Place on water to move it first.");
      refreshParkingSpotsUI(rec);
      return;
    }
    ensureEditableParkingSpots(rec)[activeParkingSpotIndex] = spot;
    setFeedback("");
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
    setParkingPlaceMode(!parkingPlaceTarget);
  });
  $("btnAddParkingSpot").addEventListener("click", () => {
    const rec = selectedParkingTarget();
    if (!rec) return;
    if (atSpotLimit(rec)) return;
    const water = isPier(rec);
    const spots = spotsFor(rec);
    const presetId = $("selParkingPreset").value;
    const preset = (water ? PIER_PARKING_PRESETS : PARKING_SPOT_PRESETS).find(p => p.id === presetId);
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
    if (water && !seedBerth(rec, newSpot, spots)) return;
    const editable = ensureEditableParkingSpots(rec);
    editable.push(newSpot);
    activeParkingSpotIndex = editable.length - 1;
    setFeedback("");
    refreshParkingSpotsUI(rec);
    onChange(rec);
  });
  $("btnDupParkingSpot").addEventListener("click", () => {
    const rec = selectedParkingTarget();
    if (!rec) return;
    if (atSpotLimit(rec)) return;
    const spots = spotsFor(rec);
    const cur = spots[activeParkingSpotIndex];
    if (!cur) return;
    const copy = structuredClone(cur);
    copy.id = `${cur.id}-copy-${Date.now() % 10000}`.slice(0, 64);
    if (isPier(rec)) {
      if (!seedBerth(rec, copy, spots)) return;
    } else copy.offset = [Math.round((cur.offset[0] + 2.6) * 100) / 100, cur.offset[1]];
    const editable = ensureEditableParkingSpots(rec);
    editable.push(copy);
    activeParkingSpotIndex = editable.length - 1;
    setFeedback("");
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
    const water = isPier(rec), needle = raw.toLowerCase();
    const ids = water ? VEHICLE_IDS.filter(isPierParkingModel) : VEHICLE_IDS;
    const match = ids.find(id => id.toLowerCase() === needle || VEHICLE_SPECS[id].name.toLowerCase() === needle) ||
      ids.find(id => VEHICLE_SPECS[id].name.toLowerCase().includes(needle) || id.toLowerCase().includes(needle));
    if (match && isPremiumVehicle(match)) {
      setStatus(`${VEHICLE_SPECS[match].name} is premium only and cannot be a parked spawn.`);
      return;
    }
    if (!match) {
      setFeedback(water ? "Pier berths only accept boats and seaplanes." : `No vehicle found matching "${raw}".`);
      return;
    }
    const current = spotsFor(rec)[activeParkingSpotIndex];
    if (!current) return;
    const spot = { ...current, allowedModels: [...new Set([...(current.allowedModels || []), match])] };
    if (water && !hasClearWater(rec, spot)) {
      setFeedback("That craft needs more space. Move the berth out into open water first.");
      return;
    }
    ensureEditableParkingSpots(rec)[activeParkingSpotIndex] = spot;
    setFeedback("");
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
    selectSpot(rec, spotId) {
      const index = spotsFor(rec).findIndex(spot => spot.id === spotId);
      if (index < 0) return false;
      lastTarget = rec;
      activeParkingSpotIndex = index;
      refreshParkingSpotsUI(rec);
      return true;
    },
    placeAt,
    get activeIndex() { return activeParkingSpotIndex; },
    get isPlacing() { return Boolean(parkingPlaceTarget); },
    get isPlacingWater() { return isPier(parkingPlaceTarget); },
    get showAll() { return showAllParkingSpots; },
  };
}
