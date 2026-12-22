// Small authored proportions for the repeat shop families. This changes the
// facade span and roof, not the entrance depth, footprint center, or lot scale.
const supported = new Set(["house:viceIceHouse", "house:viceLaurelBoutique", "house:fishStand"]);

export function normalizeShopMassing(assetType, value) {
  if (!supported.has(assetType) || !value || typeof value !== "object") return undefined;
  const width = Number.isFinite(value.width) ? Math.round(value.width * 1000) / 1000 : 1;
  const roof = Number.isFinite(value.roof) ? Math.round(value.roof * 1000) / 1000 : 0;
  const result = {};
  if (width >= 0.85 && width <= 1.12 && width !== 1) result.width = width;
  if (roof >= -0.25 && roof <= 0.55 && roof !== 0) result.roof = roof;
  return Object.keys(result).length ? result : undefined;
}

export function withShopMassing(recipe, assetType, value) {
  const massing = normalizeShopMassing(assetType, value);
  if (!recipe || !massing) return recipe;
  const key = recipe.archetype === "roadsideStand" ? "stand" : "commercial";
  const cfg = recipe[key];
  if (!cfg) return recipe;
  return {
    ...recipe,
    [key]: { ...cfg, width: cfg.width * (massing.width ?? 1) },
    shopMassing: { roof: massing.roof ?? 0, originalWidth: cfg.width },
  };
}
