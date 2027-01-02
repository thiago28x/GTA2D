import { luxuryEstateFootprint, luxuryEstateSpec } from "./luxury-estates.js";
import { NO_QUESTIONS_STORAGE } from "./no-questions-storage.js";
import { HUMAN_TOAST } from "./human-toast.js";
import { REFUND_PELICAN } from "./refund-pelican.js";
import { ALMOST_NEW_AUTO } from "./almost-new-auto.js";
import { SOFA_KING_TIRED } from "./sofa-king-tired.js";
import { SUDDEN_FOAM } from "./sudden-foam.js";
import clip from "../game3d/vendor/polygon-clipping.js";
import { BEIGE_COMPLIANCE } from "./beige-compliance.js";
import { landParts, usesOriginalPadLayout } from "./island-map-schema.js";
import { applyFoliageOverlay, clearFoliageOverlays, separatePassiveFoliage } from "./ground-foliage-cache.js";
import { bridgeHeight, landHeight, getCustomIslandPolygon, getIslandBoundsZ, getIslandHalfLen, isPointInPolygon2D } from "./island-math.js";
import { getRoadLayout } from "./road-furniture.js";
import { clearGroundClipCache, createGroundSiteClipper } from "./ground-clip-cache.js";
import { getSidewalkSpec } from "./road-network.js";
import { sampleWalkway } from "./island-walks.js";
import { getHarborAsset } from "./rust-harbor.js";
import { INDUSTRIAL_FENCE, SECURITY_FENCE_KIND } from "./industrial-mesh-fence.js";
import { getMangroveAsset } from "./mangrove-assets.js";
import { PRESETS, generateRecipeFromSeed } from "../buildings3d/recipes.js";
import { withShopMassing } from "./shop-massing.js";
import { getVehicleSpec } from "./vehicle-catalog.js";
import { PARTIAL_OCEAN_VIEW, partialOceanViewBodyParts } from "./partial-ocean-view.js";
import { VACANCY_ISSUES, vacancyIssuesBodyParts } from "./vacancy-issues.js";
import { PALM_PENDING, palmPendingBodyParts } from "./palm-pending.js";
import { FUTURE_LUXURY_CONDOS } from "./future-luxury-condos.js";
import { FISHERMANS_TROPHY_WALL } from "./fishermans-trophy-wall.js";
import { WAVE_MALL } from "./wave-mall.js";
import { LEGAL_CATCH, legalCatchBodyParts } from "./legal-catch.js";
import { KNOT_YOUR_YACHT, knotYourYachtBodyParts } from "./knot-your-yacht.js";
import { WHISPER_QUIET_AIRBOATS, whisperQuietAirboatsBodyParts } from "./whisper-quiet-airboats.js";
import { WRONG_TRAILER_RAMP } from "./wrong-trailer-ramp.js";
import { isTrailerParkingTarget,trailerParkingWorld } from "./trailer-parking.js";
import { WALK_IT_OFF } from "./walk-it-off.js";
import { DEFINITELY_YOURS } from "./definitely-yours.js";
import { CHERRY_POPPERS } from "./cherry-poppers.js";
import {COLLECTION_MUSEUM,collectionMuseumBody} from "./collection-museum.js";
import { PELICAN_BANK, pelicanBankBody } from "./pelican-bank.js";
import { luckyTideCasinoBodyParts } from "./lucky-tide-casino.js";
import { viceLandmarkFootprint } from "./vice-landmarks.js";
import { gatorGalsLayout, gatorGalsBodyParts } from "./gator-gals.js";
import { MELONS, melonsBodyParts } from "./melons.js";
import { TACO_TANTRUM, tacoTantrumBodyParts } from "./taco-tantrum.js";
import { LAST_STOP, lastStopBodyParts } from "./last-stop.js";
import { SUNBURN_DEPOT, sunburnDepotBodyParts } from "./sunburn-depot.js";
import { BAD_DECISIONS_DELI, badDecisionsDeliBodyParts } from "./bad-decisions-deli.js";
import { suburbanBodyBounds, suburbanDrive, suburbanHasFence, suburbanLayout, suburbanPartBoxes } from "./florida-suburban.js";

export const GROUND_RESOLVER_VERSION = 7;
export const GROUND_SURFACE_KINDS = new Set([
  "paving", "yard", "gravel", "hardstand", "quay", "rail", "playcourt", "boardwalk",
]);
export const FENCE_KINDS = new Set([
  "fence", "wall", "hoarding", "glassrail", "lotpicket", "lotwire", "lothedge",
  "lotwall", "securitypanel", "securitygate", "splitrail",
]);
// Non-building harbor/mangrove props do not own lots or ground sites. They are
// still kept as blockers so driveways and parked cars do not pass through them.
export const PROP_KINDS = new Set([
  "art", "beacon", "billboard", "container", "cooling", "crane", "dockcrates",
  "docklift", "dockreefer", "dockstack", "docktanks", "frame", "jib", "marker",
  "mast", "mural", "pallets", "payphone", "servicebin", "signalbox", "stack",
  "switchgear", "tank", "watch", "watertower", "wreck",
]);
const DECORATIVE_FLAT_KINDS = new Set([
  "bistro", "bench", "planter", "driftwood", "rustgate", "bollards", "rooftop",
  "dinerflags", "securitylabel", "nets", "gear", "splitrail",
]);
export const FENCE_STYLE_BY_KIND = {
  fence: "fence", wall: "wall", hoarding: "wall", glassrail: "rail",
  lotpicket: "picket", lotwire: "fence", lothedge: "hedge", lotwall: "wall",
  securitypanel: "fence", securitygate: "gate", splitrail: "picket",
};
const SURFACE_MATERIALS = {
  gravel: "gravel", salvage: "gravel", sand: "gravel",
  yard: "asphalt", hardstand: "asphalt", playcourt: "asphalt", rail: "asphalt",
  paving: "concrete", quay: "concrete", boardwalk: "concrete", parking: "asphalt",
};

const round = (n) => Math.round(n * 1000) / 1000;
const EPS = 1e-7;

function hashString(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let g = 5381 >>> 0;
  for (let i = text.length - 1; i >= 0; i--) {
    g = Math.imul(g, 33) ^ text.charCodeAt(i);
  }
  return ((h >>> 0).toString(36) + (g >>> 0).toString(36));
}

const RESIDENTIAL_CATEGORIES = new Set(["family", "trailer", "stilt", "rich"]);

function allowsAutoFence(map, entry, footprint, override) {
  if (typeof override?.autoFence === "boolean") return override.autoFence;
  // Commercial storefronts with integrated parking lots never get auto-generated fences/hedges.
  if (footprint.recipe?.commercial?.parking) return false;
  if (footprint.arch === "floridaSuburban") {
    return suburbanHasFence(entry.seed && entry.seed !== 1 ? entry.seed : footprint.recipe.seed);
  }
  if (map.regionId !== "vice-key-1" || !RESIDENTIAL_CATEGORIES.has(footprint.recipe?.category)) return true;
  // Keep roughly half of residential plots open. Use the stable ID, not lot
  // position or iteration order, so moving/editing other lots never rerolls it.
  const key = "open:" + entry.id;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
  return (hash >>> 0) >= 0x80000000;
}

function ringArea(ring) {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return sum * 0.5;
}

function ringBBox(ring) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const [x, z] of ring) {
    if (x < minX) minX = x;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (z > maxZ) maxZ = z;
  }
  return { minX, minZ, maxX, maxZ };
}

function partsBBox(parts) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const part of parts || []) {
    for (const ring of part) {
      for (const [x, z] of ring) {
        if (x < minX) minX = x;
        if (z < minZ) minZ = z;
        if (x > maxX) maxX = x;
        if (z > maxZ) maxZ = z;
      }
    }
  }
  return { minX, minZ, maxX, maxZ };
}

export function partsArea(parts) {
  let area = 0;
  for (const part of parts || []) {
    for (let i = 0; i < part.length; i++) {
      const a = Math.abs(ringArea(part[i]));
      area += i === 0 ? a : -a;
    }
  }
  return Math.max(0, area);
}

function cleanRing(ring) {
  const out = [];
  for (const p of ring || []) {
    if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    const last = out.at(-1);
    if (!last || Math.abs(last[0] - p[0]) > 1e-7 || Math.abs(last[1] - p[1]) > 1e-7) {
      out.push([p[0], p[1]]);
    }
  }
  if (out.length > 1 && Math.abs(out[0][0] - out.at(-1)[0]) < 1e-7 &&
      Math.abs(out[0][1] - out.at(-1)[1]) < 1e-7) out.pop();
  return out;
}

function cleanParts(parts) {
  const out = [];
  for (const polygon of parts || []) {
    if (!Array.isArray(polygon)) continue;
    const rings = [];
    for (const ring of polygon) {
      const r = cleanRing(ring);
      if (r.length >= 3) rings.push(r);
    }
    if (rings.length && Math.abs(ringArea(rings[0])) > 1e-6) {
      const outerBox = ringBBox(rings[0]);
      if (outerBox.maxX - outerBox.minX > 1e-4 && outerBox.maxZ - outerBox.minZ > 1e-4) out.push(rings);
    }
  }
  return out;
}

export function pointInParts(x, z, parts, margin = 0) {
  for (const part of parts || []) {
    const [outer, ...holes] = part;
    if (!outer) continue;
    if (!isPointInPolygon2D(x, z, outer)) continue;
    let inHole = false;
    for (const hole of holes) {
      if (isPointInPolygon2D(x, z, hole)) { inHole = true; break; }
    }
    if (!inHole) return true;
  }
  if (margin > 0) {
    for (const part of parts || []) {
      for (const ring of part) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const a = ring[j], b = ring[i];
          const dx = b[0] - a[0], dz = b[1] - a[1];
          const len2 = dx * dx + dz * dz;
          const t = len2 > 1e-12 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / len2)) : 0;
          const ox = x - (a[0] + dx * t), oz = z - (a[1] + dz * t);
          if (ox * ox + oz * oz <= margin * margin) return true;
        }
      }
    }
  }
  return false;
}

function partsOverlapArea(a, b) {
  if (!a?.length || !b?.length) return 0;
  const ba = partsBBox(a), bb = partsBBox(b);
  if (ba.maxX <= bb.minX || bb.maxX <= ba.minX || ba.maxZ <= bb.minZ || bb.maxZ <= ba.minZ) return 0;
  try { return partsArea(cleanParts(clip.intersection(a, b))); } catch { return 0; }
}

function filterPartsByBox(parts, box, pad = 0) {
  const out = [];
  for (const part of parts || []) {
    if (!part?.length) continue;
    const b = ringBBox(part[0]);
    if (b.maxX < box.minX - pad || b.minX > box.maxX + pad ||
        b.maxZ < box.minZ - pad || b.minZ > box.maxZ + pad) continue;
    out.push(part);
  }
  return out;
}

function intersectParts(a, b) {
  if (!a?.length || !b?.length) return [];
  const ba = partsBBox(a), bb = partsBBox(b);
  if (ba.maxX <= bb.minX || bb.maxX <= ba.minX || ba.maxZ <= bb.minZ || bb.maxZ <= ba.minZ) return [];
  const fa = filterPartsByBox(a, bb, 0.05);
  const fb = filterPartsByBox(b, ba, 0.05);
  if (!fa.length || !fb.length) return [];
  try { return cleanParts(clip.intersection(fa, fb)); } catch { return []; }
}

function differenceParts(subject, clippers) {
  if (!subject?.length) return [];
  // Geometry convention in this module: a MultiPolygon (Polygon[]), where each
  // Polygon is a Ring[] and each Ring is [x,z][]. Callers pass either a single
  // MultiPolygon or a list of MultiPolygons.
  const asMulti = (g) => {
    if (!g?.length) return null;
    if (typeof g[0]?.[0]?.[0]?.[0] === "number") return g; // MultiPolygon
    if (typeof g[0]?.[0]?.[0] === "number") return [g];    // Polygon -> MultiPolygon
    return null;
  };
  let masks = typeof clippers?.[0]?.[0]?.[0]?.[0] === "number"
    ? [clippers]
    : (clippers || []).map(asMulti).filter(Boolean);
  if (!masks.length) return subject;
  const subjectBox = partsBBox(subject);
  masks = masks
    .map((mask) => filterPartsByBox(mask, subjectBox, 0.05))
    .filter((mask) => mask.length);
  if (!masks.length) return subject;
  try { return cleanParts(clip.difference(subject, ...masks)); } catch {
    try { return cleanParts(clip.difference(subject, unionParts(masks))); } catch { return subject; }
  }
}

