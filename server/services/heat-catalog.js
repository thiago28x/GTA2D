import { SLOTS } from "../../auto-shop/catalog.js";

// Register other permanent items here using category:item identifiers.
const prices = { decal: 300, neon: 500, vinyl: 800 };
export const heatCatalog = new Map();
for (const slot of SLOTS) {
  if (!Object.hasOwn(prices, slot.id)) continue;
  for (const part of slot.options) {
    if (part.premium) {
      const id=slot.id+":"+part.id;
      // One entry cosmetic fits the existing 200 HEAT starter pack. Other
      // decals remain 300; neon/vinyl and houses retain prestige pricing.
      heatCatalog.set(id,id==="decal:vice-flamingo"?200:prices[slot.id]);
    }
  }
}
