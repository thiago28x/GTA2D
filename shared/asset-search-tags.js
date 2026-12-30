// Curated functional search tags for buildings whose authored display names
// hide what they do (e.g. "Citrus Clippers" is a barber shop, "Afterhours
// Customs" is the mod shop). Keyed by assetType, never by display name, so
// renaming a placement in the map never breaks search. Keep this list small:
// only add types where the name/use mismatch is genuinely hard to guess.
export const ASSET_SEARCH_TAGS = Object.freeze({
  "house:barberShop":          Object.freeze(["barber", "hair", "haircut", "salon", "stylist", "clippers"]),
  "house:afterhoursCustoms":   Object.freeze(["mod shop", "mod", "customs", "tuning", "upgrade", "car customization", "auto shop"]),
  "house:hardwareStore":       Object.freeze(["hardware", "tools", "tool supply"]),
  "house:surfShop":            Object.freeze(["surf", "surfboard", "board shop", "wetsuit"]),
  "house:viceNetMarket":       Object.freeze(["fish market", "seafood", "daily catch"]),
  "house:three_sips":          Object.freeze(["coffee", "cafe", "espresso"]),
  "house:brain_freeze_bureau": Object.freeze(["ice cream", "sherbet", "frozen treats"]),
  "house:splitDecisionLanes":  Object.freeze(["bowling", "bowling alley"]),
  "house:velvetHour":          Object.freeze(["bar", "nightclub", "jazz"]),
  "house:rh-taproom":          Object.freeze(["bar", "taproom", "pub"]),
  "house:rh-chop":             Object.freeze(["chop shop", "auto wreck", "scrapyard"]),
  "house:rh-parts":            Object.freeze(["auto parts", "car parts"]),
});

const NO_TAGS = Object.freeze([]);

export function assetSearchTags(assetType) {
  return ASSET_SEARCH_TAGS[assetType] ?? NO_TAGS;
}
