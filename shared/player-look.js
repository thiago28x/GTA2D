// Custom player look: a generic preset body plus optional overrides
// (skin, hair color/style, top style/color, bottom color), encoded as one
// compact string so it fits the existing player_mesh TEXT column and the
// wire protocol unchanged:
//   "beach_surfer"                                  plain preset, no overrides
//   "look1:beach_surfer:5:6:-:0:3:4"               preset + override indexes
// look2 appends the optional bottom-style override. Existing look1 values
// still round-trip unchanged. Indexes point into the option lists below;
// "-" means preset default.
// Server validates by decoding; clients resolve to a builder config.

import { COLLECTING_ITEMS } from "./collecting-items.js";

export function collectionOutfit(id) {
  if(typeof id!=="string" || !Object.hasOwn(COLLECTING_ITEMS,id))return null;
  const item=COLLECTING_ITEMS[id];
  return item.family==="clothing" && !item.previewOnly && item.outfit && (item.sinks??[]).some(s=>s.id==="clothes"&&s.kind==="wardrobe")?item.outfit:null;
}

export const SKIN_TONES = ["#f5cba7", "#e8b48a", "#d69a6c", "#b87a50", "#8d5636", "#5e3824"];
export const HAIR_COLORS = ["#241f29", "#5c3b24", "#9e6835", "#dec268", "#a8442a", "#c9ced6", "#d95b8f", "#2eb8a6"];
export const TOP_COLORS = ["#f2f0e6", "#2eb8a6", "#e85d52", "#f2c144", "#4688d9", "#8e63c9", "#54a852", "#f28b50", "#e66ca4", "#3d4c66", "#23252d", "#f0644a", "#10d8ce"];
export const BOTTOM_COLORS = ["#3f618c", "#d8c49a", "#2f3542", "#597ea8", "#b85c48", "#4e6e58", "#c79b6b", "#e66ca4", "#f2f0e6", "#23252d"];

export const HAIR_STYLES = [
  ["short", "Short"], ["parted", "Parted"], ["spiky", "Spiky"], ["afro", "Afro"],
  ["bun", "Bun"], ["ponytail", "Ponytail"], ["long", "Long"], ["bob", "Bob"],
  ["longWavy", "Wavy"], ["highPonytail", "High pony"], ["sidePartLong", "Side part"],
  ["twinBraids", "Braids"], ["none", "Bald"],
];
export const TOP_STYLES = [
  ["tshirt", "Tee"], ["tank", "Tank"], ["hawaiian", "Hawaiian"],
  ["openShirt", "Open shirt"], ["longsleeve", "Long sleeve"], ["jacket", "Jacket"],
  ["striped", "Striped"], ["dress", "Dress"], ["cropTop", "Crop top"],
  ["sundress", "Sundress"], ["bikiniTop", "Bikini top"], ["shirtless", "Shirtless"],
  // Append only. Saved looks use numeric style indexes.
  ["hibiscus", "Hibiscus"], ["sunsetPalm", "Sunset palms"],
];

export function defaultTopColor(preset, style) {
  if (!style || preset.topStyle === style) return preset.topColor;
  if (style === "hawaiian") return "#10d8ce";
  if (style === "hibiscus") return "#3d4c66";
  if (style === "sunsetPalm") return "#f28b50";
  return preset.topColor;
}

export const BOTTOM_STYLES = [
  ["shorts", "Shorts"], ["pants", "Pants"], ["skirt", "Skirt"], ["swim", "Swimwear"],
  ["miniSkirt", "Mini skirt"], ["cuteShorts", "Short shorts"], ["bikiniBottom", "Bikini bottom"],
];

const FIELDS = [
  ["skin", SKIN_TONES],
  ["hairColor", HAIR_COLORS],
  ["topColor", TOP_COLORS],
  ["bottomColor", BOTTOM_COLORS],
  ["hair", HAIR_STYLES.map(([id]) => id)],
  ["topStyle", TOP_STYLES.map(([id]) => id)],
];

const OUTFIT_FIELDS = [...FIELDS.slice(2,4), FIELDS[5], ["bottomStyle", BOTTOM_STYLES.map(([id]) => id)]];
const ALL_FIELDS = [...FIELDS, OUTFIT_FIELDS[3]];
const EMPTY = {...Object.fromEntries(ALL_FIELDS.map(([field]) => [field, null])),outfitId:null};

export function encodePlayerLook(presetId, overrides = {}) {
  const outfitId=collectionOutfit(overrides.outfitId)?overrides.outfitId:null;
  const fields = outfitId || BOTTOM_STYLES.some(([id]) => id === overrides.bottomStyle) ? ALL_FIELDS : FIELDS;
  const parts = fields.map(([field, options]) => {
    const value = overrides[field] ?? null;
    const idx = value === null ? -1 : options.indexOf(value);
    return idx < 0 ? "-" : String(idx);
  });
  if(outfitId)return `look3:${presetId}:${parts.join(":")}:${outfitId}`;
  if (parts.every((p) => p === "-")) return presetId;
  return `${fields === ALL_FIELDS ? "look2" : "look1"}:${presetId}:${parts.join(":")}`;
}

