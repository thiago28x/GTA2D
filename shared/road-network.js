function legacyMainRoadZ(x, map = null) {
  const halfLen = map?.terrain?.halfLen ?? 124;
  const rCfg = map?.roads || {};
  const clamped = Math.max(-halfLen, Math.min(halfLen, x));
  const t = clamped / halfLen;
  const freq = rCfg.mainCurveFreq ?? 1.15;
  const amp = rCfg.mainCurveAmp ?? 4.5;
  const tilt = rCfg.mainCurveTilt ?? 2.5;
  return Math.sin(t * Math.PI * freq) * amp + t * tilt;
}

function legacyNorthRoadZ(x, map = null) {
  const halfLen = map?.terrain?.halfLen ?? 124;
  const scale = halfLen / 124;
  const baseZ = map?.roads?.northRoadZ ?? -27;
  const x1 = 20 * scale;
  const x2 = 54 * scale;
  const x3 = 86 * scale;
  if (x <= x1) return baseZ;
  if (x <= x2) return baseZ + ((x - x1) / Math.max(1, x2 - x1)) * 2;
  if (x <= x3) return baseZ + 2 + ((x - x2) / Math.max(1, x3 - x2)) * 6;
  return baseZ + 8;
}

export const ROAD_TYPE_LIST = Object.freeze([
  {
    id: "boulevard",
    label: "Double Boulevard",
    shortLabel: "Boulevard",
    width: 12.2,
    lanes: 4,
    hasMedian: true,
    lineStyle: "boulevard",
    shoulder: true,
    defaultSidewalk: "wide",
    defaultMedian: "planter",
    defaultCrosswalks: true,
    defaultPoles: true,
    surface: "asphalt",
    yOffset: 0.08,
    upgradeRank: 4,
  },
  {
    id: "parkway",
    label: "Parkway Avenue (Grass Median)",
    shortLabel: "Parkway",
    width: 15.8,
    lanes: 4,
    hasMedian: true,
    lineStyle: "parkway",
    shoulder: true,
    defaultSidewalk: "wide",
    defaultMedian: "grass_wide",
    defaultCrosswalks: true,
    defaultPoles: false,
    surface: "asphalt",
    yOffset: 0.087,
    upgradeRank: 5,
  },
  {
    id: "avenue",
    label: "Avenue / Highway",
    shortLabel: "Avenue",
    width: 9.6,
    lanes: 2,
    hasMedian: false,
    lineStyle: "yellow-dashed",
    shoulder: true,
    defaultSidewalk: "standard",
    defaultMedian: "double_yellow",
    defaultCrosswalks: true,
    defaultPoles: true,
    surface: "asphalt",
    yOffset: 0.082,
    upgradeRank: 3,
  },
  {
    id: "suburb",
    label: "Suburb Street",
    shortLabel: "Suburb",
    width: 7.0,
    lanes: 2,
    hasMedian: false,
    lineStyle: "white-dashed",
    shoulder: true,
    defaultSidewalk: "standard",
    defaultMedian: "double_yellow",
    defaultCrosswalks: true,
    defaultPoles: false,
    surface: "asphalt",
    yOffset: 0.084,
    upgradeRank: 2,
  },
  {
    id: "residential",
    label: "Residential Street",
    shortLabel: "Residential",
    width: 5.8,
    lanes: 2,
    hasMedian: false,
    lineStyle: "white-dashed",
    shoulder: false,
    defaultSidewalk: "standard",
    defaultMedian: "double_yellow",
    defaultCrosswalks: false,
    defaultPoles: false,
    surface: "asphalt",
    yOffset: 0.081,
    upgradeRank: 1.5,
  },
  {
    id: "lane",
    label: "Narrow Residential Lane",
    shortLabel: "Lane",
    width: 4.1,
    lanes: 2,
    hasMedian: false,
    lineStyle: "none",
    shoulder: false,
    defaultSidewalk: "none",
    defaultMedian: "double_yellow",
    defaultCrosswalks: false,
    defaultPoles: false,
    surface: "asphalt",
    yOffset: 0.080,
    upgradeRank: 1.2,
  },
  {
    id: "alley",
    label: "Narrow Alley",
    shortLabel: "Alley",
    width: 4.4,
    lanes: 1,
    hasMedian: false,
    lineStyle: "none",
    shoulder: false,
    defaultSidewalk: "none",
    defaultMedian: "double_yellow",
    defaultCrosswalks: false,
    defaultPoles: false,
    surface: "cobble",
    yOffset: 0.078,
    upgradeRank: 1,
  },
  {
    id: "dirt",
    label: "Dirt Road",
    shortLabel: "Dirt",
    width: 4.6,
    lanes: 1,
    hasMedian: false,
    lineStyle: "dirt-ruts",
    shoulder: false,
    defaultSidewalk: "none",
    defaultMedian: "double_yellow",
    defaultCrosswalks: false,
    defaultPoles: false,
    surface: "dirt",
    yOffset: 0.072,
    upgradeRank: 0,
  },
  {
    id: "sand",
    label: "Beach Sand Track",
    shortLabel: "Sand",
    width: 3.4,
    lanes: 1,
    hasMedian: false,
    lineStyle: "dirt-ruts",
    shoulder: false,
    defaultSidewalk: "none",
    defaultMedian: "double_yellow",
    defaultCrosswalks: false,
    defaultPoles: false,
    surface: "sand",
    yOffset: 0.07,
    upgradeRank: 0,
  },
]);