function unionParts(list) {
  const geoms = (list || []).filter((g) => g?.length);
  if (!geoms.length) return [];
  if (geoms.length === 1) return cleanParts(geoms[0]);
  try {
    return cleanParts(clip.union(...geoms));
  } catch {
    let acc = cleanParts(geoms[0]);
    for (let i = 1; i < geoms.length; i++) {
      try { acc = cleanParts(clip.union(acc, geoms[i])); } catch { /* keep previous */ }
    }
    return acc;
  }
}

function clipRingHalfPlane(ring, mx, mz, nx, nz) {
  // Keep the half-plane closer to A: dot(p - mid, B - A) <= 0.
  const out = [];
  const side = (p) => (p[0] - mx) * nx + (p[1] - mz) * nz;
  let prev = ring.at(-1);
  let prevD = side(prev);
  let prevIn = prevD <= 1e-7;
  for (const cur of ring) {
    const curD = side(cur);
    const curIn = curD <= 1e-7;
    if (curIn !== prevIn) {
      const denom = prevD - curD;
      const t = Math.abs(denom) > 1e-12 ? prevD / denom : 0;
      out.push([prev[0] + (cur[0] - prev[0]) * t, prev[1] + (cur[1] - prev[1]) * t]);
    }
    if (curIn) out.push(cur);
    prev = cur; prevD = curD; prevIn = curIn;
  }
  return cleanRing(out);
}

function clipPartsHalfPlane(parts, mx, mz, nx, nz) {
  const result = [];
  for (const part of parts) {
    const rings = [];
    for (let i = 0; i < part.length; i++) {
      const r = clipRingHalfPlane(part[i], mx, mz, nx, nz);
      if (r.length < 3) continue;
      if (i === 0 && Math.abs(ringArea(r)) < 1e-5) continue;
      rings.push(r);
    }
    if (rings.length && Math.abs(ringArea(rings[0])) > 1e-5) result.push(rings);
  }
  return result;
}

function boxPart(cx, cz, halfW, halfD) {
  return [[[[cx - halfW, cz - halfD], [cx + halfW, cz - halfD],
    [cx + halfW, cz + halfD], [cx - halfW, cz + halfD]]]];
}

function orientedRectPart(x, z, halfW, halfD, rotY = 0, offsetZ = 0) {
  const c = Math.cos(rotY), s = Math.sin(rotY);
  const ring = [[-halfW, -halfD], [halfW, -halfD], [halfW, halfD], [-halfW, halfD]]
    .map(([px, pz]) => {
      const zz = pz + offsetZ;
      return [x + px * c + zz * s, z - px * s + zz * c];
    });
  return [[ring]];
}

function localToWorld(x, z, rotY, localX, localZ) {
  const c = Math.cos(rotY), s = Math.sin(rotY);
  return [x + localX * c + localZ * s, z - localX * s + localZ * c];
}

function worldToLocal(x, z, rotY, wx, wz) {
  const c = Math.cos(rotY), s = Math.sin(rotY);
  const dx = wx - x, dz = wz - z;
  return [dx * c - dz * s, dx * s + dz * c];
}

function capsule(a, b, r) {
  const sides = 16;
  const points = [];
  for (let i = 0; i < sides; i++) {
    const angle = i * Math.PI * 2 / sides;
    const dx = Math.cos(angle) * r, dz = Math.sin(angle) * r;
    for (const [x, z] of [a, b]) points.push([round(x + dx), round(z + dz)]);
  }
  points.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const half = (list) => {
    const hull = [];
    for (const p of list) {
      while (hull.length >= 2) {
        const q = hull.at(-2), t = hull.at(-1);
        if ((t[0] - q[0]) * (p[1] - q[1]) > (t[1] - q[1]) * (p[0] - q[0])) break;
        hull.pop();
      }
      hull.push(p);
    }
    return hull.slice(0, -1);
  };
  return half(points).concat(half(points.reverse()));
}

function roadRibbon(samples, radius) {
  if (!samples?.length) return null;
  let pts = [];
  for (const p of samples) {
    const last = pts.at(-1);
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.2) pts.push([p[0], p[1]]);
  }
  if (pts.length < 2) return null;
  // Sampling every 4.2 m is already dense; thinning long curved roads keeps
  // polygon booleans fast while the 0.25 m curb margin covers chord error.
  const maxPts = 48;
  if (pts.length > maxPts) {
    const stride = Math.ceil((pts.length - 1) / (maxPts - 1));
    const thinned = [];
    for (let i = 0; i < pts.length; i += stride) thinned.push(pts[i]);
    if (thinned.at(-1) !== pts.at(-1)) thinned.push(pts.at(-1));
    pts = thinned;
  }
  const left = [], right = [], tangents = [];
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
    let tx = next[0] - prev[0], tz = next[1] - prev[1];
    const len = Math.hypot(tx, tz);
    if (len < 1e-6) { tx = 1; tz = 0; } else { tx /= len; tz /= len; }
    tangents.push([tx, tz]);
    const nx = -tz, nz = tx;
    left.push([round(pts[i][0] + nx * radius), round(pts[i][1] + nz * radius)]);
    right.push([round(pts[i][0] - nx * radius), round(pts[i][1] - nz * radius)]);
  }
  const ring = [...left];
  const endP = pts.at(-1), [etx, etz] = tangents.at(-1), enx = -etz, enz = etx;
  for (let k = 1; k < 5; k++) {
    const th = (k / 5) * Math.PI;
    ring.push([
      round(endP[0] + enx * Math.cos(th) * radius + etx * Math.sin(th) * radius),
      round(endP[1] + enz * Math.cos(th) * radius + etz * Math.sin(th) * radius),
    ]);
  }
  for (let i = right.length - 1; i >= 0; i--) ring.push(right[i]);
  const startP = pts[0], [stx, stz] = tangents[0], snx = -stz, snz = stx;
  for (let k = 1; k < 5; k++) {
    const th = Math.PI + (k / 5) * Math.PI;
    ring.push([
      round(startP[0] + snx * Math.cos(th) * radius + stx * Math.sin(th) * radius),
      round(startP[1] + snz * Math.cos(th) * radius + stz * Math.sin(th) * radius),
    ]);
  }
  return ring;
}

function legacyLand(map) {
  const half = getIslandHalfLen(map);
  const north = [], south = [];
  for (let i = 0; i <= 72; i++) {
    const x = -half + 2 * half * (i / 72);
    const b = getIslandBoundsZ(x, map);
    if (!b) continue;
    north.push([x, b.northZ]);
    south.push([x, b.southZ]);
  }
  return north.length >= 3 ? [[[...north, ...south.reverse()]]] : [];
}

