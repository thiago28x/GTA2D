// Cache only the exact initial intersection of an isolated site rectangle
// with a buildable land polygon. Neighbour/driveway/fence/parking decisions
// still run for every new full ground result. Serialized values deliberately
// avoid sharing mutable polygon arrays across editor revisions.
const masks = new Map();
const MAX_MASKS = 2;
const MAX_CHARS_PER_MASK = 600_000;
const MAX_ENTRIES_PER_MASK = 512;

// Geometry here is arrays of finite coordinates. Preserve the distinction
// between -0 and +0 (and don't alias accidental non-finite inputs).
const encode = geometry => JSON.stringify(geometry, (_, value) =>
  typeof value === "number" && !Number.isFinite(value) ? String(value) :
    Object.is(value, -0) ? "-0" : value);
const decode = value => value.includes('"-0"') ?
  JSON.parse(value, (_, n) => n === "-0" ? -0 : n) : JSON.parse(value);

export function clearGroundClipCache() { masks.clear(); }

export function createGroundSiteClipper(buildable, intersect) {
  const linear = site => intersect(site, buildable);
  if (!buildable?.length) return linear;
  // Exact polygon key once per build, not once per object. Roads, terrain,
  // margin, custom masks or different resulting polygon order all invalidate.
  const maskKey = encode(buildable);
  if (maskKey.length > MAX_CHARS_PER_MASK / 2) return linear;
  let state = masks.get(maskKey);
  if (state) masks.delete(maskKey);
  else state = { entries: new Map(), chars: maskKey.length };
  masks.set(maskKey, state);
  while (masks.size > MAX_MASKS) masks.delete(masks.keys().next().value);

  return site => {
    const key = encode(site);
    const cached = state.entries.get(key);
    if (cached !== undefined) {
      state.entries.delete(key);
      state.entries.set(key, cached);
      return decode(cached);
    }
    const result = linear(site);
    // A caught clipping failure also returns []; do not memoize that failure.
    if (!result.length) return result;
    const value = encode(result), chars = key.length + value.length;
    if (chars > MAX_CHARS_PER_MASK - maskKey.length) return result;
    while (state.entries.size >= MAX_ENTRIES_PER_MASK ||
        state.chars + chars > MAX_CHARS_PER_MASK) {
      const oldest = state.entries.keys().next().value;
      state.chars -= oldest.length + state.entries.get(oldest).length;
      state.entries.delete(oldest);
    }
    state.entries.set(key, value);
    state.chars += chars;
    return result;
  };
}
