import { mapAssetCategory } from "./map-asset-catalog.js";
import { getHarborAsset } from "./rust-harbor.js";
import { getMangroveAsset } from "./mangrove-assets.js";

// Weakly keyed by the existing bounded ground result, so foliage variants
// do not keep evicted world geometry alive or duplicate polygon arrays.
let foliageOverlays = new WeakMap();
const FOLIAGE_OVERLAY_LIMIT = 4;
const FOLIAGE_OVERLAY_MAX_KEY_CHARS = 100_000;
export function clearFoliageOverlays() { foliageOverlays = new WeakMap(); }

// Only ordinary catalog foliage that could not own a site, act as a blocker,
// be suppressed by a ground override, or be shadowed by another ID is split
// out. Unusual, unknown or authored structures disguised as foliage stay on
// the conservative full-build path.
export function separatePassiveFoliage(map, extraSites, overrides) {
  const objects = Array.isArray(map.objects) ? map.objects : [];
  const exceptional = new Set([...extraSites.map(s => s?.id),
    ...overrides.map(o => o.objectId ?? o.id)]);
  const seen = new Set();
  for (const o of objects) {
    if (seen.has(o?.id)) exceptional.add(o?.id);
    seen.add(o?.id);
  }
  const passive = [], geometry = [], passiveIds = new Set();
  for (const o of objects) {
    if (o?.category === "foliage" && typeof o.id === "string" &&
        !exceptional.has(o.id) && !o.pad && !o.foundation && !o.parentId &&
        Array.isArray(o.pos) && o.pos.length >= 3 &&
        Number.isFinite(o.pos[0]) && Number.isFinite(o.pos[2]) &&
        !(Number.isFinite(o.halfW) && Number.isFinite(o.halfD)) &&
        (o.assetType == null || mapAssetCategory(o.assetType) === "foliage") &&
        !getHarborAsset(o.assetType) && !getMangroveAsset(o.assetType)) {
      passiveIds.add(o.id);
      if (!o.deleted) passive.push(o);
    } else geometry.push(o);
  }
  return { geometry, passive, passiveIds };
}

export function applyFoliageOverlay(base, passive, pointInParts, hashString) {
  if (!passive.length) return base;
  // Center positions alone drive the existing displaced-foliage test.
  const entries = [...passive].sort((a,b)=>a.id.localeCompare(b.id));
  const key = JSON.stringify(entries.map(o=>[o.id,o.pos[0],o.pos[2]]));
  let variants = key.length <= FOLIAGE_OVERLAY_MAX_KEY_CHARS ? foliageOverlays.get(base) : null;
  if (!variants && key.length <= FOLIAGE_OVERLAY_MAX_KEY_CHARS) foliageOverlays.set(base, variants = new Map());
  let result = variants?.get(key);
  if (!result) {
    const ids = [...base.displacedFoliage];
    for (const entry of entries) {
      const [x,,z] = entry.pos;
      if (base.parkingPolygons.some(parts=>pointInParts(x,z,parts))) ids.push(entry.id);
    }
    ids.sort((a,b)=>a.localeCompare(b));
    result = { ...base, signature: hashString(JSON.stringify([base.signature,key])),
      displacedFoliage: new Set(ids) };
  }
  if (variants) {
    variants.delete(key);
    variants.set(key,result);
    while(variants.size>FOLIAGE_OVERLAY_LIMIT) variants.delete(variants.keys().next().value);
  }
  return result;
}