/** -> { presetId, skin, hairColor, topColor, bottomColor, hair, topStyle, bottomStyle } or null if malformed. */
export function decodePlayerLook(value) {
  if (typeof value !== "string" || !value) return null;
  if (!value.startsWith("look1:") && !value.startsWith("look2:") && !value.startsWith("look3:")) {
    return /^[a-z0-9_]+$/.test(value) ? { presetId: value, ...EMPTY } : null;
  }
  const parts = value.split(":");
  const hasOutfit=parts[0]==="look3";
  const fields = parts[0] === "look2" || hasOutfit ? ALL_FIELDS : FIELDS;
  if (parts.length !== 2 + fields.length + Number(hasOutfit)) return null;
  if(hasOutfit&&!collectionOutfit(parts.at(-1)))return null;
  const presetId = parts[1];
  if (!/^[a-z0-9_]+$/.test(presetId)) return null;
  const out = { presetId, ...EMPTY };
  for (let i = 0; i < fields.length; i++) {
    const raw = parts[2 + i];
    if (raw === "-") continue;
    if (!/^(?:0|[1-9]\d*)$/.test(raw)) return null;
    const idx = Number(raw);
    const [field, options] = fields[i];
    if (!Number.isInteger(idx) || idx < 0 || idx >= options.length) return null;
    out[field] = options[idx];
  }
  if(hasOutfit)out.outfitId=parts.at(-1);
  return out;
}

export function lookOutfitId(value) {
  return decodePlayerLook(value)?.outfitId ?? null;
}

// Both the normal character setup endpoint and in-world wardrobe use this
// same authoritative entitlement check. Client previews do not prove ownership.
export async function canWearPlayerLook(store,playerId,value) {
  const decoded=decodePlayerLook(value);
  if(!decoded)return false;
  if(!decoded.outfitId)return true;
  const progress=await store?.getCollectionProgress?.(playerId);
  return Array.isArray(progress?.ownedClothes)&&progress.ownedClothes.includes(decoded.outfitId);
}

export function lookPresetId(value) {
  return decodePlayerLook(value)?.presetId ?? null;
}

/** Full builder config for a saved look value, or null if preset unknown. */
export function resolveLookConfig(value, presetsById) {
  const decoded = decodePlayerLook(value);
  const preset = decoded && presetsById && Object.hasOwn(presetsById, decoded.presetId) ? presetsById[decoded.presetId] : null;
  if (!preset) return null;
  const config = { ...preset };
  for (const [field] of ALL_FIELDS) {
    if (decoded[field] !== null) config[field] = decoded[field];
  }
  if (decoded.topColor === null) config.topColor = defaultTopColor(preset, decoded.topStyle);
  // A newly selected print should not inherit another garment's accent.
  if (decoded.topColor !== null || (decoded.topStyle === "hawaiian" && preset.topStyle !== "hawaiian")) {
    config.patternColor = config.topColor;
    config.undershirtColor = config.topColor;
  }
  // A purchased look has a unique authored palette/style; cosmetic swatches
  // remain free but cannot produce this protected outfit id.
  const outfit=collectionOutfit(decoded.outfitId);
  if(outfit){
    Object.assign(config,outfit);
    config.patternColor=outfit.patternColor??outfit.topColor??config.patternColor;
    config.undershirtColor=outfit.undershirtColor??outfit.topColor??config.undershirtColor;
  }
  // Shirtless torso is painted with topColor: follow the skin tone.
  if (config.topStyle === "shirtless" && decoded.topColor === null) {
    config.topColor = config.skin;
  }
  return config;
}

/**
 * Same look with a new hair style and/or color (barber). Undefined keeps the
 * current override; null clears it back to the preset default. Returns the
 * encoded look, or null when the base look or a choice is invalid.
 */
export function withHairLook(value, { hair, hairColor } = {}) {
  const decoded = decodePlayerLook(value);
  if (!decoded) return null;
  if (hair !== undefined && hair !== null
      && !HAIR_STYLES.some(([id]) => id === hair)) return null;
  if (hairColor !== undefined && hairColor !== null
      && !HAIR_COLORS.includes(hairColor)) return null;
  return encodePlayerLook(decoded.presetId, {
    skin: decoded.skin,
    outfitId: decoded.outfitId,
    topColor: decoded.topColor,
    bottomColor: decoded.bottomColor,
    topStyle: decoded.topStyle,
    bottomStyle: decoded.bottomStyle,
    hair: hair === undefined ? decoded.hair : hair,
    hairColor: hairColor === undefined ? decoded.hairColor : hairColor,
  });
}

/** Change clothing only; never carry untrusted skin, hair, body, or preset data. */
export function withOutfitLook(value, choices = {}) {
  const decoded = decodePlayerLook(value);
  if (!decoded || !choices || typeof choices !== "object" || Array.isArray(choices)) return null;
  if (Object.keys(choices).some(key => !OUTFIT_FIELDS.some(([field]) => field === key))) return null;
  for (const [field, options] of OUTFIT_FIELDS) {
    if (!Object.hasOwn(choices, field)) continue;
    if (choices[field] !== null && !options.includes(choices[field])) return null;
    decoded[field] = choices[field];
  }
  if (Object.keys(choices).length)decoded.outfitId=null;
  if (decoded.topStyle === "shirtless") decoded.topColor = null;
  return encodePlayerLook(decoded.presetId, decoded);
}
