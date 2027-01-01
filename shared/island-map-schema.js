import { SECURITY_FENCE_KIND } from "./industrial-mesh-fence.js";
import { validTrailerParking } from "./trailer-parking.js";
import { requestRegionMap } from "./region-map-request.js";
import { validTreeFruit } from "./fruit-tree-config.js";
import { mapAssetCategory } from "./map-asset-catalog.js";
import { normalizePopulation, validPopulation } from "./population-authoring.js";
import { normalizePirates, validPirates } from "./pirate-authoring.js";
import { pedestrianSettings } from "./pedestrian-settings.js";
import { trafficSettings } from "./traffic-settings.js";
import { normalizeAccent, normalizeShopSignText, PROP_NAMES } from "../buildings3d/building-options.js";
import { normalizeStoryOverrides, validStoryOverride } from "./story-anchors.js";
import { normalizeShopMassing } from "./shop-massing.js";
import { npcPropertyForAssetType } from "../buildings3d/recipes.js";
import { MAX_WALKWAYS, validWalkway } from "./island-walks.js";
import { DEFAULT_REGION_ID, REGIONS_BY_ID } from "./regions.js";
import { normalizeRoadPath, validateRoadPaths } from "./road-network.js";
import { normalizeZones } from "./island-zones.js";
import { validPropertyPricing } from "./property-catalog.js";
import { normalizeInteriorConfig } from "./interiors.js";
import { normalizeDealershipConfig, normalizeGarageConfig } from "./vehicle-ownership.js";
import { isPierParkingTarget, normalizeParkingSpots, pierParkingSpot, validateParkingSpots } from "./parking-spots.js";

export const MAP_SCHEMA_VERSION = 2;
export const MAX_COAST_EDGES = 1024;
export const MAX_TERRAIN_POLYGON_VERTS = MAX_COAST_EDGES;
export const MAX_ELEVATION_ZONES = 24;
export const MAX_FLATTEN_ZONES = 128;

// Keys are half-metre grid coordinates within the editable world.
function validGrassCuts(cuts) {
  return cuts && typeof cuts === "object" && !Array.isArray(cuts) &&
    Object.entries(cuts).every(([key, height]) =>
      /^-?\d{1,4},-?\d{1,4}$/.test(key) &&
      key.split(",").every(n => Math.abs(Number(n)) <= 1000 && String(Number(n)) === n) &&
      Number.isFinite(height) && height >= -0.16 && height <= 18);
}

// Keys are 2-metre grid coordinates storing signed height deltas in [-18, 18].
function validHeightEdits(edits) {
  return edits && typeof edits === "object" && !Array.isArray(edits) &&
    Object.entries(edits).every(([key, delta]) =>
      /^-?\d{1,3},-?\d{1,3}$/.test(key) &&
      key.split(",").every(n => Math.abs(Number(n)) <= 250 && String(Number(n)) === n) &&
      Number.isFinite(delta) && delta >= -18 && delta <= 18);
}

function validFlattenZone(zone) {
  return zone && Array.isArray(zone.bounds) && zone.bounds.length === 4 &&
    zone.bounds.every(n => Number.isFinite(n) && Math.abs(n) <= 500) &&
    zone.bounds[0] < zone.bounds[2] && zone.bounds[1] < zone.bounds[3] &&
    Number.isFinite(zone.height) && zone.height >= 0 && zone.height <= 18 &&
    Number.isFinite(zone.feather) && zone.feather >= 0 && zone.feather <= 60;
}

function validElevationZone(zone) {
  return zone && Array.isArray(zone.bounds) && zone.bounds.length === 4 &&
    zone.bounds.every(n => Number.isFinite(n) && Math.abs(n) <= 500) &&
    zone.bounds[0] <= zone.bounds[2] && zone.bounds[1] <= zone.bounds[3] &&
    Number.isFinite(zone.height) && zone.height > 0 && zone.height <= 18 &&
    Number.isFinite(zone.feather) && zone.feather >= zone.height * 9 && zone.feather <= 260;
}

// Each part is an outer ring followed by any enclosed water rings.
export function landParts(terrain) {
  // An explicitly empty coastline is all water. An absent one uses the sliders.
  if (terrain.polygon?.length === 0) return [];
  return [[terrain.polygon, ...(terrain.holes ?? [])], ...(terrain.islets ?? [])];
}

export function coastlineVertexLimit(terrain) {
  const otherRings = [...(terrain.holes ?? []), ...(terrain.islets ?? []).flat()];
  return MAX_COAST_EDGES - otherRings.reduce((n, ring) => n + ring.length, 0);
}

function validParts(t) {
  if (!Array.isArray(t.polygon) || !Array.isArray(t.holes ?? []) || !Array.isArray(t.islets ?? [])) return false;
  if (!t.polygon.length) return !t.holes?.length && !t.islets?.length;
  let count = 0;
  return landParts(t).every(part => Array.isArray(part) && part.length > 0 &&
    part.every(ring => Array.isArray(ring) && ring.length >= 3 &&
      (count += ring.length) <= MAX_COAST_EDGES &&
      ring.every(p => Array.isArray(p) && p.length === 2 &&
        p.every(v => Number.isFinite(v) && Math.abs(v) <= 500))));
}

function validMarshTint(p) {
  return Array.isArray(p) && p.length===4 &&
    p.every(Number.isFinite) && Math.abs(p[0])<=500 && Math.abs(p[1])<=500 &&
    p[2]>=6 && p[2]<=130 && p[3]>=6 && p[3]<=130;
}

const TERRAIN_SURFACES = new Set([
  "sand", "wet-sand", "concrete", "asphalt", "turf-worn", "turf-neat", "turf-straw",
]);