export const ROAD_TYPES = Object.freeze(
  Object.fromEntries(ROAD_TYPE_LIST.map((t) => [t.id, t]))
);

// A divided road needs a paved crossover before its rounded end. Measure
// both the lane center and the clearance from the same median edges.
export function dividedRoadLayout(spec) {
  if (!spec.hasMedian) return null;
  const medianWidth = spec.id === "parkway" ? 3.4 : 1.55;
  const stripe = spec.id === "parkway" ? (spec.width + medianWidth) / 4 : spec.width / 4;
  const innerEdge = spec.id === "parkway" ? 2 : medianWidth / 2;
  const offset = Math.max(innerEdge + 1.45, (innerEdge + stripe) / 2);
  return { medianWidth, stripe, innerEdge, offset, turnSetback: offset, clearLength: offset + 3.5 };
}

export function joinDistance(sourceWidth, targetWidth) {
  return Math.max((sourceWidth + targetWidth) * 0.35, targetWidth / 2);
}

export function exposedRoadEnd(entry, start, roads) {
  const [x, z] = start ? entry.samples[0] : entry.samples.at(-1);
  const opposite = start ? entry.samples.at(-1) : entry.samples[0];
  if (Math.hypot(x - opposite[0], z - opposite[1]) < 0.08) return false;
  for (const other of roads) {
    if (other.road === entry.road) continue;
    const limit = joinDistance(entry.width, other.width);
    for (let i = 1; i < other.samples.length; i++) {
      if (closestPointOnSegment2D(x, z, ...other.samples[i - 1], ...other.samples[i]).dist <= limit) return false;
    }
  }
  return true;
}

export const SIDEWALK_STYLE_LIST = Object.freeze([
  { id: "none", label: "None", extraWidth: 0, material: null },
  { id: "standard", label: "Standard Sidewalk", extraWidth: 3.2, material: "concrete" },
  { id: "wide", label: "Wide Sidewalk", extraWidth: 4.4, material: "concrete" },
  { id: "boardwalk", label: "Beach Boardwalk", extraWidth: 3.6, material: "wood" },
]);

export const SIDEWALK_STYLES = Object.freeze(
  Object.fromEntries(SIDEWALK_STYLE_LIST.map((s) => [s.id, s]))
);

export const MEDIAN_STYLE_LIST = Object.freeze([
  { id: "planter", label: "Concrete Planters" },
  { id: "grass", label: "Grass Strip" },
  { id: "grass_wide", label: "Wide Grass Planter" },
  { id: "double_yellow", label: "Double Yellow" },
]);

export const MEDIAN_STYLES = Object.freeze(
  Object.fromEntries(MEDIAN_STYLE_LIST.map((m) => [m.id, m]))
);

