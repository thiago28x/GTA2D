
import { sampleFoliageBrush } from "./shared/foliage-brush.js";
import { createFoliageClearance, EditorRoadFootprints } from "./game3d/editor-foliage.js";
import { canReuseModel, historyChanges, refreshPaintedFoliage } from "./game3d/editor-history.js";

import { landHeight } from "./shared/island-math.js";
import * as THREE from "three";
import { resolveMapGround } from "./shared/ground-resolver.js";
import { standaloneTerraces, createGroundLayer, fitSitePads, disposeGroundLayer } from "./game3d/resolved-ground.js";
import { fitHouseFoundation } from "./game3d/terrain-grade.js";
import { originalDecks, padMeshes, padTerrain, updatePads, unsupportedArea } from "./game3d/ground-pads.js";
import { buildIslandTerrain } from "./game3d/island.js";
import { populateIslandWorld } from "./game3d/world.js";
import { PixelGameRenderer } from "./game3d/renderer.js";
import { buildingOptions, lotRecipe, PROP_NAMES, randomBuildingSeed, withBuildingProps } from "./buildings3d/building-options.js";
import { buildProceduralHouse } from "./buildings3d/generator.js";
import { ASSETS, assetByType, createAssetObject } from "./game3d/editor-assets.js";
import { createStoryEditor } from "./game3d/editor-story.js";
import { createFenceEditor } from "./game3d/editor-fences.js";
import { isOnLandOrBridge } from "./shared/island-math.js";
import { npcPropertyForAssetType, PRESETS } from "./buildings3d/recipes.js";
import { getAssetApproxSize, getViceKeyLots, recipeSignText } from "./shared/island-layout.js";
import { INTERIOR_TYPES, interiorTypeForAnchor } from "./shared/interiors.js";
import { RoadEditorController } from "./game3d/editor-roads.js";
import { EditorTraffic } from "./game3d/editor-traffic.js";
import { EditorFlowWarnings } from "./game3d/editor-flow-warnings.js";
import { EditorMotionPreview } from "./game3d/editor-motion-preview.js";
import { batchEditableModel } from "./game3d/static-batches.js";
import { applyLandStroke } from "./game3d/land-brush.js";
import { paintGrassCuts } from "./game3d/flatten-brush.js";
import { createRoadPavementTest, isRoadPavement } from "./shared/road-furniture.js";
import { SWIM_WORLD_BOUNDS } from "./shared/player-physics.js";
import { TerrainEditorController } from "./game3d/editor-terrain.js";
import { closestPointOnSegment2D } from "./shared/road-network.js";
import {
  ROAD_TYPE_LIST,
  ROAD_TYPES,
  SIDEWALK_STYLE_LIST,
  MEDIAN_STYLE_LIST,
  getRoadTypeSpec,
  getSidewalkSpec,
  ROAD_BUILDING_DEFAULTS,
  sampleRoadCurve,
  seedRoadPathsFromLegacy,
} from "./shared/road-network.js";
import {
  getIslandPolygon, onCustomLand,
  isPointInPolygon2D,
  distanceToPolygonEdges2D,
} from "./shared/island-math.js";
import { REGIONS, REGIONS_BY_ID } from "./shared/regions.js";
import {
  ZONE_TYPES, ZONE_BY_ID, emptyZones, normalizeZones, zoneAt, paintZoneCells, zoneCellCount, protectedCellCount,
} from "./shared/island-zones.js";
import { getVehicleSpec, pickWeightedVehicle } from "./shared/vehicle-catalog.js";
import { canVehicleSpawnInZone, vehicleSpawnZoneAt } from "./shared/vehicle-zones.js";
import {
  DEFAULT_TERRAIN,
  DEFAULT_ROADS,
  MAX_FLATTEN_ZONES,
  createDefaultIslandMap,
  fetchRegionMap,
  normalizePad, normalizeIslandMap,
  validateIslandMap,
} from "./shared/island-map-schema.js";

const $ = (id) => document.getElementById(id);
const presetKeysByRecipe = new Map(Object.entries(PRESETS).map(([id, recipe]) => [recipe, id]));
const defaultInteriorType = Object.keys(INTERIOR_TYPES)[0];
const baseBuildingRecipes = new Map();
for (const [type, { label }] of Object.entries(INTERIOR_TYPES)) {
  $("selBuildingInterior").append(new Option(label, type));
}
const canvas = $("editorCanvas");
const AUTOSAVE_KEY = "turboHeatMapEditor.v2";
const LEGACY_AUTOSAVE_KEY = "turboHeatMapEditor.v1";
const ACTIVE_MAP_KEY = `${AUTOSAVE_KEY}.activeMap`;
const MAPS = REGIONS.map((region) => ({
  id: region.id,
  name: region.name,
  index: region.index,
  mapScale: region.mapScale,
}));
const LEGACY_MAP_IDS = {
  main: MAPS[0].id,
  ...Object.fromEntries(MAPS.slice(1).map((map, index) => [`map-${index + 2}`, map.id])),
};
let activeMapId = MAPS[0].id;

function mapAutosaveKey(mapId) {
  return `${AUTOSAVE_KEY}.${mapId}`;
}

function cameraAutosaveKey(mapId) {
  return `${AUTOSAVE_KEY}.camera.${mapId}`;
}

function legacyAutosaveKey(mapId) {
  return mapId === MAPS[0].id ? LEGACY_AUTOSAVE_KEY : `${LEGACY_AUTOSAVE_KEY}.${mapId}`;
}

// ---------- renderer & scene ----------
const view = new PixelGameRenderer(canvas);
view.setPixelScale(2);
view.setMode("overview");
view.autoUpdateShadows = false;
view.renderer.info.autoReset = false; // fps meter reads total calls across passes
const motionPreview = new EditorMotionPreview(view.scene);
let needsRender = true;
const editableBatches = new WeakMap();
const buildingDisposers = new WeakMap();
function batchRecord(rec) {
  if (rec.category === "building" || rec.category === "foliage") {
    editableBatches.set(rec.obj, batchEditableModel(rec.obj));
  }
}
function disposeRecordBatch(obj) {
  for (const resource of editableBatches.get(obj) ?? []) resource.dispose();
  editableBatches.delete(obj);
  buildingDisposers.get(obj)?.();
  buildingDisposers.delete(obj);
}

const grid = new THREE.GridHelper(320, 320, 0xffffff, 0xffffff);
grid.material.transparent = true;
grid.material.opacity = 0.13;
grid.position.y = 0.09;
grid.visible = false;
view.scene.add(grid);

const flowWarnings = new EditorFlowWarnings($("flowWarnings"));
const traffic = new EditorTraffic(view.scene, serializeState, (count, target) => {
  $("btnTraffic").textContent = count == null ? "Traffic (;)" : `Stop (${count}/${target}) (;)`;
}, setStatus);
for (const [id, option] of [["btnTraffic", "running"], ["btnFlow", "showFlow"]]) {
  const button = $(id);
  button.addEventListener("click", () => {
    traffic[option] = !traffic[option];
    button.classList.toggle("active", traffic[option]);
    button.setAttribute("aria-pressed", String(traffic[option]));
  });
}

// Placement preview: a ghost mesh of the selected asset (see `placingPreview` below).

// ---------- dynamic base world + object registry ----------
let island = null;
const roadFootprints = new EditorRoadFootprints();
let world = null;
let editableRoot = null;
let currentTerrain = { ...DEFAULT_TERRAIN };
let currentRoads = { ...DEFAULT_ROADS, crossStreetsX: [...DEFAULT_ROADS.crossStreetsX] };
let groundSettings, siteGround, derivedGround;
let currentStoryAnchors = {};
let currentZones = emptyZones(); // painted zoning grid (rich/trailer/hotels/...)

const records = new Map();        // id -> record
const defaultOrder = [];          // creation-order list for legacy default-XXXX import
const defaultObjects = new Map(); // id -> original Object3D (for clones)
let addedSeq = 0;

const CATEGORY_LABEL = {
  building: "Building", pier: "Pier", car: "Car", foliage: "Foliage",
  flat: "Pad / drive", fence: "Fence / hedge", prop: "Prop", beach: "Beach prop",
};

function snapshotTransform(obj) {
  return {
    pos: obj.position.toArray(),
    rotY: obj.rotation.y,
    scale: obj.scale.x,
  };
}

function getObjectModelScale(obj) {
  const scale = obj.userData?.modelScale;
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

function snapshotMapTransform(obj) {
  const transform = snapshotTransform(obj);
  transform.pos[1] -= obj.userData.editorGrade ?? 0;
  return {
    ...transform,
    scale: obj.scale.x / getObjectModelScale(obj),
  };
}

function classify(obj, parkedCarGroups, footprintKeys) {
  if (obj.userData?.isPier) return "pier";
  if (parkedCarGroups.has(obj)) return "car";
  if (obj.userData?.isBuilding || footprintKeys.has(`${obj.position.x.toFixed(2)},${obj.position.z.toFixed(2)}`)) {
    return "building";
  }
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  if (size.y < 0.28 && Math.max(size.x, size.z) > 1.1) return "flat";
  if (size.y > 0.3 && size.y < 1.35 && Math.max(size.x, size.z) > 2.2 && Math.min(size.x, size.z) < 1.1) return "fence";
  if (size.y > 1.35) return "foliage";
  if (size.y < 0.85 && size.x < 1.6 && size.z < 1.6) return "foliage";
  return "prop";
}

function rebuildBaseWorld(mapConfig) {
  const normalized = normalizeIslandMap(mapConfig, activeMapId);
  baseBuildingRecipes.clear();
  for (const { id, recipe } of getViceKeyLots(normalized)) baseBuildingRecipes.set(id, recipe);
  currentZones = normalizeZones(normalized.zones) || emptyZones();
  rebuildZoneOverlay();
  currentTerrain = structuredClone(normalized.terrain);
  padLand = padTerrain(normalized);
  currentRoads = structuredClone(normalized.roads);
  if (!Array.isArray(currentRoads.paths)) {
    currentRoads.paths = seedRoadPathsFromLegacy({ terrain: currentTerrain, roads: currentRoads });
    normalized.roads.paths = structuredClone(currentRoads.paths);
  }

  if (island?.group) {
    island.disposeRoadPlanters();
    view.scene.remove(island.group);
  }
  if (editableRoot) {
    view.scene.remove(editableRoot);
    pendingPads.clear();
    for (const rec of records.values()) disposeRecordBatch(rec.obj);
    for (const obj of defaultObjects.values()) disposeRecordBatch(obj);
  }

  island = buildIslandTerrain(normalized, roadFootprints, { editorTerrainChunks: true });
  island.group.name = "LockedTerrain";
  view.scene.add(island.group);

  world = populateIslandWorld(island.poleColliders, {
    spawnLocalParkedCars: true,
    map: normalized,
    applyMapObjects: false,
  });
  editableRoot = world.group;
  view.scene.add(editableRoot);

  records.clear();
  defaultOrder.length = 0;
  defaultObjects.clear();

  const parkedCarGroups = new Set(world.parkedCars.map((c) => c.group));
  const footprintKeys = new Set(world.footprints.map((f) => `${f.x.toFixed(2)},${f.z.toFixed(2)}`));
  const categoryCounts = {};

  [...editableRoot.children].forEach((obj, i) => {
    const id = obj.userData?.stableId || `default-${String(i + 1).padStart(4, "0")}`;
    const category = classify(obj, parkedCarGroups, footprintKeys);
    categoryCounts[category] = (categoryCounts[category] || 0) + 1;
    const baseName = (obj.name || "").trim();
    const name = baseName && category !== "foliage"
      ? baseName
      : `${CATEGORY_LABEL[category]} ${categoryCounts[category]}`;
    obj.userData.editorId = id;
    defaultObjects.set(id, obj);
    const rec = {
      id, obj, name, category, source: "default",
      assetType: null, seed: null, cloneFrom: null,
      foundation: "raise",
      deleted: false, lotId: obj.userData?.lotId || null,
      original: snapshotTransform(obj),
    };
    records.set(id, rec);
    registerPads(rec);
    batchRecord(rec);
    defaultOrder.push(rec);
  });

  // Assign foliage/loose props near a lot if not already tagged by lotId
  const buildings = [...records.values()].filter((r) => r.category === "building");
  for (const rec of records.values()) {
    if (rec.lotId) continue;
    if (!["flat", "fence", "prop"].includes(rec.category)) continue;
    let best = null, bestScore = Infinity;
    for (const b of buildings) {
      const dx = Math.abs(rec.obj.position.x - b.obj.position.x);
      const dz = Math.abs(rec.obj.position.z - b.obj.position.z);
      if (dx > 10 || dz > 15) continue;
      const score = (dx / 10) ** 2 + (dz / 15) ** 2;
      if (score < bestScore) { bestScore = score; best = b; }
    }
    if (best) rec.lotId = best.id;
  }
}

function syncTerrainInputs() {
  $("inHalfLen").value = currentTerrain.halfLen;
  $("inHalfWidth").value = currentTerrain.halfWidth;
  $("inBridgeExtent").value = currentTerrain.bridgeExtent;
  $("inCurveAmp").value = currentTerrain.curveAmp;
  $("inCurveTilt").value = currentTerrain.curveTilt;
  $("inNorthRoadZ").value = currentRoads.northRoadZ;
  $("inSouthRoadZ").value = currentRoads.southRoadZ;
  $("inMainCurveAmp").value = currentRoads.mainCurveAmp;
  $("inCrossStreetsX").value = currentRoads.crossStreetsX.join(", ");
}

function readTerrainInputs() {
  const cross = $("inCrossStreetsX").value
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n));
  return normalizeIslandMap(
    {
      regionId: activeMapId,
      terrain: {
        ...currentTerrain,
        halfLen: Number($("inHalfLen").value),
        halfWidth: Number($("inHalfWidth").value),
        bridgeExtent: Number($("inBridgeExtent").value),
        curveAmp: Number($("inCurveAmp").value),
        curveTilt: Number($("inCurveTilt").value),
      },
      roads: {
        ...currentRoads,
        northRoadZ: Number($("inNorthRoadZ").value),
        southRoadZ: Number($("inSouthRoadZ").value),
        mainCurveAmp: Number($("inMainCurveAmp").value),
        crossStreetsX: cross.length > 0 ? cross : currentRoads.crossStreetsX,
      },
    },
    activeMapId
  );
}

// ---------- add / clone helpers ----------
function claimObjectId(savedId, prefix, suffix) {
  // Saved object IDs are referenced by gameplay (e.g. landmark lights), not just the editor.
  if (savedId) return records.has(savedId) ? null : savedId;
  let id;
  do { id = prefix + '-' + (++addedSeq) + '-' + suffix; } while (records.has(id));
  return id;
}

function addAssetObject(assetType, seed, transform, nameOverride, roadGen = null, savedId = null) {
  const property = npcPropertyForAssetType(assetType);
  if (property && !savedId && (roadGen || activeMapId !== property.regionId || records.has(property.id))) {
    setStatus("NPC property: authored once on its home island.");
    return null;
  }
  const created = createAssetObject(assetType, seed ?? 1);
  if (!created) return null;
  return insertAssetObject(created, seed, transform, nameOverride, roadGen, savedId ?? property?.id);
}

function insertAssetObject({ def, obj }, seed, transform, nameOverride, roadGen, savedId) {
  const assetType = def.type;
  const id = claimObjectId(savedId, 'added', assetType.replace(/[^a-z0-9]+/gi, '-'));
  if (!id) return null;
  obj.userData.editorId = id;
  if (roadGen) obj.userData.roadGen = roadGen;
  if (transform) {
    obj.position.fromArray(transform.pos);
    obj.rotation.y = transform.rotY;
    obj.scale.setScalar(transform.scale * getObjectModelScale(obj));
  }
  editableRoot.add(obj);
  const rec = {
    id, obj, name: nameOverride || def.label, category: def.category, source: "added",
    assetType, seed: seed ?? null, cloneFrom: null, deleted: false, lotId: null,
    roadGen: roadGen || null,
    garage: def.defaultGarage
      ? {
          ...def.defaultGarage,
          allowedKinds: [...(def.defaultGarage.allowedKinds || ["car"])],
          doorOffset: [...(def.defaultGarage.doorOffset || [0, 6.5])],
          spawnOffset: [...(def.defaultGarage.spawnOffset || [0, 10.5])],
          spawnHeadingOffset: def.defaultGarage.spawnHeadingOffset || 0,
          label: nameOverride || def.label,
        }
      : null,
    dealership: def.defaultDealership
      ? {
          ...def.defaultDealership,
          doorOffset: [...(def.defaultDealership.doorOffset || [0, 5.5])],
          spawnOffset: [...(def.defaultDealership.spawnOffset || [0, 9.5])],
          spawnHeadingOffset: def.defaultDealership.spawnHeadingOffset || 0,
          label: nameOverride || def.label,
        }
      : null,
    original: snapshotTransform(obj),
  };
  records.set(id, rec);
  registerPads(rec);
  batchRecord(rec);
  // Mark auto-fence/hedge off by default for newly placed buildings only.
  // Skip if loaded from existing map data (savedId is non-null).
  if (!savedId && (rec.category === "building" || rec.category === "flat")) {
    const overrides = [...(groundSettings?.overrides ?? [])];
    if (!overrides.some(o => o.objectId === id)) {
      overrides.push({ objectId: id, autoFence: false });
    }
    groundSettings = { ...groundSettings, overrides };
  }
  return rec;
}

function addCloneObject(cloneFrom, transform, name, category, savedId = null) {
  let src = defaultObjects.get(cloneFrom);
  if (!src) {
    const m = /^default-(\d+)$/.exec(String(cloneFrom || ""));
    if (m) src = defaultOrder[Number(m[1]) - 1]?.obj || null;
  }
  if (!src) return null;
  const resolvedCloneFrom = src.userData?.stableId || cloneFrom;
  const id = claimObjectId(savedId, 'clone', resolvedCloneFrom);
  if (!id) return null;
  const obj = src.clone(true);
  // The saved transform is already relative to the ground.
  delete obj.userData.editorGrade;
  obj.userData.editorId = id;
  obj.visible = true;
  obj.position.fromArray(transform.pos);
  obj.rotation.y = transform.rotY;
  obj.scale.setScalar(transform.scale * getObjectModelScale(obj));
  editableRoot.add(obj);
  const rec = {
    id, obj, name: name || `${records.get(resolvedCloneFrom)?.name || "Object"} copy`,
    category: category || records.get(resolvedCloneFrom)?.category || "prop",
    source: "clone", assetType: null, seed: null, cloneFrom: resolvedCloneFrom,
    deleted: false, lotId: null, original: snapshotTransform(obj),
  };
  records.set(id, rec);
  registerPads(rec);
  // Mark auto-fence/hedge off by default for newly placed buildings only.
  // Skip if loaded from existing map data (savedId is non-null).
  const cat = rec.category || records.get(resolvedCloneFrom)?.category;
  if (!savedId && (cat === "building" || cat === "flat")) {
    const overrides = [...(groundSettings?.overrides ?? [])];
    if (!overrides.some(o => o.objectId === id)) {
      overrides.push({ objectId: id, autoFence: false });
    }
    groundSettings = { ...groundSettings, overrides };
  }
  return rec;
}

// ---------- state: serialize / apply / history / autosave ----------
function isChanged(rec) {
  if (rec.buildingProps || rec.propOffsets || rec.randomBuildingSeed || rec.foundation === "flatten" || rec.interior) return true;
  if (rec.garage?.enabled || rec.dealership?.enabled) return true;
  if (rec.deleted || rec.pad) return true;
  const o = rec.original, p = rec.obj.position;
  return Math.abs(p.x - o.pos[0]) > 1e-4 || Math.abs(p.y - (rec.obj.userData.editorGrade ?? 0) - o.pos[1]) > 1e-4 ||
    Math.abs(p.z - o.pos[2]) > 1e-4 || Math.abs(rec.obj.rotation.y - o.rotY) > 1e-4 ||
    Math.abs(rec.obj.scale.x - o.scale) > 1e-4;
}

function savedPad(rec) {
  if (rec.pad?.mode !== "original") return rec.pad;
  const members = rec.source === "default" && rec.obj.userData.isBuilding
    ? [...records.values()].filter(r => r.lotId === rec.id && !r.deleted && (!r.pad || r === rec))
    : [rec];
  const decks = [];
  for (const member of members) {
    if (!member.pads?.length) continue;
    refreshPads(member);
    decks.push(...originalDecks(member.pads));
  }
  return { ...rec.pad, decks };
}

function serializeState() {
  const objects = [];
  for (const rec of records.values()) {
    if (rec.source === "default") {
      if (!isChanged(rec)) continue;
      objects.push({
        id: rec.id, source: "default", name: rec.name, category: rec.category,
        deleted: rec.deleted, ...(rec.foundation === "flatten" ? { foundation: "flatten" } : {}),
        ...(rec.propOffsets ? { propOffsets: rec.propOffsets } : {}),
        ...(rec.buildingProps ? { buildingProps: rec.buildingProps } : {}),
        ...(rec.randomBuildingSeed ? { randomBuildingSeed: rec.randomBuildingSeed } : {}),
        ...(rec.interior ? { interior: rec.interior } : {}),
        ...(rec.garage?.enabled ? { garage: rec.garage } : {}),
        ...(rec.dealership?.enabled ? { dealership: rec.dealership } : {}),
        pad: savedPad(rec), ...snapshotMapTransform(rec.obj),
      });
    } else if (!rec.deleted) {
      objects.push({
        id: rec.id, source: rec.source, name: rec.name, category: rec.category,
        assetType: rec.assetType, seed: rec.seed, cloneFrom: rec.cloneFrom,
        deleted: false, ...(rec.roadGen ? { roadGen: rec.roadGen } : {}),
        ...(rec.parentId ? { parentId: rec.parentId } : {}),
        ...(rec.foundation === "flatten" ? { foundation: "flatten" } : {}),
        ...(rec.propOffsets ? { propOffsets: rec.propOffsets } : {}),
        ...(rec.buildingProps ? { buildingProps: rec.buildingProps } : {}),
        ...(rec.randomBuildingSeed ? { randomBuildingSeed: rec.randomBuildingSeed } : {}),
        ...(rec.interior ? { interior: rec.interior } : {}),
        ...(rec.garage?.enabled ? { garage: rec.garage } : {}),
        ...(rec.dealership?.enabled ? { dealership: rec.dealership } : {}),
        pad: savedPad(rec), ...snapshotMapTransform(rec.obj),
      });
    }
  }
  const region = REGIONS_BY_ID[activeMapId] || REGIONS[0];
  return normalizeIslandMap(
    {
      version: 2,
      regionId: activeMapId,
      name: region.name,
      mapScale: region.mapScale,
      terrain: currentTerrain,
      roads: currentRoads,
      zones: currentZones,
      storyAnchors: currentStoryAnchors,
      ground: groundSettings,
      objects,
    },
    activeMapId
  );
}

function resolveDefaultRecord(entryId) {
  if (records.has(entryId)) return records.get(entryId);
  const m = /^default-(\d+)$/.exec(String(entryId || ""));
  if (m) return defaultOrder[Number(m[1]) - 1] || null;
  return null;
}

function applyState(state, changes = null) {
  showBuildingMenu(false);
  fenceEditor.reset();
  // History already contains normalized snapshots. Imports and map switches
  // still go through full validation and replay.
  const normalized = changes ? state : normalizeIslandMap(state, activeMapId);
  if (!changes || changes.ground) traffic.invalidate();
  groundSettings = normalized.ground;
  currentStoryAnchors = normalized.storyAnchors || {};
  const shapeChanged = changes ? changes.terrain || changes.roads : terrainPreviewActive ||
    JSON.stringify(normalized.terrain) !== JSON.stringify(currentTerrain) ||
    JSON.stringify(normalized.roads) !== JSON.stringify(currentRoads);

  // Generated base lots depend on the map shape. Fully authored islands
  // can use the same in-place terrain and road updates as the editor tools.
  const liveShape = changes && currentTerrain.authoredOnly && normalized.terrain.authoredOnly && !defaultOrder.length;
  if (!changes || changes.terrain) terrainPreviewActive = false;
  if (!island || (shapeChanged && !liveShape)) {
    changes = null;
    rebuildBaseWorld(normalized);
  } else {
    if (shapeChanged) {
      if (changes.terrain) {
        currentTerrain = normalized.terrain;
        padLand = padTerrain(normalized);
        island.rebuildTerrain(normalized);
      }
      currentRoads = normalized.roads;
      island.rebuildRoads(normalized);
    }
    if (!changes || changes.zones || changes.terrain) {
      currentZones = normalizeZones(normalized.zones) || emptyZones();
      rebuildZoneOverlay();
    }
    const targets = changes && new Map(normalized.objects.map(o => [o.id, o]));
    for (const rec of records.values()) {
      if (changes && !changes.ids.has(rec.id)) continue;
      if (rec.source !== "default") {
        if (canReuseModel(rec, targets?.get(rec.id))) continue;
        pendingPads.delete(rec);
        editableRoot.remove(rec.obj);
        disposeRecordBatch(rec.obj);
        records.delete(rec.id);
      } else {
        if (rec.buildingProps || rec.propOffsets || rec.randomBuildingSeed) replaceBuilding(rec, {});
        rec.pad = undefined;
        rec.interior = null;
        rec.garage = rec.dealership = null;
        rec.foundation = "raise";
        rec.deleted = false;
        rec.obj.visible = true;
        delete rec.obj.userData.editorGrade;
        rec.obj._gradeTerrain = null;
        rec.obj.position.fromArray(rec.original.pos);
        rec.obj.rotation.y = rec.original.rotY;
        rec.obj.scale.setScalar(rec.original.scale);
      }
    }
  }

  let applied = 0, skipped = 0;
  for (const entry of normalized.objects) {
    if (changes && !changes.ids.has(entry.id)) continue;
    const t = { pos: entry.pos, rotY: entry.rotY || 0, scale: entry.scale || 1 };
    let rec = entry.source === "default" ? resolveDefaultRecord(entry.id) : changes && records.get(entry.id);
    if (rec) {
      delete rec.obj.userData.editorGrade;
      rec.obj._gradeTerrain = null;
      rec.deleted = !!entry.deleted;
      rec.obj.visible = !rec.deleted;
      rec.obj.position.fromArray(t.pos);
      rec.obj.rotation.y = t.rotY;
      rec.obj.scale.setScalar(t.scale * getObjectModelScale(rec.obj));
    } else if (entry.source === "added") {
      rec = addAssetObject(entry.assetType, entry.seed, t, entry.name, entry.roadGen || null, entry.id);
    } else if (entry.source === "clone") {
      rec = addCloneObject(entry.cloneFrom, t, entry.name, entry.category, entry.id);
    }
    if (!rec) { skipped++; continue; }
    if (rec.source !== "default") {
      rec.name = entry.name || rec.name;
      rec.parentId = entry.parentId;
    }
    if (entry.buildingProps || entry.propOffsets || entry.randomBuildingSeed || rec.buildingProps || rec.propOffsets || rec.randomBuildingSeed) {
      replaceBuilding(rec, entry);
    }
    rec.pad = entry.pad;
    rec.foundation = entry.foundation === "flatten" ? "flatten" : "raise";
    rec.interior = entry.interior ? { ...entry.interior } : null;
    rec.garage = entry.garage?.enabled ? { ...entry.garage } : null;
    rec.dealership = entry.dealership?.enabled ? { ...entry.dealership } : null;
    applied++;
  }

  // Reinserted objects belong in their original list and export order.
  if (changes?.list) {
    for (const entry of normalized.objects) {
      if (entry.source === "default") continue;
      const rec = records.get(entry.id);
      if (!rec) continue;
      records.delete(rec.id);
      records.set(rec.id, rec);
    }
  }

  // Validate parent links after replay so they can point to later entries or defaults.
  for (const rec of records.values()) {
    if (rec.parentId && (!records.has(rec.parentId) || records.get(rec.parentId).deleted)) rec.parentId = null;
  }

  if (!changes || changes.ground) rebuildGround(normalized);
  else refreshPaintedFoliage(normalized, changes.ids, records, siteGround);
  if (!changes || shapeChanged) syncTerrainInputs();
  clearSelection();
  if (!changes) clearRoadFoliage();
  if (!changes || changes.list) refreshList();
  if ((!changes || shapeChanged) && typeof roadEditor !== "undefined" && roadEditor) {
    roadEditor.pruneSelection();
    roadEditor.rebuildOverlay();
    refreshRoadUI();
  }
  if ((!changes || changes.terrain) && typeof terrainEditor !== "undefined" && terrainEditor) {
    terrainEditor.rebuildOverlay();
    refreshTerrainUI();
  }
  storyEditor.refresh();
  brushObjectsChanged = true;
  view.requestShadowUpdate();
  return { applied, skipped };
}