function validBeachStroke(s) {
  if (!s || typeof s.erase !== "boolean") return false;
  if (s.blend !== undefined && (s.blend !== true || s.shape !== undefined)) return false;
  if (s.opacity !== undefined && (!s.blend || !Number.isFinite(s.opacity) || s.opacity < 0.01 || s.opacity > 1)) return false;
  if (s.surface === "wet-sand" && !s.blend) return false;
  if (s.surface !== undefined && !TERRAIN_SURFACES.has(s.surface)) return false;
  if (!Array.isArray(s.points) || s.points.length % 2 !== 0 || !s.points.every(Number.isFinite)) return false;
  if (s.shape === "polygon") {
    return s.points.length >= 6 && s.points.length <= 2048 && s.points.every(v => Math.abs(v) <= 500);
  }
  return s.shape === undefined && Number.isFinite(s.radius) && s.radius >= 0.1 && s.radius <= 60 && s.points.length >= 2;
}

export const DEFAULT_TERRAIN = Object.freeze({
  halfLen: 124,
  bridgeExtent: 175,
  halfWidth: 52,
  tipHalfWidth: 9,
  taperPow: 0.42,
  curveAmp: 5.5,
  curveCosAmp: 0,
  curveTilt: 4.0,
  northFactor: 0.96,
  southFactor: 1.04,
});

export const DEFAULT_ROADS = Object.freeze({
  mainCurveAmp: 4.5,
  mainCurveTilt: 2.5,
  mainCurveFreq: 1.15,
  northRoadZ: -27,
  southRoadZ: 31,
  crossStreetsX: [-82, -48, -14, 20, 54, 86],
});

export const MAX_FENCE_LINES = 2000;

export function normalizeGround(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const overrides = [];
  if (Array.isArray(raw.overrides)) {
    for (const o of raw.overrides.slice(0, 1000)) {
      if (!o || typeof o !== "object") continue;
      const id = typeof o.objectId === "string" ? o.objectId.trim()
        : typeof o.id === "string" ? o.id.trim() : "";
      if (!id) continue;
      const out = { objectId: id.slice(0, 160) };
      if (o.action === "suppress" || o.action === "remove") out.action = o.action;
      if (o.suppress === true) out.suppress = true;
      if (o.hide === true) out.hide = true;
      const roles = ["yardBase", "driveway", "parking", "walkway", "sandPad", "fence", "marking", "playcourt"];
      if (typeof o.role === "string" && roles.includes(o.role)) out.role = o.role;
      if (["asphalt", "concrete", "gravel", "sand", "wood"].includes(o.material)) out.material = o.material;
      if (typeof o.color === "string" && /^#[0-9a-fA-F]{3,8}$/.test(o.color)) out.color = o.color;
      if (Number.isFinite(Number(o.priority))) out.priority = round3(clampNum(o.priority, 50, 0, 100));
      if (typeof o.parkable === "boolean") out.parkable = o.parkable;
      if (typeof o.driveway === "boolean") out.driveway = o.driveway;
      if (typeof o.autoFence === "boolean") out.autoFence = o.autoFence;
      if (Number.isFinite(Number(o.width))) out.width = round3(clampNum(o.width, 3.2, 0.6, 8));
      if (typeof o.material === "string" && !out.material && /^[a-z0-9_-]{2,24}$/i.test(o.material)) out.material = o.material;
      overrides.push(out);
    }
  }
  const ground = { overrides };
  const validPoint = p => Array.isArray(p) && p.length === 2 &&
    p.every(n => Number.isFinite(n) && Math.abs(n) <= 500);
  if (Array.isArray(raw.fenceLines)) {
    const lines = [];
    const fenceKinds = ["hedge", "box-hedge", "bushy-hedge", "picket", "wall", SECURITY_FENCE_KIND];
    const hedgeColors = ["deep", "dark", "olive"];
    for (const line of raw.fenceLines.slice(0, MAX_FENCE_LINES)) {
      if (!validPoint(line?.a) || !validPoint(line.b) || !fenceKinds.includes(line.kind)) continue;
      const a = line.a.map(round3), b = line.b.map(round3);
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) >= .5) {
        const entry = { a, b, kind: line.kind };
        if (hedgeColors.includes(line.color)) entry.color = line.color;
        lines.push(entry);
      }
    }
    if (lines.length) ground.fenceLines = lines;
  }
  if (Array.isArray(raw.hiddenFences)) {
    const keys = raw.hiddenFences.filter(k => typeof k === "string" && /^[a-z0-9]{2,14}$/.test(k));
    if (keys.length) ground.hiddenFences = [...new Set(keys)];
  }
  if (Array.isArray(raw.hiddenPads)) {
    const seen = new Set();
    const hiddenPads = [];
    for (const pair of raw.hiddenPads.slice(0, 4000)) {
      if (!Array.isArray(pair) || pair.length !== 2) continue;
      const [id, part] = pair;
      if (typeof id !== "string" || !id.trim() || id.length > 160 ||
          typeof part !== "string" || !/^(driveway|carPad|mesh:\d{1,4}:[a-z0-9]{1,8})$/.test(part)) continue;
      const key = JSON.stringify(pair);
      if (seen.has(key)) continue;
      seen.add(key);
      hiddenPads.push([id, part]);
    }
    if (hiddenPads.length) ground.hiddenPads = hiddenPads;
  }
  if (raw.cache && typeof raw.cache === "object" && !Array.isArray(raw.cache)) {
    const cache = {};
    if (Number.isFinite(Number(raw.cache.version))) cache.version = Math.floor(Number(raw.cache.version));
    if (typeof raw.cache.signature === "string") cache.signature = raw.cache.signature.slice(0, 64);
    if (Number.isFinite(Number(raw.cache.patchCount))) cache.patchCount = Math.max(0, Math.floor(Number(raw.cache.patchCount)));
    if (Number.isFinite(Number(raw.cache.diagnosticCount))) cache.diagnosticCount = Math.max(0, Math.floor(Number(raw.cache.diagnosticCount)));
    if (Object.keys(cache).length) ground.cache = cache;
  }
  if (!overrides.length && !ground.cache && !ground.fenceLines && !ground.hiddenFences && !ground.hiddenPads) return null;
  return ground;
}

