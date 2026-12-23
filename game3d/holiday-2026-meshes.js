import { holiday2026Asset } from "../shared/holiday-2026-catalog.js";

// Lazy-load one group at a time. The preview does not import any seasonal art
// into normal game streams, prices, map population or player cosmetics.
export async function buildHoliday2026Mesh(id) {
  const asset=holiday2026Asset(id);
  if(!asset)throw Error("Unknown Christmas ’26 asset: "+id);
  switch(asset.module) {
    case "exotics": return (await import("../cars3d/holiday-exotics.js")).buildHolidayExotic(id);
    case "classics": return (await import("../cars3d/holiday-classics.js")).buildHolidayClassic(id);
    case "mansion": return (await import("../buildings3d/archetypes/holiday-mansion.js")).buildHolidayMansion();
    case "homes": return (await import("../buildings3d/archetypes/holiday-homes.js")).buildHolidayHome(id);
    case "dresses": return (await import("../npcs3d/holiday-dresses.js")).buildHolidayDress(id);
    default: throw Error("Unknown asset module");
  }
}