function round2(n) {
  return Math.round(n * 100) / 100;
}

function clampCoord(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return round2(Math.max(-500, Math.min(500, n)));
}

// Median accessory spacing in meters for grass-median parkways (0 = off).
export const MEDIAN_ACCESSORY_DEFAULT_SPACING = 30;
export const MEDIAN_ACCESSORY_MAX_SPACING = 80;

function clampSpacing(v, fallback = MEDIAN_ACCESSORY_DEFAULT_SPACING) {
  if (v === null || v === undefined || v === "") return fallback;
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return round2(Math.max(0, Math.min(MEDIAN_ACCESSORY_MAX_SPACING, n)));
}

// Per-road preferences for buildings generated along a road (Add Commerce /
// Add Residential in the map editor): setback from the road edge and extra
// spacing between lots, in meters.
export const ROAD_BUILDING_MAX_GAP = 20;
export const ROAD_BUILDING_DEFAULTS = Object.freeze({
  homeSetback: 3.2,
  homeSpacing: 3.5,
  commerceSetback: 1.8,
  commerceSpacing: 2,
});

function clampBuildingGap(v, fallback) {
  if (v === null || v === undefined || v === "") return fallback;
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return round2(Math.max(0, Math.min(ROAD_BUILDING_MAX_GAP, n)));
}

export function getRoadTypeSpec(type) {
  return ROAD_TYPES[type] || ROAD_TYPES.suburb;
}

export function getSidewalkSpec(style) {
  return SIDEWALK_STYLES[style] || SIDEWALK_STYLES.standard;
}

export function clampPlanterDensity(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(Math.max(0, Math.min(100, n))) : 0;
}

export function createRoadPath({
  id,
  name,
  type = "suburb",
  sidewalk = null,
  median = null,
  crosswalks = null,
  poles = null,
  smooth = true,
  culDeSac = false,
  culDeSacStart = false,
  culDeSacEnd = false,
  skipSidewalkAtBridge = false,
  lampSpacing = null,
  treeSpacing = null,
  planterDensity = 0,
  homeSetback = null,
  homeSpacing = null,
  commerceSetback = null,
  commerceSpacing = null,
  points = [],
} = {}) {
  const spec = getRoadTypeSpec(type);
  const sw = sidewalk && SIDEWALK_STYLES[sidewalk] ? sidewalk : spec.defaultSidewalk;
  const med = median && MEDIAN_STYLES[median] ? median : spec.defaultMedian;
  return {
    id: typeof id === "string" && id.trim() ? id.trim() : `road-${Date.now()}`,
    name: typeof name === "string" && name.trim() ? name.trim().slice(0, 80) : spec.label,
    type: spec.id,
    sidewalk: sw,
    median: med,
    crosswalks: crosswalks === null || crosswalks === undefined ? spec.defaultCrosswalks : Boolean(crosswalks),
    poles: poles === null || poles === undefined ? spec.defaultPoles : Boolean(poles),
    smooth: smooth !== false,
    culDeSac: Boolean(culDeSac),
    culDeSacStart: Boolean(culDeSacStart || culDeSac),
    culDeSacEnd: Boolean(culDeSacEnd || culDeSac),
    skipSidewalkAtBridge: Boolean(skipSidewalkAtBridge),
    lampSpacing: clampSpacing(lampSpacing),
    treeSpacing: clampSpacing(treeSpacing),
    ...(clampPlanterDensity(planterDensity) ? { planterDensity: clampPlanterDensity(planterDensity) } : {}),
    homeSetback: clampBuildingGap(homeSetback, ROAD_BUILDING_DEFAULTS.homeSetback),
    homeSpacing: clampBuildingGap(homeSpacing, ROAD_BUILDING_DEFAULTS.homeSpacing),
    commerceSetback: clampBuildingGap(commerceSetback, ROAD_BUILDING_DEFAULTS.commerceSetback),
    commerceSpacing: clampBuildingGap(commerceSpacing, ROAD_BUILDING_DEFAULTS.commerceSpacing),
    points: Array.isArray(points)
      ? points
          .filter((p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1])))
          .map((p) => [clampCoord(p[0]), clampCoord(p[1])])
      : [],
  };
}