export function normalizePad(p = {}) {
  return {
    mode: ["original", "hidden"].includes(p.mode) ? p.mode : "auto",
    ...(p.mode === "hidden" && p.restoreMode === "original" ? { restoreMode: "original" } : {}),
    setback: round3(clampNum(p.setback, 0.2, 0, 3)),
    width: round3(clampNum(p.width, 1, 0.1, 3)),
    depth: round3(clampNum(p.depth, 1, 0.1, 3)),
    x: round3(clampNum(p.x, 0, -30, 30)),
    z: round3(clampNum(p.z, 0, -30, 30)),
  };
}

// Hiding an Original pad should not add an automatic driveway or fence.
export function usesOriginalPadLayout(pad) {
  return pad?.mode === "original" || (pad?.mode === "hidden" && pad.restoreMode === "original");
}

function clampNum(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

export function createDefaultIslandMap(regionId = DEFAULT_REGION_ID) {
  const region = Object.hasOwn(REGIONS_BY_ID, regionId) ? REGIONS_BY_ID[regionId] : REGIONS_BY_ID[DEFAULT_REGION_ID];
  return {
    version: MAP_SCHEMA_VERSION,
    regionId: region.id,
    name: region.name,
    mapScale: region.mapScale,
    terrain: { ...DEFAULT_TERRAIN },
    roads: {
      ...DEFAULT_ROADS,
      crossStreetsX: [...DEFAULT_ROADS.crossStreetsX],
    },
    objects: [],
  };
}

// Old Vice Key drafts put BOTH closure markers on the eastern checkpoint.
// An unrelated autosave from such a tab would close the city and reopen both
// prop bridges. Migrate only that broken layout, leaving new edits alone.
function migrateViceKeyBridgeClosures(paths) {
  const coast = paths.find(road => road.id === "blue-spine");
  const atEast = point => point?.[0] === 228.78 && point[1] === -70.99;
  if (!atEast(coast?.aiClosedStart) || !atEast(coast.aiClosedEnd)) return;
  const west = coast.points.find(([x, z]) => x === -224.44 && z === -39.68);
  if (!west || !coast.points.some(atEast)) return;
  coast.aiClosedStart = [...west];
  for (const road of paths) {
    if (road.id !== "road-suburb-mxxeaera-1" && road.id !== "road-suburb-mxxeb4zh-2") continue;
    road.allowVehicles = false;
    road.allowPedestrians = false;
  }
}

export function normalizeIslandMap(raw, fallbackRegionId = DEFAULT_REGION_ID) {
  const candidateId =
    typeof raw?.regionId === "string" && Object.hasOwn(REGIONS_BY_ID, raw.regionId)
      ? raw.regionId
      : typeof raw?.mapId === "string" && Object.hasOwn(REGIONS_BY_ID, raw.mapId)
        ? raw.mapId
        : fallbackRegionId;

  const base = createDefaultIslandMap(candidateId);
  if (!raw || typeof raw !== "object") return base;

  const rawTerrain = raw.terrain && typeof raw.terrain === "object" ? raw.terrain : {};
  const halfLen = round3(clampNum(rawTerrain.halfLen, DEFAULT_TERRAIN.halfLen, 60, 320));
  const minBridge = halfLen + 20;
  const bridgeExtent = round3(
    clampNum(rawTerrain.bridgeExtent, Math.max(DEFAULT_TERRAIN.bridgeExtent, minBridge), minBridge, 450)
  );

  const terrain = {
    halfLen,
    bridgeExtent,
    halfWidth: round3(clampNum(rawTerrain.halfWidth, DEFAULT_TERRAIN.halfWidth, 24, 140)),
    tipHalfWidth: round3(clampNum(rawTerrain.tipHalfWidth, DEFAULT_TERRAIN.tipHalfWidth, 4, 40)),
    taperPow: round3(clampNum(rawTerrain.taperPow, DEFAULT_TERRAIN.taperPow, 0.15, 1.5)),
    curveAmp: round3(clampNum(rawTerrain.curveAmp, DEFAULT_TERRAIN.curveAmp, -25, 25)),
    curveCosAmp: round3(clampNum(rawTerrain.curveCosAmp, DEFAULT_TERRAIN.curveCosAmp, -40, 40)),
    curveTilt: round3(clampNum(rawTerrain.curveTilt, DEFAULT_TERRAIN.curveTilt, -25, 25)),
    northFactor: round3(clampNum(rawTerrain.northFactor, DEFAULT_TERRAIN.northFactor, 0.4, 1.8)),
    southFactor: round3(clampNum(rawTerrain.southFactor, DEFAULT_TERRAIN.southFactor, 0.4, 1.8)),
  };

  for (const flag of ["authoredOnly", "noParkedVehicles", "roadsideLights"]) {
    if (rawTerrain[flag] === true) terrain[flag] = true;
  }

  if (Array.isArray(rawTerrain.polygon)) {
    const poly = [];
    for (let i = 0; i < Math.min(rawTerrain.polygon.length, MAX_TERRAIN_POLYGON_VERTS); i++) {
      const pt = rawTerrain.polygon[i];
      if (!Array.isArray(pt) || pt.length < 2) continue;
      const px = Number(pt[0]);
      const pz = Number(pt[1]);
      if (!Number.isFinite(px) || !Number.isFinite(pz)) continue;
      poly.push([
        round3(Math.max(-500, Math.min(500, px))),
        round3(Math.max(-500, Math.min(500, pz))),
      ]);
    }
    if (poly.length >= 3 || rawTerrain.polygon.length === 0) {
      terrain.polygon = poly;
      if ((rawTerrain.holes || rawTerrain.islets) && validParts(rawTerrain)) {
        if (rawTerrain.holes?.length) terrain.holes = structuredClone(rawTerrain.holes);
        if (rawTerrain.islets?.length) terrain.islets = structuredClone(rawTerrain.islets);
      }
      if (validMarshTint(rawTerrain.marshTint)) terrain.marshTint = rawTerrain.marshTint.map(round3);
      if (validMarshTint(rawTerrain.backwaterTint)) terrain.backwaterTint = rawTerrain.backwaterTint.map(round3);
      if (rawTerrain.beachStrokes?.length && Array.isArray(rawTerrain.beachStrokes)) {
        terrain.beachStrokes = rawTerrain.beachStrokes.filter(validBeachStroke)
          .map(({ radius, erase, surface, shape, points, blend, opacity }) => ({
            ...(shape === "polygon" ? { shape: "polygon" } : { radius }),
            erase,
            ...(blend ? { blend } : {}),
            ...(opacity !== undefined ? { opacity } : {}),
            ...(surface && surface !== "sand" ? { surface } : {}),
            points: points.slice(),
          }));
      }
      if (Array.isArray(rawTerrain.elevationZones)) {
        const zones = rawTerrain.elevationZones.slice(0, MAX_ELEVATION_ZONES).filter(validElevationZone)
          .map(({bounds, height, feather}) => ({bounds: bounds.map(round3), height: round3(height), feather: round3(feather)}));
        if (zones.length) terrain.elevationZones = zones;
      }
      if (Array.isArray(rawTerrain.flattenZones)) {
        const zones = rawTerrain.flattenZones.slice(-MAX_FLATTEN_ZONES).filter(validFlattenZone)
          .map(({bounds, height, feather}) => ({bounds: bounds.map(round3), height: round3(height), feather: round3(feather)}));
        if (zones.length) terrain.flattenZones = zones;
      }
      if (validGrassCuts(rawTerrain.grassCuts) && Object.keys(rawTerrain.grassCuts).length) {
        terrain.grassCuts = { ...rawTerrain.grassCuts };
      }
      if (validHeightEdits(rawTerrain.heightEdits)) {
        const edits = {};
        for (const [key, delta] of Object.entries(rawTerrain.heightEdits)) {
          const v = round3(delta);
          if (Math.abs(v) >= 0.002) edits[key] = v;
        }
        if (Object.keys(edits).length) terrain.heightEdits = edits;
      }
      if (Array.isArray(rawTerrain.walkways)) {
        const seen=new Set();
        const walks=rawTerrain.walkways.slice(0,MAX_WALKWAYS).filter(w=>{
          if(!validWalkway(w)||seen.has(w.id))return false;
          seen.add(w.id);return true;
        }).map(({id,name,width,surface,color,points})=>({id,name,width:round3(width),surface,
          ...(color ? {color} : {}),points:points.map(p=>p.map(round3))}));
        if (walks.length) terrain.walkways=walks;
      }
      const widths = rawTerrain.beachWidths;
      if (Array.isArray(widths) && widths.length === poly.length && widths.some(w => w > 0)) {
        terrain.beachWidths = widths.map(w => round3(clampNum(w, 0, 0, 60)));
      }
    }
  }

  const rawRoads = raw.roads && typeof raw.roads === "object" ? raw.roads : {};
  const maxCrossX = halfLen - 14;
  const rawCross = Array.isArray(rawRoads.crossStreetsX)
    ? rawRoads.crossStreetsX
    : DEFAULT_ROADS.crossStreetsX;

  const crossSet = new Set();
  for (const val of rawCross) {
    const n = Number(val);
    if (!Number.isFinite(n)) continue;
    crossSet.add(round3(Math.max(-maxCrossX, Math.min(maxCrossX, n))));
  }
  const crossStreetsX = Array.from(crossSet).sort((a, b) => a - b);

  const northRoadZ = round3(clampNum(rawRoads.northRoadZ, DEFAULT_ROADS.northRoadZ, -140, -6));
  const southRoadZ = round3(clampNum(rawRoads.southRoadZ, DEFAULT_ROADS.southRoadZ, 6, 140));

  const roads = {
    mainCurveAmp: round3(clampNum(rawRoads.mainCurveAmp, DEFAULT_ROADS.mainCurveAmp, -20, 20)),
    mainCurveTilt: round3(clampNum(rawRoads.mainCurveTilt, DEFAULT_ROADS.mainCurveTilt, -20, 20)),
    mainCurveFreq: round3(clampNum(rawRoads.mainCurveFreq, DEFAULT_ROADS.mainCurveFreq, 0.25, 3)),
    northRoadZ,
    southRoadZ,
    crossStreetsX:
      crossStreetsX.length > 0
        ? crossStreetsX
        : DEFAULT_ROADS.crossStreetsX.filter((x) => Math.abs(x) <= maxCrossX),
  };

  if (Array.isArray(rawRoads.paths)) {
    const normalizedPaths = [];
    for (let i = 0; i < rawRoads.paths.length; i++) {
      const rp = normalizeRoadPath(rawRoads.paths[i], i);
      if (rp) normalizedPaths.push(rp);
    }
    if (base.regionId === "vice-key-1") migrateViceKeyBridgeClosures(normalizedPaths);
    roads.paths = normalizedPaths;
  }

  const objects = [];
  if (Array.isArray(raw.objects)) {
    for (const entry of raw.objects) {
      if (!entry || typeof entry !== "object") continue;
      if (typeof entry.id !== "string" || !entry.id.trim()) continue;
      const source =
        entry.source === "added" || entry.source === "clone" || entry.source === "default"
          ? entry.source
          : "default";
      const posArr = Array.isArray(entry.pos) && entry.pos.length >= 3 ? entry.pos : [0, 0, 0];
      const pos = [
        round3(clampNum(posArr[0], 0, -500, 500)),
        round3(clampNum(posArr[1], 0, -50, 100)),
        round3(clampNum(posArr[2], 0, -500, 500)),
      ];
      const rotY = round3(clampNum(entry.rotY, 0, -Math.PI * 4, Math.PI * 4));
      const scale = round3(clampNum(entry.scale, 1, 0.1, 5));

      const normalized = {
        id: entry.id.trim(),
        source,
        name: typeof entry.name === "string" ? entry.name.slice(0, 120) : entry.id.trim(),
        category: typeof entry.category === "string" ? entry.category : (source === "added" && mapAssetCategory(entry.assetType)) || "prop",
        deleted: Boolean(entry.deleted),
        pos,
        rotY,
        scale,
        ...(entry.foundation === "flatten" ? { foundation: "flatten" } : {}),
      };
      if (normalized.category === "building") {
        const shopSignText = normalizeShopSignText(entry.shopSignText);
        if (shopSignText) normalized.shopSignText = shopSignText;
        const accent = normalizeAccent(entry.accent);
        if (accent !== undefined) normalized.accent = accent;
        const props = Object.entries(entry.buildingProps || {}).filter(([key, value]) =>
          Object.hasOwn(PROP_NAMES, key) && typeof value === "boolean");
        if (props.length) normalized.buildingProps = Object.fromEntries(props);
        const offsets = Object.entries(entry.propOffsets || {}).filter(([id, pair]) =>
          /^[a-zA-Z][a-zA-Z0-9]{0,39}(:[0-9]{1,3})?$/.test(id) &&
          Array.isArray(pair) && pair.length === 2 && pair.every(n => Number.isFinite(n) && Math.abs(n) <= 500)
        ).slice(0, 128);
        if (offsets.length) normalized.propOffsets = Object.fromEntries(offsets);
        if (source !== "added" && Number.isInteger(entry.randomBuildingSeed) &&
            entry.randomBuildingSeed > 0 && entry.randomBuildingSeed <= 99998) {
          normalized.randomBuildingSeed = entry.randomBuildingSeed;
        }
      }
      if (entry.pad && typeof entry.pad === "object") {
        normalized.pad = normalizePad(entry.pad);
        if (normalized.pad.mode === "original" && Array.isArray(entry.pad.decks)) {
          normalized.pad.decks = entry.pad.decks.slice(0,128).filter(d =>
            Array.isArray(d) && d.length === 5 && d.every(Number.isFinite) &&
            d[2] > 0 && d[3] > 0 && d[2] <= 500 && d[3] <= 500
          ).map(d => d.map(round3));
        }
      }
      if (source === "added") {
        normalized.assetType = typeof entry.assetType === "string" ? entry.assetType : null;
        if (validTreeFruit(normalized, entry.fruit)) normalized.fruit = entry.fruit;
        const shopMassing = normalizeShopMassing(normalized.assetType, entry.shopMassing);
        if (shopMassing && normalized.category === "building") normalized.shopMassing = shopMassing;
        normalized.seed = Number.isFinite(Number(entry.seed)) ? Math.floor(Number(entry.seed)) : 1;
      } else if (source === "clone") {
        normalized.cloneFrom = typeof entry.cloneFrom === "string" ? entry.cloneFrom : null;
      }
      // Optional tag for buildings generated along a road by the map editor
      // ("<roadId>|<mode>"), so re-running generation can clear/replace them.
      if (typeof entry.roadGen === "string" && entry.roadGen.trim()) {
        normalized.roadGen = entry.roadGen.trim().slice(0, 120);
      }
      // Parked cars point at the building (home) whose parking spot they occupy.
      if (typeof entry.parentId === "string" && entry.parentId.trim()) {
        normalized.parentId = entry.parentId.trim().slice(0, 160);
      }
      if (entry.trailerParking!=null && validTrailerParking(entry)) normalized.trailerParking=entry.trailerParking===false?false:{...entry.trailerParking};
      if (entry.propertyPricing && validPropertyPricing(base.regionId,entry.id,entry.propertyPricing)) {
        normalized.propertyPricing = {cashPrice:entry.propertyPricing.cashPrice, heatPrice:entry.propertyPricing.heatPrice};
      }
      const interior = normalizeInteriorConfig(entry.interior);
      if (interior) normalized.interior = interior;
      // Configurable buyable garage and dealership metadata (editable in map-editor.html).
      const garageCfg = normalizeGarageConfig(entry.garage);
      if (garageCfg) normalized.garage = garageCfg;
      const dealershipCfg = normalizeDealershipConfig(entry.dealership);
      if (dealershipCfg) normalized.dealership = dealershipCfg;
      // Authored parking spots (undefined/null = inherit recipe defaults; [] = explicitly cleared).
      const parkingSpots = normalizeParkingSpots(entry.parkingSpots);
      if (parkingSpots !== null) {
        normalized.parkingSpots = isPierParkingTarget(normalized) ? parkingSpots.map(pierParkingSpot) : parkingSpots;
      }
      objects.push(normalized);
    }
  }

  const zones = normalizeZones(raw.zones);
  const ground = normalizeGround(raw.ground);
  const population = normalizePopulation(raw.population);
  const pirates = normalizePirates(raw.pirates);
  return {
    version: MAP_SCHEMA_VERSION,
    regionId: base.regionId,
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : base.name,
    mapScale: Number.isFinite(Number(raw.mapScale)) ? Number(raw.mapScale) : base.mapScale,
    terrain,
    roads,
    // Painted zoning grid (rich/trailer/hotels/...); omitted when unpainted.
    ...(zones ? { zones } : {}),
    // Derived ground overrides/cache; generated ground is compiled at runtime.
    ...(ground ? { ground } : {}),
    objects,
    ...(population ? { population } : {}),
    ...(pirates ? { pirates } : {}),
    ...(raw.pedestrians ? { pedestrians: pedestrianSettings(raw.pedestrians, roads.paths) } : {}),
    ...(raw.traffic ? { traffic: trafficSettings(raw.traffic, roads.paths) } : {}),
    ...(normalizeFurniture(raw.furniture) ? { furniture: normalizeFurniture(raw.furniture) } : {}),
    ...(raw.storyAnchors && Object.keys(raw.storyAnchors).length ? { storyAnchors: normalizeStoryOverrides(base.regionId, raw.storyAnchors) } : {}),
  };
}

function normalizeFurniture(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const hiddenPoles = Array.isArray(raw.hiddenPoles)
    ? [...new Set(raw.hiddenPoles.filter(k => typeof k === "string" && k.length > 0 && k.length <= 32))]
    : [];
  const hiddenLamps = Array.isArray(raw.hiddenLamps)
    ? [...new Set(raw.hiddenLamps.filter(k => typeof k === "string" && k.length > 0 && k.length <= 32))]
    : [];
  const movedPoles = {};
  if (raw.movedPoles && typeof raw.movedPoles === "object" && !Array.isArray(raw.movedPoles)) {
    for (const [k, v] of Object.entries(raw.movedPoles)) {
      if (typeof k === "string" && Array.isArray(v) && v.length === 2 && Number.isFinite(Number(v[0])) && Number.isFinite(Number(v[1]))) {
        movedPoles[k] = [round3(Number(v[0])), round3(Number(v[1]))];
      }
    }
  }
  const movedLamps = {};
  if (raw.movedLamps && typeof raw.movedLamps === "object" && !Array.isArray(raw.movedLamps)) {
    for (const [k, v] of Object.entries(raw.movedLamps)) {
      if (typeof k === "string" && Array.isArray(v) && v.length === 2 && Number.isFinite(Number(v[0])) && Number.isFinite(Number(v[1]))) {
        movedLamps[k] = [round3(Number(v[0])), round3(Number(v[1]))];
      }
    }
  }
  const addedPoles = Array.isArray(raw.addedPoles)
    ? raw.addedPoles
        .filter(p => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.z)))
        .map((p, i) => ({
          id: typeof p.id === "string" && p.id ? p.id : `pole-${i + 1}`,
          x: round3(Number(p.x)),
          z: round3(Number(p.z)),
          armRotY: Number.isFinite(Number(p.armRotY)) ? round3(Number(p.armRotY)) : 0,
          roadwardX: Number.isFinite(Number(p.roadwardX)) ? round3(Number(p.roadwardX)) : 1,
          roadwardZ: Number.isFinite(Number(p.roadwardZ)) ? round3(Number(p.roadwardZ)) : 0,
        }))
    : [];
  const addedLamps = Array.isArray(raw.addedLamps)
    ? raw.addedLamps
        .filter(l => l && Number.isFinite(Number(l.x)) && Number.isFinite(Number(l.z)))
        .map((l, i) => ({
          id: typeof l.id === "string" && l.id ? l.id : `lamp-${i + 1}`,
          x: round3(Number(l.x)),
          z: round3(Number(l.z)),
          dirX: Number.isFinite(Number(l.dirX)) ? round3(Number(l.dirX)) : 1,
          dirZ: Number.isFinite(Number(l.dirZ)) ? round3(Number(l.dirZ)) : 0,
        }))
    : [];
  if (!hiddenPoles.length && !hiddenLamps.length &&
      !Object.keys(movedPoles).length && !Object.keys(movedLamps).length &&
      !addedPoles.length && !addedLamps.length) {
    return null;
  }
  const out = {};
  if (hiddenPoles.length) out.hiddenPoles = hiddenPoles;
  if (Object.keys(movedPoles).length) out.movedPoles = movedPoles;
  if (addedPoles.length) out.addedPoles = addedPoles;
  if (hiddenLamps.length) out.hiddenLamps = hiddenLamps;
  if (Object.keys(movedLamps).length) out.movedLamps = movedLamps;
  if (addedLamps.length) out.addedLamps = addedLamps;
  return out;
}