let pendingDraft = null;
let hasUnsavedChanges = false;

function setDirty(flag) {
  hasUnsavedChanges = Boolean(flag);
  const btn = $("btnSaveProject");
  btn.textContent = hasUnsavedChanges ? "Save File * (Ctrl+S)" : "Save File (Ctrl+S)";
  btn.classList.toggle("dirty", hasUnsavedChanges);
  btn.classList.toggle("primary", !hasUnsavedChanges);
  clearTimeout(autoSaveTimer);
  if (hasUnsavedChanges && $("chkAutoSave").checked) {
    autoSaveTimer = setTimeout(() => saveToServer({ auto: true }), AUTO_SAVE_DELAY_MS);
  }
}
let autoSaveTimer = null;
const AUTO_SAVE_DELAY_MS = 2500;

function readStoredDraft(mapId) {
  let draft = null;
  try {
    draft = JSON.parse(localStorage.getItem(mapAutosaveKey(mapId)) || "null");
    if (!draft) {
      draft = JSON.parse(localStorage.getItem(legacyAutosaveKey(mapId)) || "null");
    }
    if (!draft) {
      const legacyMapId = Object.entries(LEGACY_MAP_IDS)
        .find(([legacyId, currentId]) => legacyId !== "main" && currentId === mapId)?.[0];
      if (legacyMapId) {
        draft = JSON.parse(localStorage.getItem(`${LEGACY_AUTOSAVE_KEY}.${legacyMapId}`) || "null");
      }
    }
  } catch {
    draft = null;
  }
  return draft && Array.isArray(draft.objects) ? normalizeIslandMap(draft, mapId) : null;
}

function clearStoredDraft(mapId) {
  try {
    localStorage.removeItem(mapAutosaveKey(mapId));
    localStorage.removeItem(legacyAutosaveKey(mapId));
  } catch {}
}

async function loadMapForRegion(mapId) {
  const fileMap = await fetchRegionMap(mapId);
  const { applied } = applyState(fileMap);
  const fileJson = JSON.stringify(serializeState());
  const draft = readStoredDraft(mapId);
  pendingDraft = draft && JSON.stringify(draft) !== fileJson ? draft : null;
  $("btnRestoreDraft").hidden = !pendingDraft;
  setDirty(false);
  return { source: "file", applied, hasDraft: Boolean(pendingDraft) };
}

let history = [];
let historyIndex = -1;
function pushHistory({ markDirty = true, refreshGround = true, terrainStroke = false } = {}) {
  needsRender = true;
  view.requestShadowUpdate();
  const state = serializeState();
  const changes = historyIndex < 0 ? null : historyChanges(JSON.parse(history[historyIndex].json), state);
  if (!changes || changes.ground) {
    traffic.invalidate();
    if (refreshGround) rebuildGround(state);
  } else {
    refreshPaintedFoliage(state, changes.ids, records, siteGround);
  }
  history.length = historyIndex + 1;
  history.push({ json: JSON.stringify(state), changes, terrainStroke });
  if (history.length > 80) history.shift();
  historyIndex = history.length - 1;
  updateHistoryButtons();
  if (markDirty) {
    setDirty(true);
    autosave(history[historyIndex].json);
  }
}
function stepHistory(direction) {
  finishStroke();
  finishFoliageStroke();
  finishBeachPropStroke();
  finishZoneStroke();
  const next = historyIndex + direction;
  if (next < 0 || next >= history.length) return;
  const { changes, terrainStroke } = history[Math.max(historyIndex, next)];
  const { json } = history[next];
  const state = JSON.parse(json);
  if (terrainStroke === "flatten" && !terrainPreviewActive && !changes.ids.size) {
    updateGrassCuts(state.terrain.grassCuts);
  } else if (brushing && !flattenBrush && terrainStroke && !changes.ids.size) {
    currentTerrain = state.terrain;
    traffic.invalidate();
    rebuildTerrainLive({ brushPreview: true });
    needsRender = true;
  } else {
    applyState(state, changes);
  }
  historyIndex = next;
  updateHistoryButtons();
  setDirty(true);
  autosave(json);
  setStatus(`${direction < 0 ? "Undone" : "Redone"} (unsaved — click Save File).`);
}
function undo() { stepHistory(-1); }
function redo() { stepHistory(1); }
function updateHistoryButtons() {
  $("btnUndo").disabled = historyIndex <= 0;
  $("btnRedo").disabled = historyIndex >= history.length - 1;
}
function autosave(json) {
  try {
    localStorage.setItem(mapAutosaveKey(activeMapId), json);
  } catch { /* storage full/blocked: export/save still works */ }
}

// ---------- camera ----------
const CAMERA_MIN_HALF_H = 1;
const CAMERA_MAX_HALF_H = 600;
const cam = { target: new THREE.Vector3(0, 0, 2), azimuth: 0.08, elevation: 0.72, halfH: 76 };

// Camera persistence: debounce-save 500ms after the last orbit/pan/zoom change
// (detected in the render loop, so every way of moving the camera counts),
// and restore the saved position on page load / map switch.
const CAMERA_SAVE_DELAY_MS = 500;
let cameraSaveTimer = null;
let lastSeenCameraJson = "";
let lastSavedCameraJson = "";

function cameraState() {
  return {
    x: cam.target.x, y: cam.target.y, z: cam.target.z,
    azimuth: cam.azimuth, elevation: cam.elevation, halfH: cam.halfH,
  };
}
function scheduleCameraSave() {
  clearTimeout(cameraSaveTimer);
  cameraSaveTimer = setTimeout(saveCameraPosition, CAMERA_SAVE_DELAY_MS);
}
function saveCameraPosition() {
  cameraSaveTimer = null;
  try {
    const json = JSON.stringify(cameraState());
    if (json === lastSavedCameraJson) return;
    localStorage.setItem(cameraAutosaveKey(activeMapId), json);
    lastSavedCameraJson = json;
  } catch { /* storage full/blocked: camera restore is best-effort */ }
}
function flushCameraSave() {
  if (!cameraSaveTimer) return;
  clearTimeout(cameraSaveTimer);
  saveCameraPosition();
}
function restoreCameraPosition(mapId) {
  clearTimeout(cameraSaveTimer);
  cameraSaveTimer = null;
  try {
    const raw = localStorage.getItem(cameraAutosaveKey(mapId));
    if (!raw) return false;
    const s = JSON.parse(raw);
    if (!s || typeof s !== "object") return false;
    const num = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
    cam.target.set(num(s.x, cam.target.x), num(s.y, cam.target.y), num(s.z, cam.target.z));
    cam.azimuth = num(s.azimuth, cam.azimuth);
    cam.elevation = THREE.MathUtils.clamp(num(s.elevation, cam.elevation), 0.25, 1.45);
    cam.halfH = THREE.MathUtils.clamp(num(s.halfH, cam.halfH), CAMERA_MIN_HALF_H, CAMERA_MAX_HALF_H);
    lastSavedCameraJson = JSON.stringify(cameraState());
    lastSeenCameraJson = lastSavedCameraJson;
    return true;
  } catch { return false; }
}
addEventListener("pagehide", flushCameraSave);
let lastShadowX = 1e9, lastShadowZ = 1e9;
const MOTION_SETTLE_MS = 120;
let wheelPreviewUntil = 0, dragPreviewUntil = 0, showingMotionPreview = false;
const isCameraDrag = () => drag?.mode === "pan" || drag?.mode === "orbit";
function updateCamera() {
  const w = canvas.clientWidth || innerWidth;
  const h = canvas.clientHeight || innerHeight;
  const aspect = w / Math.max(1, h);
  const c = view.camera;
  c.left = -cam.halfH * aspect; c.right = cam.halfH * aspect;
  c.top = cam.halfH; c.bottom = -cam.halfH;
  c.updateProjectionMatrix();
  const dist = 260;
  c.position.set(
    cam.target.x + dist * Math.cos(cam.elevation) * Math.sin(cam.azimuth),
    cam.target.y + dist * Math.sin(cam.elevation),
    cam.target.z + dist * Math.cos(cam.elevation) * Math.cos(cam.azimuth)
  );
  c.lookAt(cam.target);
}
function updateEditorShadows() {
  view.sunLight.position.set(cam.target.x - 44, 72, cam.target.z + 42);
  view.sunLight.target.position.copy(cam.target);
  view.sunLight.target.updateMatrixWorld();
  if (Math.abs(cam.target.x - lastShadowX) > 2 || Math.abs(cam.target.z - lastShadowZ) > 2) {
    lastShadowX = cam.target.x; lastShadowZ = cam.target.z;
    view.requestShadowUpdate();
  }
}
function setView(name) {
  if (name === "overview") Object.assign(cam, { azimuth: 0.08, elevation: 0.72, halfH: 76 });
  if (name === "iso") Object.assign(cam, { azimuth: Math.PI / 4, elevation: 0.72, halfH: 22 });
  if (name === "top") Object.assign(cam, { azimuth: 0, elevation: 1.45, halfH: 42 });
  if (name === "overview") cam.target.set(0, 0, 2);
}

// ---------- selection ----------
const selection = new Set();
let helpers = [];
const selectionBoundsMatrix = new THREE.Matrix4();
function clearSelection() { selection.clear(); refreshSelectionUI(); }
function clearActiveSelection() {
  if (editorMode === "roads") roadEditor.clearSelection();
  else if (editorMode === "objects" || editorMode === "foliage") clearSelection();
}
function lotIdsFor(rec) {
  if (!$("chkLot").checked || !rec.lotId) return [rec.id];
  return [...records.values()]
    .filter((r) => r.lotId === rec.lotId && !r.deleted)
    .map((r) => r.id);
}
function selectRecord(rec, { additive = false, lot = true } = {}) {
  if (editorMode === "foliage" && !isFoliageEditable(rec)) return;
  const ids = lot && editorMode !== "foliage" ? lotIdsFor(rec) : [rec.id];
  if (!additive) selection.clear();
  for (const id of ids) selection.add(id);
  refreshSelectionUI();
}
function selectObjectsInScreenRect(rect, additive = true) {
  if (!additive) selection.clear();
  const p = new THREE.Vector3();
  for (const rec of records.values()) {
    if (rec.deleted || !rec.obj.visible || editorMode === "foliage" && !isFoliageEditable(rec)) continue;
    p.set(rec.obj.position.x, rec.obj.position.y, rec.obj.position.z).project(view.camera);
    const sx = (p.x + 1) * 0.5 * canvas.clientWidth + canvas.getBoundingClientRect().left;
    const sy = (1 - p.y) * 0.5 * canvas.clientHeight + canvas.getBoundingClientRect().top;
    if (p.z >= -1 && p.z <= 1 && sx >= rect.left && sx <= rect.right && sy >= rect.top && sy <= rect.bottom) {
      for (const id of editorMode === "foliage" ? [rec.id] : lotIdsFor(rec)) selection.add(id);
    }
  }
  refreshSelectionUI();
}
function selectRoadVerticesInScreenRect(rect, additive = true) {
  const bounds = canvas.getBoundingClientRect();
  const q = new THREE.Vector3();
  const hits = [];
  for (const road of currentRoads.paths || []) {
    const pts = road.points || [];
    for (let i = 0; i < pts.length; i++) {
      q.set(pts[i][0], 0.48, pts[i][1]).project(view.camera);
      if (q.z < -1 || q.z > 1) continue;
      const sx = (q.x + 1) * 0.5 * canvas.clientWidth + bounds.left;
      const sy = (1 - q.y) * 0.5 * canvas.clientHeight + bounds.top;
      if (sx >= rect.left && sx <= rect.right && sy >= rect.top && sy <= rect.bottom) {
        hits.push({ roadId: road.id, nodeIndex: i });
      }
    }
  }
  roadEditor.selectNodes(hits, { additive });
}
// Selecting a building implicitly selects its child cars (home -> parking spot
// -> car), so moving / rotating / scaling / deleting a home takes them along.
function selectedRecords() {
  const out = new Map();
  for (const id of selection) {
    const r = records.get(id);
    if (r && !r.deleted) out.set(r.id, r);
  }
  for (const r of [...out.values()]) {
    for (const c of records.values()) {
      if (!c.deleted && c.parentId === r.id) out.set(c.id, c);
    }
  }
  return [...out.values()];
}
function selectionCenter() {
  const recs = selectedRecords();
  if (!recs.length) return null;
  const c = new THREE.Vector3();
  for (const r of recs) c.add(r.obj.position);
  return c.multiplyScalar(1 / recs.length);
}

// ---------- transform gizmo (move arrows + rotation ring) ----------
const GIZMO_AXIS_DIR = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
};
const gizmo = new THREE.Group();
const gizmoBoundsTop = new THREE.Vector3();
const gizmoUnitBox = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
const gizmoBox = new THREE.Box3();
const gizmoGroupBounds = new THREE.Box3();
gizmo.visible = false;
const gizmoHandles = []; // { axis, hit, mats, color }
{
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0, depthWrite: false, colorWrite: false, depthTest: false,
  });
  const addPart = (mesh) => {
    mesh.renderOrder = 999;
    mesh.frustumCulled = false;
    gizmo.add(mesh);
    return mesh;
  };
  for (const [axis, dir, color] of [
    ["x", GIZMO_AXIS_DIR.x, 0xff5a4e],
    ["y", GIZMO_AXIS_DIR.y, 0x51d88a],
    ["z", GIZMO_AXIS_DIR.z, 0x4ea8ff],
  ]) {
    const mat = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 });
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const shaft = addPart(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 8), mat));
    shaft.quaternion.copy(quat);
    shaft.position.copy(dir).multiplyScalar(0.5);
    const tip = addPart(new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 12), mat));
    tip.quaternion.copy(quat);
    tip.position.copy(dir).multiplyScalar(1.1);
    const hit = addPart(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.3, 8), hitMat));
    hit.quaternion.copy(quat);
    hit.position.copy(dir).multiplyScalar(0.58);
    hit.userData.gizmoAxis = axis;
    gizmoHandles.push({ axis, hit, mats: [mat], color });
  }
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xf6c667, depthTest: false, transparent: true, opacity: 0.95 });
  const ring = addPart(new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.038, 8, 72), ringMat));
  ring.rotation.x = Math.PI / 2;
  const ringHit = addPart(new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.11, 8, 48), hitMat));
  ringHit.rotation.x = Math.PI / 2;
  ringHit.userData.gizmoAxis = "rot";
  gizmoHandles.push({ axis: "rot", hit: ringHit, mats: [ringMat], color: 0xf6c667 });
  const centerDot = addPart(new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.95 })
  ));
  centerDot.position.set(0, 0, 0);
}
view.scene.add(gizmo);
let gizmoHover = null;
function setGizmoHover(axis) {
  if (gizmoHover === axis) return;
  gizmoHover = axis;
  for (const h of gizmoHandles) {
    for (const m of h.mats) m.color.set(axis === h.axis ? 0xffffff : h.color);
  }
  canvas.style.cursor = axis ? "grab" : "";
  needsRender = true;
}
function updateGizmo() {
  const anchor = (editorMode === "objects" || editorMode === "foliage") && !placing && !foliageBrushing && !beachPropBrushing
    ? (helpers.length ? gizmoBoundsTop : selectionCenter()) : null;
  gizmo.visible = Boolean(anchor) && buildingMenu.hidden;
  if (!anchor) { setGizmoHover(null); return; }
  gizmo.position.copy(anchor);
  gizmo.scale.setScalar(THREE.MathUtils.clamp(cam.halfH * 0.085, 0.65, 5));
}
function pickGizmo(e) {
  if (!gizmo.visible) return null;
  gizmo.updateMatrixWorld(true);
  raycaster.setFromCamera(pointerNDC(e), view.camera);
  const hits = raycaster.intersectObjects(gizmoHandles.map((h) => h.hit), false);
  if (!hits.length) return null;
  // Arrows win where they cross the ring; the ring is grabbed everywhere else.
  const arrow = hits.find((h) => h.object.userData.gizmoAxis !== "rot");
  return (arrow || hits[0]).object.userData.gizmoAxis;
}
// Parameter t of the point on the axis line (center + dir*t) closest to the pointer ray.
function gizmoAxisParam(e, center, dir) {
  raycaster.setFromCamera(pointerNDC(e), view.camera);
  const ro = raycaster.ray.origin, rd = raycaster.ray.direction;
  const rel = new THREE.Vector3().subVectors(ro, center);
  const b = rd.dot(dir), d = rd.dot(rel), f = dir.dot(rel);
  const denom = 1 - b * b;
  if (Math.abs(denom) < 1e-6) return null;
  return (f - b * d) / denom;
}
function gizmoRingAngle(e, center) {
  raycaster.setFromCamera(pointerNDC(e), view.camera);
  const p = new THREE.Vector3();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -center.y);
  if (!raycaster.ray.intersectPlane(plane, p)) return null;
  return Math.atan2(p.z - center.z, p.x - center.x);
}
let padLand;
const pendingPads = new Set();
const warningMaterial = new THREE.MeshBasicMaterial({
  color: 0xff4136, transparent: true, opacity: 0.48, depthTest: false, depthWrite: false,
});
let warningMesh, padTarget;

function registerPads(rec) {
  if (!rec.obj.userData.groundPad && !rec.obj.userData.modelScale) return;
  rec.pads = padMeshes(rec.obj);
  pendingPads.add(rec);
}

function refreshPads(rec) {
  pendingPads.delete(rec);
  if (!rec.pads?.length || rec.deleted || !rec.obj.parent) return;
  const owner = rec.source === "default" && records.get(rec.lotId);
  const options = rec.pad ?? owner?.pad;
  rec.trimmed = siteGround
    ? fitSitePads(rec.pads, siteGround, rec.id, rec.lotId, options, {terrain: currentTerrain})
    : updatePads(rec.pads, padLand, options, {terrain: currentTerrain});
}

function rebuildGround(state) {
  fenceEditor.reset();
  const ground = resolveMapGround(state);
  const reuse = ground && ground === siteGround;
  if (!reuse && derivedGround) disposeGroundLayer(derivedGround.layer);
  siteGround = ground;
  if (!reuse) for (const rec of records.values()) if (rec.foundation === "flatten") rec.obj._gradeTerrain = null;
  if (!ground) {
    derivedGround = standaloneTerraces(state);
    if (derivedGround) view.scene.add(derivedGround.layer);
    $("groundIssues").hidden = true;
    refreshAllPads();
    return;
  }
  if (!reuse) {
    derivedGround = createGroundLayer(state, ground);
    view.scene.add(derivedGround.layer);
  }
  refreshAllPads();
  for (const rec of records.values()) {
    if (!rec.deleted && rec.source !== "default") rec.obj.visible = !derivedGround.replaced.has(rec.id);
  }
  const issues = ground.diagnostics.filter(d => records.has(d.objectId))
    .sort((a,b) => Number(b.severity === "warning") - Number(a.severity === "warning"));
  const button = $("groundIssues");
  let index = 0;
  button.hidden = !issues.length;
  button.textContent = "Ground (" + issues.length + ")";
  button.title = "Select the next affected object";
  button.onclick = () => {
    const issue = issues[index++ % issues.length];
    const rec = records.get(issue.objectId);
    selectRecord(rec, {lot:false});
    focusSelection();
    button.title = rec.name + " — " + issue.message;
    setStatus(button.title);
  };
  needsRender = true;
}

function refreshAllPads() {
  for (const rec of records.values()) if (rec.pads) refreshPads(rec);
}

function refreshPadInspector(recs) {
  if (warningMesh) {
    view.scene.remove(warningMesh);
    warningMesh.geometry.dispose();
    warningMesh = null;
  }
  padTarget = null;
  $("padPanel").hidden = true;
  for (const rec of recs) if (rec.pads) refreshPads(rec);
  const buildings = recs.filter(r => r.obj.userData.modelScale);
  if (buildings.length > 1) return;
  const target = buildings[0] ?? (recs.length === 1 && recs[0].pads?.length ? recs[0] : null);
  if (!target) return;
  const members = target.source === "default" && target.obj.userData.isBuilding
    ? [...records.values()].filter(r => r.lotId === target.id && !r.deleted && r.pads?.length)
    : [target].filter(r => r.pads?.length);
  const water = unsupportedArea(target.obj, padLand);
  const owner = siteGround?.getOwner(target.id);
  const canConnect = owner?.type === "building" && target.pad?.mode !== "original";
  if (!members.length && !water && !canConnect) return;
  $("drivewayField").hidden = !canConnect;
  $("autoDriveway").checked = owner?.override?.driveway !== false;
  padTarget = target;
  $("padPanel").hidden = false;
  $("padFields").hidden = !members.length;
  const p = normalizePad(target.pad);
  $("padMode").value = p.mode;
  $("padSetback").value = p.setback;
  $("padSetback").disabled = p.mode !== "auto";
  $("padWidth").value = Math.round(p.width*100);
  $("padDepth").value = Math.round(p.depth*100);
  $("padX").value = p.x;
  $("padZ").value = p.z;
  const status = $("padStatus");
  const trimmed = members.some(r => r.trimmed);
  status.style.color = water ? "#ff9285" : trimmed ? "#f6c667" : "#90dfa2";
  status.textContent = water ? "Building footprint extends over water" :
    canConnect && owner.override?.driveway !== false && !owner.driveway ? "No clear driveway to street" :
    trimmed ? "Pad clipped to available ground" : p.mode === "hidden" ? "Base pad hidden" :
    p.mode === "original" ? "Shore clipping off" : "Pad within land";
  if (water) {
    warningMesh = new THREE.Mesh(water, warningMaterial);
    warningMesh.renderOrder = 999;
    view.scene.add(warningMesh);
  }
}

$("autoDriveway").addEventListener("change", () => {
  if (!padTarget) return;
  const objectId = padTarget.id;
  const overrides = [...(groundSettings?.overrides ?? [])];
  const index = overrides.findLastIndex(o => o.objectId === objectId);
  const next = {...overrides[index], objectId};
  if ($("autoDriveway").checked) delete next.driveway;
  else next.driveway = false;
  if (index >= 0) overrides.splice(index, 1);
  if (Object.keys(next).length > 1) overrides.push(next);
  groundSettings = {...groundSettings, overrides};
  pushHistory();
  refreshPadInspector(selectedRecords());
});

$("padFields").addEventListener("change", () => {
  if (!padTarget) return;
  padTarget.pad = normalizePad({
    mode: $("padMode").value, setback: $("padSetback").valueAsNumber,
    width: $("padWidth").valueAsNumber/100, depth: $("padDepth").valueAsNumber/100,
    x: $("padX").valueAsNumber, z: $("padZ").valueAsNumber,
  });
  for (const r of records.values()) if (r.lotId === padTarget.id) refreshPads(r);
  refreshInspectorValues();
  pushHistory();
});

let toolBuilding = null;
const toolsBar = $("buildingTools"), buildingMenu = $("buildingMenu");
const propParts = new Map();
const propOutline = new THREE.Box3Helper(new THREE.Box3(), 0x65ebff);
propOutline.material.depthTest = false;
propOutline.material.depthWrite = false;
propOutline.renderOrder = 1000;
propOutline.visible = false;
view.scene.add(propOutline);
let propDrag = null, selectedProp = null, outlinedProp = null;

function outlineProp(id) {
  if (outlinedProp === id && !propDrag) return;
  outlinedProp = id;
  propOutline.visible = !!id;
  propOutline.box.makeEmpty();
  for (const part of propParts.get(id) || []) propOutline.box.expandByObject(part);
  needsRender = true;
}

function clearPropSelection() {
  if (propDrag) finishPropDrag(false);
  selectedProp = null;
  outlineProp(null);
  propParts.clear();
  $("resetProp").hidden = true;
  canvas.style.cursor = "";
}

function pickBuildingProp(e) {
  raycaster.setFromCamera(pointerNDC(e), view.camera);
  // A porch railing or roof can be in front of a chair. Pick the closest
  // editable part along the ray and show its outline through the structure.
  const hits = raycaster.intersectObject(toolBuilding.obj, true);
  for (const hit of hits) {
    for (let node = hit.object; node; node = node.parent) {
      const id = node.userData.buildingProp;
      if (propParts.has(id)) return { id, point: hit.point };
    }
  }
  return hits.length ? { id: null } : null;
}

function beginPropDrag(e) {
  const hit = pickBuildingProp(e);
  if (!hit) return false;
  if (!hit.id) {
    // A missed click on the shell must not start dragging the entire lot.
    selectedProp = null;
    outlineProp(null);
    $("resetProp").hidden = true;
    return true;
  }
  selectedProp = hit.id;
  $("resetProp").hidden = !toolBuilding.propOffsets?.[hit.id];
  const parts = propParts.get(hit.id);
  const parent = parts[0].parent;
  propDrag = {
    pointerId: e.pointerId, parent, id: hit.id,
    plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -hit.point.y),
    start: parent.worldToLocal(hit.point.clone()),
    origins: parts.map(part => [part, part.position.clone()]),
    x: e.clientX, y: e.clientY, delta: new THREE.Vector3(),
  };
  outlineProp(hit.id);
  canvas.style.cursor = "grabbing";
  return true;
}

function moveBuildingProp(e) {
  const d = propDrag;
  if (d.pointerId !== e.pointerId) return;
  raycaster.setFromCamera(pointerNDC(e), view.camera);
  const point = raycaster.ray.intersectPlane(d.plane, new THREE.Vector3());
  if (!point) return;
  // Transform the pointer delta into the building's frame, including scale and yaw.
  d.delta.copy(d.parent.worldToLocal(point)).sub(d.start);
  d.delta.y = 0;
  if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 3) d.delta.set(0, 0, 0);
  for (const [part, origin] of d.origins) part.position.copy(origin).add(d.delta);
  outlineProp(d.id);
  view.requestShadowUpdate();
}

function finishPropDrag(commit) {
  const d = propDrag;
  if (!d) return;
  canvas.style.cursor = "";
  if (!commit || !d.delta.lengthSq()) {
    for (const [part, origin] of d.origins) part.position.copy(origin);
    outlineProp(d.id);
    propDrag = null;
    return;
  }
  propDrag = null;
  const rec = toolBuilding;
  const [x, z] = rec.propOffsets?.[d.id] ?? [0, 0];
  rec.propOffsets = { ...rec.propOffsets, [d.id]: [x + d.delta.x, z + d.delta.z] };
  motionPreview.invalidateBounds(rec.obj);
  brushObjectsChanged = true;
  pushHistory({ refreshGround: false });
  refreshSelectionUI();
  selectedProp = d.id;
  outlineProp(d.id);
  $("resetProp").hidden = false;
  positionBuildingTools();
}

$("resetProp").onclick = () => {
  const rec = toolBuilding;
  const offsets = { ...rec.propOffsets };
  delete offsets[selectedProp];
  replaceBuilding(rec, { ...rec, propOffsets: Object.keys(offsets).length ? offsets : undefined });
  pushHistory({ refreshGround: false });
  refreshSelectionUI();
};
canvas.addEventListener("lostpointercapture", e => {
  if (propDrag?.pointerId === e.pointerId) finishPropDrag(false);
});
canvas.addEventListener("pointerleave", () => {
  if (!propDrag && !buildingMenu.hidden) outlineProp(selectedProp);
});

function syncQuickInterior() {
  $("quickInterior").checked = $("chkBuildingInterior").checked;
  const type = $("quickInteriorType");
  if (!type.options.length) type.innerHTML = $("selBuildingInterior").innerHTML;
  type.value = $("selBuildingInterior").value;
  type.hidden = !$("quickInterior").checked;
}
function showBuildingMenu(open) {
  const opening = open && buildingMenu.hidden;
  if (!open && buildingMenu.hidden) return;
  buildingMenu.hidden = !open;
  $("editBuilding").setAttribute("aria-expanded", String(open));
  clearPropSelection();
  const rec = toolBuilding;
  if (!open) {
    if (rec?.obj.parent && !editableBatches.has(rec.obj) && selectedRecipe(rec)) batchRecord(rec);
    needsRender = true;
    return;
  }
  // Only the building being edited needs separate meshes for direct picking.
  if (opening && selectedRecipe(rec)) {
    replaceBuilding(rec, rec);
    refreshSelectionUI();
    return;
  }
  rec.obj.traverse(node => {
    const id = node.userData.buildingProp;
    if (!id) return;
    if (!propParts.has(id)) propParts.set(id, []);
    propParts.get(id).push(node);
  });
  $("propHint").hidden = !propParts.size;
  const options = buildingOptions(selectedRecipe(rec), rec.obj.userData.trailerProps);
  $("buildingMenuTitle").textContent = (propParts.size || Object.keys(options).length) ? "Architecture & props" : "Building interior";
  $("buildingOptions").replaceChildren(...Object.entries(options).map(([key, checked]) => {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = checked;
    input.onchange = () => {
      replaceBuilding(rec, { ...rec, buildingProps: { ...rec.buildingProps, [key]: input.checked } });
      pushHistory();
      refreshSelectionUI();
    };
    label.append(input, PROP_NAMES[key]);
    return label;
  }));
  syncQuickInterior();
  positionBuildingTools();
}
function refreshBuildingTools(rec) {
  if (rec !== toolBuilding) showBuildingMenu(false);
  toolBuilding = rec;
  if (rec) {
    $("randomBuilding").disabled = !randomBuildingGroup(rec);
    if (!buildingMenu.hidden) showBuildingMenu(true);
  }
  positionBuildingTools();
}