export function normalizeRoadPath(raw, index = 0) {
  if (!raw || typeof raw !== "object") return null;
  const pts = Array.isArray(raw.points)
    ? raw.points
        .filter((p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1])))
        .map((p) => [clampCoord(p[0]), clampCoord(p[1])])
    : [];
  if (pts.length < 2) return null;
  const type = ROAD_TYPES[raw.type] ? raw.type : "suburb";
  const spec = ROAD_TYPES[type];
  return {
    id: typeof raw.id === "string" && raw.id.trim() ? raw.id.trim().slice(0, 80) : `road-${index + 1}`,
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 80) : `${spec.label} ${index + 1}`,
    type,
    sidewalk: SIDEWALK_STYLES[raw.sidewalk] ? raw.sidewalk : spec.defaultSidewalk,
    median: MEDIAN_STYLES[raw.median] ? raw.median : spec.defaultMedian,
    crosswalks: raw.crosswalks === undefined ? spec.defaultCrosswalks : Boolean(raw.crosswalks),
    poles: raw.poles === undefined ? spec.defaultPoles : Boolean(raw.poles),
    smooth: raw.smooth === undefined ? true : Boolean(raw.smooth),
    culDeSac: Boolean(raw.culDeSac) && spec.surface === "asphalt",
    culDeSacStart: Boolean(raw.culDeSacStart ?? raw.culDeSac) && spec.surface === "asphalt",
    culDeSacEnd: Boolean(raw.culDeSacEnd ?? raw.culDeSac) && spec.surface === "asphalt",
    ...(raw.cutStart === true ? { cutStart: true } : {}),
    ...(raw.cutEnd === true ? { cutEnd: true } : {}),
    ...Object.fromEntries(["aiClosedStart", "aiClosedEnd"].filter(key => Array.isArray(raw[key]) && raw[key].length >= 2 && raw[key].slice(0, 2).every(v => Number.isFinite(Number(v)))).map(key => [key, raw[key].slice(0, 2).map(clampCoord)])),
    ...(raw.allowVehicles === false ? { allowVehicles: false } : {}),
    ...(raw.allowPedestrians === false ? { allowPedestrians: false } : {}),
    skipSidewalkAtBridge: Boolean(raw.skipSidewalkAtBridge),
    bridgeStyle: ["coral", "teal"].includes(raw.bridgeStyle) ? raw.bridgeStyle : "concrete",
    bridgeHeight: Number.isFinite(Number(raw.bridgeHeight)) ? Math.max(0.25, Math.min(6, Number(raw.bridgeHeight))) : 0.85,
    lampSpacing: clampSpacing(raw.lampSpacing),
    treeSpacing: clampSpacing(raw.treeSpacing),
    ...(clampPlanterDensity(raw.planterDensity) ? { planterDensity: clampPlanterDensity(raw.planterDensity) } : {}),
    homeSetback: clampBuildingGap(raw.homeSetback, ROAD_BUILDING_DEFAULTS.homeSetback),
    homeSpacing: clampBuildingGap(raw.homeSpacing, ROAD_BUILDING_DEFAULTS.homeSpacing),
    commerceSetback: clampBuildingGap(raw.commerceSetback, ROAD_BUILDING_DEFAULTS.commerceSetback),
    commerceSpacing: clampBuildingGap(raw.commerceSpacing, ROAD_BUILDING_DEFAULTS.commerceSpacing),
    points: pts,
  };
}

