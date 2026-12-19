// Seeded visual variation palettes for buildings and trailer-park homes.
// Pure JS (no Three.js) so variations stay deterministic per placement seed
// and easy to test or expand with new color schemes, claddings, and paths.

export function createVariationRng(seed = 1) {
  let s = (Math.floor(Number(seed)) >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Match the value range of the original green under the dark tile glaze.
export const GROCERY_TILE_COLORS = Object.freeze([
  0x3f7a4e, 0x9e3946, 0xa84d69, 0x41699a,
  0x79548d, 0x9a7135, 0xb55b37, 0x258b86,
]);

export function groceryTileColor(id, seed = 1) {
  if (!id) return GROCERY_TILE_COLORS[0];
  // Cloned placements can share a seed. Moving a building keeps its ID.
  let key = seed;
  for (const c of id) key = Math.imul(key, 31) + c.charCodeAt(0);
  return pick(createVariationRng(key), GROCERY_TILE_COLORS);
}

export const COMMERCIAL_ROOF_COLORS = [
  "#4c5c64", "#5b7868", "#627b83", "#8c5a44", "#3d515e", "#686c62", "#7a584e", "#2e6b6e",
];
export const COMMERCIAL_AWNING_COLORS = [
  "#aa513c", "#2e8a94", "#c25a7e", "#416c83", "#6a8a52", "#b77845", "#873e63", "#c9a042",
];
export const COMMERCIAL_DOOR_COLORS = [
  "#e06d26", "#2c6ea8", "#2e8a94", "#7a4a9e", "#8c4a3c", "#486852", "#5a626e", "#c25a3a",
];

/**
 * Adds extra per-seed roof/awning/door variation on top of a building palette
 * so even two instances that pick the same base palette look distinct.
 */
export function varyPaletteAccents(palette, seed = 1, { varyRoof = true, varyAwning = true, varyDoor = true } = {}) {
  const out = structuredClone(palette || {});
  const numericSeed = Math.floor(Number(seed)) || 1;
  if (numericSeed <= 1) return out;
  const rng = createVariationRng(numericSeed ^ 0x9e3779b9);
  if (varyRoof && rng() < 0.72) out.roof = pick(rng, COMMERCIAL_ROOF_COLORS);
  if (varyAwning && rng() < 0.78) out.awning = pick(rng, COMMERCIAL_AWNING_COLORS);
  if (varyDoor && rng() < 0.7) out.door = pick(rng, COMMERCIAL_DOOR_COLORS);
  return out;
}

const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

// Curated coastal siding / cladding pairs: [main paint, seam/rib shadow].
export const TRAILER_SIDING_SCHEMES = [
  ["#e8dfc6", "#9e9c82"], // warm cream
  ["#ccd6d1", "#8e9b91"], // coastal sage
  ["#d7e2e8", "#8fa4b0"], // pale sky
  ["#f0d8c8", "#b3907a"], // sun-faded peach
  ["#dce6ce", "#95a382"], // seafoam mint
  ["#ebe2bc", "#a89d72"], // buttery sand
  ["#e3d6dc", "#a38d97"], // dusty blush
  ["#d4d0c7", "#8f8c82"], // weathered putty
];

// Curated roof metal/shingle pairs: [main roof, seam/shadow].
export const TRAILER_ROOF_SCHEMES = [
  ["#686c62", "#463f35"], // weathered slate
  ["#aeb0a0", "#747c73"], // brushed tin
  ["#2e8a94", "#1f5a60"], // coastal teal
  ["#d68496", "#965464"], // faded Miami pink
  ["#5a7c9e", "#3c546e"], // harbor blue
  ["#8c5a44", "#5e3a2b"], // rusted terracotta
  ["#6a8a68", "#486046"], // moss green
  ["#c7b89c", "#8a7e67"], // warm sand
];

// Foundation skirt / cinderblock / brick pairs: [main, seam].
export const TRAILER_SKIRT_SCHEMES = [
  ["#aba68a", "#696e60"], // faded metal skirt
  ["#b8b0a0", "#7c776b"], // cinderblock gray
  ["#a86854", "#6e3f32"], // weathered red brick
  ["#c7b699", "#8c7d66"], // tan stucco block
  ["#7d8488", "#505659"], // slate metal skirt
];

// Shipping container corrugated paint pairs: [main, rib/shadow, roofTrim].
export const CONTAINER_COLOR_SCHEMES = [
  ["#4b8073", "#395e57", "#155e54"], // shipping teal
  ["#b85c38", "#7d3a20", "#6e2f18"], // rust orange
  ["#3e6b8e", "#284963", "#1e3a52"], // harbor blue
  ["#c9a042", "#8f6f28", "#73581d"], // sun-faded mustard
  ["#64734d", "#455035", "#354028"], // olive drab
  ["#9e4244", "#6c2a2c", "#541f21"], // oxblood red
  ["#7a848c", "#525a61", "#3e464d"], // industrial slate
  ["#d97a92", "#9e4d62", "#7d3a4c"], // retro coral pink
];

// Accent hues for awnings, doors, stripes, rugs, chairs, coolers, tents.
export const TRAILER_ACCENT_COLORS = [
  "#2e8a94", // coastal teal
  "#e88aa8", // flamingo pink
  "#2c6ea8", // gulfstream blue
  "#e07a2e", // sunset orange
  "#7a9e6a", // palm green
  "#c25a7e", // berry
  "#7a4a9e", // hibiscus purple
  "#d4a843", // mustard gold
  "#c23e3a", // faded red
  "#4c9ec2", // aqua
];

export const PATH_STONE_COLORS = ["#c8c0ae", "#b8b0a0", "#d4c4aa", "#9e9c92", "#c4a890"];
export const DRIVE_GRAVEL_COLORS = ["#9e9686", "#aba496", "#8c877c", "#b5a892"];
export const WOOD_TONES = [
  ["#9a7a54", "#6e5136"], // cedar
  ["#b08a5e", "#7a5b3a"], // honey pine
  ["#8c7d6b", "#5c5044"], // weathered driftwood
  ["#a86848", "#6e402a"], // redwood
];

// Optional props that may toggle off when no explicit `recipe.props[key]` override exists.
const OPTIONAL_PROP_CHANCE = {
  flamingoOrnament: 0.55,
  tireStack: 0.5,
  dogHouse: 0.45,
  clothesline: 0.55,
  trashBags: 0.55,
  wheelieBins: 0.65,
  pool: 0.5,
  shed: 0.6,
  dish: 0.65,
  stringLights: 0.72,
  cooler: 0.75,
  bbqGrill: 0.7,
  acUnit: 0.85,
  propaneTank: 0.85,
};

// Default authored palettes (used when seed <= 1 so existing baseline renders stay stable).
const DEFAULTS = {
  singleWide: {
    siding: ["#e8dfc6", "#9e9c82"], roof: ["#aeb0a0", "#747c73"], skirt: ["#aba68a", "#696e60"],
    stripe: "#7e9566", trim: "#d6c9a5", door: "#7a9e6a", awning: "#7a9e6a", rug: "#c25a7e",
    wood: ["#9a7a54", "#6e5136"], chair1: "#e8e4da", chair2: "#e88aa8", cooler: "#2c6ea8",
    shed: "#8a929c", tent: "#e07a2e", lotStyle: "grass", pathStyle: "steppingStones",
  },
  doubleWide: {
    siding: ["#ccd6d1", "#8e9b91"], roof: ["#686c62", "#463f35"], skirt: ["#989e91", "#627167"],
    stripe: "#799496", trim: "#c6c5a8", door: "#2c6ea8", awning: "#2c6ea8", rug: "#2e8a94",
    wood: ["#9a7a54", "#6e5136"], chair1: "#e8e4da", chair2: "#6ab8d8", cooler: "#c22a3a",
    shed: "#8a929c", tent: "#e07a2e", lotStyle: "grass", pathStyle: "narrowDrive",
  },
  gulfstream: {
    siding: ["#e1ddcc", "#a4a591"], roof: ["#d2d2c1", "#a0a18c"], skirt: ["#81877a", "#5d6157"],
    stripe: "#416c83", stripe2: "#b77845", trim: "#666c60", door: "#2c6ea8", awning: "#2c6ea8", rug: "#c25a7e",
    wood: ["#9a7a54", "#6e5136"], chair1: "#e07a2e", chair2: "#e8e4da", cooler: "#2c6ea8",
    shed: "#8a929c", tent: "#e07a2e", lotStyle: "grass", pathStyle: "gravelPath",
  },
  airstream: {
    siding: ["#b8c2bf", "#7d8c8b"], roof: ["#c9d0c8", "#a3aeaa"], skirt: ["#4b5653", "#363e3c"],
    stripe: "#5c7272", stripe2: "#aab8b1", trim: "#81928e", door: "#87928a", awning: "#e88aa8", rug: "#2e8a94",
    wood: ["#9a7a54", "#6e5136"], chair1: "#f2e39a", chair2: "#e88aa8", cooler: "#e88aa8",
    shed: "#8a929c", tent: "#e07a2e", lotStyle: "grass", pathStyle: "steppingStones",
  },
  classC: {
    siding: ["#dfd9cc", "#aeaa98"], roof: ["#d1cab7", "#9b9b87"], skirt: ["#545b57", "#383d3a"],
    stripe: "#6e587a", stripe2: "#a97482", trim: "#8b8775", door: "#7a4a9e", awning: "#7a4a9e", rug: "#5a626e",
    wood: ["#9a7a54", "#6e5136"], chair1: "#e8e4da", chair2: "#7a4a9e", cooler: "#2c6ea8",
    shed: "#8a929c", tent: "#e07a2e", lotStyle: "grass", pathStyle: "narrowDrive",
  },
  container: {
    siding: ["#4b8073", "#395e57", "#155e54"], roof: ["#155e54", "#0f423b"], skirt: ["#9a9284", "#6e685e"],
    stripe: "#e07a2e", trim: "#606655", door: "#e07a2e", awning: "#e07a2e", rug: "#2e8a94",
    wood: ["#b08a5e", "#6e5136"], chair1: "#e07a2e", chair2: "#e8e4da", cooler: "#1f7a6e",
    shed: "#8a929c", tent: "#e07a2e", lotStyle: "grass", pathStyle: "steppingStones",
  },
  teardrop: {
    siding: ["#d6caba", "#aa9f86"], roof: ["#bcc3b5", "#8b9688"], skirt: ["#a86145", "#7a4530"],
    stripe: "#a86145", trim: "#876d51", door: "#a36146", awning: "#e07a2e", rug: "#2e8a94",
    wood: ["#9a7a54", "#6e5136"], chair1: "#c25a3a", chair2: "#2e8a94", cooler: "#c22a3a",
    shed: "#8a929c", tent: "#e07a2e", lotStyle: "grass", pathStyle: "gravelPath",
  },
};

/**
 * Computes a complete, deterministic visual variation for a trailer home.
 * Same `seed` always yields the same colors, ground/path style, and props;
 * different seeds naturally produce distinct side-by-side homes.
 */
export function getTrailerVariation(seed = 1, variant = "singleWide") {
  const base = DEFAULTS[variant] || DEFAULTS.singleWide;
  const numericSeed = Math.floor(Number(seed)) || 1;
  const isDefault = numericSeed <= 1;
  const rng = createVariationRng(numericSeed * 2654435761 + variant.length * 97);

  if (isDefault) {
    return {
      isDefault: true,
      ...base,
      padColor: "#b8b0a0",
      driveColor: "#9e9686",
      stoneColor: "#c8c0ae",
      planterColor: "#a85a3a",
      shouldShowProp: () => true,
    };
  }

  const accent1 = pick(rng, TRAILER_ACCENT_COLORS);
  const accent2Pool = TRAILER_ACCENT_COLORS.filter((c) => c !== accent1);
  const accent2 = pick(rng, accent2Pool);
  const accent3 = pick(rng, TRAILER_ACCENT_COLORS.filter((c) => c !== accent1 && c !== accent2));

  const lotRoll = rng();
  // Most trailers sit directly on grass; occasionally a tight under-rig gravel pad.
  const lotStyle = lotRoll < 0.72 ? "grass" : "compactPad";

  const pathRoll = rng();
  // Variant-appropriate mix of stepping stones, narrow gravel path, narrow driveway, or bare grass.
  let pathStyle = "steppingStones";
  if (variant === "doubleWide" || variant === "classC") {
    pathStyle = pathRoll < 0.5 ? "narrowDrive" : pathRoll < 0.8 ? "steppingStones" : "gravelPath";
  } else if (variant === "teardrop") {
    pathStyle = pathRoll < 0.55 ? "grass" : pathRoll < 0.85 ? "gravelPath" : "steppingStones";
  } else if (variant === "container") {
    pathStyle = pathRoll < 0.5 ? "steppingStones" : pathRoll < 0.8 ? "gravelPath" : "narrowDrive";
  } else {
    pathStyle = pathRoll < 0.42 ? "steppingStones" : pathRoll < 0.7 ? "narrowDrive" : pathRoll < 0.9 ? "gravelPath" : "grass";
  }

  const siding = variant === "airstream"
    ? base.siding // Keep Airstream's iconic riveted aluminum body.
    : variant === "container"
      ? pick(rng, CONTAINER_COLOR_SCHEMES)
      : variant === "gulfstream" || variant === "classC"
        ? (rng() < 0.5 ? base.siding : pick(rng, TRAILER_SIDING_SCHEMES))
        : pick(rng, TRAILER_SIDING_SCHEMES);

  const roof = variant === "airstream"
    ? base.roof
    : variant === "container"
      ? [siding[2] || siding[1], siding[1]]
      : pick(rng, TRAILER_ROOF_SCHEMES);

  const skirt = pick(rng, TRAILER_SKIRT_SCHEMES);
  const wood = pick(rng, WOOD_TONES);

  // Pre-roll prop visibility deterministically per key so repeat calls match.
  const propRolls = new Map();
  const shouldShowProp = (key) => {
    if (!propRolls.has(key)) {
      const chance = OPTIONAL_PROP_CHANCE[key] ?? 1;
      propRolls.set(key, rng() < chance);
    }
    return propRolls.get(key);
  };

  return {
    isDefault: false,
    siding,
    roof,
    skirt,
    stripe: accent1,
    stripe2: accent2,
    trim: base.trim,
    door: accent1,
    awning: accent1,
    rug: accent2,
    wood,
    chair1: accent2,
    chair2: rng() < 0.5 ? "#e8e4da" : accent3,
    cooler: accent3,
    shed: pick(rng, ["#8a929c", "#9e9888", "#6e8a7e", "#9e7a68", "#7e8a9c"]),
    tent: accent1,
    lotStyle,
    pathStyle,
    padColor: pick(rng, DRIVE_GRAVEL_COLORS),
    driveColor: pick(rng, DRIVE_GRAVEL_COLORS),
    stoneColor: pick(rng, PATH_STONE_COLORS),
    planterColor: pick(rng, ["#a85a3a", "#8c7a66", "#5c7a6e", "#b87a4e"]),
    shouldShowProp,
  };
}