const toolPoint = new THREE.Vector3();
function positionBuildingTools() {
  const helper = toolBuilding && helpers.find(h => h.obj === toolBuilding.obj);
  if (!helper || editorMode !== "objects" || placing) { toolsBar.hidden = true; return; }
  // Use the upper-left projected corner of the oriented roof bounds.
  const w = canvas.clientWidth, h = canvas.clientHeight;
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  let x, y, score = Infinity;
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const p = toolPoint.set(a, 1, b).applyMatrix4(helper.box.matrix).project(view.camera);
    const px = (1 + p.x) * w / 2, py = (1 - p.y) * h / 2;
    left = Math.min(left, px); right = Math.max(right, px);
    top = Math.min(top, py); bottom = Math.max(bottom, py);
    if (px + py < score) { x = px; y = py; score = px + py; }
  }
  toolsBar.hidden = right < 0 || bottom < 0 || left > w || top > h;
  if (toolsBar.hidden) return;
  const minX = $("palette").offsetWidth + 6, maxX = w - $("right").offsetWidth - 6;
  const minY = $("topbar").getBoundingClientRect().bottom + 5;
  x = Math.max(minX, Math.min(maxX - 70, x + Math.min(42, (right - left) * .06)));
  y = Math.max(minY, Math.min(h - 48, y - 42));
  toolsBar.style.left = Math.round(x) + "px";
  toolsBar.style.top = Math.round(y) + "px";
  if (!buildingMenu.hidden) {
    // Prefer the open side of the lot. At close zoom use the side rail.
    const spaceLeft = left - 18, spaceRight = w - right - 18;
    const fitsLeft = spaceLeft >= 258, fitsRight = spaceRight >= 258;
    const onRight = fitsLeft && fitsRight ? maxX - right >= left - minX : spaceRight >= spaceLeft;
    const menuW = Math.max(174, Math.min(258, Math.floor(onRight ? spaceRight : spaceLeft)));
    buildingMenu.style.width = menuW + "px";
    $("buildingOptions").style.gridTemplateColumns = menuW < 245 ? "1fr" : "1fr 1fr";
    const beside = onRight ? right + 12 : left - menuW - 12;
    const menuX = Math.max(6, Math.min(w - menuW - 6, beside));
    buildingMenu.style.left = Math.round(menuX - x) + "px";
    buildingMenu.style.maxHeight = Math.max(100, h - minY - 12) + "px";
    const menuY = Math.max(minY, Math.min(top, h - buildingMenu.offsetHeight - 10));
    buildingMenu.style.top = Math.round(menuY - y) + "px";
  }
}

$("editBuilding").onclick = () => showBuildingMenu(buildingMenu.hidden);
// Use the existing seed format: save/reload, undo, and gameplay already replay it.
function randomRecipeGroup(recipe) {
  if (!recipe || recipe.npcProperty) return null;
  if (["family", "stilt", "trailer", "rich"].includes(recipe.category)) return "house";
  if (recipe.archetype === "roadsideStand" || recipe.archetype === "donutShop") return "shop";
  if (recipe.archetype === "commercialHall" &&
      recipe.category !== "marina" && recipe.commercial?.variant !== "boatShed") return "shop";
  if (!recipe.category && ["bungalow", "porchCottage", "stiltHouse", "mobileHome"].includes(recipe.archetype)) return "house";
  return null;
}

function randomBuildingGroup(rec) {
  if (!rec || npcPropertyForAssetType(rec.assetType) ||
      baseBuildingRecipes.get(rec.cloneFrom || rec.id)?.npcProperty) return null;
  return randomRecipeGroup(selectedRecipe(rec));
}

$("randomBuilding").onclick = () => {
  const rec = toolBuilding;
  const group = randomBuildingGroup(rec);
  if (!group) return;
  const previous = selectedRecipe(rec);
  const currentSeed = rec.source === "added" ? rec.seed : rec.randomBuildingSeed;
  const currentSign = recipeSignText(previous);
  const randomAsset = assetByType.get("house:randomAny");
  let seed = randomBuildingSeed();
  let found = false;
  for (let attempt = 0; attempt < 128; attempt++, seed = (seed - 1 + 7919) % 99998 + 1) {
    if (seed === currentSeed) continue;
    const candidate = randomAsset.recipe(seed);
    if (randomRecipeGroup(candidate) !== group) continue;
    if (group === "shop" && currentSign && recipeSignText(candidate) === currentSign) continue;
    found = true;
    break;
  }
  if (!found) return;
  const settings = rec.source === "added" ? { assetType: randomAsset.type, seed } : { randomBuildingSeed: seed };
  const autoName = rec.name === assetByType.get(rec.assetType)?.label || rec.name === rec.obj.name;
  replaceBuilding(rec, settings);
  if (rec.source === "added" && autoName) rec.name = rec.obj.name;
  pushHistory();
  refreshList();
  refreshSelectionUI();
};
$("quickInterior").onchange = () => {
  $("chkBuildingInterior").checked = $("quickInterior").checked;
  updateSelectedInteriorFromUI();
};
$("quickInteriorType").onchange = () => {
  $("selBuildingInterior").value = $("quickInteriorType").value;
  updateSelectedInteriorFromUI();
};
document.addEventListener("pointerdown", e => {
  if (!buildingMenu.hidden && e.target !== canvas && !toolsBar.contains(e.target)) showBuildingMenu(false);
});
window.addEventListener("keydown", e => {
  if (e.key === "Escape" && !buildingMenu.hidden) {
    e.stopImmediatePropagation();
    showBuildingMenu(false);
  }
}, true);

function selectedRecipe(rec, settings = rec) {
  if (rec.source === "added") {
    const base = assetByType.get(settings.assetType ?? rec.assetType)?.recipe?.(settings.seed ?? rec.seed ?? 1);
    return base && withBuildingProps(base, settings.buildingProps, settings.propOffsets);
  }
  const base = baseBuildingRecipes.get(rec.cloneFrom || rec.id);
  return base && lotRecipe(base, settings);
}

function replaceBuilding(rec, settings) {
  const recipe = selectedRecipe(rec, settings);
  if (!recipe) return;
  const previous = rec.obj;
  const transform = snapshotMapTransform(previous);
  const { group, dispose } = buildProceduralHouse(recipe);
  buildingDisposers.set(group, dispose);
  group.position.fromArray(transform.pos);
  group.rotation.y = transform.rotY;
  group.scale.multiplyScalar(transform.scale);
  group.visible = previous.visible;
  group.userData.editorId = rec.id;
  group.userData.isBuilding = true;
  if (rec.roadGen) group.userData.roadGen = rec.roadGen;
  if (rec.source === "default") {
    group.userData.stableId = rec.id;
    group.userData.lotId = rec.lotId;
  }
  pendingPads.delete(rec);
  editableRoot.remove(previous);
  if (previous !== defaultObjects.get(rec.id)) disposeRecordBatch(previous);
  editableRoot.add(group);
  rec.obj = group;
  rec.buildingProps = settings.buildingProps;
  rec.propOffsets = settings.propOffsets;
  rec.randomBuildingSeed = settings.randomBuildingSeed;
  if (rec.source === "added") {
    rec.assetType = settings.assetType ?? rec.assetType;
    rec.seed = settings.seed ?? rec.seed;
  }
  rec.pads = null;
  registerPads(rec);
  if (rec !== toolBuilding || buildingMenu.hidden) batchRecord(rec);
  brushObjectsChanged = true;
}

function selectedInteriorBuilding(recs = selectedRecords()) {
  const buildings = recs.filter((rec) => rec.category === "building" || rec.obj.userData.isBuilding);
  return buildings.length === 1 ? buildings[0] : null;
}

function refreshBuildingInteriorUI(rec) {
  $("buildingInteriorControls").hidden = !rec;
  if (!rec) return;
  const base = baseBuildingRecipes.get(rec.cloneFrom || rec.id);
  const recipe = rec.randomBuildingSeed ? lotRecipe(base, rec) : base;
  const automatic = rec.source === "added"
    ? interiorTypeForAnchor(getAssetApproxSize(rec.assetType, rec.seed))
    : recipe && interiorTypeForAnchor({
      presetKey: presetKeysByRecipe.get(recipe), category: recipe.category,
      archetype: recipe.archetype, signText: recipeSignText(recipe),
    });
  const enabled = rec.interior?.enabled ?? Boolean(automatic);
  $("chkBuildingInterior").checked = enabled;
  $("buildingInteriorOptions").hidden = !enabled;
  $("selBuildingInterior").disabled = !enabled;
  $("selBuildingInterior").value = rec.interior?.type || automatic || defaultInteriorType;
}

function refreshSelectionUI() {
  refreshPadInspector(selectedRecords());
  for (const { box } of helpers) { view.scene.remove(box); box.dispose(); }
  helpers = [];
  for (const { obj } of selectedRecords()) {
    // The motion preview already caches the model extents in object space.
    // Keep this helper outside the object tree so it never gets picked or batched.
    const { empty, center, size } = motionPreview.bounds(obj);
    if (empty) continue;
    const box = new THREE.Box3Helper(new THREE.Box3().setFromCenterAndSize(center, size), 0xf6c667);
    box.material.depthTest = false;
    box.material.depthWrite = false;
    box.renderOrder = 998;
    box.matrixAutoUpdate = false;
    const localMatrix = new THREE.Matrix4().makeScale(size.x / 2, size.y / 2, size.z / 2).setPosition(center);
    helpers.push({ obj, box, localMatrix });
    view.scene.add(box);
  }
  updateSelectionBounds();
  needsRender = true;
  const recs = selectedRecords();
  $("transformWrap").hidden = !recs.length;
  const building = recs.length === 1 && (recs[0].category === "building" || recs[0].obj.userData.isBuilding || recs[0].obj.userData.modelScale);
  const interiorBuilding = selectedInteriorBuilding(recs);
  refreshBuildingInteriorUI(interiorBuilding);
  refreshBuildingTools(interiorBuilding);
  $("foundationControls").hidden = !building;
  $("garageControls").hidden = !building;
  if (building) {
    $("btnFoundationRaise").classList.toggle("active", recs[0].foundation !== "flatten");
    $("btnFoundationFlatten").classList.toggle("active", recs[0].foundation === "flatten");
    const g = recs[0].garage;
    const enabled = Boolean(g?.enabled);
    $("chkGarageEnabled").checked = enabled;
    $("garageOptionsBody").hidden = !enabled;
    $("chkGarageBuyable").checked = g?.buyable !== undefined ? Boolean(g.buyable) : true;
    $("inGarageLabel").value = g?.label || recs[0].name || "Garage";
    $("inGaragePrice").value = Number.isFinite(g?.price) ? g.price : 2500;
    $("inGaragePrice").disabled = !$("chkGarageBuyable").checked;
    $("inGarageCapacity").value = Number.isFinite(g?.capacity) ? g.capacity : 4;
    $("inGarageDoorX").value = Array.isArray(g?.doorOffset) ? g.doorOffset[0] : 0;
    $("inGarageDoorZ").value = Array.isArray(g?.doorOffset) ? g.doorOffset[1] : 6.5;
    $("inGarageSpawnX").value = Array.isArray(g?.spawnOffset) ? g.spawnOffset[0] : 0;
    $("inGarageSpawnZ").value = Array.isArray(g?.spawnOffset) ? g.spawnOffset[1] : 10.5;
    $("inGarageSpawnHeading").value = Number.isFinite(g?.spawnHeadingOffset)
      ? Math.round((g.spawnHeadingOffset * 180) / Math.PI)
      : 0;
    const kinds = Array.isArray(g?.allowedKinds) ? g.allowedKinds : ["car"];
    document.querySelectorAll(".chk-garage-kind").forEach((cb) => {
      cb.checked = kinds.includes(cb.value);
    });
  }
  if (!recs.length) {
    $("selName").textContent = "Nothing selected";
    $("selMeta").textContent = editorMode === "foliage" ? "Click a plant to select it." : "Click a house, tree, car or prop.";
    for (const id of ["inX", "inY", "inZ", "inRot", "inScale"]) $(id).value = "";
  } else {
    const primary = recs[0];
    $("selName").textContent = recs.length === 1 ? primary.name : `${recs.length} objects`;
    $("selMeta").textContent =
      `${CATEGORY_LABEL[primary.category] || primary.category} · ${primary.id}` +
      (recs.length > 1 ? ` · +${recs.length - 1} more (lot / multi-select)` : "") +
      (primary.source !== "default" ? " · added by you" : "");
    syncTransformInputs(true);
  }
  document.querySelectorAll("#objectList .item").forEach((el) => {
    el.classList.toggle("selected", selection.has(el.dataset.id));
  });
}
function updateSelectionBounds() {
  gizmoGroupBounds.makeEmpty();
  for (const { obj, box, localMatrix } of helpers) {
    obj.updateWorldMatrix(true, false);
    selectionBoundsMatrix.multiplyMatrices(obj.matrixWorld, localMatrix);
    if (!box.matrix.equals(selectionBoundsMatrix)) {
      box.matrix.copy(selectionBoundsMatrix);
      box.matrixWorldNeedsUpdate = true;
    }
    if (helpers.length === 1) {
      // Local top center follows the oriented selection box, not the object origin.
      gizmoBoundsTop.set(0, 1, 0).applyMatrix4(box.matrix);
    } else {
      gizmoGroupBounds.union(gizmoBox.copy(gizmoUnitBox).applyMatrix4(box.matrix));
    }
  }
  if (helpers.length > 1) {
    gizmoGroupBounds.getCenter(gizmoBoundsTop);
    gizmoBoundsTop.y = gizmoGroupBounds.max.y;
  }
  updateGizmo();
  positionBuildingTools();
}

function syncTransformInputs(force = false) {
  const recs = selectedRecords();
  if (!recs.length) return;
  const p = recs[0].obj;
  // Never overwrite the field being typed in — live input would fight the cursor.
  const set = (id, value) => { if (force || document.activeElement !== $(id)) $(id).value = value; };
  set("inX", p.position.x.toFixed(2));
  set("inY", p.position.y.toFixed(2));
  set("inZ", p.position.z.toFixed(2));
  const deg = THREE.MathUtils.radToDeg(p.rotation.y);
  set("inRot", Math.round(((deg % 360) + 360) % 360));
  set("inScale", p.scale.x.toFixed(2));
}
function refreshInspectorValues(force = false) {
  const recs = selectedRecords();
  refreshPadInspector(recs);
  if (!recs.length) { updateGizmo(); return; }
  syncTransformInputs(force);
  updateSelectionBounds();
}

// ---------- object list ----------
const objectButtons = new WeakMap();
function refreshList() {
  const q = $("inSearch").value.trim().toLowerCase();
  const cat = editorMode === "foliage" ? "" : $("selCategory").value;
  const list = $("objectList");
  const buttons = new Set();
  for (const rec of records.values()) {
    if (rec.deleted) continue;
    if (editorMode === "foliage" && !isFoliageEditable(rec)) continue;
    if (cat === "added" && rec.source === "default") continue;
    if (cat && cat !== "added" && rec.category !== cat) continue;
    if (q && !`${rec.name} ${rec.id}`.toLowerCase().includes(q)) continue;
    let btn = objectButtons.get(rec);
    if (!btn) {
      btn = document.createElement("button");
      btn.className = "item";
      btn.dataset.id = rec.id;
      btn.innerHTML = `<span></span><span>${CATEGORY_LABEL[rec.category] || rec.category}</span>`;
      btn.addEventListener("click", (e) => selectRecord(rec, { additive: e.shiftKey, lot: false }));
      btn.addEventListener("dblclick", () => { selectRecord(rec, { lot: false }); focusSelection(); });
      objectButtons.set(rec, btn);
    }
    btn.classList.toggle("selected", selection.has(rec.id));
    if (btn.firstChild.textContent !== rec.name) btn.firstChild.textContent = rec.name;
    buttons.add(btn);
  }
  // Keep unchanged rows in place when a stroke adds or removes a few trees.
  for (const child of [...list.children]) if (!buttons.has(child)) child.remove();
  let next = list.firstElementChild;
  for (const btn of buttons) {
    if (btn === next) next = next.nextElementSibling;
    else list.insertBefore(btn, next);
  }
  if (!buttons.size) list.innerHTML = `<div style="font-size:13px;color:#a9bacd;padding:8px">No objects match.</div>`;
}

// ---------- transforms on selection ----------
function rotateSelection(deg) {
  const recs = selectedRecords();
  const center = selectionCenter();
  if (!recs.length || !center) return false;
  const rad = THREE.MathUtils.degToRad(deg);
  const cos = Math.cos(rad), sin = Math.sin(rad);
  for (const r of recs) {
    const dx = r.obj.position.x - center.x;
    const dz = r.obj.position.z - center.z;
    r.obj.position.x = center.x + dx * cos - dz * sin;
    r.obj.position.z = center.z + dx * sin + dz * cos;
    r.obj.rotation.y -= rad;
  }
  refreshInspectorValues();
  return true;
}
function scaleSelection(factor) {
  const recs = selectedRecords();
  const center = selectionCenter();
  if (!recs.length || !center) return false;
  for (const r of recs) {
    r.obj.position.x = center.x + (r.obj.position.x - center.x) * factor;
    r.obj.position.z = center.z + (r.obj.position.z - center.z) * factor;
    r.obj.scale.setScalar(THREE.MathUtils.clamp(r.obj.scale.x * factor, 0.1, 5));
  }
  refreshInspectorValues();
  return true;
}
function nudgeSelection(dx, dz, dy = 0) {
  for (const r of selectedRecords()) {
    r.obj.position.x += dx; r.obj.position.y += dy; r.obj.position.z += dz;
  }
  refreshInspectorValues();
}
function deleteSelection() {
  const recs = selectedRecords();
  if (!recs.length) return;
  for (const r of recs) { r.deleted = true; r.obj.visible = false; }
  clearSelection(); refreshList(); pushHistory();
  setStatus(`Deleted ${recs.length} object(s). Undo brings them back.`);
}
function clearAllObjects() {
  const recs = [...records.values()].filter((r) => !r.deleted);
  const lineCount = groundSettings?.fenceLines?.length || 0;
  if (!recs.length && !lineCount) {
    setStatus("No objects to clear — terrain and roads are unchanged.");
    return;
  }
  for (const r of recs) { r.deleted = true; r.obj.visible = false; }
  if (lineCount) groundSettings = {...groundSettings, fenceLines: []};
  clearSelection(); refreshList(); pushHistory();
  setStatus(`Cleared ${recs.length + lineCount} object(s). Terrain and roads kept. Click Save File to save, or Undo to restore.`);
}
function clearAllCars() {
  const recs = [...records.values()].filter((r) => !r.deleted && r.category === "car");
  if (!recs.length) {
    setStatus("No cars to clear on this island.");
    return;
  }
  for (const r of recs) { r.deleted = true; r.obj.visible = false; }
  clearSelection(); refreshList(); pushHistory();
  setStatus(`Cleared ${recs.length} car(s). Buildings, terrain and roads kept. Click Save File to save, or Undo to restore.`);
}

function roadBuildingPool(mode, zoneId = null) {
  const buildingSections = ASSETS.filter((sec) => sec.items.some((item) => item.type.startsWith("house:")));
  const buildingsOnly = (items) => (items || []).filter((item) => item.category === "building" && !npcPropertyForAssetType(item.type));
  // Each broad district can share several compatible asset categories.
  if (zoneId) {
    const categories=ZONE_BY_ID[zoneId]?.pools ?? [];
    return buildingSections.filter(s=>categories.includes(s.categoryId)).flatMap(s=>buildingsOnly(s.items));
  }
  if (mode === "residential") {
    // All residential subgroups (family, stilt, trailer, rich).
    return buildingSections
      .filter((sec) => sec.zone === "residential")
      .flatMap((sec) => buildingsOnly(sec.items));
  }
  // Commerce: shops, commercial, hotel tourism and marina zoning.
  // Landmarks/civic/parking are placed by hand only.
  return buildingSections
    .filter((sec) => ["commercial", "tourism", "marina"].includes(sec.zone))
    .flatMap((sec) => buildingsOnly(sec.items));
}

// Default-spawned cars belong to default lots. When no live building is near
// one (lot deleted / replaced), it is parked in no spot, so it is removed.
function removeOrphanCars(maxDist = 14, near = null) {
  const live = [...records.values()].filter((r) => !r.deleted && r.category === "building");
  let n = 0;
  for (const rec of records.values()) {
    if (rec.deleted || rec.category !== "car" || rec.source !== "default") continue;
    const p = rec.obj.position;
    if(near&&!near.some(lot=>Math.hypot(p.x-lot.x,p.z-lot.z)<=maxDist))continue;
    if (live.some((b) => Math.hypot(b.obj.position.x - p.x, b.obj.position.z - p.z) < maxDist)) continue;
    rec.deleted = true; rec.obj.visible = false; n++;
  }
  return n;
}

// Driveway pads baked into a building (meshes tagged `userData.isDriveway`),
// as boxes in the building's local frame: { cx, cz, sx, sz }.
function drivewaysOf(obj) {
  obj.updateMatrixWorld(true);
  const inv = obj.matrixWorld.clone().invert();
  const out = [];
  obj.traverse((m) => {
    if (!m.isMesh || !m.visible || !m.userData?.isDriveway) return;
    const b = new THREE.Box3().setFromObject(m).applyMatrix4(inv);
    if (b.isEmpty()) return;
    out.push({ cx: (b.min.x + b.max.x) / 2, cz: (b.min.z + b.max.z) / 2, sx: b.max.x - b.min.x, sz: b.max.z - b.min.z });
  });
  return out;
}

// Best driveway pad (largest) a car of width `cw` x length `cl` fits on, plus
// the car heading (local to the building) that lines it up with the pad.
function pickDriveSpot(drives, cw, cl) {
  let best = null;
  for (const d of drives) {
    const alongX = d.sx >= d.sz;
    const long = alongX ? d.sx : d.sz;
    const short = alongX ? d.sz : d.sx;
    if (long < cl + 0.2 || short < cw + 0.2) continue;
    if (!best || long * short > best.area) {
      const flip = Math.random() < 0.5 ? 1 : -1;
      best = { cx: d.cx, cz: d.cz, area: long * short, heading: alongX ? flip * Math.PI / 2 : (flip > 0 ? 0 : Math.PI) };
    }
  }
  return best;
}

function footprintOf(obj) {
  const size = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
  return { w: Math.max(2, size.x), d: Math.max(2, size.z) };
}

