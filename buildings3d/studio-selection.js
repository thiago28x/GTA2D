// A street prop is a temporary overlay over the selected catalog item, not
// a recipe. Keep the base identity separate from the object actually visible.
export function buildingStudioKind(key) {
  if (key?.startsWith("rh:") || key?.startsWith("mb:")) return "harbor";
  if (key?.startsWith("pier:") || key?.startsWith("dock:")) return "dock";
  return "recipe";
}

export class BuildingStudioSelection {
  constructor(key) { this.selectPreset(key); }
  selectPreset(key) {
    this.baseKey = key || null;
    this.propId = null;
  }
  selectRandom() { this.selectPreset(null); }
  showProp(id) { this.propId = id; }
  clearProp() { this.propId = null; }
  get baseKind() { return buildingStudioKind(this.baseKey); }
  get kind() { return this.propId ? "prop" : this.baseKind; }
  get recipeKey() { return this.kind === "recipe" ? this.baseKey : null; }
  get parkingKey() { return this.recipeKey?.replace(/^detailed:/, "") || null; }
  get canSaveScale() { return !!this.recipeKey; }
  get canExportRecipe() { return this.kind === "recipe" || this.kind === "harbor"; }
}

export function editableBuildingSign(recipe) {
  if (recipe?.archetype === "roadsideStand" && recipe.stand) return { target: recipe.stand, fallback: "SHOP" };
  if (recipe?.archetype === "redbanMarina" && recipe.marina) return { target: recipe.marina, fallback: "REDBAN" };
  if (recipe?.archetype === "commercialHall" && recipe.commercial) return { target: recipe.commercial, fallback: "MARKET" };
  if (recipe?.archetype === "civicStation" && recipe.civic?.variant === "hospital") return { target: recipe.civic, fallback: "HOSPITAL" };
  // Police/fire are authored signs/crests, not the editable clinic label.
  return null;
}
