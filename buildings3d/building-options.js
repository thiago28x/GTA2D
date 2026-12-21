import { generateRecipeFromSeed } from "./recipes.js";

export const MAX_SHOP_SIGN_LENGTH = 24;

// Match the pixel alphabet used by storefront roof panels; never store raw markup.
export function normalizeShopSignText(value) {
  if (typeof value !== "string") return undefined;
  const text = value.slice(0, 256).normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/[‘’]/g, "'").toUpperCase().replace(/[^A-Z0-9 &'!-]+/g, " ")
    .replace(/\s+/g, " ").trim().slice(0, MAX_SHOP_SIGN_LENGTH).trimEnd();
  return text || undefined;
}

// Accent colors for middle-class homes: front door, shutters and awning.
// Index is stored on the map entry as `accent`; absent = the preset's own.
export const HOME_ACCENT_COLORS = [
  { name: "Coral", color: "#e4572e" },
  { name: "Teal", color: "#17877b" },
  { name: "Navy", color: "#2b4c7e" },
  { name: "Mustard", color: "#e0a81c" },
  { name: "Sage", color: "#7d9b6a" },
  { name: "Burgundy", color: "#7e2a3c" },
  { name: "Turquoise", color: "#1fa8b8" },
  { name: "Terracotta", color: "#c1663e" },
  { name: "Plum", color: "#6d3b8a" },
  { name: "Forest", color: "#2e6b3e" },
  { name: "Sky", color: "#5b9bd5" },
  { name: "Flamingo", color: "#ef7aa8" },
  { name: "Charcoal", color: "#3a3f44" },
  { name: "Crimson", color: "#b03030" },
];

export function accentAvailable(recipe) {
  return recipe?.category === "family";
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
  const accentIndex = accentAvailable(base) ? normalizeAccent(accent) : undefined;
  if (!props && !propOffsets && !signText && accentIndex === undefined) return base;
  const recipe = structuredClone(base);
  if (accentIndex !== undefined) {
    const { color } = HOME_ACCENT_COLORS[accentIndex];
    recipe.palette = { ...recipe.palette, door: color, shutter: color, awning: color };
    recipe.accentColor = color;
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