function generateRoadBuildings(mode, { commit = true, append = false } = {}) {
  const road = roadEditor.getSelectedRoad();
  if (!road) {
    setStatus("Select a road first, then click Add Commerce or Add Residential.");
    return;
  }
  if (!editableRoot || !Array.isArray(road.points) || road.points.length < 2) return;
  const pool = roadBuildingPool(mode);
  if (!pool.length) {
    setStatus(mode === "commerce"
      ? "No non-house buildings are available in the palette."
      : "No houses are available in the palette.");
    return;
  }
  const samples = sampleRoadCurve(road.points, road.smooth, 2);
  if (samples.length < 2) return;

  // Pressing either button again re-randomizes this road only: clear the
  // buildings previously generated along it first. They are tagged via
  // `roadGen` ("<roadId>|<mode>"), so this also works after save/reload and
  // undo/redo. Buildings generated along other roads stay put.
  const roadGen = `${road.id}|${mode}`;
  const previous = [...records.values()].filter(
    (r) => !r.deleted && typeof r.roadGen === "string" && r.roadGen.split("|")[0] === road.id
  );
  // A district boundary can share a road. Re-rolling shops must not erase
  // houses on the other side of it, and filling gaps must not erase either.
  const cleared = append ? [] : previous.filter(r=>r.roadGen.split("|")[1]===mode &&
    ZONE_BY_ID[zoneAt(currentZones,r.obj.position.x,r.obj.position.z)]?.mode !== "reserved");
  for (const r of cleared) { r.deleted = true; r.obj.visible = false; }

  const spec = getRoadTypeSpec(road.type);
  const halfRoad = (spec.width + (getSidewalkSpec(road.sidewalk)?.extraWidth || 0)) / 2;
  const cfg = mode === "commerce"
    ? {
        setback: road.commerceSetback ?? ROAD_BUILDING_DEFAULTS.commerceSetback,
        gap: road.commerceSpacing ?? ROAD_BUILDING_DEFAULTS.commerceSpacing,
        label: "commercial (non-house)",
      }
    : {
        setback: road.homeSetback ?? ROAD_BUILDING_DEFAULTS.homeSetback,
        gap: road.homeSpacing ?? ROAD_BUILDING_DEFAULTS.homeSpacing,
        label: "residential house",
      };

  // Cumulative arc length along the sampled centerline.
  const cum = [0];
  for (let i = 1; i < samples.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(samples[i][0] - samples[i - 1][0], samples[i][1] - samples[i - 1][1]));
  }
  const totalLen = cum[cum.length - 1];
  const pointAt = (dist) => {
    let i = 1;
    while (i < cum.length - 1 && cum[i] < dist) i++;
    const segLen = cum[i] - cum[i - 1] || 1;
    const t = Math.max(0, Math.min(1, (dist - cum[i - 1]) / segLen));
    const a = samples[i - 1];
    const b = samples[i];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    return { x: a[0] + dx * t, z: a[1] + dz * t, tx: dx / len, tz: dz / len };
  };

  const islandPoly = getIslandPolygon({ terrain: currentTerrain, roads: currentRoads });
  const containsLot = (x, z, margin = 0) => currentTerrain.polygon
    ? onCustomLand(x, z, margin, currentTerrain)
    : isPointInPolygon2D(x, z, islandPoly) && distanceToPolygonEdges2D(x, z, islandPoly) > margin;
  const otherRoads = (Array.isArray(currentRoads.paths) ? currentRoads.paths : [])
    .filter((r) => r.id !== road.id)
    .map((r) => {
      const s = getRoadTypeSpec(r.type);
      return {
        samples: sampleRoadCurve(r.points, r.smooth, 3),
        half: (s.width + (getSidewalkSpec(r.sidewalk)?.extraWidth || 0)) / 2,
      };
    });
  const nearOtherRoad = (x, z, radius) =>
    otherRoads.some((r) => r.samples.some((p) => Math.hypot(x - p[0], z - p[1]) < r.half + radius * 0.7 + 1.5));

  // Existing buildings act as blockers so new lots don't overlap them.
  const blockers = [];
  for (const rec of records.values()) {
    if (rec.deleted || rec.category !== "building") continue;
    const fp = footprintOf(rec.obj);
    const ownLot = typeof rec.roadGen === "string" && rec.roadGen.split("|")[0] === road.id;
    blockers.push(ownLot
      ? { x: rec.obj.position.x, z: rec.obj.position.z, r: fp.w * 0.5, own: true }
      : { x: rec.obj.position.x, z: rec.obj.position.z, r: Math.hypot(fp.w, fp.d) * 0.375 });
  }

  const endMargin = 4;
  let placed = 0;
  let zonedPlaced = 0;
  let carsPlaced = 0;
  let skipped = 0;
  const carChance = mode === "commerce" ? 0.7 : 0.8;
  const carPoolName = mode === "commerce" ? "commercial" : "residential";
  const dropRecord = (c) => {
    if (!c) return;
    editableRoot.remove(c.rec.obj);
    records.delete(c.rec.id);
  };
  // Creates a (not yet positioned) car that fits a curbside spot in front of
  // a facade `facadeW` wide. Returns null when no suitable model fits.
  const makeLotCar = (facadeW, zoneId) => {
    for (let tries = 0; tries < 6; tries++) {
      const picked = pickWeightedVehicle(Math.random, { pool: carPoolName, zoneId });
      if (!picked) return null;
      const type = `car:${picked.modelId}`;
      if (!assetByType.has(type)) continue;
      const rec = addAssetObject(type, 1, null, null, roadGen);
      if (!rec) continue;
      const cfp = footprintOf(rec.obj);
      if (cfp.w <= 2.5 && cfp.d >= 3 && cfp.d <= 6.5 && cfp.d + 0.6 <= facadeW) {
        return { rec, modelId: picked.modelId, fp: { w: cfp.w, d: cfp.d } };
      }
      editableRoot.remove(rec.obj);
      records.delete(rec.id);
    }
    return null;
  };
  // Each side of the road gets its own cursor so both sides fill completely
  // (at 100% density there are no gaps along either side).
  for (const side of [-1, 1]) {
  let lastFacadeW = 0;
  let lastAssetType = null;
  let cursor = endMargin + Math.random() * 4;
  while (cursor < totalLen - endMargin && placed < 160) {
    const pt = pointAt(cursor);
    const px = -pt.tz * side;
    const pz = pt.tx * side;
    // Painted zoning: sample the zone under the estimated lot center.
    // Compatible zone -> only that category; zone for the other mode
    // (e.g. hotels paint + Add Residential) -> leave the lot empty;
    // unpainted -> full random pool as before.
    const estOffset = halfRoad + cfg.setback + 4;
    const lotZone = zoneAt(currentZones, pt.x + px * estOffset, pt.z + pz * estOffset);
    let lotPool = pool;
    if (lotZone) {
      if (ZONE_BY_ID[lotZone]?.mode !== mode) { skipped++; cursor += 6; continue; }
      lotPool = roadBuildingPool(mode, lotZone);
      if (!lotPool.length) { skipped++; cursor += 6; continue; }
    }
    const choices = lotPool.length > 1 && lastAssetType ? lotPool.filter((a) => a.type !== lastAssetType) : lotPool;
    const asset = choices[Math.floor(Math.random() * choices.length)];
    const seed = Math.floor(Math.random() * 100000) + 1;
    const rec = addAssetObject(asset.type, seed, null, null, roadGen);
    if (!rec) { skipped++; cursor += 8; continue; }
    const fp = footprintOf(rec.obj);
    const radius = Math.hypot(fp.w, fp.d) * 0.375;
    // Only place a car if the building has a driveway pad with room for it.
    const drives = drivewaysOf(rec.obj);
    // If the building's main driveway runs along local X (sx > sz), rotate it
    // 90 deg so the driveway is perpendicular to the road.
    const mainDrive = drives.reduce((best, d) => (!best || d.sx * d.sz > best.sx * best.sz ? d : best), null);
    const rotExtra = mainDrive && mainDrive.sx > mainDrive.sz ? Math.PI / 2 : 0;
    const lotW = rotExtra ? fp.d : fp.w;
    const lotD = rotExtra ? fp.w : fp.d;
    let carRec = drives.length && Math.random() < carChance ? makeLotCar(lotW, lotZone) : null;
    const driveSpot = carRec ? pickDriveSpot(drives, carRec.fp.w, carRec.fp.d) : null;
    if (carRec && !driveSpot) {
      dropRecord(carRec);
      carRec = null;
    }
    const offset = halfRoad + cfg.setback + lotD / 2;
    const x = pt.x + px * offset;
    const z = pt.z + pz * offset;
    rec.obj.position.set(x, rec.obj.position.y, z);
    rec.obj.rotation.y = Math.atan2(-px, -pz) + rotExtra; // front (+Z local) faces the road
    rec.original = snapshotTransform(rec.obj);

    // Own generated lots are checked by their along-road facade width so at
    // full density they can sit flush against each other with no empty gaps.
    const facadeRadius = lotW * 0.5;
    const ownPad = Math.min(0.6, cfg.gap * 0.1);
    const blocked = blockers.some((b) => {
      const r = b.own ? facadeRadius : radius;
      const pad = b.own ? ownPad : 1;
      return Math.hypot(x - b.x, z - b.z) < r + b.r + pad;
    });
    const onLand = containsLot(x, z, Math.min(radius, 2));
    const atLot=zoneAt(currentZones,x,z);
    const yaw=rec.obj.rotation.y, c=Math.cos(yaw), sn=Math.sin(yaw);
    const pullsAcross=[-1,1].some(i=>[-1,1].some(j=>{
      const a=i*fp.w*.46,b=j*fp.d*.46;
      const edge=zoneAt(currentZones,x+c*a+sn*b,z-sn*a+c*b);
      return edge&&(ZONE_BY_ID[edge]?.mode==="reserved"||!!atLot&&edge!==atLot);
    }));
    if (blocked || !onLand || nearOtherRoad(x, z, radius) || (atLot!==lotZone && !!(atLot||lotZone)) || pullsAcross) {
      editableRoot.remove(rec.obj);
      records.delete(rec.id);
      dropRecord(carRec);
      skipped++;
      cursor += Math.max(2, lotW * 0.35);
      continue;
    }
    blockers.push({ x, z, r: facadeRadius, own: true });
    placed++;
    if (lotZone) zonedPlaced++;
    lastAssetType = asset.type;
    if (carRec && driveSpot) {
      // Parked on the building's own driveway pad (local -> world).
      const br = rec.obj.rotation.y;
      const cx = x + driveSpot.cx * Math.cos(br) + driveSpot.cz * Math.sin(br);
      const cz = z - driveSpot.cx * Math.sin(br) + driveSpot.cz * Math.cos(br);
      const cRot = br + driveSpot.heading;
      if (containsLot(cx, cz) && canVehicleSpawnInZone(
        getVehicleSpec(carRec.modelId), vehicleSpawnZoneAt(currentZones, cx, cz)
      )) {
        carRec.rec.obj.position.set(cx, carRec.rec.obj.position.y, cz);
        carRec.rec.obj.rotation.y = cRot;
        carRec.rec.original = snapshotTransform(carRec.rec.obj);
        carRec.rec.parentId = rec.id;
        carsPlaced++;
      } else {
        dropRecord(carRec);
      }
    }
    // Advance past the previous facade plus the same clearance the overlap
    // check enforces (otherwise every lot after the first gets rejected).
    cursor += (lotW + (lastFacadeW || lotW)) * 0.5 + cfg.gap + ownPad + 0.01
      + (cfg.gap > 0 ? Math.random() * Math.min(2, cfg.gap) : 0);
    lastFacadeW = lotW;
  }
  }

  if (!placed && !cleared.length) {
    setStatus(`No suitable lots along ${road.name} for ${cfg.label} buildings (blocked by existing buildings, other roads, or the coastline).`);
    return;
  }

  // Cars may only exist in parking spots: drop leftover default-spawned cars
  // that no longer have any building nearby (their lot was deleted/replaced).
  const orphanCars = removeOrphanCars(14, cleared.filter(r => r.category === "building").map(r => r.obj.position));

  clearSelection(); refreshList(); if (commit) pushHistory();
  setStatus(
    `${cleared.length ? `Cleared ${cleared.length} previous object(s) along ${road.name} and re-randomized. ` : ``}` +
    `Placed ${placed} ${cfg.label} building(s) along ${road.name}${zonedPlaced ? ` (${zonedPlaced} following painted zones)` : ``}${skipped ? ` (${skipped} lot(s) skipped)` : ``}. ` +
    `${carsPlaced ? `Parked ${carsPlaced} car(s) in lot parking spots. ` : ``}` +
    `${orphanCars ? `Removed ${orphanCars} orphan car(s) not belonging to any building. ` : ``}` +
    `Press ${mode === "commerce" ? "Add Commerce" : "Add Residential"} again to re-randomize this road. Click Save File to save.`
  );
}
function duplicateSelection() {
  const recs = selectedRecords();
  if (!recs.length) return;
  const newIds = [];
  for (const r of recs) {
    const t = snapshotMapTransform(r.obj);
    t.pos = [t.pos[0] + 2.5, t.pos[1], t.pos[2] + 2.5];
    const copy = r.source === "added"
      ? addAssetObject(r.assetType, r.seed, t, `${r.name} copy`)
      : addCloneObject(r.source === "clone" ? r.cloneFrom : r.id, t, `${r.name} copy`, r.category);
    if (copy) {
      copy.pad = r.pad ?? records.get(r.lotId)?.pad;
      if (r.buildingProps || r.propOffsets || r.randomBuildingSeed) replaceBuilding(copy, r);
      if (r.interior) copy.interior = { ...r.interior };
      newIds.push(copy.id);
    }
  }
  if (!newIds.length) return;
  selection.clear();
  for (const id of newIds) selection.add(id);
  refreshList(); refreshSelectionUI(); pushHistory();
  setStatus(`Duplicated ${newIds.length} object(s). Drag to place.`);
}
function focusSelection() {
  const center = selectionCenter();
  if (!center) return;
  cam.target.set(center.x, 0, center.z);
  cam.halfH = Math.min(cam.halfH, 20);
}

// ---------- picking & pointer tools ----------
const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const terrainPickPlane = groundPlane.clone();
function pointerNDC(e) {
  const rect = canvas.getBoundingClientRect();
  return new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1
  );
}
let roadPointer = null;
function groundPoint(e) {
  raycaster.setFromCamera(pointerNDC(e), view.camera);
  const p = new THREE.Vector3();
  if (!raycaster.ray.intersectPlane(groundPlane, p)) return null;
  if (!currentTerrain.elevationZones?.length && !currentTerrain.flattenZones?.length) return p;
  const map = { terrain: currentTerrain }, plane = terrainPickPlane;
  for (let i=0;i<4;i++) {
    plane.constant = -landHeight(p.x,p.z,map);
    if (!raycaster.ray.intersectPlane(plane,p)) return null;
  }
  return p;
}
function pickRecord(e) {
  if (!editableRoot) return null;
  raycaster.setFromCamera(pointerNDC(e), view.camera);
  const roots = editableRoot.children.filter((o) => o.visible);
  const hits = raycaster.intersectObjects(roots, true);
  for (const hit of hits) {
    let node = hit.object;
    while (node && node.parent !== editableRoot) node = node.parent;
    if (node?.userData.editorId) {
      const rec = records.get(node.userData.editorId);
      if (rec && !rec.deleted && (editorMode !== "foliage" || isFoliageEditable(rec))) return rec;
    }
  }
  return null;
}
function snapValue(v) {
  const s = parseFloat($("selSnap").value);
  return s > 0 ? Math.round(v / s) * s : v;
}

let placing = null;
let placingPreview = null; // ghost mesh of the selected asset, following the cursor while placing
let previewPads = [];
let placingPreviewSeed = 1; // reused on click so the placed asset matches the preview
let placingPreviewRotY = 0;
let drag = null;
let editorMode = "objects";
const fenceEditor = createFenceEditor({
  canvas, camera: view.camera, groundPoint, snapValue, records,
  readMap: () => ({regionId: activeMapId, terrain: currentTerrain, roads: currentRoads, ground: groundSettings}),
  readGround: () => siteGround,
  commitPaths(walkways) {
    const needsCoast = !currentTerrain.polygon;
    if (needsCoast) terrainEditor.ensurePolygon();
    if (walkways.length) currentTerrain.walkways = walkways;
    else delete currentTerrain.walkways;
    island.rebuildWalkways({terrain: currentTerrain});
    pushHistory({refreshGround: needsCoast});
  },
  commit(ground, objectId) {
    if (objectId) {
      const rec = records.get(objectId);
      rec.deleted = true;
      rec.obj.visible = false;
      refreshList();
    }
    groundSettings = ground;
    pushHistory();
  },
});
const storyBuildings = () => [...records.values()].filter((rec) => rec.category === "building" && !rec.deleted);
const storyEditor = createStoryEditor({
  canvas, panel: $("storyInspector"), overlay: $("storyOverlay"),
  // Use saved transforms (including model-relative scale) and the full collision layout.
  readMap: serializeState, readBuildings: storyBuildings, pointAt: groundPoint,
  isDry: (x, z) => isOnLandOrBridge(x, z, .5, { terrain: currentTerrain, roads: currentRoads }),
  focus: (point, path) => {
    if (!path) {
      cam.target.set(point.x, landHeight(point.x, point.z, { terrain: currentTerrain }), point.z);
      cam.halfH = Math.min(cam.halfH, 24);
    } else {
      // Fit the projected route in the unobstructed area at the current orbit.
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const right = $("right").offsetWidth, top = $("topbar").getBoundingClientRect().bottom;
      const across = new THREE.Vector3(Math.cos(cam.azimuth), 0, -Math.sin(cam.azimuth));
      const up = new THREE.Vector3(-Math.sin(cam.azimuth), 0, -Math.cos(cam.azimuth));
      const tilt = Math.sin(cam.elevation);
      const bounds = new THREE.Box2();
      for (const [x,y,z] of path) {
        const p = new THREE.Vector3(x,y,z);
        bounds.expandByPoint(new THREE.Vector2(p.dot(across), p.dot(up)*tilt + y*Math.cos(cam.elevation)));
      }
      const size = bounds.getSize(new THREE.Vector2()), center = bounds.getCenter(new THREE.Vector2());
      cam.halfH = THREE.MathUtils.clamp(h/2 * Math.max(size.x/Math.max(1,w-right-90),
        size.y/Math.max(1,h-top-125)), 24, CAMERA_MAX_HALF_H);
      cam.target.copy(across).multiplyScalar(center.x + right*cam.halfH/h)
        .addScaledVector(up, (center.y + (top-40)*cam.halfH/h) / tilt);
    }
    needsRender = true;
  },
  write(id, point) {
    if (point) currentStoryAnchors = { ...currentStoryAnchors, [id]: point };
    else { currentStoryAnchors = { ...currentStoryAnchors }; delete currentStoryAnchors[id]; }
    pushHistory();
  },
  status: setStatus, requestDraw: () => { needsRender = true; },
});
let foliageBrushing = false;
let foliageBrushKind = null;
const foliageBrushButtons = { palm: "btnPalmBrush", mixed: "btnFoliageBrush", erase: "btnEraseFoliage" };
const newPalmAssets = ASSETS.flatMap(({ items }) => items)
  .filter(({ category, type }) => category === "foliage" && type.startsWith("foliage:palm-"));
const palmBrushTypes = newPalmAssets.length ? newPalmAssets.map(({ type }) => type) : ["palm"];
const mixedTreeBrushTypes = [...palmBrushTypes, "leafy", "poinciana",
  "mangrove-tree", "rust-oak", "rust-poplar"].filter((type) => assetByType.has(type));
const isPalmAsset = (type) => type === "palm" || type === "foliage:palm" || type?.startsWith("foliage:palm-");
const isBrushFoliage = (rec) => rec.source === "default"
  ? rec.id.startsWith("foliage-")
  : (assetByType.get(rec.assetType)?.category === "foliage" || rec.assetType === "hedge") || rec.category === "foliage" && rec.cloneFrom?.startsWith("foliage-");
const isFoliagePaletteAsset = (item) => item.category === "foliage" || item.type === "hedge";
const isFoliageEditable = isBrushFoliage;
let foliageStroke = null;
let beachPropBrushing = false;
let beachPropStroke = null;
const beachPropBrushAssets = ASSETS.flatMap((section) => section.items)
  .filter((asset) => asset.category === "beach");

function previewFoliageBrush(point) {
  brushPreview.visible = Boolean(point);
  if (!point) return;
  brushPreview.position.copy(point);
  brushPreview.scale.setScalar($("foliageBrushRadius").valueAsNumber);
  const color = foliageBrushKind === "erase" ? 0xff6378 : foliageBrushKind === "palm" ? 0xffd284 : 0x8df579;
  for (const mesh of brushPreview.children) mesh.material.color.setHex(color);
}

function paintFoliageAt(point, force = false) {
  if (!foliageStroke || !point) return;
  const radius = $("foliageBrushRadius").valueAsNumber || 12;
  const previous = foliageStroke.last;
  const distance = previous ? Math.hypot(point.x - previous.x, point.z - previous.z) : 0;
  if (foliageBrushKind === "erase") {
    if (!force && previous && distance < Math.max(0.5, radius * 0.25)) return;
    const start = previous || point;
    const dx = point.x - start.x, dz = point.z - start.z, span2 = dx * dx + dz * dz;
    const minX = Math.min(start.x, point.x) - radius, maxX = Math.max(start.x, point.x) + radius;
    const minZ = Math.min(start.z, point.z) - radius, maxZ = Math.max(start.z, point.z) + radius;
    for (const rec of foliageStroke.erasable) {
      if (rec.deleted) continue;
      const p = rec.obj.position;
      if (p.x < minX || p.x > maxX || p.z < minZ || p.z > maxZ) continue;
      const t = span2 ? THREE.MathUtils.clamp(((p.x - start.x) * dx + (p.z - start.z) * dz) / span2, 0, 1) : 0;
      if ((p.x - (start.x + dx * t)) ** 2 + (p.z - (start.z + dz * t)) ** 2 > radius * radius) continue;
      rec.deleted = true;
      rec.obj.visible = false;
      selection.delete(rec.id);
      brushObjectsChanged = foliageStroke.changed = true;
    }
    foliageStroke.last = point.clone();
    return;
  }
  if (!force && previous && distance < Math.max(1.4, radius * 0.42)) return;
  foliageStroke.last = point.clone();
  const chosenPalm = $("selPalmBrushStyle").value;
  const palette = foliageBrushKind === "palm"
    ? (chosenPalm ? [chosenPalm] : palmBrushTypes) : mixedTreeBrushTypes;
  const { x, z, type, seed, rotY } = sampleFoliageBrush(point.x, point.z, force ? 0 : radius, { snap: snapValue, palette });
  if (!onCustomLand(x, z, 0, currentTerrain)) return;
  const onBeach = isBeachPoint(x, z);
  if (onBeach && currentTerrain.beachStrokes?.some(s => s.erase && s.points?.some(([sx, sz]) => Math.hypot(x - sx, z - sz) <= s.radius))) return;
  const created = createAssetObject(onBeach && !isPalmAsset(type)
    ? palmBrushTypes[Math.floor(Math.random() * palmBrushTypes.length)] : type, seed);
  if (!created) return;
  const { obj } = created;
  obj.position.x = x;
  obj.position.z = z;
  obj.rotation.y = rotY;
  if (!foliageStroke.tryPlace(obj)) return;
  insertAssetObject(created, seed);
  brushObjectsChanged = foliageStroke.changed = true;
}

function isBeachPoint(x, z) {
  const terrain = currentTerrain;
  if (terrain.beachStrokes?.length) {
    const radiusAt = (px, pz, stroke) => {
      const points = stroke.points || [];
      if (!points.length) return Infinity;
      let distance = Infinity;
      for (let i = 0; i < points.length; i++) {
        const a = points[i], b = points[Math.min(i + 1, points.length - 1)];
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const len2 = dx * dx + dz * dz;
        const t = len2 ? THREE.MathUtils.clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / len2, 0, 1) : 0;
        distance = Math.min(distance, Math.hypot(px - (a[0] + dx * t), pz - (a[1] + dz * t)));
      }
      return distance <= stroke.radius;
    };
    let beach = false;
    for (const stroke of terrain.beachStrokes) {
      if (!radiusAt(x, z, stroke)) continue;
      beach = stroke.erase ? false : true;
    }
    if (beach) return true;
  }
  const poly = terrain.polygon;
  if (poly?.length >= 3 && terrain.beachWidths?.length === poly.length) {
    let best = Infinity, width = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len2 = dx * dx + dz * dz;
      const t = len2 ? THREE.MathUtils.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / len2, 0, 1) : 0;
      const distance = Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t));
      if (distance < best) { best = distance; width = terrain.beachWidths[i] + t * (terrain.beachWidths[(i + 1) % poly.length] - terrain.beachWidths[i]); }
    }
    if (best <= width) return true;
  }
  return false;
}

function finishFoliageStroke() {
  if (!foliageStroke) return;
  flushBrushInput("foliage");
  const changed = foliageStroke.changed;
  foliageStroke = null;
  brushPreviewUntil = 0;
  if (!changed) return;
  selection.clear();
  refreshList();
  refreshSelectionUI();
  pushHistory();
  setStatus(`${foliageBrushKind === "erase" ? "Erased" : "Painted"} foliage. Undo restores the previous stroke. Save File updates the game map.`);
}

function canPlaceBeachProp(x, z) {
  return onCustomLand(x, z, 0, currentTerrain) && isBeachPoint(x, z);
}

function paintBeachPropAt(point, force = false) {
  if (!beachPropStroke || !point || !canPlaceBeachProp(point.x, point.z)) {
    if (force && point) setStatus("Beach prop brush only works on beach terrain.");
    return;
  }
  const radius = Number($("beachPropBrushRadius").value) || 12;
  const spacing = Math.max(2, radius * 0.42);
  if (!force && beachPropStroke.last && Math.hypot(point.x - beachPropStroke.last.x, point.z - beachPropStroke.last.z) < spacing) return;
  beachPropStroke.last = point.clone();
  const angle = Math.random() * Math.PI * 2;
  const distance = Math.sqrt(Math.random()) * radius;
  const x = snapValue(point.x + Math.cos(angle) * distance);
  const z = snapValue(point.z + Math.sin(angle) * distance);
  if (!canPlaceBeachProp(x, z)) return;
  const asset = beachPropBrushAssets[Math.floor(Math.random() * beachPropBrushAssets.length)];
  if (!asset) return;
  const rec = addAssetObject(asset.type, 1);
  if (!rec) return;
  rec.obj.position.x = x;
  rec.obj.position.z = z;
  rec.obj.rotation.y = Math.random() * Math.PI * 2;
  rec.original = snapshotTransform(rec.obj);
  brushObjectsChanged = beachPropStroke.changed = true;
}

function finishBeachPropStroke() {
  if (!beachPropStroke) return;
  flushBrushInput("beach-prop");
  const changed = beachPropStroke.changed;
  beachPropStroke = null;
  brushPreviewUntil = 0;
  if (!changed) return;
  selection.clear();
  refreshList();
  refreshSelectionUI();
  pushHistory();
  setStatus("Painted beach props. Click Save File to update the game map.");
}

function setFoliageBrush(kind) {
  finishFoliageStroke();
  if (kind && editorMode !== "foliage") setEditorMode("foliage");
  if (kind && beachPropBrushing) setBeachPropBrush(false);
  foliageBrushKind = kind || null;
  foliageBrushing = Boolean(kind);
  brushInput = null;
  brushPreviewUntil = 0;
  for (const [tool, id] of Object.entries(foliageBrushButtons)) {
    $(id).classList.toggle("active", tool === kind);
    $(id).setAttribute("aria-pressed", String(tool === kind));
  }
  brushPreview.visible = false;
  if (kind) {
    setPlacing(null);
    clearSelection();
    setStatus(kind === "erase" ? "Erase Foliage: drag to remove trees and plants only. Esc to stop."
      : kind === "palm" ? "Palm Brush: click or drag to place only palms. Esc to stop."
      : "Mixed Tree Brush: click or drag to plant mixed trees. Esc to stop.");
  }
  canvas.classList.toggle("placing", foliageBrushing || beachPropBrushing || !!placing);
  updateGizmo();
}

function setBeachPropBrush(active) {
  if (active && foliageBrushing) setFoliageBrush(null);
  beachPropBrushing = Boolean(active);
  $("btnBeachPropBrush").classList.toggle("active", beachPropBrushing);
  canvas.classList.toggle("placing", foliageBrushing || beachPropBrushing || !!placing);
  if (beachPropBrushing) {
    setPlacing(null);
    clearSelection();
    setStatus("Beach prop brush: drag on beach terrain to scatter beach props only. Esc to stop.");
  } else {
    finishBeachPropStroke();
    setStatus("Object mode: click to select, drag to move, or pick an asset to place.");
  }
}

function sizeFoliageBrush() {
  $("foliageBrushSize").textContent = `${$("foliageBrushRadius").value} m radius`;
  if (foliageBrushing && brushPreview.visible) brushPreview.scale.setScalar($("foliageBrushRadius").valueAsNumber);
}

function sizeBeachPropBrush() {
  $("beachPropBrushSize").textContent = `${$("beachPropBrushRadius").value} m radius`;
}

function rebuildRoadsLive() {
  if (!island?.rebuildRoads) return;
  clearRoadFoliage();
  island.rebuildRoads({
    regionId: activeMapId,
    terrain: currentTerrain,
    roads: currentRoads,
  });
}

function clearRoadFoliage() {
  let cleared = 0;
  const onPavement = createRoadPavementTest({ terrain: currentTerrain, roads: currentRoads });
  for (const rec of records.values()) {
    if (rec.deleted || rec.category !== "foliage") continue;
    if (!onPavement(rec.obj.position.x, rec.obj.position.z, 0.35)) continue;
    rec.deleted = true;
    rec.obj.visible = false;
    selection.delete(rec.id);
    cleared++;
  }
  if (cleared) {
    refreshList();
    refreshSelectionUI();
  }
  return cleared;
}

function rebuildTerrainLive({ brushPreview = false } = {}) {
  if (!island?.rebuildTerrain) return;
  if (!brushPreview) {
    padLand = padTerrain({ terrain: currentTerrain });
    refreshAllPads();
    refreshPadInspector(selectedRecords());
  }
  island.rebuildTerrain({
    regionId: activeMapId,
    terrain: currentTerrain,
    roads: currentRoads,
  }, { brushPreview });
  terrainPreviewActive = brushPreview;
}

const terrainEditor = new TerrainEditorController({
  scene: view.scene,
  getTerrain: () => currentTerrain,
  setPolygon: (poly, remap = false) => {
    const { polygon: old, beachWidths } = currentTerrain;
    if (remap || old?.length !== poly?.length) {
      // Insertions and subdivisions inherit the old edge's interpolated width.
      if (beachWidths && old && poly) {
        currentTerrain.beachWidths = poly.map(([x, z]) => {
          let best = Infinity, width = 0;
          old.forEach((a, i) => {
            const j = (i + 1) % old.length;
            const { dist, t } = closestPointOnSegment2D(x, z, ...a, ...old[j]);
            if (dist < best) {
              best = dist;
              width = beachWidths[i] + t * (beachWidths[j] - beachWidths[i]);
            }
          });
          return Math.round(width * 1000) / 1000;
        });
      }
    }
    if (poly && poly.length >= 3) currentTerrain.polygon = poly;
    else delete currentTerrain.polygon;
  },
  onTerrainLiveChange: () => rebuildTerrainLive(),
  onTerrainCommit: (msg) => {
    rebuildRoadsLive();
    pushHistory();
    refreshTerrainUI();
    if (msg) setStatus(`${msg} Click Save File to update the game map.`);
  },
  onSelectionChange: () => refreshTerrainUI(),
  onStatus: (msg) => setStatus(msg),
});

const roadEditor = new RoadEditorController({
  scene: view.scene,
  getCamera: () => view.camera,
  getRoads: () => {
    if (!Array.isArray(currentRoads.paths)) {
      currentRoads.paths = seedRoadPathsFromLegacy({ terrain: currentTerrain, roads: currentRoads });
    }
    return currentRoads.paths;
  },
  setRoads: (next) => { currentRoads.paths = next; },
  onRoadsLiveChange: () => rebuildRoadsLive(),
  onRoadsCommit: (msg) => {
    pushHistory();
    refreshRoadUI();
    if (msg) setStatus(`${msg} Click Save File to update the game map.`);
  },
  onSelectionChange: () => refreshRoadUI(),
  onStatus: (msg) => setStatus(msg),
});

// Last-used homes/commercial generation preferences: saved to localStorage on
// every slider change and used to seed newly drawn roads, so they persist
// across sessions. Per-road values (saved in the map file) still win for
// existing roads.
const ROAD_BUILDING_PREFS_KEY = `${AUTOSAVE_KEY}.roadBuildingPrefs`;
function loadRoadBuildingPrefs() {
  const fallback = { ...ROAD_BUILDING_DEFAULTS };
  try {
    const raw = JSON.parse(localStorage.getItem(ROAD_BUILDING_PREFS_KEY) || "null");
    if (!raw || typeof raw !== "object") return fallback;
    const num = (v, f) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(0, Math.min(20, n)) : f;
    };
    return {
      homeSetback: num(raw.homeSetback, fallback.homeSetback),
      homeSpacing: num(raw.homeSpacing, fallback.homeSpacing),
      commerceSetback: num(raw.commerceSetback, fallback.commerceSetback),
      commerceSpacing: num(raw.commerceSpacing, fallback.commerceSpacing),
    };
  } catch { return fallback; }
}
function saveRoadBuildingPrefs(prefs) {
  try { localStorage.setItem(ROAD_BUILDING_PREFS_KEY, JSON.stringify(prefs)); } catch {}
}
function saveRoadBuildingPrefsFromRoad(road) {
  saveRoadBuildingPrefs({
    homeSetback: road.homeSetback ?? ROAD_BUILDING_DEFAULTS.homeSetback,
    homeSpacing: road.homeSpacing ?? ROAD_BUILDING_DEFAULTS.homeSpacing,
    commerceSetback: road.commerceSetback ?? ROAD_BUILDING_DEFAULTS.commerceSetback,
    commerceSpacing: road.commerceSpacing ?? ROAD_BUILDING_DEFAULTS.commerceSpacing,
  });
}
Object.assign(roadEditor.drawOptions, loadRoadBuildingPrefs());