export function validateRoadPaths(paths) {
  const errors = [];
  if (!Array.isArray(paths)) {
    return ["roads.paths must be an array."];
  }
  for (let i = 0; i < paths.length; i++) {
    const r = paths[i];
    if (!r || typeof r !== "object") {
      errors.push(`roads.paths[${i}] must be an object.`);
      continue;
    }
    if (!Array.isArray(r.points) || r.points.length < 2) {
      errors.push(`roads.paths[${i}].points must have at least 2 [x, z] waypoints.`);
      continue;
    }
    for (let j = 0; j < r.points.length; j++) {
      const pt = r.points[j];
      if (!Array.isArray(pt) || pt.length < 2 || !Number.isFinite(Number(pt[0])) || !Number.isFinite(Number(pt[1]))) {
        errors.push(`roads.paths[${i}].points[${j}] must be a [x, z] pair of finite numbers.`);
      }
    }
    if (r.type !== undefined && !ROAD_TYPES[r.type]) {
      errors.push(`roads.paths[${i}].type '${r.type}' is not a valid road type.`);
    }
    if (r.sidewalk !== undefined && !SIDEWALK_STYLES[r.sidewalk]) {
      errors.push(`roads.paths[${i}].sidewalk '${r.sidewalk}' is not a valid sidewalk style.`);
    }
    if (r.median !== undefined && !MEDIAN_STYLES[r.median]) {
      errors.push(`roads.paths[${i}].median '${r.median}' is not a valid median style.`);
    }
    for (const key of ["aiClosedStart", "aiClosedEnd"]) {
      if (r[key] !== undefined && (!Array.isArray(r[key]) || r[key].length !== 2 || !r[key].every(v => Number.isFinite(Number(v))))) errors.push(`roads.paths[${i}].${key} must be an [x, z] point.`);
    }
    for (const key of ["allowVehicles", "allowPedestrians"]) {
      if (r[key] !== undefined && typeof r[key] !== "boolean") errors.push(`roads.paths[${i}].${key} must be a boolean.`);
    }
    if (r.bridgeHeight !== undefined && (!Number.isFinite(Number(r.bridgeHeight)) ||
        Number(r.bridgeHeight) < 0.25 || Number(r.bridgeHeight) > 6)) {
      errors.push(`roads.paths[${i}].bridgeHeight must be from 0.25 to 6 meters.`);
    }
    if (r.planterDensity !== undefined && (!Number.isFinite(Number(r.planterDensity)) ||
        Number(r.planterDensity) < 0 || Number(r.planterDensity) > 100)) {
      errors.push(`roads.paths[${i}].planterDensity must be from 0 to 100.`);
    }
    for (const key of ["lampSpacing", "treeSpacing", "homeSetback", "homeSpacing", "commerceSetback", "commerceSpacing"]) {
      if (r[key] !== undefined && !Number.isFinite(Number(r[key]))) {
        errors.push(`roads.paths[${i}].${key} must be a finite number.`);
      }
    }
  }
  return errors;
}

/**
 * Generates editable road paths matching the parametric Vice Key island layout.
 */
