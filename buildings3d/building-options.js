import { generateRecipeFromSeed } from "./recipes.js";
import { createVariationRng } from "./variations.js";
import { luxuryEstateSpec } from "../shared/luxury-estates.js";
import { suburbanLayout } from "../shared/florida-suburban.js";

export function curatedHomePalettes(recipe) {
  return recipe?.archetype === "floridaSuburban"
    ? suburbanLayout(recipe)?.palettes : luxuryEstateSpec(recipe)?.palettes;
}

function withHomePalette(recipe, palette) {
  return { ...recipe, palette: { ...recipe.palette, ...palette, roofTrim: palette.trim ?? recipe.palette.roofTrim } };
}

export function seedCuratedHome(recipe, seed) {
  const palettes = curatedHomePalettes(recipe);
  if (!palettes) return recipe;
  const roll = createVariationRng((seed >>> 0) + (recipe.seed ?? 0));
  const i = seed > 1 ? Math.floor(roll() * palettes.length) : 0;
  return { ...withHomePalette(recipe, palettes[i]), seed };
}

function accentPalettes(recipe) {
  const manual = recipe?.archetype === "floridaSuburban" ? suburbanLayout(recipe)?.accentPalettes : null;
  return manual ?? curatedHomePalettes(recipe);
}

export function homeAccentOptions(recipe) {
  return accentPalettes(recipe) ?? HOME_ACCENT_COLORS;
}

export const MAX_SHOP_SIGN_LENGTH = 24;