let roadGenRegenTimer = null;
function hasGeneratedBuildings(roadId, mode = null) {
  return [...records.values()].some((r) => {
    if (r.deleted || typeof r.roadGen !== "string") return false;
    const [rId, rMode] = r.roadGen.split("|");
    return rId === roadId && (!mode || rMode === mode);
  });
}
function scheduleRoadBuildingRegen(mode) {
  clearTimeout(roadGenRegenTimer);
  roadGenRegenTimer = setTimeout(() => generateRoadBuildings(mode, { commit: false }), 200);
}
function bindRoadBuildingSlider(inputId, valId, field, mode, label, isDensity = false) {
  const readValue = (el) => isDensity ? densityToGap(el.value) : Number(el.value);
  const showValue = (el, v) => {
    $(valId).textContent = isDensity ? formatDensity(el.value) : formatBuildingGap(v);
  };
  $(inputId).addEventListener("input", (e) => {
    const road = roadEditor.getSelectedRoad();
    if (!road) return;
    const v = readValue(e.currentTarget);
    road[field] = v;
    roadEditor.drawOptions[field] = v;
    showValue(e.currentTarget, v);
    saveRoadBuildingPrefsFromRoad(road);
    scheduleRoadBuildingRegen(mode);
  });
  $(inputId).addEventListener("change", (e) => {
    const road = roadEditor.getSelectedRoad();
    if (!road) return;
    clearTimeout(roadGenRegenTimer);
    // Always rebuilds the whole road in this slider's mode (wipes the other mode + cars).
    generateRoadBuildings(mode, { commit: false });
    roadEditor.updateSelectedRoad({ [field]: road[field] }, { message: `Updated ${label}.` });
    showValue(e.currentTarget, road[field]);
  });
}

let brushing = false, grassBrush = false, waterBrush = false, flattenBrush = false;
let stroke = null;
const brushPreview = new THREE.Group();
for (const [geometry, opacity] of [
  [new THREE.CircleGeometry(1, 64), 0.24],
  [new THREE.RingGeometry(0.97, 1, 64), 0.95],
]) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    transparent: true, opacity, depthTest: false, depthWrite: false,
  }));
  mesh.renderOrder = 1100 + brushPreview.children.length;
  brushPreview.add(mesh);
}
brushPreview.rotation.x = -Math.PI / 2;
brushPreview.visible = false;
view.scene.add(brushPreview);

function sizeBrush() {
  const radius = $("brushRadius").valueAsNumber;
  $("brushSize").textContent = radius + " m radius";
  brushPreview.scale.setScalar(radius);
}
$("brushRadius").oninput = sizeBrush;
sizeBrush();

// The overlay only holds the cursor and the drag in progress.
const terrainOverlay = $("terrainOverlay");
const ink = terrainOverlay.getContext("2d");
let brushCursor = null;
let terrainPreviewActive = false;
function brushColor(shift) {
  return waterBrush ? "#54c9ff" : shift ? "#ff6378" : flattenBrush ? "#c5a2ff" : grassBrush ? "#8df579" : "#ffdf88";
}
function previewBrush(p, shift) {
  brushCursor = { p, shift };
}
function drawTerrainOverlay() {
  const { width, height } = terrainOverlay;
  if (width !== innerWidth) terrainOverlay.width = innerWidth;
  if (height !== innerHeight) terrainOverlay.height = innerHeight;
  ink.resetTransform();
  ink.clearRect(0, 0, innerWidth, innerHeight);
  const scale = innerHeight / (2 * cam.halfH);
  const tilt = Math.sin(cam.elevation);
  ink.translate(innerWidth / 2, innerHeight / 2);
  ink.scale(scale, scale * tilt);
  ink.lineCap = ink.lineJoin = "round";
  const screen = p => {
    const v = p.clone().project(view.camera);
    return [v.x * view.camera.right, -v.y * cam.halfH / tilt];
  };
  ink.globalAlpha = 0.65;
  for (const { path, radius, shift } of stroke?.segments ?? []) {
    ink.beginPath();
    ink.moveTo(...screen(path[0]));
    for (const p of path) ink.lineTo(...screen(p));
    ink.lineWidth = radius * 2;
    ink.strokeStyle = brushColor(shift);
    ink.stroke();
  }
  if (brushCursor) {
    ink.beginPath();
    ink.arc(...screen(brushCursor.p), $("brushRadius").valueAsNumber, 0, Math.PI * 2);
    ink.strokeStyle = brushColor(brushCursor.shift);
    ink.globalAlpha = 1;
    ink.lineWidth = 2 / scale;
    ink.stroke();
  }
}
function updateBrushModifier(e) {
  if (brushing && brushCursor && e.key === "Shift") brushCursor.shift = e.shiftKey;
}
window.addEventListener("keydown", updateBrushModifier);
window.addEventListener("keyup", updateBrushModifier);

function paintPoint(p, shift, final = false) {
  if (!stroke) return;
  const x = Math.round(p.x * 100) / 100, z = Math.round(p.z * 100) / 100;
  const radius = $("brushRadius").valueAsNumber;
  const maxX = flattenBrush ? 500 : Math.min(500, Math.max(SWIM_WORLD_BOUNDS.maxX, currentTerrain.bridgeExtent + 105));
  const maxZ = flattenBrush ? 500 : Math.min(500, Math.max(SWIM_WORLD_BOUNDS.maxZ, currentTerrain.halfWidth + 168));
  if (Math.abs(x) + radius > maxX || Math.abs(z) + radius > maxZ) {
    stroke.segment = stroke.last = null;
    setStatus("Keep the brush inside the playable world or reduce its radius.");
    return;
  }
  const last = stroke.last;
  const spacing = final ? 0.01 : Math.min(3, radius * 0.2);
  if (last && Math.hypot(x - last.x, z - last.z) < spacing) return;
  if (!stroke.segment || stroke.segment.shift !== shift || stroke.segment.radius !== radius) {
    stroke.segment = { radius, shift, path: last ? [last] : [] };
    stroke.segments.push(stroke.segment);
  }
  stroke.last = new THREE.Vector3(x, p.y, z);
  stroke.segment.path.push(stroke.last);
}

function updateGrassCuts(cuts) {
  if (cuts && Object.keys(cuts).length) currentTerrain.grassCuts = cuts;
  else delete currentTerrain.grassCuts;
  island.updateGrassCuts({ regionId: activeMapId, terrain: currentTerrain, roads: currentRoads });
  view.requestShadowUpdate();
  needsRender = true;
}

function finishStroke() {
  if (!stroke) return;
  flushBrushInput("terrain");
  const { segments } = stroke;
  stroke = null;
  needsRender = true;
  if (flattenBrush) {
    if (!segments.length) return;
    const cuts = paintGrassCuts(currentTerrain, segments, [
      editableRoot, island.roadGroup, island.walkways, derivedGround?.layer,
    ]);
    if (!cuts) {
      setStatus("No grass to lower or restore here.");
      return;
    }
    updateGrassCuts(cuts);
    pushHistory({ refreshGround: false, terrainStroke: "flatten" });
    setStatus("Grass height updated. Ctrl + Z undoes this stroke.");
    return;
  }
  const dabs = [], sand = [], joins = [];
  for (const { path, radius, shift } of segments) {
    const points = path.map(p => [p.x, p.z]);
    if (waterBrush || !shift) {
      for (let i = points.length === 1 ? 0 : 1; i < points.length; i++) {
        dabs.push({ a: points[i - 1] ?? points[i], b: points[i], radius });
      }
    }
    const erase = shift || grassBrush;
    if (!waterBrush && (!erase || sand.length || currentTerrain.beachStrokes?.length || currentTerrain.beachWidths)) {
      sand.push({ radius, erase, points: points.flat() });
    }
  }
  let result;
  try {
    result = applyLandStroke(currentTerrain, dabs, waterBrush, joins);
  } catch (error) {
    reportEditorError(error.message);
    return;
  }
  if (!result && !sand.length) return;
  const hasBeachMask = currentTerrain.beachStrokes?.length || currentTerrain.beachWidths;
  if (sand.length) {
    for (const join of joins) sand.push({ ...join, erase: grassBrush });
  }
  if (sand.length) (currentTerrain.beachStrokes ??= []).push(...sand);
  if (result) {
    terrainEditor.setPolygon(result.polygon, true);
    terrainEditor.selectedIndex = -1;
    for (const key of ["holes", "islets"]) {
      if (result[key].length) currentTerrain[key] = result[key];
      else delete currentTerrain[key];
    }
    clearRoadFoliage();
  }
  if (result || !hasBeachMask) {
    rebuildTerrainLive({ brushPreview: true });
  } else {
    for (const segment of sand) island.paintBeachStroke(segment);
  }
  pushHistory({ refreshGround: false, terrainStroke: true });
}

// Land, water and sand are live. Restore fine slopes and refit scenery once.
function finishTerrainPreview() {
  if (!terrainPreviewActive) return;
  rebuildTerrainLive();
  for (const { obj } of records.values()) obj._gradeTerrain = null;
  rebuildRoadsLive();
  rebuildGround(serializeState());
}
function finishCapturedBrush(e) {
  if (stroke?.pointerId === e.pointerId) finishStroke();
  if (foliageStroke?.pointerId === e.pointerId) finishFoliageStroke();
  if (beachPropStroke?.pointerId === e.pointerId) finishBeachPropStroke();
  if (zoneStroke?.pointerId === e.pointerId) finishZoneStroke();
}
canvas.addEventListener("lostpointercapture", finishCapturedBrush);
canvas.addEventListener("pointercancel", finishCapturedBrush);
canvas.addEventListener("pointerleave", () => {
  if (!activeStroke(brushInput?.kind)) brushInput = null;
  brushPreview.visible = false;
  brushCursor = null;
});
window.addEventListener("blur", () => { finishStroke(); finishFoliageStroke(); finishBeachPropStroke(); finishZoneStroke(); });

// ---------- zoning brush (paint rich / trailer / hotels / shops areas) ----------
let selectedZone = "housing-rich";
let zoneStroke = null;
const zoneOverlay = new THREE.Group();
zoneOverlay.name = "ZoneOverlay";
view.scene.add(zoneOverlay);
const zoneLabelLayer = $("zoneLabels");
const zoneLabelAim = new THREE.Vector3();
let zoneLabelsDirty = true;
let zoneLabels = [];

function zoneLabelAnchors(zones) {
  const cell = zones.cell || 8;
  const pending = new Map(Object.entries({...zones.cells, ...zones.protected}));
  const anchors = [];
  for (const [key, id] of pending) {
    pending.delete(key);
    const spec = ZONE_BY_ID[id];
    if (!spec) continue;
    // Cardinal neighbors form a single district; touching corners do not.
    const region = [key.split(",").map(Number)];
    let sumX = 0, sumZ = 0;
    for (let i = 0; i < region.length; i++) {
      const [x, z] = region[i];
      sumX += x; sumZ += z;
      for (const [nx, nz] of [[x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]]) {
        const next = nx + "," + nz;
        if (pending.get(next) !== id) continue;
        pending.delete(next);
        region.push([nx, nz]);
      }
    }
    const centerX = sumX / region.length, centerZ = sumZ / region.length;
    let best = region[0], distance = Infinity;
    for (const point of region) {
      const d = (point[0] - centerX) ** 2 + (point[1] - centerZ) ** 2;
      if (d < distance) { best = point; distance = d; }
    }
    // A centroid can sit outside a concave district; anchor on a real cell.
    anchors.push({ x: (best[0] + .5) * cell, z: (best[1] + .5) * cell, spec });
  }
  return anchors;
}

function updateZoneLabels() {
  if (zoneLabelLayer.hidden) return;
  if (zoneLabelsDirty && !zoneStroke) {
    zoneLabelsDirty = false;
    const map = { terrain: currentTerrain };
    zoneLabels = zoneLabelAnchors(currentZones).map(({x, z, spec}) => {
      const el = document.createElement("div");
      el.className = "zone-label";
      el.style.borderColor = spec.color;
      el.textContent = spec.label;
      return {el, x, y: landHeight(x, z, map) + .5, z};
    });
    zoneLabelLayer.replaceChildren(...zoneLabels.map(({el}) => el));
  }
  if (!zoneLabels.length) return;
  const rect = canvas.getBoundingClientRect();
  for (const {el, x, y, z} of zoneLabels) {
    zoneLabelAim.set(x, y, z).project(view.camera);
    const {x: px, y: py, z: pz} = zoneLabelAim;
    el.hidden = Math.abs(px) > 1 || Math.abs(py) > 1 || Math.abs(pz) > 1;
    if (!el.hidden) {
      el.style.left = rect.left + (px / 2 + .5) * rect.width + "px";
      el.style.top = rect.top + (.5 - py / 2) * rect.height + "px";
    }
  }
}

function rebuildZoneOverlay() {
  while (zoneOverlay.children.length) {
    const child=zoneOverlay.children[0];
    child.geometry.dispose();child.material.dispose();zoneOverlay.remove(child);
  }
  const cell=currentZones.cell||8,byZone=new Map(),map={terrain:currentTerrain};
  for(const [key,id] of Object.entries({...currentZones.cells,...currentZones.protected})){
    if(!ZONE_BY_ID[id])continue;
    if(!byZone.has(id))byZone.set(id,[]);
    byZone.get(id).push(key);
  }
  for(const [id,keys] of byZone){
    const spec=ZONE_BY_ID[id],pos=[],indices=[];
    for(const key of keys){
      const [cx,cz]=key.split(",").map(Number);
      const margin=spec.mode==="reserved"?.22:.025;
      const x0=cx*cell+margin,z0=cz*cell+margin,x1=(cx+1)*cell-margin,z1=(cz+1)*cell-margin;
      const steps=currentTerrain.elevationZones?.length || currentTerrain.flattenZones?.length
        ? Math.ceil(cell/2.4) : 1;
      for(let l=0;l<steps;l++)for(let m=0;m<steps;m++){
        const x=x0+(x1-x0)*l/steps,X=x0+(x1-x0)*(l+1)/steps;
        const z=z0+(z1-z0)*m/steps,Z=z0+(z1-z0)*(m+1)/steps;
        const base=pos.length/3;
        for(const [a,b] of [[x,z],[x,Z],[X,z],[X,Z]])pos.push(a,landHeight(a,b,map)+.165,b);
        indices.push(base,base+1,base+2,base+2,base+1,base+3);
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));geo.setIndex(indices);
    const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:spec.color,transparent:true,
      opacity:spec.mode==="reserved"?.27:.47,depthWrite:false}));
    mesh.renderOrder=900;zoneOverlay.add(mesh);
  }
  zoneOverlay.visible=editorMode === "zones" && $("chkZoneOverlay")?.checked!==false;
  zoneLabelLayer.hidden = !zoneOverlay.visible;
  zoneLabelsDirty = true;
  needsRender = true;
  const shown=zoneCellCount(currentZones),protectedCount=protectedCellCount(currentZones);
  $("zoneCellCount").textContent=`${shown} district cells · ${protectedCount} protected`;
  const counts=Object.values(currentZones.cells??{}).reduce((a,id)=>(a[id]=(a[id]||0)+1,a),{});
  $("zoneBreakdown").textContent=shown?ZONE_TYPES.filter(z=>counts[z.id]).map(z=>
    `${z.label} ${Math.round(counts[z.id]/shown*100)}%`).join(" · "):"";
}

function refreshZoneUI() {
  for (const btn of $("zoneTypeButtons").children) {
    btn.classList.toggle("active", btn.dataset.zone === selectedZone);
  }
  $("btnZoneErase").classList.toggle("active", selectedZone === null);
  $("zoneBrushSize").textContent = `${$("zoneBrushRadius").valueAsNumber} m radius`;
}

function buildZoneButtons() {
  const grid = $("zoneTypeButtons");
  grid.replaceChildren(...ZONE_TYPES.map((zone) => {
    const btn = document.createElement("button");
    btn.dataset.zone = zone.id;
    btn.innerHTML = `<span style="display:inline-block;width:11px;height:11px;border-radius:3px;background:${zone.color};margin-right:6px;vertical-align:-1px"></span>${zone.label}`;
    btn.title = zone.mode === "residential" || zone.mode === "commerce"
      ? "Paint " + zone.label + " for vehicle spawns and matching buildings"
      : "Paint " + zone.label + " for local vehicles. Housing and commerce will not auto-populate here.";
    btn.addEventListener("click", () => { selectedZone = zone.id; refreshZoneUI(); });
    return btn;
  }));
}
buildZoneButtons();
$("btnZoneErase").addEventListener("click", () => { selectedZone = null; refreshZoneUI(); });
$("btnZoneClear").addEventListener("click", () => {
  if (!zoneCellCount(currentZones)) return;
  currentZones = {...currentZones,cells:{}};
  rebuildZoneOverlay();
  pushHistory();
  setStatus("District paint cleared. Protected land kept.");
});
$("zoneBrushRadius").addEventListener("input", refreshZoneUI);
$("chkZoneOverlay").addEventListener("change", rebuildZoneOverlay);
refreshZoneUI();

function previewZoneBrush(p, erase) {
  brushPreview.visible = true;
  brushPreview.position.copy(p);
  brushPreview.scale.setScalar($("zoneBrushRadius").valueAsNumber);
  const color = erase || !selectedZone ? 0xff6378 : new THREE.Color(ZONE_BY_ID[selectedZone].color).getHex();
  for (const mesh of brushPreview.children) mesh.material.color.setHex(color);
}

function paintZoneAt(p, erase) {
  if (!zoneStroke || !p) return;
  const changed = paintZoneCells(
    currentZones, p.x, p.z,
    $("zoneBrushRadius").valueAsNumber,
    erase ? null : selectedZone
  );
  if (changed) {
    zoneStroke.changed = zoneStroke.overlayDirty = true;
  }
}

function flushZoneBrushOverlay(now, force = false) {
  if (!zoneStroke?.overlayDirty || (!force && now < (zoneStroke.nextOverlayAt ?? 0))) return;
  rebuildZoneOverlay();
  zoneStroke.nextOverlayAt = now + 90;
  zoneStroke.overlayDirty = false;
  needsRender = true;
}

function finishZoneStroke() {
  if (!zoneStroke) return;
  flushBrushInput("zones");
  flushZoneBrushOverlay(performance.now(), true);
  const changed = zoneStroke.changed;
  zoneStroke = null;
  if (changed) needsRender = true;
  brushPreviewUntil = 0;
  if (changed) {
    pushHistory({ refreshGround: false });
    setStatus(`Zones painted (${zoneCellCount(currentZones)} cells). Roads → Add Residential / Add Commerce now follows them.`);
  }
}
$("btnLand").onclick = () => setEditorMode("land");
$("btnBrush").onclick = () => setEditorMode("beach");
$("btnWater").onclick = () => setEditorMode("water");
$("btnFlatten").onclick = () => setEditorMode("flatten");
$("btnCoast").onclick = () => setEditorMode("terrain");

function setEditorMode(mode) {
  finishStroke();
  finishFoliageStroke();
  finishBeachPropStroke();
  finishZoneStroke();
  brushInput = null;
  brushPreviewUntil = 0;
  if (editorMode === "roads") roadEditor.clearSelection();
  else clearSelection();
  setFoliageBrush(null);
  beachPropBrushing = false;
  $("btnBeachPropBrush").classList.remove("active");
  grassBrush = mode === "land";
  waterBrush = mode === "water";
  flattenBrush = mode === "flatten";
  brushing = grassBrush || waterBrush || flattenBrush || mode === "beach";
  if (!brushing || flattenBrush) finishTerrainPreview();
  if (brushing) {
    terrainEditor.ensurePolygon();
    mode = "terrain";
  }
  brushPreview.visible = false;
  brushCursor = null;
  terrainOverlay.hidden = !brushing;
  $("brushControls").hidden = !brushing;
  $("coastControls").hidden = brushing;
  $("brushLabel").textContent = flattenBrush ? "Flatten" : waterBrush ? "Water" : grassBrush ? "Grass" : "Sand";
  $("paintHint").hidden = flattenBrush;
  $("flattenHint").hidden = !flattenBrush;
  $("btnLand").classList.toggle("active", grassBrush);
  $("btnBrush").classList.toggle("active", brushing && !grassBrush && !waterBrush && !flattenBrush);
  $("btnFlatten").classList.toggle("active", flattenBrush);
  $("btnWater").classList.toggle("active", waterBrush);
  $("btnCoast").classList.toggle("active", !brushing);
  $("right").hidden = brushing;
  editorMode = ["roads", "terrain", "zones", "story", "foliage", "fences"].includes(mode) ? mode : "objects";
  const isFences = editorMode === "fences";
  const isStory = editorMode === "story";
  const isObjects = editorMode === "objects";
  const isFoliage = editorMode === "foliage";
  const isRoads = editorMode === "roads";
  const isTerrain = editorMode === "terrain";
  const isZones = editorMode === "zones";
  setPlacing(null);
  clearSelection();
  roadEditor.setActive(isRoads);
  terrainEditor.setActive(isTerrain && !brushing);
  $("btnModeObjects").classList.toggle("active", isObjects);
  $("btnModeFoliage").classList.toggle("active", isFoliage);
  $("btnModeFences").classList.toggle("active", isFences);
  $("btnDuplicate").disabled = isFences;
  $("palette").hidden = isFences;
  $("btnModeRoads").classList.toggle("active", isRoads);
  $("btnModeTerrain").classList.toggle("active", isTerrain);
  $("btnModeZones").classList.toggle("active", isZones);
  $("btnModeStory").classList.toggle("active", isStory);
  $("palette").classList.toggle("story-palette-hidden", isStory);
  storyEditor.setActive(isStory);
  $("roadToolPanel").hidden = !isRoads;
  $("terrainToolPanel").hidden = !isTerrain;
  $("zoneToolPanel").hidden = !isZones;
  rebuildZoneOverlay();
  if (isZones) { $("chkZoneOverlay").checked = true; rebuildZoneOverlay(); refreshZoneUI(); }
  $("assetPaletteWrap").hidden = !isObjects;
  $("foliageToolPanel").hidden = !isFoliage;
  $("terrainShapeWrap").hidden = !isTerrain;
  $("objectInspectorWrap").hidden = !isObjects && !isFoliage;
  $("selCategory").hidden = isFoliage;
  refreshList();
  $("roadInspectorWrap").hidden = !isRoads;
  $("terrainInspectorWrap").hidden = !isTerrain;
  fenceEditor.setActive(isFences);
  canvas.classList.toggle("placing", brushing || isZones || isRoads && roadEditor.tool === "draw");
  if (isFences) {
    setStatus("Select a fence or pedestrian path, or choose a drawing tool.");
  } else if (isRoads) {
    refreshRoadUI();
    setStatus("Road mode: click a road to edit, drag orange nodes to curve, Shift+click road to insert node, or click Draw Road.");
  } else if (flattenBrush) {
    setStatus("Paint over objects to lower grass. Shift restores grass. Ctrl + scroll resizes. Esc for coastline.");
  } else if (brushing) {
    setStatus("Drag to paint. Release to update the terrain. Ctrl + scroll to resize. Esc for coastline.");
  } else if (isTerrain) {
    refreshTerrainUI();
    setStatus("Terrain mode: drag green coastline vertices to expand or shrink land · Shift+click border edge to add vertex · Del to remove.");
  } else if (isZones) {
    setStatus("Zones mode: drag to paint neighborhoods (Shift erases). Then Roads → Add Residential / Add Commerce follows the paint.");
  } else if (isStory) {
    setStatus("Select a mission to see its route. Drag pins or select a step to edit its location.");
  } else if (isFoliage) {
    setStatus("Foliage mode: choose a brush or place a single plant. Select a plant to move or rotate it.");
  } else {
    setStatus("Object mode: click to select, drag to move, or pick an asset to place.");
  }
}

function refreshTerrainUI() {
  const poly = terrainEditor.getPolygon();
  const count = poly ? poly.length : 0;
  $("terrainVertBadge").textContent = `${count} verts`;
  const idx = terrainEditor.selectedIndex;
  const hasVert = Boolean(poly && idx >= 0 && idx < poly.length);
  $("btnTerrainDelVert").disabled = !hasVert || count <= 3;

  if (!hasVert) {
    $("terrainSelName").textContent = "No vertex selected";
    $("terrainSelMeta").textContent = `${count} coastline vertices · Drag a green handle or Shift+click edge to add.`;
    $("terrainVertexControls").hidden = true;
  } else {
    const [vx, vz] = poly[idx];
    $("terrainSelName").textContent = `Vertex #${idx + 1}`;
    $("terrainSelMeta").textContent = `X: ${vx.toFixed(2)}m · Z: ${vz.toFixed(2)}m (${count} total)`;
    $("terrainVertexControls").hidden = false;
    if (document.activeElement !== $("inVertX")) $("inVertX").value = vx.toFixed(2);
    if (document.activeElement !== $("inVertZ")) $("inVertZ").value = vz.toFixed(2);
    $("btnInspDelVert").disabled = count <= 3;
  }

  const list = $("vertexList");
  list.innerHTML = "";
  if (!poly) return;
  for (let i = 0; i < poly.length; i++) {
    const [vx, vz] = poly[i];
    const btn = document.createElement("button");
    btn.className = "item" + (i === idx ? " selected" : "");
    btn.style.cssText = "display:flex;justify-content:space-between;width:100%;text-align:left;background:" +
      (i === idx ? "#d96b27" : "transparent") + ";border:0;border-radius:5px;padding:7px 9px;font-size:13px;font-weight:" +
      (i === idx ? "800" : "600") + ";color:" + (i === idx ? "#fff" : "#eef2f6");
    btn.innerHTML = `<span>Vertex #${i + 1}</span><span style="opacity:.8;font-size:11px">${vx.toFixed(1)}, ${vz.toFixed(1)}</span>`;
    btn.addEventListener("click", () => terrainEditor.selectVertex(i));
    btn.addEventListener("dblclick", () => {
      terrainEditor.selectVertex(i);
      cam.target.set(vx, 0, vz);
      cam.halfH = Math.min(cam.halfH, 32);
    });
    list.appendChild(btn);
  }
}

function populateRoadSelects() {
  const fill = (el, list) => {
    el.replaceChildren(...list.map((item) => {
      const opt = document.createElement("option");
      opt.value = item.id;
      opt.textContent = item.label;
      return opt;
    }));
  };
  fill($("selDrawRoadType"), ROAD_TYPE_LIST);
  fill($("selDrawSidewalk"), SIDEWALK_STYLE_LIST);
  fill($("selDrawMedian"), MEDIAN_STYLE_LIST);
  fill($("selRoadSidewalk"), SIDEWALK_STYLE_LIST);
  fill($("selRoadMedian"), MEDIAN_STYLE_LIST);

  $("selDrawRoadType").value = roadEditor.drawOptions.type;
  $("selDrawSidewalk").value = roadEditor.drawOptions.sidewalk;
  $("selDrawMedian").value = roadEditor.drawOptions.median;

  const grid = $("roadTypeButtons");
  grid.replaceChildren(...ROAD_TYPE_LIST.map((spec, idx) => {
    const btn = document.createElement("button");
    btn.dataset.roadType = spec.id;
    btn.innerHTML = `${spec.shortLabel} <span class="kbd">(${idx + 4})</span>`;
    btn.title = `${spec.label} (${spec.width}m wide) — shortcut ${idx + 4} in Roads mode`;
    btn.addEventListener("click", () => {
      roadEditor.updateSelectedRoad(
        { type: spec.id },
        { syncTypeDefaults: $("chkSyncDefaults").checked, message: `Changed road type to ${spec.label}.` }
      );
    });
    return btn;
  }));
}
populateRoadSelects();

// Density sliders are intuitive: higher = more objects. Internally we keep
// storing the equivalent spacing in meters (in the map), mapping 0% -> off
// and 100% -> minimum spacing (which packs homes/commercial lots fully).
const SPACING_MAX = 80;
const ACCESSORY_DENSITY_MIN_SPACING = 4;
function spacingToDensity(spacing, minSpacing = ACCESSORY_DENSITY_MIN_SPACING) {
  const s = Number(spacing);
  if (!Number.isFinite(s) || s <= 0) return 0;
  const d = 1 + 99 * (SPACING_MAX - Math.min(SPACING_MAX, s)) / (SPACING_MAX - minSpacing);
  return Math.max(0, Math.min(100, Math.round(d)));
}
function densityToSpacing(density, minSpacing = ACCESSORY_DENSITY_MIN_SPACING) {
  const d = Number(density);
  if (!Number.isFinite(d) || d <= 0) return 0;
  return Math.max(minSpacing, Math.min(SPACING_MAX, SPACING_MAX - (SPACING_MAX - minSpacing) * (Math.min(100, d) - 1) / 99));
}
const BUILDING_GAP_MAX = 20;
// Buildings have no "off" on the density slider: 0% = widest gaps (fewest),
// 100% = zero gap (facades packed flush, no empty lots).
function gapToDensity(gap) {
  const g = Number(gap);
  if (!Number.isFinite(g)) return 83;
  return Math.max(0, Math.min(100, Math.round(100 - 99 * Math.min(BUILDING_GAP_MAX, Math.max(0, g)) / BUILDING_GAP_MAX)));
}
function densityToGap(density) {
  const d = Number(density);
  if (!Number.isFinite(d)) return ROAD_BUILDING_DEFAULTS.homeSpacing;
  return Math.round(Math.max(0, Math.min(BUILDING_GAP_MAX, BUILDING_GAP_MAX * (100 - Math.min(100, Math.max(0, d))) / 99)) * 10) / 10;
}
function formatDensity(v) {
  const d = Number(v) || 0;
  return d <= 0 ? "Off" : `${d}%`;
}
function formatBuildingGap(v) {
  return `${Math.round((Number(v) || 0) * 10) / 10}m`;
}
function isGrassMedianRoad(type, median) {
  return type === "parkway" && (median === "grass_wide" || median === "grass");
}