export function seedRoadPathsFromLegacy(map = null) {
  const halfLen = map?.terrain?.halfLen ?? 124;
  const bridgeExtent = map?.terrain?.bridgeExtent ?? 175;
  const crossStreetsX =
    Array.isArray(map?.roads?.crossStreetsX) && map.roads.crossStreetsX.length > 0
      ? map.roads.crossStreetsX
      : [-82, -48, -14, 20, 54, 86];
  const northRoadBaseZ = map?.roads?.northRoadZ ?? -27;
  const southRoadZ = map?.roads?.southRoadZ ?? 31;

  const paths = [];

  // 1. Main Central Double Boulevard (bridge to bridge)
  const mainControlXs = [
    -bridgeExtent,
    -halfLen,
    -halfLen * 0.65,
    -halfLen * 0.3,
    0,
    halfLen * 0.3,
    halfLen * 0.65,
    halfLen,
    bridgeExtent,
  ];
  const mainPoints = mainControlXs.map((x) => [round2(x), round2(legacyMainRoadZ(x, map))]);
  paths.push(
    createRoadPath({
      id: "road-main-boulevard",
      name: "Main Boulevard",
      type: "boulevard",
      sidewalk: "standard",
      median: "planter",
      crosswalks: true,
      poles: true,
      smooth: true,
      skipSidewalkAtBridge: true,
      points: mainPoints,
    })
  );

  // 2. South Waterfront Road
  const minCross = crossStreetsX[0] ?? -82;
  const maxCross = crossStreetsX[crossStreetsX.length - 1] ?? 86;
  const westEnd = Math.max(-(halfLen - 16), minCross - 24);
  const eastEnd = Math.min(halfLen - 14, maxCross + 22);

  const southPoints = [
    [round2(westEnd), round2(legacyMainRoadZ(westEnd, map))],
    [round2(minCross - 10), round2(southRoadZ - 4)],
    ...crossStreetsX.map((cx) => [round2(cx), round2(southRoadZ)]),
    [round2(maxCross + 12), round2(southRoadZ - 6)],
    [round2(eastEnd), round2(legacyMainRoadZ(eastEnd, map))],
  ];
  paths.push(
    createRoadPath({
      id: "road-south-waterfront",
      name: "South Waterfront",
      type: "suburb",
      sidewalk: "standard",
      crosswalks: true,
      poles: true,
      smooth: false,
      points: southPoints,
    })
  );

  // 3. North Beachfront Loop
  const northPoints = [
    [round2(westEnd), round2(legacyMainRoadZ(westEnd, map))],
    [round2(minCross - 10), round2(northRoadBaseZ + 5)],
    ...crossStreetsX.map((cx) => [round2(cx), round2(legacyNorthRoadZ(cx, map))]),
    [round2(eastEnd - 8), round2(legacyMainRoadZ(eastEnd - 8, map) - 8)],
    [round2(eastEnd), round2(legacyMainRoadZ(eastEnd, map))],
  ];
  paths.push(
    createRoadPath({
      id: "road-north-loop",
      name: "North Beachfront",
      type: "suburb",
      sidewalk: "standard",
      crosswalks: true,
      poles: true,
      smooth: false,
      points: northPoints,
    })
  );

  // 4. North-South Cross Streets
  crossStreetsX.forEach((cx, idx) => {
    const nZ = legacyNorthRoadZ(cx, map);
    paths.push(
      createRoadPath({
        id: `road-cross-${idx + 1}`,
        name: `Cross Street ${idx + 1}`,
        type: "suburb",
        sidewalk: "standard",
        crosswalks: true,
        poles: false,
        smooth: false,
        points: [
          [round2(cx), round2(nZ)],
          [round2(cx), round2(southRoadZ)],
        ],
      })
    );
  });

  return paths;
}

export function getEffectiveRoadPaths(map = null) {
  if (Array.isArray(map?.roads?.paths)) {
    return map.roads.paths;
  }
  return seedRoadPathsFromLegacy(map);
}

/**
 * Centripetal Catmull-Rom interpolation between p1 and p2 (alpha = 0.5).
 */
function evalCentripetalCatmullRom(p0, p1, p2, p3, t) {
  const alpha = 0.5;
  const dist = (a, b) => Math.max(0.001, Math.hypot(b[0] - a[0], b[1] - a[1]));
  const t0 = 0;
  const t1 = t0 + Math.pow(dist(p0, p1), alpha);
  const t2 = t1 + Math.pow(dist(p1, p2), alpha);
  const t3 = t2 + Math.pow(dist(p2, p3), alpha);
  const u = t1 + t * (t2 - t1);

  const lerpPt = (a, b, ta, tb) => {
    const d = tb - ta;
    if (Math.abs(d) < 1e-6) return a;
    const w = (u - ta) / d;
    return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w];
  };

  const A1 = lerpPt(p0, p1, t0, t1);
  const A2 = lerpPt(p1, p2, t1, t2);
  const A3 = lerpPt(p2, p3, t2, t3);
  const B1 = lerpPt(A1, A2, t0, t2);
  const B2 = lerpPt(A2, A3, t1, t3);
  return lerpPt(B1, B2, t1, t2);
}

/**
 * Samples a road's control points into a dense 2D polyline [[x, z], ...].
 */