export function validateIslandMap(raw, expectedRegionId = null) {
  const errors = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, errors: ["Map payload must be a JSON object."] };
  }

  const regionId = raw.regionId || raw.mapId;
  if (typeof regionId !== "string" || !Object.hasOwn(REGIONS_BY_ID, regionId)) {
    errors.push(`Unknown or missing canonical regionId '${regionId || ""}'.`);
  } else if (expectedRegionId && regionId !== expectedRegionId) {
    errors.push(`Expected regionId '${expectedRegionId}' but got '${regionId}'.`);
  }

  if (raw.regionId !== undefined && raw.mapId !== undefined && raw.regionId !== raw.mapId) {
    errors.push("regionId and mapId must refer to the same island.");
  }
  if (raw.version !== undefined && raw.version !== 1 && raw.version !== MAP_SCHEMA_VERSION) {
    errors.push(`Unsupported map version '${raw.version}'.`);
  }

  if (raw.population !== undefined && !validPopulation(raw.population)) errors.push("Invalid authored population: check presets, schedules, coordinates and limits.");
  if (raw.pirates !== undefined && !validPirates(raw.pirates)) errors.push("Invalid pirate population: check zone and chest IDs, coordinates, settings and limits.");

  if (raw.terrain !== undefined) {
    if (!raw.terrain || typeof raw.terrain !== "object" || Array.isArray(raw.terrain)) {
      errors.push("terrain must be an object.");
    } else {
      for (const key of Object.keys(DEFAULT_TERRAIN)) {
        if (raw.terrain[key] !== undefined && !Number.isFinite(Number(raw.terrain[key]))) {
          errors.push(`terrain.${key} must be a finite number.`);
        }
      }
      const walks=raw.terrain.walkways;
      if (walks!==undefined && (!Array.isArray(raw.terrain.polygon) || !Array.isArray(walks) ||
          walks.length>MAX_WALKWAYS || !walks.every(validWalkway) || new Set(walks.map(w=>w.id)).size!==walks.length)) {
        errors.push("Walkways require a coastline and unique names, a known finish and valid points.");
      }
      const elevation = raw.terrain.elevationZones;
      if (elevation !== undefined && (!Array.isArray(elevation) ||
          !Array.isArray(raw.terrain.polygon) || elevation.length > MAX_ELEVATION_ZONES || !elevation.every(validElevationZone))) {
        errors.push("Elevation zones require a custom coastline, finite ordered bounds, a height of 0–18 m, and a gradual feather.");
      }
      const flatten = raw.terrain.flattenZones;
      if (flatten !== undefined && (!Array.isArray(flatten) ||
          !Array.isArray(raw.terrain.polygon) || flatten.length > MAX_FLATTEN_ZONES || !flatten.every(validFlattenZone))) {
        errors.push("Flatten zones require a custom coastline, finite ordered bounds, a height of 0–18 m, and a feather from 0 to 60 m.");
      }
      if (raw.terrain.grassCuts !== undefined &&
          (!Array.isArray(raw.terrain.polygon) || !validGrassCuts(raw.terrain.grassCuts))) {
        errors.push("Flatten brush edits require a coastline and valid grass heights inside the map.");
      }
      if (raw.terrain.heightEdits !== undefined &&
          (!Array.isArray(raw.terrain.polygon) || !validHeightEdits(raw.terrain.heightEdits))) {
        errors.push("Terrain height sculpt edits require a coastline and valid height deltas inside the map.");
      }
      const widths = raw.terrain.beachWidths;
      if ((raw.terrain.holes || raw.terrain.islets) && !validParts(raw.terrain)) {
        errors.push("Invalid land rings or too many coastline edges.");
      }
      if(raw.terrain.marshTint!==undefined && (!Array.isArray(raw.terrain.polygon)||!validMarshTint(raw.terrain.marshTint))){
        errors.push("Marsh tint requires a custom coastline, a center and two finite radii.");
      }
      if (raw.terrain.backwaterTint !== undefined && (!Array.isArray(raw.terrain.polygon) || !validMarshTint(raw.terrain.backwaterTint))) {
        errors.push("Backwater tint requires a custom coastline, a center and two finite radii.");
      }
      const strokes = raw.terrain.beachStrokes;
      if (strokes !== undefined && (!Array.isArray(raw.terrain.polygon) ||
          !Array.isArray(strokes) || !strokes.every(validBeachStroke))) {
        errors.push("Beach strokes require a coastline, radius from 0.1 to 60 m, erase flag and paired coordinates.");
      }
      if (widths !== undefined && (!Array.isArray(widths) ||
          widths.length !== raw.terrain.polygon?.length ||
          widths.some(w => !Number.isFinite(w) || w < 0 || w > 60))) {
        errors.push("terrain.beachWidths needs one width from 0 to 60 meters per coastline vertex.");
      }
      if (raw.terrain.polygon !== undefined && raw.terrain.polygon !== null) {
        if (!Array.isArray(raw.terrain.polygon) || (raw.terrain.polygon.length && raw.terrain.polygon.length < 3)) {
          errors.push("terrain.polygon must be empty (all water) or have at least 3 [x, z] points.");
        } else if (raw.terrain.polygon.length > MAX_TERRAIN_POLYGON_VERTS) {
          errors.push(`terrain.polygon cannot exceed ${MAX_TERRAIN_POLYGON_VERTS} vertices.`);
        } else {
          for (let i = 0; i < raw.terrain.polygon.length; i++) {
            const pt = raw.terrain.polygon[i];
            if (!Array.isArray(pt) || pt.length < 2 || !Number.isFinite(Number(pt[0])) || !Number.isFinite(Number(pt[1]))) {
              errors.push(`terrain.polygon[${i}] must be a [x, z] pair of finite numbers.`);
              break;
            }
          }
        }
      }
    }
  }

  if (raw.roads !== undefined) {
    if (!raw.roads || typeof raw.roads !== "object" || Array.isArray(raw.roads)) {
      errors.push("roads must be an object.");
    } else {
      for (const key of ["mainCurveAmp", "mainCurveTilt", "mainCurveFreq", "northRoadZ", "southRoadZ"]) {
        if (raw.roads[key] !== undefined && !Number.isFinite(Number(raw.roads[key]))) {
          errors.push(`roads.${key} must be a finite number.`);
        }
      }
      if (raw.roads.crossStreetsX !== undefined) {
        if (!Array.isArray(raw.roads.crossStreetsX)) {
          errors.push("roads.crossStreetsX must be an array of numbers.");
        } else {
          for (let i = 0; i < raw.roads.crossStreetsX.length; i++) {
            if (!Number.isFinite(Number(raw.roads.crossStreetsX[i]))) {
              errors.push(`roads.crossStreetsX[${i}] must be a finite number.`);
            }
          }
        }
      }
      if (raw.roads.paths !== undefined) {
        errors.push(...validateRoadPaths(raw.roads.paths));
      }
    }
  }

  if (raw.objects !== undefined && !Array.isArray(raw.objects)) {
    errors.push("objects must be an array.");
  } else if (Array.isArray(raw.objects)) {
    const properties = new Set();
    const objectIds = new Set();
    for (const [index, object] of raw.objects.entries()) {
      const id = typeof object?.id === "string" ? object.id.trim() : "";
      if (!object || typeof object !== "object" || Array.isArray(object) || !id || Object.hasOwn(Object.prototype, id)) {
        errors.push(`objects[${index}] needs a valid object ID.`);
        continue;
      }
      if (objectIds.has(id)) errors.push(`Duplicate object ID '${id}'.`);
      objectIds.add(id);
      if (object.source !== undefined && !["default", "added", "clone"].includes(object.source)) {
        errors.push(`Object '${id}' has an unknown source.`);
      }
      if (object.deleted !== undefined && typeof object.deleted !== "boolean") {
        errors.push(`Object '${id}' deleted flag must be a boolean.`);
      }
      if (!object.deleted && object.source === "added") {
        const category = mapAssetCategory(object.assetType);
        if (object.fruit !== undefined && !validTreeFruit(object, object.fruit)) errors.push("Invalid fruit selection for object '" + id + "'.");
        if (!category) errors.push(`Object '${id}' has an unknown asset type '${object.assetType ?? ""}'.`);
        else if (object.category !== undefined && object.category !== category) {
          errors.push(`Object '${id}' has category '${object.category}' but '${object.assetType}' is '${category}'.`);
        }
      }
      if (object.pos !== undefined && (!Array.isArray(object.pos) || object.pos.length !== 3 || !object.pos.every(Number.isFinite))) {
        errors.push(`Object '${id}' position needs three finite numbers.`);
      }
      if ([object.rotY, object.scale].some(value => value !== undefined && !Number.isFinite(value))) {
        errors.push(`Object '${id}' rotation and scale must be finite numbers.`);
      }
      if (!validTrailerParking(object)) errors.push("Invalid trailer parking override for "+id+".");
      if (!validPropertyPricing(regionId,object?.id,object?.propertyPricing)) {
        errors.push("Invalid residential deed pricing for " + object?.id + ".");
      }
      if (object?.parkingSpots !== undefined) {
        errors.push(...validateParkingSpots(object.parkingSpots));
      }
      if (object?.deleted) continue;
      const property = npcPropertyForAssetType(object?.assetType);
      if (!property) continue;
      if (object.id !== property.id || regionId !== property.regionId || object.roadGen || properties.has(property.id)) {
        errors.push("NPC property " + property.id + " must be a single authored object on " + property.regionId + ".");
      }
      properties.add(property.id);
    }
  }

  if (raw.storyAnchors !== undefined && (!raw.storyAnchors || typeof raw.storyAnchors !== "object" || Array.isArray(raw.storyAnchors) ||
      Object.entries(raw.storyAnchors).some(([id, value]) => !validStoryOverride(regionId, id, value)))) {
    errors.push("Story anchors must be known markers with finite X/Z coordinates on their mission island.");
  }

  if (raw.zones !== undefined && raw.zones !== null) {
    if (typeof raw.zones !== "object" || Array.isArray(raw.zones) ||
        (raw.zones.cells !== undefined && (!raw.zones.cells || typeof raw.zones.cells !== "object" || Array.isArray(raw.zones.cells))) ||
        (raw.zones.protected !== undefined && (!raw.zones.protected || typeof raw.zones.protected !== "object" || Array.isArray(raw.zones.protected)))) {
      errors.push("zones must contain valid district and protected cell objects.");
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    map: normalizeIslandMap(raw, expectedRegionId || regionId || DEFAULT_REGION_ID),
  };
}

// Non-game tools retain the authored fallback. A running game must not join a
// real room against a surrogate island if the map could not be loaded.
export async function fetchRegionMap(regionId = DEFAULT_REGION_ID, { request, fallbackRequest, strict = false } = {}) {
  const id = Object.hasOwn(REGIONS_BY_ID, regionId) ? regionId : DEFAULT_REGION_ID;
  const raw = await (request ?? requestRegionMap(id));
  const check = raw ? validateIslandMap(raw, id) : null;
  if (check?.ok) return check.map;
  if (fallbackRequest) {
    const fallbackRaw = await fallbackRequest();
    const fallbackCheck = fallbackRaw ? validateIslandMap(fallbackRaw, id) : null;
    if (fallbackCheck?.ok) return fallbackCheck.map;
  }
  if (strict) {
    const reason = check?.errors?.[0] ? ` (${check.errors[0]})` : "";
    throw new Error(`Could not load authored map for ${id}.${reason}`);
  }
  return createDefaultIslandMap(id);
}