function refreshRoadUI() {
  const isDraw = roadEditor.tool === "draw";
  const isCut = roadEditor.tool === "cut";
  $("btnRoadSelect").classList.toggle("active", !isDraw && !isCut);
  $("btnRoadCut").classList.toggle("active", isCut);
  $("btnRoadCut").disabled = isDraw || isCut || !roadEditor.getSelectedRoad();
  $("cutRoadConfig").hidden = !isCut;
  $("btnRoadDraw").classList.toggle("active", isDraw);
  $("drawRoadConfig").hidden = !isDraw;
  $("wrapDrawMedian").hidden = !(roadEditor.drawOptions.type === "boulevard" || roadEditor.drawOptions.type === "parkway");
  // Reflect the current draw options (inherited from the last drawn road) in the Draw config controls.
  $("selDrawRoadType").value = roadEditor.drawOptions.type;
  $("selDrawSidewalk").value = roadEditor.drawOptions.sidewalk;
  $("selDrawMedian").value = roadEditor.drawOptions.median || "planter";
  $("chkDrawSmooth").checked = Boolean(roadEditor.drawOptions.smooth);
  $("chkDrawCulDeSac").checked = Boolean(roadEditor.drawOptions.culDeSac);
  $("chkDrawCrosswalks").checked = Boolean(roadEditor.drawOptions.crosswalks);
  $("chkDrawPoles").checked = Boolean(roadEditor.drawOptions.poles);
  $("drawAccessoryControls").hidden = !isGrassMedianRoad(roadEditor.drawOptions.type, roadEditor.drawOptions.median);
  if (document.activeElement !== $("drawLampSpacing")) $("drawLampSpacing").value = spacingToDensity(roadEditor.drawOptions.lampSpacing ?? 30);
  if (document.activeElement !== $("drawTreeSpacing")) $("drawTreeSpacing").value = spacingToDensity(roadEditor.drawOptions.treeSpacing ?? 30);
  $("drawLampSpacingVal").textContent = formatDensity(spacingToDensity(roadEditor.drawOptions.lampSpacing ?? 30));
  $("drawTreeSpacingVal").textContent = formatDensity(spacingToDensity(roadEditor.drawOptions.treeSpacing ?? 30));
  $("btnFinishRoad").disabled = roadEditor.drawingPoints.length < 2;
  canvas.classList.toggle("placing", editorMode === "roads" && (isDraw || isCut));

  const road = roadEditor.getSelectedRoad();
  const selNodeCount = roadEditor.getSelectedNodeCount();
  const selRoadCount = roadEditor.getSelectedRoadCount();
  if (!road && selNodeCount === 0) {
    $("roadSelName").textContent = "No road selected";
    $("roadSelMeta").textContent = isDraw
      ? `Drawing: ${roadEditor.drawingPoints.length} point(s) placed.`
      : "Click a road on the map, Shift+drag to select vertices, or pick one below.";
    $("roadInspectorControls").hidden = true;
  } else {
    const spec = getRoadTypeSpec(road.type);
    const multiRoadVerts = selRoadCount > 1;
    $("roadSelName").textContent = multiRoadVerts
      ? `${selNodeCount} vertices (${selRoadCount} roads)`
      : road.name;
    const section = roadEditor.getSelectedSection();
    const nodeInfo = selNodeCount > 1
      ? ` · ${selNodeCount} vertices selected`
      : roadEditor.selectedNodeIndex >= 0
        ? ` · Node #${roadEditor.selectedNodeIndex + 1} (${road.points[roadEditor.selectedNodeIndex][0]}, ${road.points[roadEditor.selectedNodeIndex][1]})`
        : "";
    $("roadSelMeta").textContent = multiRoadVerts
      ? "Press Delete or Backspace to remove all selected vertices."
      : `${spec.label} (${spec.width}m) · ${road.points.length} nodes${nodeInfo}`;
    if (section) $("roadSelMeta").textContent += " | Section: vertices " + (section.from + 1) + " to " + (section.to + 1);
    $("btnDeleteSection").disabled = !section || roadEditor.tool !== "select";
    $("roadInspectorControls").hidden = false;
    if (document.activeElement !== $("inRoadName")) $("inRoadName").value = road.name;
    $("selRoadSidewalk").value = road.sidewalk;
    $("inRoadPlanterDensity").value = road.planterDensity ?? 0;
    $("roadPlanterDensityVal").textContent = formatDensity(road.planterDensity ?? 0);
    $("roadPlanterDensityHint").textContent = road.sidewalk === "none"
      ? "No sidewalk? Planters sit on the roadside verge."
      : "Mixes three styles along the sidewalk edge.";
    $("selBridgeStyle").value = road.bridgeStyle || "concrete";
    if (document.activeElement !== $("inBridgeHeight")) $("inBridgeHeight").value = road.bridgeHeight ?? 0.85;
    $("selRoadMedian").value = road.median || "planter";
    $("wrapRoadMedian").hidden = !(road.type === "boulevard" || road.type === "parkway");
    $("roadAccessoryControls").hidden = !isGrassMedianRoad(road.type, road.median);
    if (document.activeElement !== $("inRoadLampSpacing")) $("inRoadLampSpacing").value = spacingToDensity(road.lampSpacing ?? 30);
    if (document.activeElement !== $("inRoadTreeSpacing")) $("inRoadTreeSpacing").value = spacingToDensity(road.treeSpacing ?? 30);
    $("lampSpacingVal").textContent = formatDensity(spacingToDensity(road.lampSpacing ?? 30));
    $("treeSpacingVal").textContent = formatDensity(spacingToDensity(road.treeSpacing ?? 30));
    if (document.activeElement !== $("inHomeSetback")) $("inHomeSetback").value = road.homeSetback ?? ROAD_BUILDING_DEFAULTS.homeSetback;
    if (document.activeElement !== $("inHomeSpacing")) $("inHomeSpacing").value = gapToDensity(road.homeSpacing ?? ROAD_BUILDING_DEFAULTS.homeSpacing);
    if (document.activeElement !== $("inCommerceSetback")) $("inCommerceSetback").value = road.commerceSetback ?? ROAD_BUILDING_DEFAULTS.commerceSetback;
    if (document.activeElement !== $("inCommerceSpacing")) $("inCommerceSpacing").value = gapToDensity(road.commerceSpacing ?? ROAD_BUILDING_DEFAULTS.commerceSpacing);
    $("homeSetbackVal").textContent = formatBuildingGap(road.homeSetback ?? ROAD_BUILDING_DEFAULTS.homeSetback);
    $("homeSpacingVal").textContent = formatDensity(gapToDensity(road.homeSpacing ?? ROAD_BUILDING_DEFAULTS.homeSpacing));
    $("commerceSetbackVal").textContent = formatBuildingGap(road.commerceSetback ?? ROAD_BUILDING_DEFAULTS.commerceSetback);
    $("commerceSpacingVal").textContent = formatDensity(gapToDensity(road.commerceSpacing ?? ROAD_BUILDING_DEFAULTS.commerceSpacing));
    $("chkRoadSmooth").checked = Boolean(road.smooth);
    $("chkRoadCrosswalks").checked = Boolean(road.crosswalks);
    $("chkRoadPoles").checked = Boolean(road.poles);
    $("chkRoadBridgeSkip").checked = Boolean(road.skipSidewalkAtBridge);
    const node = roadEditor.selectedNodeIndex;
    const singleNode = selNodeCount <= 1 && node >= 0;
    const atStart = singleNode && node === 0;
    const atEnd = singleNode && node === road.points.length-1;
    $("btnRoadCulDeSac").disabled = !(atStart || atEnd) || !["boulevard","parkway","avenue","suburb","residential"].includes(road.type);
    $("btnRoadCulDeSac").textContent = atStart && road.culDeSacStart || atEnd && road.culDeSacEnd ? "Remove cul-de-sac at selected endpoint" : "Add cul-de-sac at selected endpoint";
    $("btnSplitRoad").disabled = !(singleNode && node > 0 && node < road.points.length - 1);
    $("btnDeleteNode").disabled = selNodeCount === 0 || roadEditor.tool !== "select";
    $("btnDeleteNode").textContent = selNodeCount > 1
      ? `Del ${selNodeCount} Vertices (Del)`
      : "Del Vertex (Backspace)";
    document.querySelectorAll("#roadTypeButtons button").forEach((b) => {
      b.classList.toggle("active", b.dataset.roadType === road.type);
    });
  }

  const list = $("roadList");
  const roads = Array.isArray(currentRoads.paths) ? currentRoads.paths : [];
  list.innerHTML = "";
  if (!roads.length) {
    list.innerHTML = `<div style="font-size:13px;color:#a9bacd;padding:8px">No roads. Click Draw Road or Re-seed.</div>`;
    return;
  }
  for (const r of roads) {
    const spec = getRoadTypeSpec(r.type);
    const btn = document.createElement("button");
    btn.className = "item" + (r.id === roadEditor.selectedRoadId || roadEditor.selectedNodes.has(r.id) ? " selected" : "");
    btn.innerHTML = `<span></span><span class="badge">${spec.shortLabel}</span>`;
    btn.firstChild.textContent = r.name;
    btn.addEventListener("click", () => {
      roadEditor.setTool("select");
      roadEditor.selectRoad(r.id, -1);
    });
    btn.addEventListener("dblclick", () => {
      roadEditor.setTool("select");
      roadEditor.selectRoad(r.id, -1);
      if (r.points.length) {
        const mid = r.points[Math.floor(r.points.length / 2)];
        cam.target.set(mid[0], 0, mid[1]);
        cam.halfH = Math.min(cam.halfH, 34);
      }
    });
    list.appendChild(btn);
  }
}

// Pointer events may arrive faster than the renderer. Keep a few points to
// retain corners in a fast stroke, but move the hover ring at most once a frame.
let brushInput = null;
let brushPreviewUntil = 0;
let brushObjectsChanged = false;
function activeStroke(kind) {
  if (kind === "terrain") return stroke;
  if (kind === "foliage") return foliageStroke;
  if (kind === "beach-prop") return beachPropStroke;
  if (kind === "zones") return zoneStroke;
  return null;
}
function queueBrushInput(kind, e) {
  if (brushInput?.kind !== kind) brushInput = { kind, samples: [] };
  const samples = brushInput.samples;
  const sample = { clientX: e.clientX, clientY: e.clientY, pointerId: e.pointerId, shiftKey: e.shiftKey };
  if (activeStroke(kind)?.pointerId !== e.pointerId) {
    if (activeStroke(kind)) return;
    samples.length = 0;
  } else if (samples.length >= 8) {
    brushInput.samples = samples.filter((_, i) => i % 2 === 0);
  }
  brushInput.samples.push(sample);
}
function flushBrushInput(onlyKind) {
  if (!brushInput || (onlyKind && brushInput.kind !== onlyKind)) return;
  const { kind, samples } = brushInput;
  brushInput = null;
  if (!samples.length || drag ||
      (kind === "foliage" && !foliageBrushing) ||
      (kind === "beach-prop" && !beachPropBrushing) ||
      (kind === "terrain" && !brushing) ||
      (kind === "zones" && editorMode !== "zones")) return;
  const current = activeStroke(kind);
  const lastInput = samples.at(-1);
  const point = groundPoint(lastInput);
  if (kind === "foliage") previewFoliageBrush(point);
  else if (point && kind === "terrain") previewBrush(point, lastInput.shiftKey);
  else if (point && kind === "zones") previewZoneBrush(point, lastInput.shiftKey);
  if (current) {
    for (const sample of samples) {
      if (sample.pointerId !== current.pointerId) continue;
      const p = sample === lastInput ? point : groundPoint(sample);
      if (!p) continue;
      if (kind === "foliage") paintFoliageAt(p);
      else if (kind === "beach-prop") paintBeachPropAt(p);
      else if (kind === "terrain") paintPoint(p, sample.shiftKey);
      else paintZoneAt(p, sample.shiftKey);
    }
  }
  if (kind === "terrain") return;
  brushPreviewUntil = performance.now() + 145;
  needsRender = true;
}

canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => {
  e.stopPropagation();
  brushInput = null;
  canvas.focus({ preventScroll: true });
  if (editorMode === "story" && e.button === 0) { storyEditor.placeOnCanvas(e); return; }
  canvas.setPointerCapture(e.pointerId);
  if (!buildingMenu.hidden && e.button === 0) {
    if (propParts.size && beginPropDrag(e)) return;
    showBuildingMenu(false);
  }

  if (editorMode === "fences" && e.button === 0) { fenceEditor.down(e); return; }
  if (editorMode === "foliage" && foliageBrushing && e.button === 0) {
    const p = groundPoint(e);
    if (!p || foliageStroke) return;
    foliageStroke = { pointerId: e.pointerId, changed: false, last: null,
      ...(foliageBrushKind === "erase"
        ? { erasable: [...records.values()].filter(isBrushFoliage) }
        : { tryPlace: createFoliageClearance(roadFootprints, records.values(),
            obj => motionPreview.bounds(obj), isBrushFoliage) }),
    };
    previewFoliageBrush(p);
    paintFoliageAt(p, true);
    return;
  }

  if (editorMode === "objects" && beachPropBrushing && e.button === 0) {
    const p = groundPoint(e);
    if (!p || beachPropStroke) return;
    beachPropStroke = { pointerId: e.pointerId, changed: false, last: null };
    paintBeachPropAt(p, true);
    return;
  }

  if (editorMode === "zones") {
    if (e.button === 1) {
      e.preventDefault();
      drag = { mode: "pan", x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false };
      return;
    }
    if (e.button === 2) {
      drag = { mode: "orbit", x: e.clientX, y: e.clientY };
      return;
    }
    if (e.button === 0) {
      const p = groundPoint(e);
      if (!p || zoneStroke) return;
      zoneStroke = { pointerId: e.pointerId, changed: false };
      previewZoneBrush(p, e.shiftKey);
      paintZoneAt(p, e.shiftKey);
    }
    return;
  }

  if (editorMode === "terrain") {
    if (e.button === 1) {
      e.preventDefault();
      drag = { mode: "pan", x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false };
      return;
    }
    if (e.button === 2) {
      drag = { mode: "orbit", x: e.clientX, y: e.clientY };
      return;
    }
    if (e.button === 0) {
      const p = groundPoint(e);
      if (brushing) {
        if (!p || stroke) return;
        terrainEditor.ensurePolygon();
        stroke = { pointerId: e.pointerId, segments: [] };
        previewBrush(p, e.shiftKey);
        paintPoint(p, e.shiftKey);
        return;
      }
      terrainEditor.handlePointerDown(e, p, { gridSnap: parseFloat($("selSnap").value) || 0, cameraHalfH: cam.halfH });
    }
    return;
  }

  if (editorMode === "roads") {
    roadPointer = { clientX: e.clientX, clientY: e.clientY };
    if (roadEditor.updatePickHover(null)) needsRender = true;
    if (e.button === 1) {
      e.preventDefault();
      drag = { mode: "pan", x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false };
      return;
    }
    if (e.button === 2 && roadEditor.tool === "cut") { cancelRoadCut(); return; }
    if (e.button === 2 && roadEditor.tool === "draw" && roadEditor.drawingPoints.length > 0) {
      const p = groundPoint(e);
      roadEditor.handlePointerDown(e, p, { gridSnap: parseFloat($("selSnap").value) || 0, cameraHalfH: cam.halfH });
      return;
    }
    if (e.button === 2) {
      drag = { mode: "orbit", x: e.clientX, y: e.clientY };
      return;
    }
    if (e.button === 0) {
      if (e.shiftKey && roadEditor.tool === "select") {
        drag = { mode: "selectRect", pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, moved: false, additive: true, active: "roads" };
        return;
      }
      const p = groundPoint(e);
      roadEditor.handlePointerDown(e, p, { gridSnap: parseFloat($("selSnap").value) || 0, cameraHalfH: cam.halfH });
    }
    return;
  }

  if (placing && e.button === 0) {
    const p = groundPoint(e);
    if (p) {
      const x = snapValue(p.x), z = snapValue(p.z);
      const map = { terrain: currentTerrain, roads: currentRoads };
      if (placing.category === "beach" && !canPlaceBeachProp(x, z)) {
        setStatus("Beach props can only be placed on beach terrain.");
        return;
      }
      if (placing.category === "foliage") {
        if (!onCustomLand(x, z, 0, currentTerrain)) {
          setStatus("Foliage cannot be placed in the ocean.");
          return;
        }
        if (isRoadPavement(x, z, map)) {
          setStatus("Foliage cannot be placed on pavement. Sidewalks and planted medians are open.");
          return;
        }
        if (isBeachPoint(x, z) && !isPalmAsset(placing.type)) {
          setStatus("Only palm trees can be placed on the beach.");
          return;
        }
      }
      // Reuse the ghost's seed/rotation so the placed asset matches what was previewed.
      const rec = addAssetObject(placing.type, placingPreviewSeed, null);
      rec.obj.position.set(x, rec.obj.position.y, z);
      rec.obj.rotation.y = placingPreviewRotY;
      rec.original = snapshotTransform(rec.obj);
      selection.clear(); selection.add(rec.id);
      refreshList(); refreshSelectionUI(); pushHistory();
      setStatus(`Placed ${rec.name} at ${rec.obj.position.x.toFixed(1)}, ${rec.obj.position.z.toFixed(1)}.` +
        (e.shiftKey || rec.category === "foliage" ? " Keep clicking to place more (Esc to stop)." : ""));
      if (!e.shiftKey && rec.category !== "foliage") setPlacing(null);
      else refreshPlacingPreview({ x: rec.obj.position.x, z: rec.obj.position.z }); // fresh ghost for the next click
    }
    return;
  }
  if (placing && e.button === 2) { setPlacing(null); return; }

  if (e.button === 1) {
    e.preventDefault();
    drag = { mode: "pan", x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false };
    return;
  }
  if (e.button === 2) {
    drag = { mode: "orbit", x: e.clientX, y: e.clientY };
    return;
  }
  if (e.button !== 0) return;

  const gizmoAxis = pickGizmo(e);
  if (gizmoAxis) {
    const center = selectionCenter();
    const anchor = gizmo.position.clone(); // sample the handle, retain the original rotation pivot
    drag = {
      mode: "gizmo", axis: gizmoAxis, center, anchor, moved: false,
      startT: gizmoAxis === "rot" ? null : gizmoAxisParam(e, anchor, GIZMO_AXIS_DIR[gizmoAxis]),
      startAngle: gizmoAxis === "rot" ? gizmoRingAngle(e, anchor) : null,
      starts: selectedRecords().map((r) => ({ rec: r, pos: r.obj.position.clone(), rotY: r.obj.rotation.y })),
    };
    canvas.style.cursor = "grabbing";
    return;
  }

  if (e.shiftKey) {
    drag = { mode: "selectRect", pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, moved: false, additive: true, active: "objects" };
    return;
  }

  const rec = pickRecord(e);
  if (rec) {
    if (!selection.has(rec.id)) {
      selectRecord(rec);
    }
    const p = groundPoint(e);
    drag = {
      mode: "move", x: e.clientX, y: e.clientY, moved: false,
      startGround: p, primaryId: rec.id,
      starts: selectedRecords().map((r) => ({ rec: r, pos: r.obj.position.clone() })),
    };
  } else if (!e.shiftKey) clearSelection();
}, { capture: true });

canvas.addEventListener("pointermove", (e) => {
  if (propDrag) { moveBuildingProp(e); return; }
  if (!drag && !buildingMenu.hidden && propParts.size) {
    const hit = pickBuildingProp(e);
    outlineProp(hit?.id ?? selectedProp);
    canvas.style.cursor = hit?.id ? "grab" : "default";
    return;
  }
  if (editorMode === "roads") roadPointer = { clientX: e.clientX, clientY: e.clientY };
  if (editorMode === "fences" && !drag) { fenceEditor.move(e); return; }
  if (!drag && editorMode === "foliage" && foliageBrushing) { queueBrushInput("foliage", e); return; }
  if (!drag && editorMode === "objects" && beachPropBrushing && beachPropStroke?.pointerId === e.pointerId) { queueBrushInput("beach-prop", e); return; }
  if (!drag && editorMode === "zones") { queueBrushInput("zones", e); return; }
  if (!drag && editorMode === "terrain" && brushing) { queueBrushInput("terrain", e); return; }
  if (editorMode === "terrain" && !drag) {
    const p = groundPoint(e);
    if (p) terrainEditor.handlePointerMove(e, p, { gridSnap: parseFloat($("selSnap").value) || 0, cameraHalfH: cam.halfH });
    return;
  }
  if (editorMode === "roads" && !drag) {
    const p = groundPoint(e);
    if (roadEditor.handlePointerMove(e, p, { gridSnap: parseFloat($("selSnap").value) || 0, cameraHalfH: cam.halfH })) needsRender = true;
    return;
  }
  if (placing && placingPreview) {
    const p = groundPoint(e);
    if (p) {
      placingPreview.position.x = snapValue(p.x);
      placingPreview.position.z = snapValue(p.z);
      const previewX = placingPreview.position.x, previewZ = placingPreview.position.z;
      const blocked = placing.category === "beach"
        ? !canPlaceBeachProp(previewX, previewZ)
        : placing.category === "foliage" && (
          !onCustomLand(previewX, previewZ, 0, currentTerrain) ||
          isRoadPavement(previewX, previewZ, { terrain: currentTerrain, roads: currentRoads }) ||
          (isBeachPoint(previewX, previewZ) && !isPalmAsset(placing.type)));
      placingPreview.visible = !blocked;
      if (!blocked && (previewPads.length || placingPreview.userData.fitFoundation)) fitPreviewPads();
    } else {
      placingPreview.visible = false;
    }
  }
  if (!drag) {
    if ((editorMode === "objects" || editorMode === "foliage") && !placing) setGizmoHover(pickGizmo(e));
    return;
  }
  e.stopPropagation();
  if (drag.mode === "gizmo") {
    if (drag.axis === "rot") {
      const angle = gizmoRingAngle(e, drag.anchor);
      if (angle == null || drag.startAngle == null) return;
      let delta = angle - drag.startAngle;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      if (e.shiftKey) delta = Math.round(delta / (Math.PI / 12)) * (Math.PI / 12);
      const cos = Math.cos(delta), sin = Math.sin(delta);
      for (const s of drag.starts) {
        const dx = s.pos.x - drag.center.x, dz = s.pos.z - drag.center.z;
        s.rec.obj.position.x = drag.center.x + dx * cos - dz * sin;
        s.rec.obj.position.z = drag.center.z + dx * sin + dz * cos;
        s.rec.obj.rotation.y = s.rotY - delta;
      }
      if (delta) drag.moved = true;
    } else {
      const dir = GIZMO_AXIS_DIR[drag.axis];
      const t = gizmoAxisParam(e, drag.anchor, dir);
      if (t == null || drag.startT == null) return;
      let delta = t - drag.startT;
      const primaryStart = drag.starts[0]?.pos;
      if (primaryStart && parseFloat($("selSnap").value) > 0) {
        delta = snapValue(primaryStart[drag.axis] + delta) - primaryStart[drag.axis];
      }
      for (const s of drag.starts) {
        s.rec.obj.position.copy(s.pos).addScaledVector(dir, delta);
      }
      if (delta) drag.moved = true;
    }
    refreshInspectorValues();
    return;
  }
  if (drag.mode === "selectRect") {
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 3) drag.moved = true;
    const left = Math.min(drag.startX, e.clientX), right = Math.max(drag.startX, e.clientX);
    const top = Math.min(drag.startY, e.clientY), bottom = Math.max(drag.startY, e.clientY);
    const el = $("selectionRect");
    el.style.left = `${left}px`; el.style.top = `${top}px`;
    el.style.width = `${right - left}px`; el.style.height = `${bottom - top}px`;
    el.style.display = "block";
    return;
  }
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;

  if (isCameraDrag() && (dx || dy)) dragPreviewUntil = performance.now() + MOTION_SETTLE_MS;
  if (drag.mode === "orbit") {
    cam.azimuth -= dx * 0.006;
    cam.elevation = THREE.MathUtils.clamp(cam.elevation + dy * 0.005, 0.25, 1.45);
    drag.x = e.clientX; drag.y = e.clientY;
    return;
  }
  if (drag.mode === "pan") {
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 3) drag.moved = true;
    const scale = (2 * cam.halfH) / Math.max(1, canvas.clientHeight) * 1.35;
    const right = new THREE.Vector3(Math.cos(cam.azimuth), 0, -Math.sin(cam.azimuth));
    const forward = new THREE.Vector3(-Math.sin(cam.azimuth), 0, -Math.cos(cam.azimuth));
    cam.target.addScaledVector(right, -dx * scale);
    cam.target.addScaledVector(forward, dy * scale);
    drag.x = e.clientX; drag.y = e.clientY;
    return;
  }
  if (drag.mode === "move") {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 3) drag.moved = true;
    if (!drag.moved || !drag.startGround) return;
    const p = groundPoint(e);
    if (!p) return;
    let deltaX = p.x - drag.startGround.x;
    let deltaZ = p.z - drag.startGround.z;
    const primaryStart = drag.starts.find((s) => s.rec.id === drag.primaryId)?.pos;
    if (primaryStart && parseFloat($("selSnap").value) > 0) {
      deltaX = snapValue(primaryStart.x + deltaX) - primaryStart.x;
      deltaZ = snapValue(primaryStart.z + deltaZ) - primaryStart.z;
    }
    for (const s of drag.starts) {
      s.rec.obj.position.x = s.pos.x + deltaX;
      s.rec.obj.position.z = s.pos.z + deltaZ;
    }
    refreshInspectorValues();
  }
}, { capture: true });

canvas.addEventListener("pointerleave", () => {
  roadPointer = null;
  if (placingPreview) placingPreview.visible = false;
  if (editorMode === "roads") { roadEditor.updatePickHover(null); roadEditor.showCutPreview(null); }
  if (!drag) setGizmoHover(null);
});

canvas.addEventListener("pointerup", (e) => {
  e.stopPropagation();
  if (propDrag?.pointerId === e.pointerId) {
    moveBuildingProp(e);
    finishPropDrag(true);
    return;
  }
  if (editorMode === "fences" && e.button === 0) { fenceEditor.up(e); return; }
  if (beachPropStroke?.pointerId === e.pointerId) {
    flushBrushInput("beach-prop");
    const p = groundPoint(e);
    if (p) paintBeachPropAt(p);
    finishBeachPropStroke();
    return;
  }
  if (foliageStroke?.pointerId === e.pointerId) {
    flushBrushInput("foliage");
    const p = groundPoint(e);
    if (p) paintFoliageAt(p, foliageBrushKind === "erase");
    finishFoliageStroke();
    return;
  }
  if (stroke?.pointerId === e.pointerId) {
    flushBrushInput("terrain");
    const p = groundPoint(e);
    if (p) paintPoint(p, e.shiftKey, true);
    finishStroke();
    return;
  }
  if (zoneStroke?.pointerId === e.pointerId) {
    flushBrushInput("zones");
    const p = groundPoint(e);
    if (p) paintZoneAt(p, e.shiftKey);
    finishZoneStroke();
    return;
  }
  if (editorMode === "terrain" && terrainEditor.handlePointerUp()) {
    return;
  }
  if (editorMode === "roads" && roadEditor.handlePointerUp()) {
    return;
  }
  if (!drag) return;
  if (drag.mode === "selectRect") {
    const rect = { left: Math.min(drag.startX, e.clientX), right: Math.max(drag.startX, e.clientX), top: Math.min(drag.startY, e.clientY), bottom: Math.max(drag.startY, e.clientY) };
    $("selectionRect").style.display = "none";
    if (drag.moved && drag.active === "objects" && (editorMode === "objects" || editorMode === "foliage")) selectObjectsInScreenRect(rect, drag.additive);
    if (drag.active === "roads" && editorMode === "roads") {
      if (drag.moved) {
        selectRoadVerticesInScreenRect(rect, drag.additive);
      } else {
        const p = groundPoint(e);
        roadEditor.handleShiftClick(p, { cameraHalfH: cam.halfH });
      }
    }
    drag = null;
    return;
  }
  if (drag.mode === "move" && drag.moved) {
    clearRoadFoliage();
    pushHistory();
    const p = selectedRecords()[0];
    if (p) setStatus(`Moved to ${p.obj.position.x.toFixed(1)}, ${p.obj.position.z.toFixed(1)}. Click Save File to update the game map.`);
  }
  if (drag.mode === "gizmo") {
    canvas.style.cursor = "";
    if (drag.moved) {
      clearRoadFoliage();
      pushHistory();
      const p = selectedRecords()[0];
      if (p) setStatus(drag.axis === "rot"
        ? `Rotated to ${$("inRot").value}°. Click Save File to update the game map.`
        : `Moved to ${p.obj.position.x.toFixed(1)}, ${p.obj.position.y.toFixed(1)}, ${p.obj.position.z.toFixed(1)}. Click Save File to update the game map.`);
    }
  }
  drag = null;
}, { capture: true });

canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (foliageBrushing && (e.ctrlKey || e.metaKey)) {
    if (!foliageStroke) {
      $("foliageBrushRadius").valueAsNumber -= Math.sign(e.deltaY);
      sizeFoliageBrush();
    }
    return;
  }
  if (beachPropBrushing && (e.ctrlKey || e.metaKey)) {
    if (!beachPropStroke) {
      $("beachPropBrushRadius").valueAsNumber -= Math.sign(e.deltaY);
      sizeBeachPropBrush();
    }
    return;
  }
  if (brushing && (e.ctrlKey || e.metaKey)) {
    if (!stroke) {
      $("brushRadius").valueAsNumber -= Math.sign(e.deltaY);
      sizeBrush();
    }
    return;
  }
  const before = groundPoint(e);
  const nextHalfH = THREE.MathUtils.clamp(cam.halfH * Math.exp(e.deltaY * 0.0011), CAMERA_MIN_HALF_H, CAMERA_MAX_HALF_H);
  if (nextHalfH === cam.halfH) return;
  cam.halfH = nextHalfH;
  wheelPreviewUntil = performance.now() + MOTION_SETTLE_MS;
  updateCamera();
  const after = groundPoint(e);
  if (before && after) {
    cam.target.x += before.x - after.x;
    cam.target.z += before.z - after.z;
  }
}, { capture: true, passive: false });

canvas.addEventListener("dblclick", (e) => {
  if (brushing || editorMode === "fences") return;
  if (editorMode === "roads") {
    if (roadEditor.tool === "draw" && roadEditor.drawingPoints.length >= 2) {
      roadEditor.finishDrawing();
    }
    return;
  }
  const rec = pickRecord(e);
  if (rec) { selectRecord(rec); focusSelection(); }
});

// ---------- palette ----------
function clearPlacingPreview() {
  if (!placingPreview) return;
  placingPreview.traverse((node) => {
    if (!node.isMesh) return;
    for (const mat of Array.isArray(node.material) ? node.material : [node.material]) mat?.dispose?.();
  });
  view.scene.remove(placingPreview);
  placingPreview = null;
  previewPads = [];
}

function fitPreviewPads() {
  const map = {terrain: currentTerrain};
  const {x,z} = placingPreview.position;
  if (placingPreview.userData.fitFoundation) placingPreview.position.y = fitHouseFoundation(placingPreview,map);
  else if (previewPads.some(p => p.userData.lawn)) placingPreview.position.y = landHeight(x,z,map);
  updatePads(previewPads, padLand, undefined, map);
}

function refreshPlacingPreview(at) {
  const prevPos = placingPreview ? placingPreview.position.clone() : null;
  clearPlacingPreview();
  if (!placing) return;
  placingPreviewSeed = Math.floor(Math.random() * 100000) + 1;
  const created = createAssetObject(placing.type, placingPreviewSeed);
  if (!created) return;
  placingPreview = created.obj;
  previewPads = padMeshes(placingPreview);
  placingPreviewRotY = ["foliage", "beach"].includes(placing.category) && !isPalmAsset(placing.type) ? Math.random() * Math.PI * 2 : 0;
  placingPreview.rotation.y = placingPreviewRotY;
  placingPreview.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = false;
    node.receiveShadow = false;
    node.raycast = () => {};
    if (!node.material) return;
    const ghostify = (mat) => {
      const clone = mat.clone();
      clone.transparent = true;
      clone.opacity = 0.55;
      clone.depthWrite = false;
      return clone;
    };
    node.material = Array.isArray(node.material) ? node.material.map(ghostify) : ghostify(node.material);
  });
  const anchor = at || prevPos;
  if (anchor) {
    placingPreview.position.x = anchor.x;
    placingPreview.position.z = anchor.z;
    placingPreview.visible = true;
  } else {
    placingPreview.visible = false;
  }
  view.scene.add(placingPreview);
  if (anchor && (previewPads.length || placingPreview.userData.fitFoundation)) fitPreviewPads();
}

function setPlacing(def, btn) {
  placing = def;
  if (def && foliageBrushing) setFoliageBrush(null);
  if (def && beachPropBrushing) setBeachPropBrush(false);
  if (def) refreshPlacingPreview();
  else clearPlacingPreview();
  updateGizmo();
  canvas.classList.toggle("placing", !!def || foliageBrushing || beachPropBrushing);
  document.querySelectorAll("#paletteBody button, #foliagePaletteBody button").forEach((b) => b.classList.toggle("active", b === btn && !!def));
  if (def) setStatus(def.category === "beach"
    ? `Placing: ${def.label}. Beach terrain only. Shift+click = more, Esc = cancel.`
    : `Placing: ${def.label}. Click the ground. Shift+click = more, Esc = cancel.`);
}

for (const [kind, id] of Object.entries(foliageBrushButtons)) {
  $(id).addEventListener("click", () => setFoliageBrush(foliageBrushKind === kind ? null : kind));
}
for (const { type, label } of newPalmAssets) $("selPalmBrushStyle").append(new Option(label, type));
$("foliageBrushRadius").addEventListener("input", sizeFoliageBrush);
$("btnBeachPropBrush").addEventListener("click", () => setBeachPropBrush(!beachPropBrushing));
$("beachPropBrushRadius").addEventListener("input", sizeBeachPropBrush);
sizeFoliageBrush();
sizeBeachPropBrush();
const assetPaletteGroups = [];
function addAssetPaletteGroup(body, name, items, open = false) {
  if (!items.length) return;
  const details = document.createElement("details");
  details.open = open;
  const summary = document.createElement("summary");
  summary.textContent = name;
  const grid = document.createElement("div");
  grid.className = "grid";
  const buttons = [];
  for (const item of items) {
    const btn = document.createElement("button");
    btn.textContent = item.label;
    btn.title = `Place: ${item.label}`;
    btn.dataset.search = `${item.label} ${item.type} ${name}`.toLowerCase();
    btn.addEventListener("click", () => setPlacing(placing === item ? null : item, btn));
    grid.appendChild(btn);
    buttons.push(btn);
  }
  details.append(summary, grid);
  body.appendChild(details);
  if (body.id === "paletteBody") assetPaletteGroups.push({ details, buttons, defaultOpen: open });
}
const allFoliageAssets = ASSETS.flatMap(({ items }) => items).filter(isFoliagePaletteAsset);
addAssetPaletteGroup($("foliagePaletteBody"), "Palms",
  allFoliageAssets.filter(({ type }) => palmBrushTypes.includes(type)), true);
addAssetPaletteGroup($("foliagePaletteBody"), "Other trees, plants and hedges",
  allFoliageAssets.filter(({ type }) => !isPalmAsset(type)), true);
for (const section of ASSETS) {
  addAssetPaletteGroup($("paletteBody"), section.section,
    section.items.filter((item) => !isFoliagePaletteAsset(item)), section.categoryId === "family");
}
function filterAssetPalette() {
  const terms = $("assetSearch").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const searching = terms.length > 0;
  let matches = 0;
  for (const { details, buttons, defaultOpen } of assetPaletteGroups) {
    let groupMatches = 0;
    for (const btn of buttons) {
      const match = !searching || terms.every((term) => btn.dataset.search.includes(term));
      btn.hidden = !match;
      if (match) groupMatches++;
    }
    details.hidden = groupMatches === 0;
    details.open = searching ? groupMatches > 0 : defaultOpen;
    matches += groupMatches;
  }
  $("paletteNoResults").hidden = !searching || matches > 0;
}
$("assetSearch").addEventListener("input", filterAssetPalette);
$("assetSearch").addEventListener("keydown", (e) => {
  if (e.key === "Escape" && e.currentTarget.value) {
    e.currentTarget.value = "";
    filterAssetPalette();
    e.stopPropagation();
  }
});

// ---------- toolbar / terrain / inspector wiring ----------
function setStatus(msg) { $("status").textContent = msg; }
$("selMap").replaceChildren(...MAPS.map((map) => {
  const option = document.createElement("option");
  option.value = map.id;
  option.textContent = `#${map.index} ${map.name} (${map.mapScale}x)`;
  return option;
}));

$("selMap").addEventListener("change", async (e) => {
  const mapId = e.currentTarget.value;
  if (!REGIONS_BY_ID[mapId] || mapId === activeMapId) return;
  flushCameraSave(); // persist any pending camera move for the outgoing map
  activeMapId = mapId;
  restoreCameraPosition(activeMapId);
  try { localStorage.setItem(ACTIVE_MAP_KEY, activeMapId); } catch {}
  const { applied, hasDraft } = await loadMapForRegion(activeMapId);
  history = [];
  historyIndex = -1;
  pushHistory({ markDirty: false });
  const map = REGIONS_BY_ID[activeMapId];
  setStatus(
    `${map.name} loaded from data/island-maps/${activeMapId}.json (${applied} override(s)).` +
    (hasDraft ? " Unsaved browser draft available — click Restore Draft to load it." : "")
  );
});

$("btnRestoreDraft").addEventListener("click", () => {
  if (!pendingDraft) return;
  const { applied } = applyState(pendingDraft);
  pendingDraft = null;
  $("btnRestoreDraft").hidden = true;
  pushHistory();
  setStatus(`Restored browser draft (${applied} edit(s)). Click Save File to write it to data/island-maps/${activeMapId}.json.`);
});

$("btnApplyTerrain").addEventListener("click", () => {
  const nextShape = readTerrainInputs();
  delete nextShape.terrain.polygon;
  const current = serializeState();
  current.terrain = nextShape.terrain;
  current.roads = {
    ...nextShape.roads,
    ...(Array.isArray(currentRoads.paths) ? { paths: structuredClone(currentRoads.paths) } : {}),
  };
  applyState(current);
  pushHistory();
  setStatus(`Updated terrain shape for ${REGIONS_BY_ID[activeMapId]?.name || activeMapId}. (Use Re-seed Roads in Roads mode to regenerate default roads.)`);
});

$("btnResetTerrain").addEventListener("click", () => {
  const current = serializeState();
  current.terrain = { ...DEFAULT_TERRAIN };
  current.roads = { ...DEFAULT_ROADS, crossStreetsX: [...DEFAULT_ROADS.crossStreetsX] };
  applyState(current);
  pushHistory();
  setStatus("Reset terrain & road shape to Vice Key defaults.");
});

$("btnModeObjects").addEventListener("click", () => setEditorMode("objects"));
$("btnModeRoads").addEventListener("click", () => setEditorMode("roads"));
$("btnModeTerrain").addEventListener("click", () => setEditorMode("terrain"));
$("btnModeZones").addEventListener("click", () => setEditorMode("zones"));
$("btnModeStory").addEventListener("click", () => setEditorMode("story"));
$("btnModeFoliage").addEventListener("click", () => setEditorMode("foliage"));
$("btnModeFences").addEventListener("click", () => setEditorMode("fences"));

$("selTerrainPullRadius").addEventListener("change", (e) => {
  terrainEditor.setPullRadius(Number(e.currentTarget.value));
});
$("btnTerrainAddVert").addEventListener("click", () => terrainEditor.insertVertexAfterSelected());
$("btnTerrainDelVert").addEventListener("click", () => terrainEditor.deleteSelectedVertex());
$("btnInspDelVert").addEventListener("click", () => terrainEditor.deleteSelectedVertex());
$("btnTerrainSubdivide").addEventListener("click", () => terrainEditor.subdividePolygon());
$("btnTerrainSmooth").addEventListener("click", () => terrainEditor.smoothPolygon());
$("btnTerrainReseed").addEventListener("click", () => {
  terrainEditor.reseedFromSliders(32);
});
$("inVertX").addEventListener("change", () => {
  terrainEditor.setSelectedVertexPos(Number($("inVertX").value), Number($("inVertZ").value));
});
$("inVertZ").addEventListener("change", () => {
  terrainEditor.setSelectedVertexPos(Number($("inVertX").value), Number($("inVertZ").value));
});
$("btnFocusVertex").addEventListener("click", () => {
  const poly = terrainEditor.getPolygon();
  const pt = poly?.[terrainEditor.selectedIndex];
  if (pt) {
    cam.target.set(pt[0], 0, pt[1]);
    cam.halfH = Math.min(cam.halfH, 32);
  }
});

function cancelRoadCut() {
  roadEditor.setTool("select");
  setStatus("Road cut canceled.");
}
$("btnRoadCut").addEventListener("click", () => roadEditor.setTool("cut"));
$("btnCancelCut").addEventListener("click", cancelRoadCut);
$("btnRoadSelect").addEventListener("click", () => roadEditor.setTool("select"));
$("btnRoadDraw").addEventListener("click", () => {
  roadEditor.setTool("draw");
  setStatus(`Draw mode (${getRoadTypeSpec(roadEditor.drawOptions.type).label}): click points on the island. Enter or Right-click to finish.`);
});
$("selDrawRoadType").addEventListener("change", (e) => {
  const spec = getRoadTypeSpec(e.currentTarget.value);
  roadEditor.drawOptions.type = spec.id;
  roadEditor.drawOptions.sidewalk = spec.defaultSidewalk;
  roadEditor.drawOptions.median = spec.defaultMedian;
  roadEditor.drawOptions.crosswalks = spec.defaultCrosswalks;
  roadEditor.drawOptions.poles = spec.defaultPoles;
  $("selDrawSidewalk").value = spec.defaultSidewalk;
  $("selDrawMedian").value = spec.defaultMedian;
  $("chkDrawCrosswalks").checked = spec.defaultCrosswalks;
  $("chkDrawPoles").checked = spec.defaultPoles;
  refreshRoadUI();
});
$("selDrawSidewalk").addEventListener("change", (e) => { roadEditor.drawOptions.sidewalk = e.currentTarget.value; });
$("selDrawMedian").addEventListener("change", (e) => { roadEditor.drawOptions.median = e.currentTarget.value; });
$("chkDrawSmooth").addEventListener("change", (e) => {
  roadEditor.drawOptions.smooth = e.currentTarget.checked;
  roadEditor.rebuildOverlay();
});
$("chkDrawCulDeSac").addEventListener("change", (e) => { roadEditor.drawOptions.culDeSac = e.currentTarget.checked; roadEditor.onRoadsLiveChange?.(); });
$("chkDrawCrosswalks").addEventListener("change", (e) => { roadEditor.drawOptions.crosswalks = e.currentTarget.checked; });
$("chkDrawPoles").addEventListener("change", (e) => { roadEditor.drawOptions.poles = e.currentTarget.checked; });
$("btnFinishRoad").addEventListener("click", () => roadEditor.finishDrawing());
$("btnCancelRoad").addEventListener("click", () => { roadEditor.cancelDrawing(); roadEditor.setTool("select"); });

$("btnReseedRoads").addEventListener("click", () => {
  currentRoads.paths = seedRoadPathsFromLegacy({ terrain: currentTerrain, roads: currentRoads });
  roadEditor.clearSelection();
  rebuildRoadsLive();
  roadEditor.rebuildOverlay();
  refreshRoadUI();
  pushHistory();
  setStatus(`Re-seeded ${currentRoads.paths.length} editable roads from island shape.`);
});
$("btnClearRoads").addEventListener("click", () => {
  currentRoads.paths = [];
  roadEditor.clearSelection();
  rebuildRoadsLive();
  roadEditor.rebuildOverlay();
  refreshRoadUI();
  pushHistory();
  setStatus("Cleared all roads. Use Draw Road or Undo.");
});

$("inRoadName").addEventListener("change", (e) => {
  roadEditor.updateSelectedRoad({ name: e.currentTarget.value }, { message: `Renamed road to ${e.currentTarget.value}.` });
});
$("btnRoadUpgrade").addEventListener("click", () => roadEditor.stepSelectedRoadType(1, $("chkSyncDefaults").checked));
$("btnRoadDowngrade").addEventListener("click", () => roadEditor.stepSelectedRoadType(-1, $("chkSyncDefaults").checked));
// Density sliders: higher slider value = more objects. Convert to the
// underlying (persisted) spacing, re-render live on input, commit on release.
$("inRoadLampSpacing").addEventListener("input", (e) => {
  const road = roadEditor.getSelectedRoad();
  if (!road) return;
  road.lampSpacing = densityToSpacing(e.currentTarget.value);
  $("lampSpacingVal").textContent = formatDensity(e.currentTarget.value);
  rebuildRoadsLive();
});
$("inRoadLampSpacing").addEventListener("change", () => {
  roadEditor.updateSelectedRoad({}, { message: "Updated median lamp density." });
});
$("inRoadTreeSpacing").addEventListener("input", (e) => {
  const road = roadEditor.getSelectedRoad();
  if (!road) return;
  road.treeSpacing = densityToSpacing(e.currentTarget.value);
  $("treeSpacingVal").textContent = formatDensity(e.currentTarget.value);
  rebuildRoadsLive();
});
$("inRoadTreeSpacing").addEventListener("change", () => {
  roadEditor.updateSelectedRoad({}, { message: "Updated median tree density." });
});
$("drawLampSpacing").addEventListener("input", (e) => {
  roadEditor.drawOptions.lampSpacing = densityToSpacing(e.currentTarget.value);
  $("drawLampSpacingVal").textContent = formatDensity(e.currentTarget.value);
});
$("drawTreeSpacing").addEventListener("input", (e) => {
  roadEditor.drawOptions.treeSpacing = densityToSpacing(e.currentTarget.value);
  $("drawTreeSpacingVal").textContent = formatDensity(e.currentTarget.value);
});
bindRoadBuildingSlider("inHomeSetback", "homeSetbackVal", "homeSetback", "residential", "homes setback");
bindRoadBuildingSlider("inHomeSpacing", "homeSpacingVal", "homeSpacing", "residential", "homes density", true);
bindRoadBuildingSlider("inCommerceSetback", "commerceSetbackVal", "commerceSetback", "commerce", "commercial setback");
bindRoadBuildingSlider("inCommerceSpacing", "commerceSpacingVal", "commerceSpacing", "commerce", "commercial density", true);
$("inRoadPlanterDensity").addEventListener("input", (e) => {
  const road = roadEditor.getSelectedRoad();
  if (!road) return;
  road.planterDensity = Number(e.currentTarget.value);
  $("roadPlanterDensityVal").textContent = formatDensity(road.planterDensity);
  island?.setRoadPlanterDensity(road.id, road.planterDensity);
  view.requestShadowUpdate();
});
$("inRoadPlanterDensity").addEventListener("change", () => {
  if (!roadEditor.getSelectedRoad()) return;
  roadEditor.onRoadsCommit?.("Updated sidewalk planter density.");
});
$("selRoadSidewalk").addEventListener("change", (e) => {
  roadEditor.updateSelectedRoad({ sidewalk: e.currentTarget.value }, { message: `Changed sidewalk to ${e.currentTarget.selectedOptions[0]?.textContent || e.currentTarget.value}.` });
});
$("selBridgeStyle").onchange = e => roadEditor.updateSelectedRoad({ bridgeStyle: e.target.value });
$("inBridgeHeight").onchange = e => {
  const height = Number(e.target.value);
  if (!Number.isFinite(height) || height < 0.25 || height > 6) {
    e.target.value = roadEditor.getSelectedRoad()?.bridgeHeight ?? 0.85;
    return setStatus("Bridge height must be between 0.25 and 6 meters.");
  }
  roadEditor.updateSelectedRoad({ bridgeHeight: height }, { message: `Bridge height set to ${height.toFixed(1)} m.` });
};
$("selRoadMedian").addEventListener("change", (e) => {
  roadEditor.updateSelectedRoad({ median: e.currentTarget.value }, { message: `Changed median to ${e.currentTarget.selectedOptions[0]?.textContent || e.currentTarget.value}.` });
});
$("chkRoadSmooth").addEventListener("change", (e) => {
  roadEditor.updateSelectedRoad({ smooth: e.currentTarget.checked }, { message: e.currentTarget.checked ? "Enabled smooth organic curve." : "Switched to straight road segments." });
});
$("chkRoadCrosswalks").addEventListener("change", (e) => {
  roadEditor.updateSelectedRoad({ crosswalks: e.currentTarget.checked }, { message: e.currentTarget.checked ? "Enabled auto crosswalks." : "Disabled auto crosswalks." });
});
$("chkRoadPoles").addEventListener("change", (e) => {
  roadEditor.updateSelectedRoad({ poles: e.currentTarget.checked }, { message: e.currentTarget.checked ? "Enabled roadside utility poles." : "Disabled roadside utility poles." });
});
$("chkRoadBridgeSkip").addEventListener("change", (e) => {
  roadEditor.updateSelectedRoad({ skipSidewalkAtBridge: e.currentTarget.checked });
});
$("btnRoadCulDeSac").addEventListener("click", () => {
  const road = roadEditor.getSelectedRoad();
  const node = roadEditor.selectedNodeIndex;
  if (!road || (node !== 0 && node !== road.points.length-1)) return;
  const key = node === 0 ? "culDeSacStart" : "culDeSacEnd";
  roadEditor.updateSelectedRoad({ [key]: !road[key] }, { message: road[key] ? "Removed cul-de-sac." : "Added cul-de-sac." });
});
$("btnInsertNode").addEventListener("click", () => roadEditor.insertNodeOnSelected());
$("btnSplitRoad").addEventListener("click", () => roadEditor.splitSelectedRoadAtNode());
$("btnDeleteNode").addEventListener("click", () => roadEditor.deleteSelectedNode());
$("btnDeleteSection").addEventListener("click", () => roadEditor.deleteSelectedPart());
$("btnDeleteRoad").addEventListener("click", () => roadEditor.deleteSelectedRoad());
$("btnAddCommerce").addEventListener("click", () => generateRoadBuildings("commerce", { append: true }));
$("btnAddResidential").addEventListener("click", () => generateRoadBuildings("residential", { append: true }));

$("btnOverview").addEventListener("click", () => setView("overview"));
$("btnIso").addEventListener("click", () => setView("iso"));
$("btnTop").addEventListener("click", () => setView("top"));
$("btnGrid").addEventListener("click", (e) => {
  grid.visible = !grid.visible;
  e.currentTarget.classList.toggle("active", grid.visible);
});
$("btnUndo").addEventListener("click", undo);
$("btnRedo").addEventListener("click", redo);
$("btnDelete").addEventListener("click", () => {
  if (editorMode === "roads") roadEditor.deleteSelectedPart();
  else if (editorMode === "fences") fenceEditor.remove();
  else deleteSelection();
});
$("btnClearObjects").addEventListener("click", clearAllObjects);
$("btnClearCars").addEventListener("click", clearAllCars);
$("btnDuplicate").addEventListener("click", duplicateSelection);
$("btnRotL").addEventListener("click", () => { if (rotateSelection(-15)) pushHistory(); });
$("btnRotR").addEventListener("click", () => { if (rotateSelection(15)) pushHistory(); });
$("btnFocus").addEventListener("click", focusSelection);
function setSelectedFoundation(mode) {
  const recs = selectedRecords();
  if (recs.length !== 1 || !(recs[0].category === "building" || recs[0].obj.userData.isBuilding || recs[0].obj.userData.modelScale)) return;
  recs[0].foundation = mode;
  refreshSelectionUI();
  pushHistory();
}
$("btnFoundationRaise").addEventListener("click", () => setSelectedFoundation("raise"));
$("btnFoundationFlatten").addEventListener("click", () => setSelectedFoundation("flatten"));
$("btnFlattenGrass").addEventListener("click", () => {
  const recs = selectedRecords();
  if (recs.length !== 1 || !(recs[0].category === "building" || recs[0].obj.userData.isBuilding || recs[0].obj.userData.modelScale)) return;
  if (!currentTerrain.polygon) {
    setStatus("Grass flattening requires a custom terrain coastline.");
    return;
  }
  const rec = recs[0];
  rec.obj.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(rec.obj);
  if (bounds.isEmpty()) return;
  const centerX = (bounds.min.x + bounds.max.x) / 2;
  const centerZ = (bounds.min.z + bounds.max.z) / 2;
  const footprint = [bounds.min.x, bounds.min.z, bounds.max.x, bounds.max.z];
  currentTerrain.flattenZones = (currentTerrain.flattenZones ?? []).filter(zone =>
    zone.bounds.some((value, i) => Math.abs(value - footprint[i]) > 0.05));
  currentTerrain.flattenZones.push({
    bounds: footprint,
    height: landHeight(centerX, centerZ, { terrain: currentTerrain }),
    feather: 5,
  });
  if (currentTerrain.flattenZones.length > MAX_FLATTEN_ZONES) currentTerrain.flattenZones.shift();
  for (const { obj } of records.values()) obj._gradeTerrain = null;
  rebuildTerrainLive();
  pushHistory();
  setStatus(`Flattened grass under ${rec.name}. Click Save File to update the game map.`);
});

function updateSelectedInteriorFromUI() {
  const rec = selectedInteriorBuilding();
  if (!rec) return;
  const enabled = $("chkBuildingInterior").checked;
  const type = $("selBuildingInterior").value || defaultInteriorType;
  rec.interior = { enabled, type };
  refreshBuildingInteriorUI(rec);
  syncQuickInterior();
  pushHistory({ refreshGround: false });
}
$("chkBuildingInterior").addEventListener("change", updateSelectedInteriorFromUI);
$("selBuildingInterior").addEventListener("change", updateSelectedInteriorFromUI);

function updateSelectedGarageFromUI() {
  const recs = selectedRecords();
  if (recs.length !== 1) return;
  const enabled = $("chkGarageEnabled").checked;
  $("garageOptionsBody").hidden = !enabled;
  if (!enabled) {
    recs[0].garage = null;
  } else {
    const buyable = $("chkGarageBuyable").checked;
    $("inGaragePrice").disabled = !buyable;
    const allowedKinds = Array.from(document.querySelectorAll(".chk-garage-kind"))
      .filter((cb) => cb.checked)
      .map((cb) => cb.value);
    const doorX = Number($("inGarageDoorX").value);
    const doorZ = Number($("inGarageDoorZ").value);
    const spawnX = Number($("inGarageSpawnX").value);
    const spawnZ = Number($("inGarageSpawnZ").value);
    const headingDeg = Number($("inGarageSpawnHeading").value);
    recs[0].garage = {
      enabled: true,
      buyable,
      price: buyable ? Math.max(0, Math.floor(Number($("inGaragePrice").value) || 0)) : 0,
      capacity: Math.max(1, Math.min(20, Math.floor(Number($("inGarageCapacity").value) || 4))),
      allowedKinds: allowedKinds.length ? allowedKinds : ["car"],
      label: ($("inGarageLabel").value || recs[0].name || "Garage").trim().slice(0, 60),
      doorOffset: [Number.isFinite(doorX) ? doorX : 0, Number.isFinite(doorZ) ? doorZ : 6.5],
      spawnOffset: [Number.isFinite(spawnX) ? spawnX : 0, Number.isFinite(spawnZ) ? spawnZ : 10.5],
      spawnHeadingOffset: Number.isFinite(headingDeg) ? Math.round(((headingDeg * Math.PI) / 180) * 1000) / 1000 : 0,
    };
  }
  pushHistory();
}
for (const id of [
  "chkGarageEnabled", "chkGarageBuyable", "inGarageLabel", "inGaragePrice",
  "inGarageCapacity", "inGarageDoorX", "inGarageDoorZ",
  "inGarageSpawnX", "inGarageSpawnZ", "inGarageSpawnHeading",
]) {
  $(id).addEventListener("change", updateSelectedGarageFromUI);
}
document.querySelectorAll(".chk-garage-kind").forEach((cb) => {
  cb.addEventListener("change", updateSelectedGarageFromUI);
});
$("inSearch").addEventListener("input", refreshList);
$("selCategory").addEventListener("change", refreshList);