// Match the pixel alphabet used by storefront roof panels; never store raw markup.
export function normalizeShopSignText(value) {
  if (typeof value !== "string") return undefined;
  const text = value.slice(0, 256).normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/[‘’]/g, "'").toUpperCase().replace(/[^A-Z0-9 &'!-]+/g, " ")
    .replace(/\s+/g, " ").trim().slice(0, MAX_SHOP_SIGN_LENGTH).trimEnd();
  return text || undefined;
}

// Accent colors for middle-class homes: wall + wing paint, with the front
// door, shutters and awning in the matching detail color. Index is stored
// on the map entry as `accent`; absent = the preset's own colors.
export const HOME_ACCENT_COLORS = [
  { name: "Coral", wall: "#f2c4a7", wing: "#f6d3ba", color: "#e4572e" },
  { name: "Teal", wall: "#b7ddd2", wing: "#cde8de", color: "#17877b" },
  { name: "Navy", wall: "#b4c6dc", wing: "#c9d7e8", color: "#2b4c7e" },
  { name: "Mustard", wall: "#f0dcab", wing: "#f5e7c2", color: "#c98f10" },
  { name: "Sage", wall: "#c9dcb9", wing: "#dae8cc", color: "#5d7d47" },
  { name: "Burgundy", wall: "#e0bdbd", wing: "#ecd0d0", color: "#7e2a3c" },
  { name: "Turquoise", wall: "#b5e2e8", wing: "#cdeef2", color: "#128a99" },
  { name: "Terracotta", wall: "#eabfa3", wing: "#f2d2ba", color: "#b4532a" },
  { name: "Plum", wall: "#d8c6e6", wing: "#e6daf0", color: "#6d3b8a" },
  { name: "Forest", wall: "#bcd8c0", wing: "#d2e6d4", color: "#2e6b3e" },
  { name: "Sky", wall: "#bcd8f0", wing: "#d2e6f6", color: "#3d7ab5" },
  { name: "Flamingo", wall: "#f4cdd9", wing: "#f9dee7", color: "#d95584" },
  { name: "Charcoal", wall: "#c9ccce", wing: "#dbddde", color: "#3a3f44" },
  { name: "Crimson", wall: "#eac4bc", wing: "#f2d6cf", color: "#b03030" },
];

export function accentAvailable(recipe) {
  return recipe?.category === "family" || recipe?.category === "stilt" || Boolean(luxuryEstateSpec(recipe));
}

export function normalizeAccent(value) {
  return Number.isInteger(value) && value >= 0 && value < HOME_ACCENT_COLORS.length
    ? value : undefined;
}

export function randomBuildingSeed() {
  return Math.floor(1 + Math.random() * 99998);
}

export const PROP_NAMES = {
  impoundYard: "Impound yard",
  sideWing: "Side wing", carport: "Carport", doorAwning: "Awning", shutteredBay: "Shutters",
  acUnit: "AC unit", skylight: "Skylight", chimney: "Chimney", tvAntenna: "Antenna",
  roofVent: "Roof vent", waterTank: "Water tank", mailbox: "Mailbox", pottedShrubs: "Shrubs",
  yardBase: "Yard base", awning: "Awning", dish: "Satellite dish", pool: "Pool & float",
  dogHouse: "Doghouse", propaneTank: "Propane tank", lawnChair: "Lawn chairs", cooler: "Cooler",
  clothesline: "Clothesline", stringLights: "String lights", tireStack: "Tires", shed: "Shed",
  bbqGrill: "BBQ grill", wheelieBins: "Bins", trashBags: "Trash bags", flamingoOrnament: "Flamingos",
};

export function buildingOptions(recipe, trailerProps) {
  if (!recipe) return {};
  const options = { ...trailerProps };
  const features = recipe.features || {};
  const add = (...keys) => {
    for (const key of keys) options[key] = !!features[key];
  };
  switch (recipe.archetype || "bungalow") {
    case "civicStation":
      if (recipe.civic?.variant === "police") add("impoundYard");
      break;
    case "bungalow":
      for (const key of ["sideWing", "carport"]) {
        if (recipe[key]) options[key] = !!recipe[key].enabled;
      }
      add("doorAwning", "shutteredBay", "acUnit", "chimney", "tvAntenna", "waterTank",
          "roofVent", "pottedShrubs", "yardBase");
      if (options.yardBase && options.carport) add("mailbox");
      if (options.sideWing) add("skylight");
      break;
    case "porchCottage":
      if (recipe.cottage.variant === "farmhouse") add("chimney");
      else add("doorAwning", "acUnit", "tvAntenna");
      add("roofVent", "yardBase");
      break;
    case "stiltHouse":
      add("acUnit", "roofVent", "yardBase");
      if (!["jakeBlue", "bayouCabin"].includes(recipe.stilt.variant)) add("skylight");
      break;
    case "mobileHome":
      for (const key of ["acUnit", "roofVent", "waterTank", "mailbox"]) {
        options[key] = recipe.props?.[key] !== false;
      }
      break;
    case "roadsideStand": add("doorAwning", "yardBase"); break;
    case "redbanMarina": options.yardBase = features.yardBase !== false; break;
  }
  if (recipe.details && "roofAntenna" in recipe.details) options.tvAntenna = recipe.details.roofAntenna;
  return options;
}

// Keep overrides separate from the preset so neighboring instances stay independent.
export function withBuildingProps(base, props, propOffsets, shopSignText, accent) {
  const signText = normalizeShopSignText(shopSignText);
  const index = accentAvailable(base) ? normalizeAccent(accent) : undefined;
  const accentIndex = index !== undefined && index < homeAccentOptions(base).length ? index : undefined;
  if (!props && !propOffsets && !signText && accentIndex === undefined) return base;
  const recipe = structuredClone(base);
  if (accentIndex !== undefined) {
    const curated = accentPalettes(base);
    if (curated) {
      recipe.palette = withHomePalette(recipe, curated[accentIndex]).palette;
    } else {
      const { wall, wing, color } = HOME_ACCENT_COLORS[accentIndex];
      recipe.palette = { ...recipe.palette, wall, wing, door: color, shutter: color, awning: color };
      recipe.accentColor = color;
    }
  }
  if (signText) recipe.shopSignText = signText;
  recipe.propOffsets = propOffsets;
  if (!props) return recipe;
  recipe.props = props;
  for (const [key, value] of Object.entries(props)) {
    if (key === "sideWing" || key === "carport") {
      if (recipe[key]) recipe[key].enabled = value;
    } else if (key === "tvAntenna" && recipe.details && "roofAntenna" in recipe.details) {
      recipe.details.roofAntenna = value;
    } else {
      (recipe.features ??= {})[key] = value;
    }
  }
  return recipe;
}

export function lotRecipe(base, entry) {
  const recipe = entry?.randomBuildingSeed
    ? generateRecipeFromSeed(entry.randomBuildingSeed, null)
    : structuredClone(base);
  if (!entry?.randomBuildingSeed && recipe.features) recipe.features.yardBase = false;
  return withBuildingProps(recipe, entry?.buildingProps, entry?.propOffsets, entry?.shopSignText, entry?.accent);
}