export function sampleRoadCurve(points, smooth = true, maxStep = 4.2, spans = null) {
  if (!Array.isArray(points) || points.length < 2) return [];
  const cleaned = [points[0]];
  const index = spans ? [0] : null;
  for (let i = 1; i < points.length; i++) {
    const prev = cleaned[cleaned.length - 1];
    const cur = points[i];
    if (Math.hypot(cur[0] - prev[0], cur[1] - prev[1]) > 0.05) {
      cleaned.push(cur);
      index?.push(i);
    }
  }
  if (cleaned.length < 2) return [];

  const out = [];
  if (!smooth || cleaned.length === 2) {
    for (let i = 0; i < cleaned.length - 1; i++) {
      if (spans) spans.push({ from: index[i], to: index[i + 1], start: out.length });
      const a = cleaned[i];
      const b = cleaned[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const steps = Math.max(1, Math.ceil(len / maxStep));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    out.push(cleaned[cleaned.length - 1]);
    return out;
  }

  for (let i = 0; i < cleaned.length - 1; i++) {
    if (spans) spans.push({ from: index[i], to: index[i + 1], start: out.length });
    const p1 = cleaned[i];
    const p2 = cleaned[i + 1];
    const p0 = i > 0 ? cleaned[i - 1] : [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]];
    const p3 =
      i + 2 < cleaned.length
        ? cleaned[i + 2]
        : [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];

    const chord = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(2, Math.ceil(chord / maxStep));
    for (let s = 0; s < steps; s++) {
      out.push(evalCentripetalCatmullRom(p0, p1, p2, p3, s / steps));
    }
  }
  out.push(cleaned[cleaned.length - 1]);
  return out;
}

/**
 * Closest point on 2D segment AB to point P.
 */
export function closestPointOnSegment2D(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-8) {
    return { x: ax, z: az, t: 0, dist: Math.hypot(px - ax, pz - az) };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const x = ax + dx * t;
  const z = az + dz * t;
  return { x, z, t, dist: Math.hypot(px - x, pz - z) };
}

function segmentIntersection2D(a1, a2, b1, b2) {
  const dax = a2[0] - a1[0];
  const daz = a2[1] - a1[1];
  const dbx = b2[0] - b1[0];
  const dbz = b2[1] - b1[1];
  const denom = dax * dbz - daz * dbx;
  if (Math.abs(denom) < 1e-6) return null;
  const t = ((b1[0] - a1[0]) * dbz - (b1[1] - a1[1]) * dbx) / denom;
  const u = ((b1[0] - a1[0]) * daz - (b1[1] - a1[1]) * dax) / denom;
  if (t >= -0.02 && t <= 1.02 && u >= -0.02 && u <= 1.02) {
    return {
      x: a1[0] + dax * Math.max(0, Math.min(1, t)),
      z: a1[1] + daz * Math.max(0, Math.min(1, t)),
      t,
      u,
    };
  }
  return null;
}

/**
 * Computes intersections & T-junctions across all sampled roads.
 * Each returned junction has: { x, z, radius, arms: [{ roadId, width, crosswalks, angle, dirX, dirZ }] }
 */
export function computeRoadIntersections(sampledRoads) {
  const rawHits = [];

  for (let i = 0; i < sampledRoads.length; i++) {
    const rA = sampledRoads[i];
    const ptsA = rA.samples;
    if (ptsA.length < 2) continue;

    for (let j = i + 1; j < sampledRoads.length; j++) {
      const rB = sampledRoads[j];
      const ptsB = rB.samples;
      if (ptsB.length < 2) continue;

      // 1. Segment-segment crossings
      for (let sa = 0; sa < ptsA.length - 1; sa++) {
        for (let sb = 0; sb < ptsB.length - 1; sb++) {
          const hit = segmentIntersection2D(ptsA[sa], ptsA[sa + 1], ptsB[sb], ptsB[sb + 1]);
          if (hit) {
            rawHits.push({
              x: hit.x,
              z: hit.z,
              radius: Math.max(rA.width, rB.width) * 0.62,
            });
          }
        }
      }

      // 2. Endpoint-to-segment T-junctions
      // A wide road can cover several samples. Only the nearest projection
      // represents the connection, independent of the order of the points.
      for (const [source, target] of [[rA, rB], [rB, rA]]) {
        const limit = joinDistance(source.width, target.width);
        const samples = target.samples;
        for (const start of [true, false]) {
          const [x, z] = start ? source.samples[0] : source.samples.at(-1);
          const sourceCut = start ? source.road?.cutStart : source.road?.cutEnd;
          let closest = null;
          for (let k = 1; k < samples.length; k++) {
            const cp = closestPointOnSegment2D(x, z, ...samples[k - 1], ...samples[k]);
            if (!closest || cp.dist < closest.dist) {
              const targetCut = k === 1 && cp.t === 0 && target.road?.cutStart ||
                k === samples.length - 1 && cp.t === 1 && target.road?.cutEnd;
              closest = { ...cp, targetCut };
            }
          }
          // Explicit cuts stay open unless the endpoints actually touch again.
          if (closest.dist <= limit && (closest.dist <= 0.08 || (!sourceCut && !closest.targetCut))) {
            rawHits.push({ x: closest.x, z: closest.z, radius: Math.max(rA.width, rB.width) * 0.62 });
          }
        }
      }
    }
  }

  // Cluster nearby hits into clean junctions
  const junctions = [];
  for (const h of rawHits) {
    let merged = false;
    for (const jc of junctions) {
      if (Math.hypot(h.x - jc.x, h.z - jc.z) < 5.5) {
        const n = jc._count + 1;
        jc.x = (jc.x * jc._count + h.x) / n;
        jc.z = (jc.z * jc._count + h.z) / n;
        jc.radius = Math.max(jc.radius, h.radius);
        jc._count = n;
        merged = true;
        break;
      }
    }
    if (!merged) {
      junctions.push({ x: h.x, z: h.z, radius: h.radius, _count: 1, arms: [] });
    }
  }

  // Compute departing arms at each junction for crosswalk & junction pad placement
  for (const jc of junctions) {
    const seenArmAngles = [];
    for (const r of sampledRoads) {
      const pts = r.samples;
      // Find closest sample/segment on this road to the junction
      let bestDist = Infinity;
      let bestIdx = -1;
      for (let s = 0; s < pts.length - 1; s++) {
        const cp = closestPointOnSegment2D(jc.x, jc.z, pts[s][0], pts[s][1], pts[s + 1][0], pts[s + 1][1]);
        if (cp.dist < bestDist) {
          bestDist = cp.dist;
          bestIdx = s;
        }
      }
      if (bestIdx < 0 || bestDist > jc.radius + r.width * 0.35) continue;

      // Walk forward and backward along the road to find arm directions exiting the junction
      const exitDist = jc.radius + 1.8;
      for (const dir of [-1, 1]) {
        let accum = 0;
        let idx = dir === 1 ? bestIdx : bestIdx + 1;
        let prevX = jc.x;
        let prevZ = jc.z;
        let armPt = null;
        while (idx >= 0 && idx < pts.length) {
          const cur = pts[idx];
          const seg = Math.hypot(cur[0] - prevX, cur[1] - prevZ);
          if (accum + seg >= exitDist && seg > 0.05) {
            const need = (exitDist - accum) / seg;
            armPt = [prevX + (cur[0] - prevX) * need, prevZ + (cur[1] - prevZ) * need];
            break;
          }
          accum += seg;
          prevX = cur[0];
          prevZ = cur[1];
          idx += dir;
        }
        if (!armPt) continue;
        const dx = armPt[0] - jc.x;
        const dz = armPt[1] - jc.z;
        const dlen = Math.hypot(dx, dz);
        if (dlen < 1.0) continue;
        const dirX = dx / dlen;
        const dirZ = dz / dlen;
        const angle = Math.atan2(dirX, dirZ);

        // Avoid duplicate arms pointing nearly the same way
        let dup = false;
        for (const a of seenArmAngles) {
          const diff = Math.abs(Math.atan2(Math.sin(angle - a), Math.cos(angle - a)));
          if (diff < 0.35) {
            dup = true;
            break;
          }
        }
        if (dup) continue;
        seenArmAngles.push(angle);

        jc.arms.push({
          roadId: r.id,
          type: r.type,
          width: r.width,
          crosswalks: r.crosswalks,
          x: armPt[0],
          z: armPt[1],
          dirX,
          dirZ,
          angle,
        });
      }
    }
    delete jc._count;
  }

  return junctions;
}