// Transform fields apply live on every keystroke / spinner click; the whole
// edit becomes a single history entry when the field commits (blur / Enter).
function bindTransformInput(id, apply) {
  const el = $(id);
  let liveChanged = false;
  el.addEventListener("input", () => {
    const recs = selectedRecords();
    const value = parseFloat(el.value);
    if (!recs.length || !Number.isFinite(value)) return;
    if (apply(value, recs)) {
      liveChanged = true;
      needsRender = true;
      setDirty(true);
    }
  });
  el.addEventListener("change", () => {
    if (liveChanged) {
      liveChanged = false;
      clearRoadFoliage();
      pushHistory();
    }
    refreshInspectorValues(true);
  });
  el.addEventListener("blur", () => refreshInspectorValues(true));
}
bindTransformInput("inX", (v, recs) => {
  const d = v - recs[0].obj.position.x;
  if (!d) return false;
  nudgeSelection(d, 0);
  return true;
});
bindTransformInput("inY", (v, recs) => {
  const d = v - recs[0].obj.position.y;
  if (!d) return false;
  nudgeSelection(0, 0, d);
  return true;
});
bindTransformInput("inZ", (v, recs) => {
  const d = v - recs[0].obj.position.z;
  if (!d) return false;
  nudgeSelection(0, d);
  return true;
});
bindTransformInput("inRot", (v, recs) => {
  const deg = THREE.MathUtils.radToDeg(recs[0].obj.rotation.y);
  const current = ((deg % 360) + 360) % 360;
  if (v === current) return false;
  rotateSelection(-(v - current));
  return true;
});
bindTransformInput("inScale", (v, recs) => {
  if (v <= 0) return false;
  const target = THREE.MathUtils.clamp(v, 0.1, 5);
  const factor = target / recs[0].obj.scale.x;
  if (factor === 1) return false;
  scaleSelection(factor);
  return true;
});

const readOnlyMapPreview = window.__GAME_CONFIG__?.readOnlyMap === true;
$("btnSaveProject").addEventListener("click", () => saveToServer());
$("chkAutoSave").checked = !readOnlyMapPreview && localStorage.getItem("turboHeatMapEditor.autoSave") !== "0";
if (readOnlyMapPreview) {
  $("btnSaveProject").disabled = true;
  $("chkAutoSave").disabled = true;
  $("btnSaveProject").textContent = "Read-only preview";
  $("btnSaveProject").title = "Save map edits in the original editor.";
}
$("chkAutoSave").addEventListener("change", (e) => {
  try { localStorage.setItem("turboHeatMapEditor.autoSave", e.currentTarget.checked ? "1" : "0"); } catch {}
  if (e.currentTarget.checked && hasUnsavedChanges) setDirty(true);
  else clearTimeout(autoSaveTimer);
});

async function saveToServer({ auto = false } = {}) {
  if (readOnlyMapPreview) { if (!auto) setStatus("Read-only preview. Save your edits in the original editor."); return; }
  if (auto && (stroke || foliageStroke || beachPropStroke || zoneStroke)) {
    autoSaveTimer = setTimeout(() => saveToServer({ auto: true }), 1200);
    return;
  }
  if (!auto) { finishStroke(); finishFoliageStroke(); finishBeachPropStroke(); finishZoneStroke(); }
  clearTimeout(autoSaveTimer);
  const savedMapId = activeMapId;
  const state = serializeState();
  try {
    const res = await fetch(`/__save-map/${encodeURIComponent(activeMapId)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(state),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.ok) {
      throw new Error(body.message || body.error || (body.errors && body.errors.join("; ")) || `HTTP ${res.status}`);
    }
    void refreshEditorErrors();
    if (savedMapId !== activeMapId) return;
    clearStoredDraft(activeMapId);
    pendingDraft = null;
    $("btnRestoreDraft").hidden = true;
    // If edits happened while the request was in flight, stay dirty and re-arm.
    if (JSON.stringify(serializeState()) !== JSON.stringify(state)) setDirty(true);
    else setDirty(false);
    setStatus(`${auto ? "Auto-saved" : "Saved"} ${state.name} to ${body.path} (${state.objects.length} object edit(s)). Reload game.html to see it.`);
  } catch (err) {
    reportEditorError(`${auto ? "Auto-save" : "Save"} failed for ${savedMapId}: ${err.message}. You can still use Export JSON.`);
  }
}

$("btnExport").addEventListener("click", () => {
  const state = serializeState();
  const blob = new Blob([JSON.stringify(state, null, 2) + "\n"], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${activeMapId}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  setStatus(`Exported ${activeMapId}.json (${state.objects.length} changed/added object(s)).`);
});

$("btnImport").addEventListener("click", () => $("fileImport").click());
$("fileImport").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const raw = JSON.parse(await file.text());
    const isLegacyV1 = raw?.app === "turbo-heat-map-editor" && Array.isArray(raw.objects);
    if (!isLegacyV1) {
      const check = validateIslandMap(raw);
      if (!check.ok) throw new Error(check.errors.join("; "));
    }
    const normalized = normalizeIslandMap(raw, activeMapId);
    const { applied, skipped } = applyState(normalized);
    pushHistory();
    setStatus(`Imported layout: ${applied} object(s) applied${skipped ? `, ${skipped} skipped` : ""}.`);
  } catch (err) {
    reportEditorError(`Import failed: ${err.message}`);
  }
  e.target.value = "";
});

$("btnReloadFile").addEventListener("click", async () => {
  const map = REGIONS_BY_ID[activeMapId];
  clearStoredDraft(activeMapId);
  const { applied } = await loadMapForRegion(activeMapId);
  history = [];
  historyIndex = -1;
  pushHistory({ markDirty: false });
  setStatus(`Reloaded ${map.name} from data/island-maps/${activeMapId}.json (${applied} override(s)).`);
});

$("btnReset").addEventListener("click", () => {
  const map = REGIONS_BY_ID[activeMapId];
  applyState(createDefaultIslandMap(activeMapId));
  clearStoredDraft(activeMapId);
  pendingDraft = null;
  $("btnRestoreDraft").hidden = true;
  pushHistory();
  setStatus(`${map.name} reset to base Vice Key layout. Click Save File to save.`);
});

// ---------- keyboard ----------
const keysDown = new Set();
function toggleEditorUI() {
  document.body.classList.toggle("ui-hidden");
}
addEventListener("keydown", (e) => {
  const tag = document.activeElement?.tagName;
  const key = e.key.toLowerCase();
  const modeKey = (key === "1" || key === "2" || key === "3" || key === "4") && !e.ctrlKey && !e.metaKey && !e.altKey;
  if (key === "escape" && editorMode === "story" && storyEditor.cancelPlacement()) { e.preventDefault(); return; }
  const activeType = document.activeElement?.type;
  const typing = tag === "TEXTAREA" || (tag === "INPUT" && ["text", "number", "search"].includes(activeType));
  if (modeKey && !typing) {
    e.preventDefault();
    if (tag === "SELECT" || tag === "INPUT") document.activeElement.blur();
    setEditorMode(key === "1" ? "objects" : key === "2" ? "roads" : key === "3" ? "terrain" : "zones");
    return;
  }
  if ((tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") && document.activeElement !== $("brushRadius")) return;
  if (editorMode === "terrain" && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (!e.repeat) {
      if (key === "c") { setEditorMode("terrain"); return; }
      if (key === "l") { setEditorMode("land"); return; }
      if (key === "b") { setEditorMode("beach"); return; }
      if (key === "w") { setEditorMode("water"); return; }
      if (key === "v") { setEditorMode("flatten"); return; }
    }
    if (brushing && (key === "[" || key === "]")) {
      e.preventDefault();
      const radius = $("brushRadius");
      const step = key === "[" ? -1 : 1;
      radius.valueAsNumber = Math.max(radius.min ? Number(radius.min) : 1,
        Math.min(radius.max ? Number(radius.max) : 60, radius.valueAsNumber + step));
      sizeBrush();
      return;
    }
  }
  if (foliageBrushing && (e.ctrlKey || e.metaKey) && (key === "z" || key === "y")) finishFoliageStroke();
  if (foliageBrushing && key === "escape") {
    setFoliageBrush(null);
    setStatus("Foliage brush stopped. Choose a plant or another brush.");
    return;
  }
  if (key === "i") { if (!e.repeat) toggleEditorUI(); return; }
  if (key === "1" && !e.ctrlKey && !e.metaKey) { setEditorMode("objects"); return; }
  if (key === "2" && !e.ctrlKey && !e.metaKey) { setEditorMode("roads"); return; }
  if (key === "3" && !e.ctrlKey && !e.metaKey) { setEditorMode("terrain"); return; }
  if (key === "4" && !e.ctrlKey && !e.metaKey) { setEditorMode("zones"); return; }
  if (editorMode === "zones" && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (key === "e" && !e.repeat) { selectedZone = selectedZone === null ? "housing-rich" : null; refreshZoneUI(); return; }
    if (key === "[" || key === "]") {
      e.preventDefault();
      const radius = $("zoneBrushRadius");
      radius.valueAsNumber = Math.max(4, Math.min(60, radius.valueAsNumber + (key === "[" ? -2 : 2)));
      refreshZoneUI();
      return;
    }
  }
  if ((e.ctrlKey || e.metaKey) && key === "z") {
    e.preventDefault();
    if (editorMode === "roads" && roadEditor.undoLastDrawPoint()) return;
    e.shiftKey ? redo() : undo();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && key === "y") { e.preventDefault(); redo(); return; }
  if ((e.ctrlKey || e.metaKey) && key === "d") { e.preventDefault(); if (editorMode === "objects" || editorMode === "foliage") duplicateSelection(); return; }
  if (key === "r" && editorMode === "roads" && !e.ctrlKey && !e.metaKey && !e.altKey) {
    // R activates the Draw Road tool in Roads mode.
    if (!e.repeat && roadEditor.tool !== "draw") {
      roadEditor.setTool("draw");
      setStatus(`Draw mode (${getRoadTypeSpec(roadEditor.drawOptions.type).label}): click points on the island. Enter or Right-click to finish.`);
    }
    return;
  }
  if (key === "enter" && editorMode === "roads" && roadEditor.tool === "draw") {
    e.preventDefault();
    roadEditor.finishDrawing();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && key === "s") { e.preventDefault(); saveToServer(); return; }

  if (brushing) {
    if (key === "escape") setEditorMode("terrain");
    else keysDown.add(key);
    return;
  }
  // Contextual number/letter shortcuts: 1/2/3 above always switch modes; the
  // keys below dispatch the corresponding buttons, gated by the active mode
  // (and, in Roads mode, by Select vs Draw tool / a road being selected).
  if (editorMode === "roads" && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const isDraw = roadEditor.tool === "draw";
    const hasRoad = Boolean(roadEditor.getSelectedRoad());
    const typeIdx = key >= "4" && key <= "9" ? Number(key) - 4 : -1;
    if (typeIdx >= 0) {
      if (!e.repeat) {
        if (isDraw) {
          const sel = $("selDrawRoadType");
          sel.value = ROAD_TYPE_LIST[typeIdx].id;
          sel.dispatchEvent(new Event("change"));
        } else if (hasRoad) {
          document.querySelector(`#roadTypeButtons button[data-road-type="${ROAD_TYPE_LIST[typeIdx].id}"]`)?.click();
        }
      }
      return;
    }
    switch (key) {
      case ".": if (!e.repeat && hasRoad) $("btnRoadUpgrade").click(); return;
      case "0": if (!e.repeat && hasRoad) $("btnDeleteRoad").click(); return;
      case ",": if (!e.repeat && hasRoad) $("btnRoadDowngrade").click(); return;
      case "v": if (!e.repeat) roadEditor.setTool("select"); return;
      case "y": if (!e.repeat) $("btnReseedRoads").click(); return;
      case "z": if (!e.repeat) $("btnClearRoads").click(); return;
      case "g": if (!e.repeat) (isDraw ? $("chkDrawSmooth") : hasRoad ? $("chkRoadSmooth") : null)?.click(); return;
      case "x": if (!e.repeat) (isDraw ? $("chkDrawCrosswalks") : hasRoad ? $("chkRoadCrosswalks") : null)?.click(); return;
      case "l": if (!e.repeat) (isDraw ? $("chkDrawPoles") : hasRoad ? $("chkRoadPoles") : null)?.click(); return;
      case "k": if (!e.repeat && hasRoad) $("chkRoadBridgeSkip").click(); return;
      case "m": if (!e.repeat && hasRoad) $("chkSyncDefaults").click(); return;
      case "n":
        if (!e.repeat && hasRoad) {
          const aim = roadEditor.getSelectedSection() && roadPointer ? groundPoint(roadPointer) : null;
          roadEditor.insertNodeOnSelected(aim);
        }
        return;
      case "p": if (!e.repeat && hasRoad) $("btnSplitRoad").click(); return;
      case "c": if (!e.repeat && hasRoad) $("btnAddCommerce").click(); return;
      case "h": if (!e.repeat && hasRoad) $("btnAddResidential").click(); return;
      case "o": {
        if (e.repeat) return;
        const road = roadEditor.getSelectedRoad();
        if (!isDraw && !road) return;
        const sel = $(isDraw ? "selDrawSidewalk" : "selRoadSidewalk");
        const curId = isDraw ? roadEditor.drawOptions.sidewalk : road.sidewalk;
        const idx = SIDEWALK_STYLE_LIST.findIndex((s) => s.id === curId);
        sel.value = SIDEWALK_STYLE_LIST[(idx + 1) % SIDEWALK_STYLE_LIST.length].id;
        sel.dispatchEvent(new Event("change"));
        return;
      }
      case "b": {
        if (e.repeat) return;
        const road = roadEditor.getSelectedRoad();
        if (!isDraw && !road) return;
        const sel = $(isDraw ? "selDrawMedian" : "selRoadMedian");
        const curId = isDraw ? roadEditor.drawOptions.median : (road.median || "planter");
        const idx = MEDIAN_STYLE_LIST.findIndex((s) => s.id === curId);
        sel.value = MEDIAN_STYLE_LIST[(idx + 1) % MEDIAN_STYLE_LIST.length].id;
        sel.dispatchEvent(new Event("change"));
        return;
      }
      default: break;
    }
  }
  if (editorMode === "terrain" && !e.ctrlKey && !e.metaKey && !e.altKey) {
    switch (key) {
      case "4": if (!e.repeat) $("btnTerrainAddVert").click(); return;
      case "5": if (!e.repeat) $("btnTerrainDelVert").click(); return;
      case "6": if (!e.repeat) $("btnTerrainSubdivide").click(); return;
      case "7": if (!e.repeat) $("btnTerrainSmooth").click(); return;
      case "8": if (!e.repeat) $("btnTerrainReseed").click(); return;
      case "9": {
        if (!e.repeat) {
          const sel = $("selTerrainPullRadius");
          sel.selectedIndex = (sel.selectedIndex + 1) % sel.options.length;
          sel.dispatchEvent(new Event("change"));
        }
        return;
      }
      case "0": if (!e.repeat) $("btnResetTerrain").click(); return;
      case "y": if (!e.repeat) $("btnApplyTerrain").click(); return;
      case "f": if (!e.repeat) $("btnFocusVertex").click(); return;
      default: break;
    }
  }
  if ((editorMode === "objects" || editorMode === "foliage") && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (key === "b") {
      if (!e.repeat) setFoliageBrush(foliageBrushKind === "mixed" ? null : "mixed");
      return;
    }
  }
  if (editorMode === "objects" && !e.ctrlKey && !e.metaKey && !e.altKey) {
    switch (key) {
      case "4": if (!e.repeat) $("btnOverview").click(); return;
      case "5": if (!e.repeat) $("btnIso").click(); return;
      case "6": if (!e.repeat) $("btnTop").click(); return;
      case "7": if (!e.repeat) $("btnGrid").click(); return;
      case "8": if (!e.repeat) $("btnUndo").click(); return;
      case "9": if (!e.repeat) $("btnRedo").click(); return;
      case "0": if (!e.repeat) $("btnReset").click(); return;
      case "g": if (!e.repeat) { const sel = $("selSnap"); sel.selectedIndex = (sel.selectedIndex + 1) % sel.options.length; } return;
      case "t": if (!e.repeat) $("chkLot").click(); return;
      case "u": if (!e.repeat) $("chkAutoSave").click(); return;
      case "x": if (!e.repeat) $("btnExport").click(); return;
      case "o": if (!e.repeat) $("btnImport").click(); return;
      case "l": if (!e.repeat) $("btnReloadFile").click(); return;
      case "z": if (!e.repeat) $("btnClearObjects").click(); return;
      case "c": if (!e.repeat) $("btnClearCars").click(); return;
      default: break;
    }
  }
  if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && (key === ";" || key === "'")) {
    $(key === ";" ? "btnTraffic" : "btnFlow").click();
    return;
  }
  if (key === "escape") {
    if (editorMode === "fences") {
      fenceEditor.cancel();
    } else if (editorMode === "terrain") {
      terrainEditor.clearSelection();
    } else if (editorMode === "roads") {
      if (roadEditor.tool === "draw") { roadEditor.cancelDrawing(); roadEditor.setTool("select"); }
      else if (roadEditor.tool === "cut") cancelRoadCut();
      else { roadEditor.clearSelection(); clearSelection(); }
    } else {
      setPlacing(null);
      setFoliageBrush(false);
      setBeachPropBrush(false);
      clearSelection(); roadEditor.clearSelection();
    }
    return;
  }
  if (key === "delete" || key === "backspace") {
    if (editorMode === "fences") fenceEditor.remove();
    else if (editorMode === "terrain") terrainEditor.deleteSelectedVertex();
    else if (editorMode === "roads") {
      if (document.activeElement?.isContentEditable) return;
      e.preventDefault();
      if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (key === "backspace") roadEditor.deleteSelectedNode();
        else roadEditor.deleteSelectedPart();
      }
    }
    else deleteSelection();
    return;
  }
  if (key === "q") { if (rotateSelection(e.shiftKey ? -1 : -15)) pushHistory(); return; }
  if (key === "e") { if (rotateSelection(e.shiftKey ? 1 : 15)) pushHistory(); return; }
  if (key === "r") { if (rotateSelection(90)) pushHistory(); return; }
  if (key === "+" || key === "=") { if (scaleSelection(1.1)) pushHistory(); return; }
  if (key === "-") { if (scaleSelection(1 / 1.1)) pushHistory(); return; }
  if (key === "f") { focusSelection(); return; }
  const step = (parseFloat($("selSnap").value) || 0.5) * (e.shiftKey ? 5 : 1);
  if (key === "arrowleft") { e.preventDefault(); if (editorMode === "terrain") terrainEditor.nudgeSelectedVertex(-step, 0); else { nudgeSelection(-step, 0); pushHistory(); } return; }
  if (key === "arrowright") { e.preventDefault(); if (editorMode === "terrain") terrainEditor.nudgeSelectedVertex(step, 0); else { nudgeSelection(step, 0); pushHistory(); } return; }
  if (key === "arrowup") { e.preventDefault(); if (editorMode === "terrain") terrainEditor.nudgeSelectedVertex(0, -step); else { nudgeSelection(0, -step); pushHistory(); } return; }
  if (key === "arrowdown") { e.preventDefault(); if (editorMode === "terrain") terrainEditor.nudgeSelectedVertex(0, step); else { nudgeSelection(0, step); pushHistory(); } return; }
  keysDown.add(key);
});
addEventListener("keyup", (e) => keysDown.delete(e.key.toLowerCase()));
addEventListener("blur", () => {
  keysDown.clear();
  if (isCameraDrag()) drag = null;
  wheelPreviewUntil = dragPreviewUntil = 0;
});
canvas.addEventListener("lostpointercapture", () => {
  if (isCameraDrag()) drag = null;
  dragPreviewUntil = 0;
});

// ---------- boot: restore active map, load from file/draft, render loop ----------
try {
  const savedMapId = localStorage.getItem(ACTIVE_MAP_KEY) || localStorage.getItem(`${LEGACY_AUTOSAVE_KEY}.activeMap`);
  const resolvedMapId = LEGACY_MAP_IDS[savedMapId] || savedMapId;
  if (REGIONS_BY_ID[resolvedMapId]) activeMapId = resolvedMapId;
} catch {}
$("selMap").value = activeMapId;
restoreCameraPosition(activeMapId);
const { applied, hasDraft } = await loadMapForRegion(activeMapId);
refreshList();
refreshSelectionUI();
pushHistory({ markDirty: false });
$("loading").remove();
const activeRegion = REGIONS_BY_ID[activeMapId];
setStatus(
  `${activeRegion.name} loaded from data/island-maps/${activeMapId}.json: ${world.buildingCount} buildings, ` +
  `${records.size} editable objects` +
  (applied ? ` (${applied} edit(s) applied).` : ".") +
  (hasDraft ? " Unsaved browser draft available — click Restore Draft to load it." : "")
);

const fpsMeterEl = $("fpsMeter");
let fpsFrames = 0;
let fpsSampleStart = performance.now();
let lastDrawAt = -Infinity;
let lastDrawMs = 0;
const _panRight = new THREE.Vector3();
const _panForward = new THREE.Vector3();
let lastCamX = NaN, lastCamY = NaN, lastCamZ = NaN;
let lastCamAz = NaN, lastCamEl = NaN, lastCamHalfH = NaN;
let cameraForceUpdate = true;
for (const ev of ["pointerdown", "pointerup", "wheel", "keydown", "keyup", "click", "input", "change"]) {
  addEventListener(ev, () => { needsRender = true; }, true);
}
canvas.addEventListener("pointermove", () => {
  // Merely moving across the canvas in object mode does not alter the scene.
  if (drag || placing || (editorMode !== "objects" && editorMode !== "foliage" && editorMode !== "zones" && editorMode !== "roads" && !brushing)) needsRender = true;
}, true);
canvas.addEventListener("pointerleave", () => { needsRender = true; });

let last = performance.now();
let frameRequest = 0;
function startFrameLoop() {
  if (document.hidden || frameRequest) return;
  last = performance.now();
  fpsFrames = 0;
  fpsSampleStart = last;
  frameRequest = requestAnimationFrame(frame);
}
function stopFrameLoop() {
  if (frameRequest) cancelAnimationFrame(frameRequest);
  frameRequest = 0;
  keysDown.clear();
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopFrameLoop();
  else startFrameLoop();
});
function frame(now) {
  frameRequest = 0;
  if (document.hidden) return;
  frameRequest = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (keysDown.size > 0) {
    const panSpeed = cam.halfH * 1.4 * dt;
    const cosA = Math.cos(cam.azimuth);
    const sinA = Math.sin(cam.azimuth);
    _panRight.set(cosA, 0, -sinA);
    _panForward.set(-sinA, 0, -cosA);
    if (keysDown.has("a")) cam.target.addScaledVector(_panRight, -panSpeed);
    if (keysDown.has("d")) cam.target.addScaledVector(_panRight, panSpeed);
    if (keysDown.has("w")) cam.target.addScaledVector(_panForward, panSpeed);
    if (keysDown.has("s")) cam.target.addScaledVector(_panForward, -panSpeed);
  }

  const camChanged =
    cameraForceUpdate ||
    cam.target.x !== lastCamX ||
    cam.target.y !== lastCamY ||
    cam.target.z !== lastCamZ ||
    cam.azimuth !== lastCamAz ||
    cam.elevation !== lastCamEl ||
    cam.halfH !== lastCamHalfH;

  if (camChanged) {
    const isInitial = Number.isNaN(lastCamX);
    lastCamX = cam.target.x;
    lastCamY = cam.target.y;
    lastCamZ = cam.target.z;
    lastCamAz = cam.azimuth;
    lastCamEl = cam.elevation;
    lastCamHalfH = cam.halfH;
    cameraForceUpdate = false;
    updateCamera();
    updateGizmo();
    terrainEditor.updateScaleForCamera(cam.halfH);
    if (!isInitial) scheduleCameraSave();
  }

  const paintFrame = brushing && (brushInput || needsRender || camChanged);
  flushBrushInput();
  if (paintFrame) {
    if (camChanged) view.camera.updateMatrixWorld();
    drawTerrainOverlay();
  }
  if (stroke && !camChanged) {
    needsRender = false;
    return;
  }
  const brushNow = performance.now();
  flushZoneBrushOverlay(brushNow);
  const brushInMotion = Boolean(!drag && (stroke || foliageStroke || beachPropStroke || zoneStroke || brushNow < brushPreviewUntil));
  if ((!brushInMotion && !terrainPreviewActive || brushObjectsChanged || pendingPads.size) &&
      (needsRender || camChanged || pendingPads.size) &&
      (currentTerrain.elevationZones?.length || currentTerrain.flattenZones?.length)) {
    const map = { terrain: currentTerrain };
    for (const rec of records.values()) {
      const obj = rec.obj, {x,z} = obj.position;
      if (rec.source === "default" && !obj.userData.modelScale && !obj.userData.fitFoundation) continue;
      if (obj.userData.gradeX === x && obj.userData.gradeZ === z && obj._gradeTerrain === currentTerrain &&
          obj.userData.gradeFoundation === rec.foundation &&
          obj.userData.gradeYaw === obj.rotation.y && obj.userData.gradeScale === obj.scale.x) continue;
      const owner = rec.foundation === "flatten" ? (siteGround || derivedGround)?.getOwner(rec.id) : null;
      const grade = rec.foundation === "flatten"
        ? owner?.foundationHeight ?? fitHouseFoundation(obj,map)
        : fitHouseFoundation(obj,map);
      obj.userData.gradeYaw = obj.rotation.y;
      obj.userData.gradeScale = obj.scale.x;
      obj.userData.gradeFoundation = rec.foundation;
      obj.position.y += grade - (obj.userData.editorGrade ?? 0);
      obj.userData.editorGrade = grade;
      obj.userData.gradeX = x; obj.userData.gradeZ = z; obj._gradeTerrain = currentTerrain;
    }
  }
  traffic.update(dt);
  flowWarnings.update(traffic.showFlow ? traffic.diagnostics : null, traffic.map, view.camera, camChanged);
  if (pendingPads.size > 0) {
    for (const rec of pendingPads) refreshPads(rec);
    view.requestShadowUpdate();
    needsRender = true;
  }
  const usePreview = Boolean(editableRoot && (brushInMotion || keysDown.size > 0 ||
    (isCameraDrag() && now < dragPreviewUntil) || (!drag && now < wheelPreviewUntil)));
  const qualityChanged = usePreview !== showingMotionPreview;
  if (camChanged || needsRender || traffic.running || qualityChanged) {
    if (editorMode === "story") {
      view.camera.updateMatrixWorld();
      storyEditor.update(view.camera);
    }
    updateZoneLabels();
    if (editorMode === "fences") fenceEditor.render();
    updateSelectionBounds(); // foundation grading can move the building after input
    const drawStart = performance.now();
    view.renderer.info.reset();
    // During navigation or brushing, keep the scene responsive instead of
    // redrawing full-detail objects and post effects around every new dab.
    view.outlineStrength = usePreview || cam.halfH > 45 ? 0 : 0.78;
    view.postUniforms.uOutlineStrength.value = view.outlineStrength;
    const closeView = view.camera.right < 120 && cam.halfH < 65;
    island.setTerrainChunksVisible(closeView && !terrainPreviewActive);
    island.water.setMotionPreview(usePreview);
    if (usePreview) {
      const cameraOnly = camChanged && !needsRender && !brushInMotion;
      motionPreview.render(editableRoot, records, () => view.render({ skipShadowUpdate: true }), {
        selected: selection,
        spatial: closeView,
        reuse: !qualityChanged && !needsRender && !brushObjectsChanged && (cameraOnly || brushInMotion && !camChanged),
      });
    } else {
      updateEditorShadows();
      if (qualityChanged) view.requestShadowUpdate();
      view.render();
    }
    showingMotionPreview = usePreview;
    brushObjectsChanged = false;
    needsRender = false;
    lastDrawAt = performance.now();
    lastDrawMs = lastDrawAt - drawStart;
    fpsFrames++;
  }
  const sampledAt = performance.now();
  const fpsElapsed = sampledAt - fpsSampleStart;
  if (fpsElapsed >= 250) {
    const calls = view.renderer.info.render.calls;
    if (fpsFrames < 2 || sampledAt - lastDrawAt > 240) {
      fpsMeterEl.textContent = "Idle · " + calls + " calls last draw";
      fpsMeterEl.className = "";
    } else {
      const fps = Math.round(fpsFrames * 1000 / fpsElapsed);
      fpsMeterEl.textContent = fps + " FPS · " + calls + " calls";
      fpsMeterEl.className = fps < 30 ? "low" : fps < 50 ? "warn" : "";
    }
    fpsMeterEl.title = "Last draw took " + lastDrawMs.toFixed(1) + " ms";
    fpsFrames = 0;
    fpsSampleStart = sampledAt;
  }
}
startFrameLoop();
addEventListener("resize", () => {
  view.resize();
  cameraForceUpdate = true;
});