function recipeFootprint(assetType, seed, scale, shopMassing) {
  if (typeof assetType !== "string" || !assetType.startsWith("house:")) return null;
  const key = assetType.slice(6).replace(/^detailed_/, "");
  const randomType = {
    random: "bungalow", randomShop: "roadsideStand", randomCommercial: "commercialHall",
    randomStilt: "stiltHouse", randomTrailer: "mobileHome",
  }[key];
  const recipe = withShopMassing(PRESETS[key] || generateRecipeFromSeed(seed || 1, randomType), assetType, shopMassing);
  if (!recipe) return null;
  const arch = recipe.archetype || "bungalow";
  const cfgKey = {
    bungalow: "mainWing", porchCottage: "cottage", mobileHome: "mobile",
    stiltHouse: "stilt", roadsideStand: "stand", miamiHotel: "hotel",
    commercialHall: "commercial", civicStation: "civic",
  }[arch];
  const cfg = recipe[cfgKey];
  const factor = scale * (recipe.modelScale ?? 1);
  let w = cfg?.width, d = cfg?.depth, offsetZ = 0;
  if (recipe.beachKiosk) {
    const { width, depth, bodyWidth, bodyDepth, bodyOffsetZ } = recipe.beachKiosk;
    return { w: width * factor, d: depth * factor, halfW: width * factor / 2,
      halfD: depth * factor / 2, offsetZ: 0, arch, recipe, flat: false,
      parts: [{ x: 0, z: bodyOffsetZ * factor, halfW: bodyWidth * factor / 2, halfD: bodyDepth * factor / 2 }] };
  }
  if (arch === "landmark" && recipe.landmark?.variant === "oceanView") [w, d] = [8.6, 4.8];
  const estate = luxuryEstateSpec(recipe);
  if (estate) {
    const footprint = luxuryEstateFootprint(estate, factor);
    return { ...footprint, w: footprint.halfW * 2, d: footprint.halfD * 2, arch, recipe, flat: false };
  }
  if (arch === "mansion") {
    const depth = { colonial: 28, spanish: 29, modern: 30, mega: 33 }[recipe.mansion?.variant] ?? 27;
    [w, d, offsetZ] = [12, 8, 6.2 - depth / 2];
  }
  if (arch === "trailerHome") {
    [w, d] = ({
      singleWide: [9.6, 3], doubleWide: [10, 4.8], gulfstream: [8.3, 2.8],
      airstream: [8, 2.9], classC: [9, 3.3], container: [8.5, 3.9], teardrop: [5, 2.7],
    })[recipe.trailer?.variant] ?? [9.6, 3];
  }
  if (arch === "parkingLot") {
    const ww = ((recipe.parking?.width || 8.6) + 0.5) * factor;
    const dd = ((recipe.parking?.depth || 6.8) + 0.5) * factor;
    return { w: ww, d: dd, halfW: ww / 2, halfD: dd / 2, offsetZ: 0, arch, recipe, flat: true };
  }
  if (arch === "floridaSuburban") {
    const layout = suburbanLayout(recipe);
    const { minX, maxX, minZ, maxZ } = suburbanBodyBounds(layout);
    const d = (maxZ-minZ) * factor;
    const w = Math.max(-minX, maxX) * 2 * factor;
    const drive = suburbanDrive(layout);
    return { w, d, halfW: w/2, halfD: d/2, offsetZ: (minZ+maxZ)*factor/2, arch, recipe, flat: false,
      parts: suburbanPartBoxes(layout, factor),
      garageDrive: { x: drive.x*factor, z: drive.z*factor, halfW: drive.halfW*factor,
        halfD: drive.halfD*factor, heading: drive.heading },
    };
  }
  if (arch === "collectionMuseum") {
    const w=COLLECTION_MUSEUM.lotW*factor,d=COLLECTION_MUSEUM.lotD*factor;
    return {w,d,halfW:w/2,halfD:d/2,offsetZ:0,arch,recipe,flat:false,parts:[collectionMuseumBody(factor)]};
  }
  if (arch === "viceLandmark") {
    const {w,d,parts}=viceLandmarkFootprint(recipe.viceLandmark,factor);
    return {w,d,halfW:w/2,halfD:d/2,offsetZ:0,arch,recipe,flat:false,parts};
  }
  if (arch === "luckyTideCasino") {
    const w=recipe.casino.lotWidth*factor,d=recipe.casino.lotDepth*factor;
    return {w,d,halfW:w/2,halfD:d/2,offsetZ:0,arch,recipe,flat:false,
      parts:luckyTideCasinoBodyParts(factor,recipe.casino)};
  }
  if (arch === "pelicanBank") {
    const w=PELICAN_BANK.lotW*factor,d=PELICAN_BANK.lotD*factor;
    return {w,d,halfW:w/2,halfD:d/2,offsetZ:0,arch,recipe,flat:false,parts:[pelicanBankBody(factor)]};
  }
  if (arch === "gatorGals") {
    const layout=gatorGalsLayout(recipe), w=layout.lotW*factor, d=layout.lotD*factor;
    return { w,d,halfW:w/2,halfD:d/2,offsetZ:0,arch,recipe,flat:false,parts:gatorGalsBodyParts(factor,layout) };
  }
  if (arch === "melons") {
    const w=MELONS.lotW*factor, d=MELONS.lotD*factor;
    return {w,d,halfW:w/2,halfD:d/2,offsetZ:0,arch,recipe,flat:false,parts:melonsBodyParts(factor)};
  }
  if (arch === "tacoTantrum") {
    const w=TACO_TANTRUM.lotW*factor, d=TACO_TANTRUM.lotD*factor;
    return {w,d,halfW:w/2,halfD:d/2,offsetZ:0,arch,recipe,flat:false,parts:tacoTantrumBodyParts(factor)};
  }
  if (arch === "palmPending") {
    const w = PALM_PENDING.lotW * factor, d = PALM_PENDING.lotD * factor;
    return { w, d, halfW:w/2, halfD:d/2, offsetZ:0, arch, recipe, flat:false, parts:palmPendingBodyParts(factor) };
  }
  if (arch === "whisperQuietAirboats") {
    const w = WHISPER_QUIET_AIRBOATS.lotW * factor, d = WHISPER_QUIET_AIRBOATS.lotD * factor;
    return { w, d, halfW:w/2, halfD:d/2, offsetZ:0, arch, recipe, flat:false, parts:whisperQuietAirboatsBodyParts(factor) };
  }
  if (arch === "knotYourYacht") {
    const w = KNOT_YOUR_YACHT.lotW * factor, d = KNOT_YOUR_YACHT.lotD * factor;
    return { w, d, halfW:w/2, halfD:d/2, offsetZ:0, arch, recipe, flat:false, parts:knotYourYachtBodyParts(factor) };
  }
  if (arch === "vacancyIssues") {
    const w = VACANCY_ISSUES.lotW * factor, d = VACANCY_ISSUES.lotD * factor;
    return { w, d, halfW:w/2, halfD:d/2, offsetZ:0, arch, recipe, flat:false, parts:vacancyIssuesBodyParts(factor) };
  }
  if (arch === "partialOceanView") {
    const w = PARTIAL_OCEAN_VIEW.lotW * factor, d = PARTIAL_OCEAN_VIEW.lotD * factor;
    return { w, d, halfW:w/2, halfD:d/2, offsetZ:0, arch, recipe, flat:false, parts:partialOceanViewBodyParts(factor) };
  }
  if (arch === "badDecisionsDeli") {
    const w = BAD_DECISIONS_DELI.lotW * factor, d = BAD_DECISIONS_DELI.lotD * factor;
    return { w, d, halfW:w/2, halfD:d/2, offsetZ:0, arch, recipe, flat:false, parts:badDecisionsDeliBodyParts(factor) };
  }
  if (arch === "legalCatch") {
    const w = LEGAL_CATCH.lotW * factor, d = LEGAL_CATCH.lotD * factor;
    return { w, d, halfW:w/2, halfD:d/2, offsetZ:0, arch, recipe, flat:false, parts:legalCatchBodyParts(factor) };
  }
  if (arch === "sunburnDepot") {
    const w = SUNBURN_DEPOT.lotW * factor, d = SUNBURN_DEPOT.lotD * factor;
    return { w, d, halfW:w/2, halfD:d/2, offsetZ:0, arch, recipe, flat:false, parts:sunburnDepotBodyParts(factor) };
  }
  if (arch === "lastStop") {
    const w = LAST_STOP.lotW * factor, d = LAST_STOP.lotD * factor;
    return { w, d, halfW:w/2, halfD:d/2, offsetZ:0, arch, recipe, flat:false, parts:lastStopBodyParts(factor) };
  }
  if (arch === "brainFreezeBureau") {
    w = recipe.sherbetKiosk.lotWidth; d = recipe.sherbetKiosk.lotDepth;
  } else if (arch === "threeSips") {
    w = recipe.coffeeWindow.lotWidth; d = recipe.coffeeWindow.lotDepth;
  } else if (arch === "crustIssues") {
    w = recipe.commercial.parking.lotWidth; d = recipe.commercial.parking.depth;
  } else if (arch === "noQuestionsStorage") {
    w = NO_QUESTIONS_STORAGE.lotW; d = NO_QUESTIONS_STORAGE.lotD;
  } else if (arch === "humanToast") {
    w = HUMAN_TOAST.lotW; d = HUMAN_TOAST.lotD;
  } else if (arch === "refundPelican") {
    w = REFUND_PELICAN.lotW; d = REFUND_PELICAN.lotD;
  } else if (arch === "almostNewAuto") {
    w = ALMOST_NEW_AUTO.lotW; d = ALMOST_NEW_AUTO.lotD;
  } else if (arch === "sofaKingTired") {
    w = SOFA_KING_TIRED.lotW; d = SOFA_KING_TIRED.lotD;
  } else if (arch === "beigeCompliance") {
    w = BEIGE_COMPLIANCE.lotW; d = BEIGE_COMPLIANCE.lotD;
  } else if (arch === "suddenFoam") {
    w = SUDDEN_FOAM.lotW; d = SUDDEN_FOAM.lotD;
  } else if (arch === "midnightBar") {
    w = recipe.bar.lotWidth; d = recipe.bar.lotDepth;
  } else if (arch === "cluckTilDawn") {
    w = recipe.cluck.lotWidth; d = recipe.cluck.lotDepth;
  } else if (arch === "wrongTrailerRamp") {
    w = WRONG_TRAILER_RAMP.lotW; d = WRONG_TRAILER_RAMP.lotD;
  } else if (arch === "futureLuxuryCondos") {
    w = FUTURE_LUXURY_CONDOS.lotW; d = FUTURE_LUXURY_CONDOS.lotD;
  } else if (arch === "walkItOff") {
    w = WALK_IT_OFF.lotW; d = WALK_IT_OFF.lotD;
  } else if (arch === "definitelyYours") {
    w = DEFINITELY_YOURS.lotW; d = DEFINITELY_YOURS.lotD;
  } else if (arch === "cherryPoppers") {
    w = CHERRY_POPPERS.lotW; d = CHERRY_POPPERS.lotD;
  } else if (arch === "fishermansTrophyWall") {
    w = FISHERMANS_TROPHY_WALL.lotW; d = FISHERMANS_TROPHY_WALL.lotD;
  } else if (arch === "waveMall") {
    w = WAVE_MALL.width; d = WAVE_MALL.depth;
  } else if (arch === "commercialHall") {
    w = (cfg?.width || 8.4) + 1.8; d = (cfg?.depth || 6.0) + 1.2;
  } else if (arch === "mobileHome") {
    w = cfg?.width || 6.6; d = (cfg?.depth || 2.85) + 1.1;
  } else if (arch === "civicStation") {
    w = (cfg?.width || 9.0) + 1.2; d = (cfg?.depth || 6.0) + 1.2;
  } else if (arch === "miamiHotel") {
    w = (cfg?.width || 7) + 5.5; d = (cfg?.depth || 4.6) + 7.7;
  } else if (arch === "landmark" && recipe.landmark?.variant === "oceanView") {
    w = 14.6; d = 13.4;
  } else if (arch === "bungalow") {
    w = 9.2; d = 6.2;
  } else if (arch === "stiltHouse") {
    w = 6.8; d = 5.6;
  } else if (arch === "roadsideStand") {
    w = 4.6 + (recipe.shopMassing ? cfg.width - recipe.shopMassing.originalWidth : 0); d = 3.6;
  } else if (!w || !d) {
    w = 5.8; d = 5.4;
  }
  const ww = w * factor, dd = d * factor;
  return {
    w: ww, d: dd, halfW: ww / 2, halfD: dd / 2, offsetZ: offsetZ * factor,
    arch, recipe, flat: false,
  };
}

function footprintOfEntry(entry, extra) {
  const assetType = entry.assetType;
  const scale = Number(entry.scale) || 1;
  const harbor = getHarborAsset(assetType) ?? getMangroveAsset(assetType);
  if (harbor) {
    const w = harbor.w * scale, d = harbor.d * scale;
    return {
      w, d, halfW: w / 2, halfD: d / 2, offsetZ: 0,
      kind: harbor.kind, flat: Boolean(harbor.flat), color: harbor.color,
      harbor: true, spec: harbor,
    };
  }
  if (typeof assetType === "string" && assetType.startsWith("house:")) {
    const fp = recipeFootprint(assetType, entry.seed, scale, entry.shopMassing);
    if (fp) {
      const harborLike = false;
      return { ...fp, kind: fp.flat ? "parking" : "building", color: null, harbor: harborLike, spec: null };
    }
  }
  if (assetType === "fence" || assetType === "hedge") {
    const w = (assetType === "hedge" ? 3.0 : 3.2) * scale;
    const d = (assetType === "hedge" ? 0.7 : 0.28) * scale;
    return {
      w, d, halfW: w / 2, halfD: d / 2, offsetZ: 0,
      kind: assetType, flat: false, color: null, harbor: false, spec: null,
    };
  }
  if (extra && Number.isFinite(extra.halfW) && Number.isFinite(extra.halfD)) {
    return {
      w: extra.halfW * 2, d: extra.halfD * 2,
      halfW: extra.halfW, halfD: extra.halfD, offsetZ: extra.offsetZ || 0,
      kind: extra.kind || "building", flat: false, color: extra.color || null,
      harbor: false, spec: null,
    };
  }
  return null;
}

function classifyEntry(entry, fp, options) {
  if (!fp) return "ignore";
  const assetType = entry.assetType || "";
  const harbor = getHarborAsset(assetType) ?? getMangroveAsset(assetType);
  if (entry.category === "car" || assetType.startsWith("car:")) return "car";
  if (harbor && FENCE_KINDS.has(fp.kind)) return "fence";
  if (!harbor && entry.category === "fence") return "fence";
  if (assetType === "fence" || assetType === "hedge") return "fence";
  if (harbor) {
    if (DECORATIVE_FLAT_KINDS.has(fp.kind)) return fp.kind === "splitrail" ? "fence" : "ignore";
    if (PROP_KINDS.has(fp.kind)) return "prop";
    if (GROUND_SURFACE_KINDS.has(fp.kind)) return "surface";
    if (fp.kind === "paving") return "surface";
    return fp.flat ? "ignore" : "building";
  }
  if (fp.flat) {
    if (typeof assetType === "string" && assetType.startsWith("house:parking")) return "surface";
    return "ignore";
  }
  if (entry.category === "building" || typeof assetType === "string" && assetType.startsWith("house:")) {
    if (options?.ignoreBuildings?.has(entry.id)) return "ignore";
    return "building";
  }
  return "ignore";
}

function surfaceMeta(entry, fp) {
  const assetType = entry.assetType || "";
  const id = String(entry.id || "");
  const kind = fp.kind || "paving";
  const short = assetType.startsWith("house:rh-") ? assetType.slice(9)
    : assetType.startsWith("house:mb-") ? assetType.slice(9) : assetType;
  let role = "yardBase";
  let priority = 30;
  let parkable = false;
  let material = SURFACE_MATERIALS[kind] || "concrete";
  if (!fp.harbor) {
    role = "parking";
    priority = 75;
    parkable = true;
    material = "asphalt";
  } else if (kind === "hardstand") {
    role = "parking"; priority = 70; parkable = true; material = "asphalt";
  } else if (kind === "yard") {
    role = "parking"; priority = 66; parkable = true; material = "asphalt";
  } else if (kind === "gravel") {
    role = "parking"; priority = 62; parkable = true; material = "gravel";
  } else if (kind === "paving") {
    if (/porch-walk|guest|lotstripe|lotwork|parking|drive|park/i.test(short) ||
        /parking|drive|guest|park|lane/i.test(id)) {
      role = "parking"; priority = 64; parkable = true;
      material = /lotstripe|guest|parking/i.test(short) ? "asphalt" : "concrete";
    } else if (/lotwalk|walk/i.test(short) || /walk/i.test(id)) {
      role = "walkway"; priority = 48; parkable = false; material = "concrete";
    } else if (/homepad|apron|foundation/i.test(short) || /home-pad|yard/i.test(id)) {
      role = "yardBase"; priority = 58; parkable = false; material = "concrete";
    } else {
      role = "yardBase"; priority = 52; parkable = false; material = "concrete";
    }
  } else if (kind === "playcourt") {
    role = "playcourt"; priority = 24; parkable = false; material = "asphalt";
  } else if (kind === "rail") {
    role = "marking"; priority = 16; parkable = false; material = "asphalt";
  } else if (kind === "boardwalk") {
    role = "walkway"; priority = 32; parkable = false; material = "concrete";
  } else if (kind === "quay") {
    role = "yardBase"; priority = 34; parkable = false; material = "concrete";
  }
  return { role, priority, parkable, material, kind, color: fp.color };
}

function ringEdges(ring) {
  const edges = [];
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.05) edges.push([a, b]);
  }
  return edges;
}

function segmentIntersectionParams(a, b, c, d) {
  const rx = b[0] - a[0], rz = b[1] - a[1];
  const sx = d[0] - c[0], sz = d[1] - c[1];
  const denom = rx * sz - rz * sx;
  if (Math.abs(denom) < 1e-10) return [];
  const qx = c[0] - a[0], qz = c[1] - a[1];
  const t = (qx * sz - qz * sx) / denom;
  const u = (qx * rz - qz * rx) / denom;
  if (t >= -1e-7 && t <= 1 + 1e-7 && u >= -1e-7 && u <= 1 + 1e-7) {
    return [Math.max(0, Math.min(1, t))];
  }
  return [];
}

function buildEdgeGrid(mask, cellSize = 16) {
  const grid = new Map();
  // Index every cell an edge touches, not just its endpoints and midpoint:
  // long shoreline/road/opening edges otherwise vanish from cells crossed by
  // a fence line, leaving intersections undetected and the fence cut short.
  const insert = (edge) => {
    const [a, b] = edge;
    const minX = Math.floor(Math.min(a[0], b[0]) / cellSize);
    const maxX = Math.floor(Math.max(a[0], b[0]) / cellSize);
    const minZ = Math.floor(Math.min(a[1], b[1]) / cellSize);
    const maxZ = Math.floor(Math.max(a[1], b[1]) / cellSize);
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const key = cx + "," + cz;
        let bucket = grid.get(key);
        if (!bucket) { bucket = []; grid.set(key, bucket); }
        bucket.push(edge);
      }
    }
  };
  for (const part of mask || []) {
    for (const ring of part) {
      for (const edge of ringEdges(ring)) insert(edge);
    }
  }
  return { grid, cellSize };
}

function clipSegmentToMask(a, b, mask, edgeGrid) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const len = Math.hypot(dx, dz);
  if (len < 1e-5) return [];
  const ts = new Set([0, 1]);
  const collect = (edges) => {
    for (const [c, d] of edges) for (const t of segmentIntersectionParams(a, b, c, d)) ts.add(t);
  };
  if (edgeGrid) {
    const minX = Math.min(a[0], b[0]), maxX = Math.max(a[0], b[0]);
    const minZ = Math.min(a[1], b[1]), maxZ = Math.max(a[1], b[1]);
    const seen = new Set();
    for (let cx = Math.floor((minX - edgeGrid.cellSize) / edgeGrid.cellSize); cx <= Math.floor((maxX + edgeGrid.cellSize) / edgeGrid.cellSize); cx++) {
      for (let cz = Math.floor((minZ - edgeGrid.cellSize) / edgeGrid.cellSize); cz <= Math.floor((maxZ + edgeGrid.cellSize) / edgeGrid.cellSize); cz++) {
        for (const edge of edgeGrid.grid.get(cx + "," + cz) || []) {
          if (seen.has(edge)) continue;
          seen.add(edge);
          collect([edge]);
        }
      }
    }
  } else {
    for (const part of mask || []) for (const ring of part) collect(ringEdges(ring));
  }
  const sorted = [...ts].filter((t) => Number.isFinite(t)).sort((p, q) => p - q);
  const intervals = [];
  for (let i = 0; i + 1 < sorted.length; i++) {
    const t0 = sorted[i], t1 = sorted[i + 1];
    if (t1 - t0 < 1e-5) continue;
    const tm = (t0 + t1) * 0.5;
    if (!pointInParts(a[0] + dx * tm, a[1] + dz * tm, mask)) continue;
    const p0 = [a[0] + dx * t0, a[1] + dz * t0];
    const p1 = [a[0] + dx * t1, a[1] + dz * t1];
    const prev = intervals.at(-1);
    if (prev && Math.hypot(prev[1][0] - p0[0], prev[1][1] - p0[1]) < 0.08) prev[1] = p1;
    else intervals.push([p0, p1]);
  }
  return intervals.filter(([p, q]) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.35);
}

function pointSegDist(px, pz, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const len2 = dx * dx + dz * dz;
  const t = len2 > 1e-12 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / len2)) : 0;
  return { dist: Math.hypot(px - (a[0] + dx * t), pz - (a[1] + dz * t)), t, x: a[0] + dx * t, z: a[1] + dz * t };
}

function polygonPointsInside(parts, points, margin = 0) {
  return points.every(([x, z]) => pointInParts(x, z, parts, margin));
}

function orientedRectRing(x, z, halfW, halfD, rotY = 0) {
  const c = Math.cos(rotY), s = Math.sin(rotY);
  return [[-halfW, -halfD], [halfW, -halfD], [halfW, halfD], [-halfW, halfD]]
    .map(([lx, lz]) => [x + lx * c + lz * s, z - lx * s + lz * c]);
}

function carFootprintPoints(entry, radius) {
  const x = Number(entry.pos?.[0]) || 0;
  const z = Number(entry.pos?.[2]) || 0;
  const heading = Number(entry.rotY) || 0;
  const halfLen = radius * 1.5;
  const halfWid = radius * 0.7;
  const fx = Math.sin(heading), fz = Math.cos(heading);
  const rx = Math.cos(heading), rz = -Math.sin(heading);
  const pts = [[x, z]];
  for (const [fl, fw] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    pts.push([x + fx * halfLen * fl + rx * halfWid * fw, z + fz * halfLen * fl + rz * halfWid * fw]);
  }
  return { center: [x, z], heading, halfLen, halfWid, points: pts };
}

function overridesFor(map, options) {
  const list = [];
  const add = (arr) => { if (Array.isArray(arr)) for (const o of arr) if (o && typeof o === "object") list.push(o); };
  add(map?.ground?.overrides);
  add(map?.groundOverrides);
  add(options?.overrides);
  return list;
}

const cache = new Map();
const CACHE_LIMIT = 6;

export function clearGroundCache() {
  cache.clear();
  clearGroundClipCache();
  clearFoliageOverlays();
}

// Existing regions retain their authored parking and landscaping until opted in.
function usesMapGround(map) {
  return map?.regionId === "vice-key-1" || map?.ground?.overrides?.length;
}

export function resolveMapGround(map) {
  return usesMapGround(map) ? resolveGround(map) : null;
}

export function* resolveMapGroundSteps(map) {
  if (!usesMapGround(map)) return null;
  return yield* resolveGroundSteps(map);
}

// Use only the coastline and road reserve on islands without automatic lots.
export function resolveStandaloneFences(map) {
  return resolveGround({ ...map, objects: [] }, { autoFence: false });
}

export function resolveGround(map, options = {}) {
  const steps = resolveGroundSteps(map, options);
  let step;
  do { step = steps.next(); } while (!step.done);
  return step.value;
}

// The editor can pause between polygon operations on an immutable revision.
// Only completed solutions enter the shared cache. All other callers drain
// the identical computation synchronously via resolveGround.
export function* resolveGroundSteps(map, options = {}) {
  if (!map) return emptyResolver();
  const extraSites = options.extraSites || [];
  const overrides = overridesFor(map, options);
  const { geometry, passive, passiveIds } = separatePassiveFoliage(map, extraSites, overrides);
  const baseKey = computeSignature(map, extraSites, overrides, options, geometry);
  // Line edits reuse the lot solution and opening mask, including during undo.
  const computed = cache.has(baseKey) ? null :
    yield* computeGround(map, options, extraSites, overrides, baseKey, passiveIds);
  const base = cachedGround(baseKey, () => computed);
  const { fenceLines = [], hiddenFences = [] } = map.ground || {};
  let ground = base;
  if (fenceLines.length || hiddenFences.length) {
    const signature = hashString(JSON.stringify([baseKey, fenceLines, hiddenFences]));
    ground = cachedGround(signature, () => {
      const hidden = new Set(hiddenFences);
      const fenceRuns = base.fenceRuns.filter(run => !hidden.has(run.key));
      for (const [index, line] of fenceLines.entries()) {
        fenceRuns.push({ ...line, index, owners: [], segments: base.clipFenceLine(line.a, line.b) });
      }
      return { ...base, signature, fenceRuns, fences: splitFenceRuns(fenceRuns) };
    });
  }
  return applyFoliageOverlay(ground, passive, pointInParts, hashString);
}

function cachedGround(signature, build) {
  const result = cache.get(signature) || build();
  cache.delete(signature);
  cache.set(signature, result);
  while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
  return result;
}

function computeSignature(map, extraSites, overrides, options, geometryObjects) {
  const terrain = map?.terrain || null;
  const roads = map?.roads || null;
  const objectGeometryKey = (o) => [
    o.id, o.source, o.deleted, o.category, o.assetType, o.seed,
    o.pos?.[0], o.pos?.[1], o.pos?.[2], o.rotY, o.scale, o.parentId, o.foundation,
    o.pad?.mode, o.pad?.restoreMode, o.pad?.setback, o.pad?.width, o.pad?.depth, o.pad?.x, o.pad?.z,
    // Shop proportion mutations alter actual lot/blocker dimensions, and
    // generated cars must not reuse the authored bridge exception.
    o.shopMassing?.width, o.shopMassing?.roof, o.roadGen,o.trailerParking,
    o.halfW, o.halfD, o.offsetZ, o.kind,
    Number.isFinite(o.halfW) && Number.isFinite(o.halfD) ? o.color : null,
  ];
  const objects = geometryObjects.filter((o) => o && typeof o === "object").map(objectGeometryKey);
  const extras = extraSites.filter(s => s && typeof s === "object").map(s => [
    ...objectGeometryKey(s), s.x, s.z,
  ]);
  return hashString(JSON.stringify([
    GROUND_RESOLVER_VERSION, terrain, roads, objects, extras, overrides,
    map.ground?.hiddenPads, map.regionId, map.mapScale, [...(options.ignoreBuildings || [])], options.roadLayout, options.lotPadding, options.maxLotRadius,
    options.roadMargin, options.maxDrivewayDistance, options.autoFence, options.driveways, options.drivewayWidth,
  ]));
}

export function visibleGroundPatches(patches, hiddenPads) {
  if (!hiddenPads?.length) return patches;
  const hidden = new Set(hiddenPads.map(([id, part]) => JSON.stringify([id, part])));
  return patches.filter(p => (p.source !== "driveway" && p.source !== "carPad") ||
    !hidden.has(JSON.stringify([p.objectId, p.source])));
}

function emptyResolver() {
  const empty = [];
  return {
    version: GROUND_RESOLVER_VERSION, signature: "empty",
    land: empty, roadReserve: empty, buildable: empty,
    owners: [], lots: [], surfaces: [], surfaceById: new Map(), patches: [],
    driveways: [], carPads: [], fences: [], fenceRuns: [], clipFenceLine: () => [],
    authoredFences: [], authoredFenceIds: new Set(),
    diagnostics: [], fenceMask: empty, parkingPolygons: [],
    carResults: new Map(), validCarEntries: [],
    getObjectMask: () => empty,
    getPadMask: () => empty,
    getSurface: () => null,
    isCarAllowed: () => false,
    validateCarAt: () => false,
    getOwner: () => null,
  };
}

// Keep one editable run even when rendering several short pieces on a slope.
function splitFenceRuns(runs) {
  const pieces = [];
  for (const run of runs) {
    for (const { a, b } of run.segments) {
      const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const security = run.kind === SECURITY_FENCE_KIND;
      const count = Math.ceil(span / (security ? INDUSTRIAL_FENCE.bay : 7.5));
      const at = t => [round(a[0] + (b[0] - a[0]) * t), round(a[1] + (b[1] - a[1]) * t)];
      const fraction = i => security ? Math.min(1, i * INDUSTRIAL_FENCE.bay / span) : i / count;
      for (let i = 0; i < count; i++) {
        pieces.push({
          id: `fence:${pieces.length + 1}`, a: at(fraction(i)), b: at(fraction(i + 1)),
          kind: run.kind, height: security ? INDUSTRIAL_FENCE.height : run.kind === "wall" ? .9 : 1.05,
          ...(run.color ? { color: run.color } : {}),
          owners: run.owners, shared: !!run.key, seed: hashString(run.owners.join("|") + ":" + i),
        });
      }
    }
  }
  return pieces;
}

function* computeGround(map, options, extraSites, overrides, signature, passiveIds) {
  const diagnostics = [];
  const addDiagnostic = (d) => diagnostics.push({ severity: "warning", ...d });
  const overrideById = new Map();
  for (const o of overrides) {
    const id = o.objectId ?? o.id;
    if (!id) continue;
    overrideById.set(id, { ...(overrideById.get(id) || {}), ...o });
  }
  const usedOverrides = new Set();

  const land = getCustomIslandPolygon(map) ? cleanParts(landParts(map.terrain)) : legacyLand(map);
  const roadLayout = options.roadLayout || getRoadLayout(map);
  yield;
  const sampledRoads = roadLayout.sampledRoads || [];
  const explicitMargin = Number.isFinite(options.roadMargin);
  const roadMargin = explicitMargin ? options.roadMargin : 0.25;
  const ribbons = [];
  const roadInfo = [];
  for (const road of sampledRoads) {
    yield;
    const spec = road.spec || {};
    const sidewalk = getSidewalkSpec(road.road?.sidewalk ?? spec.defaultSidewalk);
    const width = Number(road.width ?? spec.width) || 5;
    // On sidewalked roads, tuck ground pads slightly under the raised outer
    // sidewalk lip so curve chords never leave an empty gap beside buildings.
    const extra = sidewalk?.extraWidth || 0;
    const margin = !explicitMargin && extra > 0 ? -0.14 : roadMargin;
    const half = (width + extra) / 2 + margin;
    const ring = roadRibbon(road.samples, half);
    if (ring) { ribbons.push([[ring]]); roadInfo.push({ road, half, ribbon: [[ring]] }); }
  }
  let roadReserve = [];
  if (ribbons.length) {
    try { roadReserve = cleanParts(clip.union(...ribbons)); } catch {
      try { roadReserve = unionParts(ribbons); } catch { roadReserve = []; }
    }
  }
  yield;
  let buildable = [];
  if (land.length) {
    buildable = roadReserve.length ? cleanParts(clip.difference(land, roadReserve)) : land;
  } else if (map?.terrain?.polygon?.length >= 3) {
    buildable = [];
  }

  yield;
  const clipSiteToBuildable = createGroundSiteClipper(buildable, intersectParts);

  // ---- owners and ground requests ----------------------------------------
  const mapEntries = new Map();
  for (const raw of map?.objects || []) {
    if (!raw || typeof raw !== "object" || typeof raw.id !== "string" || raw.deleted || passiveIds.has(raw.id)) continue;
    mapEntries.set(raw.id, raw);
  }
  const extraById = new Map();
  for (const s of extraSites) if (s?.id) extraById.set(s.id, s);
  const entries = [];
  const seenIds = new Set();
  for (const raw of mapEntries.values()) {
    const entry = { ...raw };
    const extra = extraById.get(entry.id);
    if (extra) {
      entry.halfW = extra.halfW;
      entry.halfD = extra.halfD;
      entry.offsetZ = extra.offsetZ || 0;
    }
    entries.push(entry); seenIds.add(entry.id);
  }
  for (const s of extraSites) {
    if (!s?.id || seenIds.has(s.id)) continue;
    entries.push({ ...s, source: s.source || "default", category: s.category || "building" });
    seenIds.add(s.id);
  }
  // deterministic order by id
  entries.sort((a, b) => String(a.id).localeCompare(String(b.id)));

  const owners = [];
  const surfaces = [];
  const cars = [];
  const fences = [];
  const props = [];
  let syntheticExtra = null;
  for (const entry of entries) {
    yield;
    const override = overrideById.get(entry.id);
    if (override) usedOverrides.add(entry.id);
    const action = override?.action;
    if (override?.suppress || action === "suppress" || action === "remove" || override?.hide) {
      if (entry.category === "car" || entry.assetType?.startsWith("car:")) {
        cars.push({ entry, suppressed: true, override });
        continue;
      }
      addDiagnostic({ type: "override-suppress", objectId: entry.id, message: "Object ground suppressed by override." });
      continue;
    }
    const isCarEntry = entry.assetType?.startsWith("car:") || entry.category === "car";
    if (isCarEntry) {
      cars.push({ entry, override });
      continue;
    }
    const extra = extraById.get(entry.id);
    let fp = footprintOfEntry(entry, extra);
    if (!fp) {
      if (Number.isFinite(entry.halfW) && Number.isFinite(entry.halfD)) {
        fp = {
          w: entry.halfW * 2, d: entry.halfD * 2, halfW: entry.halfW, halfD: entry.halfD,
          offsetZ: entry.offsetZ || 0, kind: entry.kind || "building", flat: false,
          color: entry.color || null, harbor: false, spec: null,
        };
      } else continue;
    }
    const cls = classifyEntry(entry, fp, options);
    if (cls === "ignore") continue;
    const x = Number(entry.pos?.[0]) || 0;
    const z = Number(entry.pos?.[2]) || 0;
    const rotY = Number(entry.rotY) || 0;
    const scale = Number(entry.scale) || 1;
    if (cls === "fence") {
      fences.push({ entry, fp, x, z, rotY, scale, override });
      continue;
    }
    if (cls === "prop") {
      props.push({ entry, fp, x, z, rotY, scale,
        halfW: fp.halfW, halfD: fp.halfD, offsetZ: fp.offsetZ || 0 });
      continue;
    }
    if (cls === "surface") {
      const meta = surfaceMeta(entry, fp);
      const ov = overrideById.get(entry.id);
      if (ov) {
        if (ov.material) meta.material = ov.material;
        if (ov.color) meta.color = ov.color;
        if (ov.role) meta.role = ov.role;
        if (Number.isFinite(ov.priority)) meta.priority = ov.priority;
        if (typeof ov.parkable === "boolean") meta.parkable = ov.parkable;
      }
      const rect = orientedRectPart(x, z, fp.halfW, fp.halfD, rotY, fp.offsetZ || 0);
      surfaces.push({
        entry, fp, x, z, rotY, scale, rect, ...meta,
        parkable: meta.parkable, allowed: [], parentId: entry.parentId || null,
        type: "surface", override: ov || null,
      });
      continue;
    }
    if (cls === "building") {
      owners.push({
        entry, fp, id: entry.id, type: "building",
        x, z, rotY, scale,
        halfW: fp.halfW, halfD: fp.halfD, offsetZ: fp.offsetZ || 0,
        assetType: entry.assetType || null,
        procedural: !(getHarborAsset(entry.assetType) || getMangroveAsset(entry.assetType)),
        priority: 80,
        override,
        autoFence: options.autoFence !== false && allowsAutoFence(map, entry, fp, override),
      });
    }
  }
  // Surface objects become site owners too unless they belong to a building
  // (Vice Key child pads) or are suppressed.
  const parentOwnerById = new Map(owners.map((o) => [o.id, o]));
  for (const surface of surfaces) {
    if (surface.parentId && parentOwnerById.has(surface.parentId)) {
      const parent = parentOwnerById.get(surface.parentId);
      if (!parent.childSurfaces) parent.childSurfaces = [];
      parent.childSurfaces.push(surface);
      surface.parentOwner = parent;
      continue;
    }
    const owner = {
      entry: surface.entry, fp: surface.fp, id: surface.entry.id, type: "surface",
      surface, x: surface.x, z: surface.z, rotY: surface.rotY, scale: surface.scale,
      halfW: surface.fp.halfW, halfD: surface.fp.halfD, offsetZ: 0,
      assetType: surface.entry.assetType || null, procedural: false,
      priority: surface.priority, override: surface.override,
      autoFence: false,
    };
    surface.ownOwner = owner;
    owners.push(owner);
  }

  // Owner cap radii include any child surface requests so a building's own
  // parking pad is not cut off by its capped site cell.
  for (const owner of owners) {
    if (owner.type !== "building") continue;
    const corner = Math.hypot(owner.halfW, owner.halfD);
    let cap = Math.max(Math.max(owner.halfW, owner.halfD) + (options.lotPadding ?? 8), corner + 0.75);
    if (owner.childSurfaces?.length) {
      for (const s of owner.childSurfaces) {
        const cx = Math.abs(s.x - owner.x), cz = Math.abs(s.z - owner.z);
        const reach = Math.hypot(cx + s.fp.halfW, cz + s.fp.halfD);
        cap = Math.max(cap, reach + 2);
      }
    }
    owner.cap = Math.max(5, Math.min(options.maxLotRadius ?? 32, cap));
  }

  // ---- explicit ground surfaces: clip to buildable, then priority ---------
  // Authored ground surfaces are their own site footprints: they are clipped
  // by water, roads and higher-priority surfaces, never by a neighbouring
  // building's Voronoi cell. Building lots below exclude these territories so
  // ground and lots still never overlap.
  surfaces.sort((a, b) => b.priority - a.priority || String(a.entry.id).localeCompare(String(b.entry.id)));
  const patches = [];
  const surfaceById = new Map();
  const higherAllowed = [];
  for (const surface of surfaces) {
    yield;
    const override = surface.override;
    let parts = clipSiteToBuildable(surface.rect);
    const baseArea = partsArea(parts);
    const rectArea = surface.fp.w * surface.fp.d;
    if (parts.length && higherAllowed.length) {
      const rawBox = partsBBox(parts);
      const clippers = [];
      for (const allowed of higherAllowed) {
        const bb = partsBBox(allowed);
        if (bb.maxX <= rawBox.minX || rawBox.maxX <= bb.minX || bb.maxZ <= rawBox.minZ || rawBox.maxZ <= bb.minZ) continue;
        clippers.push(allowed);
      }
      if (clippers.length) parts = differenceParts(parts, clippers);
    }
    parts = cleanParts(parts);
    surface.allowed = parts;
    if (parts.length) higherAllowed.push(parts);
    if (rectArea > 0.5 && baseArea < rectArea - 0.5) {
      addDiagnostic({
        severity: "info",
        objectId: surface.entry.id, type: "surface-clipped",
        lostArea: round(rectArea - baseArea),
        message: "Ground surface clipped to water or road reserve.",
      });
    }
    if (!parts.length) {
      addDiagnostic({ objectId: surface.entry.id, type: "surface-removed", message: "Ground surface has no valid area." });
    }
    const material = override?.material || surface.material;
    const color = override?.color || surface.color;
    const patch = {
      id: `surface:${surface.entry.id}`,
      objectId: surface.entry.id,
      source: "surface",
      role: surface.role,
      kind: surface.kind,
      material, color,
      priority: surface.priority,
      height: 0.02,
      parts,
      seed: hashString(String(surface.entry.id)),
    };
    surface.patch = patch;
    surfaceById.set(surface.entry.id, surface);
    if (parts.length && !override?.hideSurface) patches.push(patch);
  }

  // Spatial grid for building owner neighbor queries.
  const gridCell = 24;
  const ownerGrid = new Map();
  const gridKey = (cx, cz) => cx + "," + cz;
  const buildingOwners = owners.filter((o) => o.type === "building");
  for (const owner of buildingOwners) {
    const cx = Math.floor(owner.x / gridCell), cz = Math.floor(owner.z / gridCell);
    const key = gridKey(cx, cz);
    let bucket = ownerGrid.get(key);
    if (!bucket) { bucket = []; ownerGrid.set(key, bucket); }
    bucket.push(owner);
  }
  const queryOwners = (minX, minZ, maxX, maxZ) => {
    const out = new Set();
    for (let cx = Math.floor(minX / gridCell); cx <= Math.floor(maxX / gridCell); cx++) {
      for (let cz = Math.floor(minZ / gridCell); cz <= Math.floor(maxZ / gridCell); cz++) {
        for (const o of ownerGrid.get(gridKey(cx, cz)) || []) out.add(o);
      }
    }
    return out;
  };

  // ---- non-overlapping, capped nearest-owner lot cells --------------------
  for (const owner of owners) {
    yield;
    if (owner.type !== "building") continue;
    const cap = owner.cap;
    let parts = clipSiteToBuildable(boxPart(owner.x, owner.z, cap, cap));
    if (parts.length) {
      const reach = cap * 2.9 + 0.5;
      const neighbors = queryOwners(owner.x - reach, owner.z - reach, owner.x + reach, owner.z + reach);
      for (const other of neighbors) {
        if (other === owner) continue;
        const dx = other.x - owner.x, dz = other.z - owner.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1e-5) {
          if (String(other.id) !== String(owner.id) && String(owner.id) < String(other.id)) {
            addDiagnostic({ type: "overlap-sites", objectId: owner.id, otherId: other.id, message: "Two sites share the same anchor." });
          }
          if (String(owner.id) > String(other.id)) {
            parts = [];
            break;
          }
          continue;
        }
        if (dist > reach) continue;
        const nx = dx / dist, nz = dz / dist;
        const mx = (owner.x + other.x) * 0.5, mz = (owner.z + other.z) * 0.5;
        parts = clipPartsHalfPlane(parts, mx, mz, nx, nz);
        if (!parts.length) break;
      }
      // Ground surfaces are separate site territories: keep them out of the
      // building's lot so driveways/fences/lots never overlap authored ground.
      if (parts.length && higherAllowed.length) {
        const box = partsBBox(parts);
        const clippers = [];
        for (const allowed of higherAllowed) {
          const bb = partsBBox(allowed);
          if (bb.maxX <= box.minX || box.maxX <= bb.minX || bb.maxZ <= box.minZ || box.maxZ <= bb.minZ) continue;
          clippers.push(allowed);
        }
        if (clippers.length) parts = differenceParts(parts, clippers);
      }
    }
    owner.lot = cleanParts(parts);
    owner.lotArea = partsArea(owner.lot);
    if (owner.entry.foundation === "flatten" && owner.lot.length) {
      const c = Math.cos(owner.rotY), s = Math.sin(owner.rotY);
      const sample = (lx, lz) => landHeight(owner.x + lx * c + lz * s, owner.z - lx * s + lz * c, map);
      let height = -Infinity;
      for (let ix = 0; ix <= 4; ix++) for (let iz = 0; iz <= 4; iz++) {
        height = Math.max(height, sample(
          owner.halfW * (ix / 2 - 1), owner.offsetZ + owner.halfD * (iz / 2 - 1),
        ));
      }
      // The terrace covers the entire clipped lot, including uphill edges.
      for (const rings of owner.lot) for (const ring of rings) {
        for (let i=1; i<ring.length; i++) {
          const [x,z] = ring[i-1], dx = ring[i][0]-x, dz = ring[i][1]-z;
          const count = Math.max(1, Math.ceil(Math.hypot(dx,dz)));
          for (let j=0; j<=count; j++) height = Math.max(height, landHeight(x+dx*j/count,z+dz*j/count,map));
        }
      }
      const box = partsBBox(owner.lot);
      for (let x=box.minX; x<box.maxX; x++) for (let z=box.minZ; z<box.maxZ; z++) {
        if (pointInParts(x,z,owner.lot)) height = Math.max(height, landHeight(x,z,map));
      }
      owner.foundationHeight = height > 0 ? height + .05 : 0;
    }
    if (owner.lotArea < 0.5) {
      addDiagnostic({ objectId: owner.id, type: "lot-empty", message: "Building has no buildable lot area off roads and water." });
    }
  }
  for (const owner of owners) {
    if (owner.type !== "surface") continue;
    const parts = owner.surface?.allowed || [];
    owner.lot = parts;
    owner.lotArea = partsArea(parts);
  }
  const ownerById = new Map(owners.map((o) => [o.id, o]));
  const flattenedLots = owners.filter(o => o.type === "building" && o.entry.foundation === "flatten" && o.lot?.length)
    .map(o => ({ id: o.id, parts: o.lot, height: o.foundationHeight ?? landHeight(o.x, o.z, map) }));

  // ---- generated driveways ------------------------------------------------
  const maxDriveway = Number.isFinite(options.maxDrivewayDistance) ? options.maxDrivewayDistance : 22;
  const drivewayWidth = Number.isFinite(options.drivewayWidth) ? options.drivewayWidth : 3.2;
  const driveways = [];
  const occupiedSurfaceRects = surfaces
    .filter((s) => s.allowed?.length)
    .map((s) => ({ parts: s.allowed, box: partsBBox(s.allowed) }));
  const buildingOwnerGrid = new Map();
  for (const owner of owners) {
    if (owner.type !== "building") continue;
    const box = {
      minX: owner.x - owner.halfW - owner.halfD,
      maxX: owner.x + owner.halfW + owner.halfD,
      minZ: owner.z - owner.halfW - owner.halfD,
      maxZ: owner.z + owner.halfW + owner.halfD,
    };
    for (let cx = Math.floor((box.minX - 4) / gridCell); cx <= Math.floor((box.maxX + 4) / gridCell); cx++) {
      for (let cz = Math.floor((box.minZ - 4) / gridCell); cz <= Math.floor((box.maxZ + 4) / gridCell); cz++) {
        const key = gridKey(cx, cz);
        let bucket = buildingOwnerGrid.get(key);
        if (!bucket) { bucket = []; buildingOwnerGrid.set(key, bucket); }
        bucket.push(owner);
      }
    }
  }
  const nearbyBuildings = (minX, minZ, maxX, maxZ) => {
    const out = new Set();
    for (let cx = Math.floor((minX - 1) / gridCell); cx <= Math.floor((maxX + 1) / gridCell); cx++) {
      for (let cz = Math.floor((minZ - 1) / gridCell); cz <= Math.floor((maxZ + 1) / gridCell); cz++) {
        for (const o of buildingOwnerGrid.get(gridKey(cx, cz)) || []) out.add(o);
      }
    }
    for (const p of props) {
      if (p.x + p.halfW + p.halfD < minX || p.x - p.halfW - p.halfD > maxX ||
          p.z + p.halfW + p.halfD < minZ || p.z - p.halfW - p.halfD > maxZ) continue;
      out.add(p);
    }
    return out;
  };
  const footprintParts = (owner) => {
    if (!owner.fp?.parts) return orientedRectPart(owner.x, owner.z, owner.halfW, owner.halfD,
      owner.rotY, owner.offsetZ || 0);
    return owner.fp.parts.flatMap(part => {
      const [x,z] = localToWorld(owner.x, owner.z, owner.rotY, part.x, part.z);
      return orientedRectPart(x, z, part.halfW, part.halfD, owner.rotY + part.heading);
    });
  };
  const checkDriveway = (owner, port, width) => {
    const candidates = [];
    for (const info of roadInfo) {
      const { road, half } = info;
      for (let i = 0; i + 1 < road.samples.length; i++) {
        const a = road.samples[i], b = road.samples[i + 1];
        const cp = pointSegDist(port[0], port[1], a, b);
        if (cp.dist <= maxDriveway + half) {
          candidates.push({ dist: cp.dist - half, x: cp.x, z: cp.z, half });
        }
      }
    }
    candidates.sort((a, b) => a.dist - b.dist);
    const seen = new Set();
    let tried = 0;
    for (const cand of candidates) {
      if (tried >= 6) break;
      const key = Math.round(cand.x * 4) + "," + Math.round(cand.z * 4);
      if (seen.has(key)) continue;
      seen.add(key);
      tried++;
      const raw = [[capsule(port, [cand.x, cand.z], width * 0.5)]];
      // The driveway is a site request: it must stay inside its owner's lot
      // (already clipped to buildable land and neighbouring lots).
      let clipped = intersectParts(raw, owner.lot?.length ? owner.lot : buildable);
      if (!clipped.length) continue;
      // Keep the driveway clear of every building footprint (including owner).
      const cbox = partsBBox(clipped);
      const blockers = [];
      for (const b of nearbyBuildings(cbox.minX, cbox.minZ, cbox.maxX, cbox.maxZ)) {
        blockers.push(footprintParts(b));
      }
      if (blockers.length) clipped = differenceParts(clipped, blockers);
      if (!clipped.length) continue;
      // Never overlap an existing ground surface patch.
      const surfaceClippers = [];
      for (const s of occupiedSurfaceRects) {
        if (s.box.maxX <= cbox.minX || s.box.minX >= cbox.maxX ||
            s.box.maxZ <= cbox.minZ || s.box.minZ >= cbox.maxZ) continue;
        surfaceClippers.push(s.parts);
      }
      if (surfaceClippers.length) clipped = differenceParts(clipped, surfaceClippers);
      // Only the connected component containing the entrance can serve this lot.
      clipped = cleanParts(clipped).filter(part => pointInParts(port[0], port[1], [part], .02));
      if (partsArea(clipped) < 1.2) continue;
      // It must touch the road reserve boundary.
      let minDist = Infinity;
      for (const part of clipped) for (const [x, z] of part[0]) {
        minDist = Math.min(minDist, Math.hypot(x - cand.x, z - cand.z));
      }
      if (minDist > cand.half + .35) continue;
      return { parts: clipped, target: [cand.x, cand.z], port, roadHalf: cand.half };
    }
    return null;
  };
  if (options.driveways !== false) {
    for (const owner of owners) {
      yield;
      if (owner.type !== "building") continue;
      if (!owner.lot?.length || usesOriginalPadLayout(owner.entry.pad)) continue;
      const override = owner.override;
      if (override?.driveway === false) {
        addDiagnostic({ severity: "info", objectId: owner.id, type: "driveway-suppressed", message: "Driveway suppressed by override." });
        continue;
      }
      // Authored harbor sites normally carry their own apron/parking surfaces;
      // still give them a connector when they are close enough to a road.
      const width = Number.isFinite(override?.width) ? override.width : drivewayWidth;
      const portCandidates = [];
      const frontZ = owner.halfD + 0.05;
      const sideX = owner.halfW + 0.05;
      const garage = owner.fp.garageDrive;
      const trailer=isTrailerParkingTarget(owner.entry);
      const trailerBay=trailer?trailerParkingWorld(owner.entry):null;
      if(trailer){
        if(!trailerBay)continue;
        const {x,z,heading,length}=trailerBay, s=Math.sin(heading),c=Math.cos(heading);
        for(const d of [length/2-.25,-length/2+.25,0])portCandidates.push([x+d*s,z+d*c]);
      } else if (garage) {
        // Join the actual garage apron to the nearest permissible road. If the
        // lot is tight, start from the middle of the same apron, never the front door.
        for (const t of [.96,.68,.30,0,-.40]) {
          const dist=t*garage.halfD;
          portCandidates.push(localToWorld(owner.x,owner.z,owner.rotY,
            garage.x+Math.sin(garage.heading)*dist, garage.z+Math.cos(garage.heading)*dist));
        }
      } else {
        portCandidates.push(localToWorld(owner.x, owner.z, owner.rotY, 0, frontZ));
        if (owner.halfW > 2) {
          portCandidates.push(localToWorld(owner.x, owner.z, owner.rotY, owner.halfW * 0.45, frontZ));
          portCandidates.push(localToWorld(owner.x, owner.z, owner.rotY, -owner.halfW * 0.45, frontZ));
        }
        portCandidates.push(localToWorld(owner.x, owner.z, owner.rotY, sideX, 0));
        portCandidates.push(localToWorld(owner.x, owner.z, owner.rotY, -sideX, 0));
      }
      let found = null;
      for (const port of portCandidates) {
        if (!pointInParts(port[0], port[1], owner.lot)) continue;
        found = checkDriveway(owner, port, width);
        if (found) break;
      }
      if (!found) {
        addDiagnostic({
          severity: "info",
          objectId: owner.id, type: "driveway-suppressed",
          message: "Driveway could not be connected to a clear road edge.",
        });
        continue;
      }
      const material = override?.material || (trailer?"gravel":"concrete");
      const patch = {
        id: `driveway:${owner.id}`,
        objectId: owner.id,
        source: "driveway",
        role: "driveway",
        kind: "driveway",
        material,
        color: override?.color || "#b8b3a5",
        priority: 68,
        height: 0.022,
        parts: found.parts,
        target: found.target,
        port: found.port,
        width,
        seed: hashString("drive:" + owner.id),
      };
      owner.driveway = patch;
      driveways.push(patch);
      patches.push(patch);
    }
  }

  // ---- walkways / fence openings -----------------------------------------
  const openingPolygons = [];
  // Public coastal walks are open passage, not part of private lot fences.
  for (const walk of map.terrain?.walkways || []) {
    if (walk.surface !== "promenade") continue;
    const ribbon = roadRibbon(sampleWalkway(walk.points), walk.width / 2 + 0.24);
    if (ribbon) openingPolygons.push([[ribbon]]);
  }
  for (const surface of surfaces) {
    if (!surface.allowed?.length) continue;
    if (surface.role === "walkway" || /walk|drive|porch-walk|guestpair|lotwalk/i.test(String(surface.entry.id))) {
      openingPolygons.push(surface.allowed);
    }
  }
  for (const d of driveways) openingPolygons.push(d.parts);
  for (const owner of owners) {
    const drive = owner.fp.garageDrive;
    if (!drive) continue;
    const [x,z] = localToWorld(owner.x,owner.z,owner.rotY,drive.x,drive.z);
    openingPolygons.push(orientedRectPart(x,z,drive.halfW,drive.halfD,owner.rotY+drive.heading));
  }
  let fenceMask = buildable;
  if (buildable.length && openingPolygons.length) {
    fenceMask = differenceParts(buildable, openingPolygons);
    yield;
  }

  // ---- parked car validation / generated parking pads --------------------
  const parkingSurfaces = surfaces.filter((s) => s.parkable && s.allowed?.length);
  const parkingPolygons = parkingSurfaces.map((s) => s.allowed);
  for (const d of driveways) parkingPolygons.push(d.parts);
  const carResults = new Map();
  const carPads = [];
  const carPadByCarId = new Map();
  const validCarEntries = [];
  const surfaceContainsCar = (points, margin = 0) => {
    // Every sampled corner must lie in the union of validated parking surfaces
    // or generated car-pad territories.
    for (const [px, pz] of points) {
      let ok = false;
      for (const poly of parkingPolygons) {
        if (pointInParts(px, pz, poly, margin)) { ok = true; break; }
      }
      if (!ok) return false;
    }
    return true;
  };
  const freePads = [];
  for (const car of cars) {
    yield;
    if (car.suppressed) {
      carResults.set(car.entry.id, { valid: false, reason: "override" });
      continue;
    }
    const modelId = String(car.entry.assetType || "").startsWith("car:")
      ? car.entry.assetType.slice(4) : (car.entry.assetType || "");
    const spec = modelId ? getVehicleSpec(modelId) : null;
    const radius = spec?.radius || 1.44;
    if (spec?.category === "watercraft") {
      carResults.set(car.entry.id, { valid: true, reason: "watercraft" });
      validCarEntries.push(car.entry);
      continue;
    }
    if (!car.entry.roadGen && bridgeHeight(Number(car.entry.pos?.[0]) || 0, Number(car.entry.pos?.[2]) || 0, map) > 0) {
      carResults.set(car.entry.id, { valid: true, reason: "bridge" });
      validCarEntries.push(car.entry);
      continue;
    }
    const fp = carFootprintPoints(car.entry, radius);
    // Cars must sit on buildable land (off roads/sidewalks/water).
    const onBuildable = fp.points.every(([x, z]) => pointInParts(x, z, buildable));
    if (!onBuildable) {
      carResults.set(car.entry.id, { valid: false, reason: "off-buildable" });
      addDiagnostic({ objectId: car.entry.id, type: "car-removed", message: "Car is off land or overlaps the road reserve." });
      continue;
    }
    // Cars must not be inside building/prop footprints.
    const cbox = { minX: fp.center[0] - radius * 2, maxX: fp.center[0] + radius * 2,
      minZ: fp.center[1] - radius * 2, maxZ: fp.center[1] + radius * 2 };
    let insideBuilding = false;
    for (const b of nearbyBuildings(cbox.minX, cbox.minZ, cbox.maxX, cbox.maxZ)) {
      if (pointInParts(fp.center[0], fp.center[1], footprintParts(b))) { insideBuilding = true; break; }
    }
    if (insideBuilding) {
      carResults.set(car.entry.id, { valid: false, reason: "inside-building" });
      addDiagnostic({ objectId: car.entry.id, type: "car-removed", message: "Car overlaps a building footprint." });
      continue;
    }
    if (surfaceContainsCar(fp.points, 0.28)) {
      carResults.set(car.entry.id, { valid: true, reason: "surface" });
      validCarEntries.push(car.entry);
      continue;
    }
    // Auto-adapt: generate a small parking pad under the authored car, clipped
    // to the containing owner's lot (or unclaimed buildable space) so it can
    // never overlap a neighbouring lot, road, water, building or prop.
    // Give the rotor disk a square landing area. Keep the usual clipping
    // against lot edges, roads and neighboring structures.
    const helipad = modelId === "helicopter";
    const halfDepth = fp.halfLen + 0.45;
    const padRing = orientedRectRing(fp.center[0], fp.center[1], helipad ? halfDepth : fp.halfWid + 0.45, halfDepth, fp.heading);
    const cx = fp.center[0], cz = fp.center[1];
    const containingBuilding = owners.find((o) => o.type === "building" && o.lot?.length && pointInParts(cx, cz, o.lot));
    const containingSurface = owners.find((o) => o.type === "surface" && o.allowed?.length && pointInParts(cx, cz, o.allowed));
    const rectBox = partsBBox([[padRing]]);
    const overlapsBox = (bb) => bb.maxX > rectBox.minX && bb.minX < rectBox.maxX &&
      bb.maxZ > rectBox.minZ && bb.minZ < rectBox.maxZ;
    const maskParts = [];
    if (containingBuilding) maskParts.push(containingBuilding.lot);
    if (containingSurface) {
      maskParts.push(containingSurface.allowed);
      // A car parked at the edge of a surface may extend into the adjacent
      // building's lot. Assign that sliver to the same car-pad site request.
      for (const owner of owners) {
        if (owner.type !== "building" || !owner.lot?.length || owner === containingBuilding) continue;
        if (!overlapsBox(partsBBox(owner.lot))) continue;
        const overlap = intersectParts([[padRing]], owner.lot);
        if (partsArea(overlap) > 0.15 && pointInParts(cx, cz, unionParts([owner.lot, containingSurface.allowed]))) {
          maskParts.push(owner.lot);
        }
      }
    }
    if (!maskParts.length) {
      // Unclaimed buildable space: subtract every site territory so the
      // generated pad never overlaps a neighbouring lot or surface.
      let ownersMask = null;
      const clipList = [];
      for (const owner of owners) {
        if (owner.type !== "building" && owner.type !== "surface") continue;
        const parts = owner.type === "surface" ? owner.surface?.allowed : owner.lot;
        if (!parts?.length) continue;
        if (!overlapsBox(partsBBox(parts))) continue;
        clipList.push(parts);
      }
      const extraPads = [];
      for (const p of freePads) if (overlapsBox(partsBBox(p))) extraPads.push(p);
      let base = buildable;
      if (clipList.length) base = differenceParts(base, clipList);
      if (extraPads.length) base = differenceParts(base, extraPads);
      if (base.length) maskParts.push(base);
      void ownersMask;
    }
    let allowedMask = maskParts.length ? cleanParts(unionParts(maskParts)) : [];
    let padParts = allowedMask.length ? intersectParts([[padRing]], allowedMask) : [];
    if (padParts.length) {
      const padBox = partsBBox(padParts);
      const blockers = [];
      for (const b of nearbyBuildings(padBox.minX, padBox.minZ, padBox.maxX, padBox.maxZ)) {
        blockers.push(footprintParts(b));
      }
      // Never re-paint over existing ground surfaces, driveways or car pads.
      for (const s of surfaces) {
        if (!s.allowed?.length) continue;
        if (s.allowed.some((part) => {
          const bb = partsBBox([part]);
          return bb.maxX > padBox.minX && bb.minX < padBox.maxX && bb.maxZ > padBox.minZ && bb.minZ < padBox.maxZ;
        })) blockers.push(s.allowed);
      }
      for (const d of driveways) {
        if (!d.parts?.length) continue;
        const bb = partsBBox(d.parts);
        if (bb.maxX > padBox.minX && bb.minX < padBox.maxX && bb.maxZ > padBox.minZ && bb.minZ < padBox.maxZ) blockers.push(d.parts);
      }
      for (const p of carPads) {
        if (!p.parts?.length) continue;
        const bb = partsBBox(p.parts);
        if (bb.maxX > padBox.minX && bb.minX < padBox.maxX && bb.maxZ > padBox.minZ && bb.minZ < padBox.maxZ) blockers.push(p.parts);
      }
      if (blockers.length) padParts = differenceParts(padParts, blockers);
      padParts = cleanParts(padParts);
    }
    // The car is supported when every footprint corner lies in an existing
    // parking polygon, a generated driveway, a previous car pad, or the new
    // complementary pad (with a small margin for the body overhang).
    const supportedPoints = [
      ...fp.points,
      [fp.center[0] + fp.halfWid * 0.55, fp.center[1] + fp.halfWid * 0.55],
    ];
    const pointSupported = ([px, pz]) => {
      if (padParts.length && pointInParts(px, pz, padParts, 0.35)) return true;
      for (const poly of parkingPolygons) {
        if (pointInParts(px, pz, poly, 0.35)) return true;
      }
      return false;
    };
    const allSupported = supportedPoints.every(pointSupported);
    if (allSupported) {
      if (padParts.length && partsArea(padParts) > 0.05) {
        const patch = {
          id: `carpad:${car.entry.id}`,
          objectId: car.entry.id,
          source: "carPad",
          ...(helipad && { helipad: { x: cx, z: cz, heading: fp.heading, size: halfDepth * 2 } }),
          role: "parking",
          kind: "parking",
          material: "asphalt",
          color: "#5d5e5b",
          priority: 72,
          height: 0.024,
          parts: padParts,
          seed: hashString("carpad:" + car.entry.id),
        };
        carPads.push(patch);
        carPadByCarId.set(car.entry.id, padParts);
        patches.push(patch);
        parkingPolygons.push(padParts);
        if (!containingBuilding && !containingSurface) freePads.push(padParts);
        carResults.set(car.entry.id, { valid: true, reason: "generated-pad" });
      } else {
        carResults.set(car.entry.id, { valid: true, reason: "surface" });
      }
      validCarEntries.push(car.entry);
    } else {
      carResults.set(car.entry.id, { valid: false, reason: "no-parking" });
      addDiagnostic({ objectId: car.entry.id, type: "car-removed", message: "Car is not on a validated parking surface." });
    }
  }

  // Preserve the painted record so moving a driveway restores its foliage.
  const displacedFoliage = new Set();
  for (const entry of entries) {
    if (entry.category !== "foliage" || !entry.pos) continue;
    const [x,,z] = entry.pos;
    if (parkingPolygons.some(parts => pointInParts(x,z,parts))) displacedFoliage.add(entry.id);
  }

  // ---- authored fences and generated shared boundary fences --------------
  const fenceEdgeGrid = buildEdgeGrid(fenceMask);
  const authoredFences = [];
  for (const fence of fences) {
    yield;
    const c = Math.cos(fence.rotY), s = Math.sin(fence.rotY);
    const half = fence.fp.halfW;
    const a = [round(fence.x - half * c), round(fence.z + half * s)];
    const b = [round(fence.x + half * c), round(fence.z - half * s)];
    const rawSegments = fenceMask.length ? clipSegmentToMask(a, b, fenceMask, fenceEdgeGrid) : [];
    const segments = rawSegments
      .filter(([p, q]) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.35)
      .map(([p, q]) => ({ a: [round(p[0]), round(p[1])], b: [round(q[0]), round(q[1])] }));
    const kind = FENCE_STYLE_BY_KIND[fence.fp.kind] || (fence.entry.category === "fence" ? fence.entry.assetType : "fence") || "fence";
    const clippedLength = segments.reduce((sum, seg) => sum + Math.hypot(seg.b[0] - seg.a[0], seg.b[1] - seg.a[1]), 0);
    if (clippedLength < half * 2 - 0.5) {
      addDiagnostic({
        severity: "info",
        objectId: fence.entry.id, type: "fence-clipped",
        message: "Fence was clipped away from roads, water or ground openings.",
      });
    }
    authoredFences.push({
      id: fence.entry.id, objectId: fence.entry.id,
      a, b, kind: kind === "fence" || kind === "hedge" ? kind : FENCE_STYLE_BY_KIND[fence.fp.kind] || "fence",
      height: fence.fp.spec?.h || 1.1, segments,
      clipped: segments.length === 0 || clippedLength < half * 2 - 0.5,
      owners: [],
    });
  }
  const fenceRuns = [];
  const clipFenceLine = (a, b) => clipSegmentToMask(a, b, fenceMask, fenceEdgeGrid)
    .map(([p, q]) => ({ a: p.map(round), b: q.map(round) }));
  if (options.autoFence !== false) {
    // Automatic dividers yield to drawn fences/hedges, parking surfaces,
    // building bodies, and integrated commercial parking lots so a neighbor's
    // fence/hedge can never slice diagonally across a store's lot or doorway.
    const integratedParkingMask = [];
    for (const o of buildingOwners) {
      const comm = o.fp?.recipe?.commercial;
      const pkg = comm?.parking;
      if (!pkg || comm?.variant === "boatShed") continue;
      const factor = (o.scale || 1) * (o.fp.recipe?.modelScale ?? 1);
      const lotDepth = (pkg.depth || 9.4) * factor;
      const baseW = o.w / (factor || 1);
      const lotW = (pkg.lotWidth || Math.max(baseW + 3, (pkg.stalls || 5) * 2.6 + 1.6)) * factor;
      // Mirror commercialHall.js: parking fills [+d/2 - lotDepth/2, +d/2 + lotDepth/2],
      // while the shop body shifts back to -lotDepth/2.
      integratedParkingMask.push(
        orientedRectPart(o.x, o.z, lotW * 0.5 + 0.35, lotDepth * 0.5 + 0.35, o.rotY, o.halfD),
        orientedRectPart(o.x, o.z, o.halfW + 0.25, o.halfD + 0.25, o.rotY, -lotDepth * 0.5),
      );
    }
    const autoFenceMask = differenceParts(fenceMask, [
      ...fences.map(f => orientedRectPart(f.x, f.z, f.fp.halfW + .25, f.fp.halfD + .25, f.rotY)),
      ...buildingOwners.map(o => orientedRectPart(o.x, o.z, o.halfW + .25, o.halfD + .25, o.rotY, o.offsetZ)),
      ...parkingPolygons,
      ...integratedParkingMask,
    ]);
    const autoFenceEdgeGrid = autoFenceMask === fenceMask ? fenceEdgeGrid : buildEdgeGrid(autoFenceMask);
    const edgeEntries = [];
    for (const owner of owners) {
      yield;
      if (owner.type !== "building" || !owner.autoFence || !owner.lot?.length || usesOriginalPadLayout(owner.entry.pad)) continue;
      let hash = hashString(String(owner.id));
      const kindIndex = parseInt(hash.slice(0, 4), 36) % 4;
      const kind = ["picket", "hedge", "wall", "picket"][kindIndex];
      owner.autoFenceKind = kind;
      for (const part of owner.lot) {
        for (let r = 0; r < part.length; r++) {
          for (const [a, b] of ringEdges(part[r])) {
            if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.65) continue;
            edgeEntries.push({ owner: owner, a, b, ringIndex: r });
          }
        }
      }
    }
    const edgeGrid = new Map();
    const cell = 12;
    const keyOf = (cx, cz) => cx + "," + cz;
    const addEdge = (pair) => {
      const minX = Math.min(pair.a[0], pair.b[0]), maxX = Math.max(pair.a[0], pair.b[0]);
      const minZ = Math.min(pair.a[1], pair.b[1]), maxZ = Math.max(pair.a[1], pair.b[1]);
      for (let cx = Math.floor((minX - 0.5) / cell); cx <= Math.floor((maxX + 0.5) / cell); cx++) {
        for (let cz = Math.floor((minZ - 0.5) / cell); cz <= Math.floor((maxZ + 0.5) / cell); cz++) {
          const key = keyOf(cx, cz);
          let bucket = edgeGrid.get(key);
          if (!bucket) { bucket = []; edgeGrid.set(key, bucket); }
          bucket.push(pair);
        }
      }
    };
    for (const e of edgeEntries) addEdge(e);
    const emitted = new Map();
    const segKey = (a, b) => {
      const q = (p) => round(p[0] * 20) / 20 + "," + (round(p[1] * 20) / 20);
      const ka = q(a), kb = q(b);
      return ka < kb ? ka + "|" + kb : kb + "|" + ka;
    };
    for (const e of edgeEntries) {
      const minX = Math.min(e.a[0], e.b[0]), maxX = Math.max(e.a[0], e.b[0]);
      const minZ = Math.min(e.a[1], e.b[1]), maxZ = Math.max(e.a[1], e.b[1]);
      const seen = new Set();
      for (let cx = Math.floor((minX - 0.5) / cell); cx <= Math.floor((maxX + 0.5) / cell); cx++) {
        for (let cz = Math.floor((minZ - 0.5) / cell); cz <= Math.floor((maxZ + 0.5) / cell); cz++) {
          for (const other of edgeGrid.get(keyOf(cx, cz)) || []) {
            if (other === e || seen.has(other) || other.owner === e.owner) continue;
            seen.add(other);
            const dx = e.b[0] - e.a[0], dz = e.b[1] - e.a[1];
            const len = Math.hypot(dx, dz);
            if (len < 0.6) continue;
            const ux = dx / len, uz = dz / len;
            // Parallel and collinear check.
            const vx = other.b[0] - other.a[0], vz = other.b[1] - other.a[1];
            const vlen = Math.hypot(vx, vz);
            if (vlen < 0.6) continue;
            if (Math.abs(ux * vz - uz * vx) / (len * vlen) > 0.015) continue;
            const distC = Math.abs((other.a[0] - e.a[0]) * uz - (other.a[1] - e.a[1]) * ux);
            const distD = Math.abs((other.b[0] - e.a[0]) * uz - (other.b[1] - e.a[1]) * ux);
            if (distC > 0.28 || distD > 0.28) continue;
            const tC = ((other.a[0] - e.a[0]) * ux + (other.a[1] - e.a[1]) * uz) / len;
            const tD = ((other.b[0] - e.a[0]) * ux + (other.b[1] - e.a[1]) * uz) / len;
            const t0 = Math.max(0, Math.min(tC, tD));
            const t1 = Math.min(1, Math.max(tC, tD));
            if ((t1 - t0) * len < 0.7) continue;
            const p0 = [round(e.a[0] + dx * t0), round(e.a[1] + dz * t0)];
            const p1 = [round(e.a[0] + dx * t1), round(e.a[1] + dz * t1)];
            const k = segKey(p0, p1);
            if (emitted.has(k)) {
              const item = emitted.get(k);
              if (!item.owners.includes(e.owner.id)) item.owners.push(e.owner.id);
              if (!item.owners.includes(other.owner.id)) item.owners.push(other.owner.id);
              continue;
            }
            const kind = e.owner.autoFenceKind || other.owner.autoFenceKind || "picket";
            const item = {
              a: p0, b: p1, kind, height: kind === "wall" ? 0.9 : 1.05,
              owners: [e.owner.id, other.owner.id],
            };
            emitted.set(k, item);
          }
        }
      }
    }
    // Clip emitted segments to the buildable minus opening mask, splitting at
    // roads/water/driveways/walkways.
    for (const item of emitted.values()) {
      const clipped = clipSegmentToMask(item.a, item.b, autoFenceMask, autoFenceEdgeGrid);
      for (const [a, b] of clipped) {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 0.55) continue;
        // Sequence IDs shift when unrelated lots change. Identify just this
        // continuous stretch, including which side of an opening it occupies.
        const key = hashString(JSON.stringify([[...item.owners].sort(), segKey(a, b)]));
        fenceRuns.push({ ...item, key, a: a.map(round), b: b.map(round), segments: [{ a, b }] });
      }
    }
  }

  // ---- overrides that point at missing objects ----------------------------
  for (const [id, override] of overrideById) {
    if (usedOverrides.has(id)) continue;
    addDiagnostic({ objectId: id, type: "override-conflict", message: "Ground override references a missing or deleted object.", override });
  }

  // ---- surface validation diagnostics ------------------------------------
  const buildingOverlap = new Map();
  for (let i = 0; i < owners.length; i++) {
    yield;
    const a = owners[i];
    if (a.type !== "building") continue;
    const aRect = orientedRectPart(a.x, a.z, a.halfW, a.halfD, a.rotY, a.offsetZ || 0);
    const roadOverlap = partsOverlapArea(aRect, roadReserve);
    if (roadOverlap > 0.25) {
      addDiagnostic({ objectId: a.id, type: "building-over-road", area: round(roadOverlap), message: "Building footprint overlaps the road reserve." });
    }
    const bb = partsBBox(a.lot || []);
    if (!a.lot?.length) continue;
    const reach = Math.hypot(a.halfW, a.halfD) + 1;
    for (const b of queryOwners(a.x - reach, a.z - reach, a.x + reach, a.z + reach)) {
      if (b === a || b.type !== "building") continue;
      const key = a.id < b.id ? a.id + "|" + b.id : b.id + "|" + a.id;
      if (buildingOverlap.has(key)) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      if (Math.hypot(dx, dz) > a.halfW + b.halfW + a.halfD + b.halfD) continue;
      const bRect = orientedRectPart(b.x, b.z, b.halfW, b.halfD, b.rotY, b.offsetZ || 0);
      const overlap = partsOverlapArea(aRect, bRect);
      if (overlap > 0.25) {
        buildingOverlap.set(key, true);
        addDiagnostic({ objectId: a.id, otherId: b.id, type: "building-overlap", area: round(overlap), message: "Building footprints overlap." });
      }
    }
    void bb;
  }

  // ---- spatial methods ----------------------------------------------------
  const carById = new Map();
  for (const car of cars) {
    const r = carResults.get(car.entry.id);
    carById.set(car.entry.id, { ...r, entry: car.entry });
  }
  const authoredFenceIds = new Set(fences.map((f) => f.entry.id));
  const ownerMaskById = new Map();
  for (const owner of owners) ownerMaskById.set(owner.id, owner.lot || []);
  for (const surface of surfaces) ownerMaskById.set(surface.entry.id, surface.allowed || []);
  for (const [carId, parts] of carPadByCarId) ownerMaskById.set(carId, parts);
  const buildingById = new Map(owners.filter((o) => o.type === "building").map((o) => [o.id, o]));

  const getObjectMask = (id) => {
    if (id == null) return buildable;
    if (ownerMaskById.has(id)) return ownerMaskById.get(id);
    if (authoredFenceIds.has(id)) return fenceMask;
    return buildable;
  };
  const getPadMask = (id, lotId) => {
    if (id != null && ownerMaskById.has(id)) return ownerMaskById.get(id);
    if (lotId != null && ownerMaskById.has(lotId)) return ownerMaskById.get(lotId);
    return buildable;
  };
  const getSurface = (id) => surfaceById.get(id) || null;
  const isCarAllowed = (entryOrId) => {
    const id = typeof entryOrId === "string" ? entryOrId : entryOrId?.id;
    if (id != null && carById.has(id)) return Boolean(carById.get(id).valid);
    // Cloned/untracked car: validate against existing parking surfaces.
    if (entryOrId && typeof entryOrId === "object") {
      return validateCarAt(entryOrId.pos?.[0], entryOrId.pos?.[2], entryOrId.rotY, entryOrId.assetType);
    }
    return false;
  };
  const validateCarAt = (x, z, heading = 0, modelIdOrType = null) => {
    const modelId = typeof modelIdOrType === "string" && modelIdOrType.startsWith("car:")
      ? modelIdOrType.slice(4) : modelIdOrType;
    const spec = modelId ? getVehicleSpec(modelId) : null;
    if (spec?.category === "watercraft") return true;
    const entry = { pos: [x, 0, z], rotY: heading };
    const fp = carFootprintPoints(entry, spec?.radius || 1.44);
    if (!fp.points.every(([px, pz]) => pointInParts(px, pz, buildable))) return false;
    return surfaceContainsCar(fp.points);
  };

  const result = {
    version: GROUND_RESOLVER_VERSION,
    signature,
    land,
    roadReserve,
    buildable,
    owners,
    lots: owners.map((o) => ({
      id: o.id, type: o.type, x: o.x, z: o.z, rotY: o.rotY,
      cap: o.cap, area: o.lotArea, parts: o.lot || [],
      assetType: o.assetType,
    })),
    surfaces,
    surfaceById,
    // Removing the surface finish must not remove its owner, invalidate a
    // parked car or silently close the driveway's access through a fence.
    patches: visibleGroundPatches(patches, map.ground?.hiddenPads),
    flattenedLots,
    driveways,
    carPads,
    displacedFoliage,
    fences: splitFenceRuns(fenceRuns),
    fenceRuns,
    clipFenceLine,
    authoredFences,
    authoredFenceIds,
    diagnostics,
    fenceMask,
    parkingPolygons,
    carResults: carById,
    validCarEntries,
    getObjectMask,
    getPadMask,
    getSurface,
    isCarAllowed,
    validateCarAt,
    getOwner: (id) => ownerById.get(id) || buildingById.get(id) || null,
  };
  return result;
}

// Group patches into material chunks for merged ground rendering. The
// renderer uses this shared helper so editor and client build identical layers.
export function groupPatchesByMaterialAndChunk(patches, chunkSize = 32) {
  const groups = new Map();
  for (const patch of patches || []) {
    if (!patch.parts?.length) continue;
    const box = partsBBox(patch.parts);
    // Keep geometry once per patch in its primary chunk (centroid) so patches
    // crossing chunk boundaries don't double-render. Material/chunk grouping
    // still merges all patches whose centroid falls in the same cell.
    const cx = Math.floor((box.minX + box.maxX) * 0.5 / chunkSize);
    const cz = Math.floor((box.minZ + box.maxZ) * 0.5 / chunkSize);
    const key = [patch.material, patch.color, patch.height, cx, cz].join("|");
    let group = groups.get(key);
    if (!group) {
      group = { key, material: patch.material, cx, cz, patches: [] };
      groups.set(key, group);
    }
    group.patches.push(patch);
  }
  return [...groups.values()].sort((a, b) => a.key.localeCompare(b.key));
}
