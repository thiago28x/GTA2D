import { describe, expect, test } from "bun:test";
import {
  ZONE_BY_ID,
  emptyZones,
  normalizeZones,
  paintZoneCells,
  zoneAt,
  zoneCellCount,
} from "../../shared/island-zones.js";
import { createDefaultIslandMap, normalizeIslandMap, validateIslandMap } from "../../shared/island-map-schema.js";

describe("island zoning brush grid", () => {
  test("paint, sample, repaint and erase cells", () => {
    const zones = emptyZones();
    const changed = paintZoneCells(zones, 0, 0, 16, "rich");
    expect(changed).toBeGreaterThan(0);
    expect(zoneAt(zones, 0, 0)).toBe("rich");
    expect(zoneAt(zones, 100, 100)).toBeNull();

    // Repainting the same area with another zone replaces it.
    paintZoneCells(zones, 0, 0, 16, "trailer");
    expect(zoneAt(zones, 0, 0)).toBe("trailer");

    // Erase removes cells.
    const before = zoneCellCount(zones);
    const erased = paintZoneCells(zones, 0, 0, 16, null);
    expect(erased).toBe(before);
    expect(zoneCellCount(zones)).toBe(0);
    expect(zoneAt(zones, 0, 0)).toBeNull();
  });

  test("every zone maps to a road auto-populate mode", () => {
    for (const zone of Object.values(ZONE_BY_ID)) {
      expect(["residential", "commerce"]).toContain(zone.mode);
    }
    expect(ZONE_BY_ID.rich.mode).toBe("residential");
    expect(ZONE_BY_ID.trailer.mode).toBe("residential");
    expect(ZONE_BY_ID.hotels.mode).toBe("commerce");
    expect(ZONE_BY_ID.shops.mode).toBe("commerce");
  });

  test("normalizeZones drops junk and empty grids", () => {
    expect(normalizeZones(null)).toBeNull();
    expect(normalizeZones({ cell: 8, cells: {} })).toBeNull();
    expect(normalizeZones({ cells: { "0,0": "nope", bad: "rich", "999,0": "rich" } })).toBeNull();
    const zones = normalizeZones({ cell: 8, cells: { "0,0": "rich", "1,-2": "hotels", "2,2": "junk" } });
    expect(zones.cells).toEqual({ "0,0": "rich", "1,-2": "hotels" });
  });

  test("zones survive island map normalize/validate round-trip", () => {
    const map = createDefaultIslandMap();
    map.zones = { cell: 8, cells: { "0,0": "rich", "-3,2": "trailer" } };
    const normalized = normalizeIslandMap(map);
    expect(normalized.zones.cells).toEqual({ "0,0": "rich", "-3,2": "trailer" });

    const check = validateIslandMap(map);
    expect(check.ok).toBe(true);
    expect(check.map.zones.cells["0,0"]).toBe("rich");

    // Unpainted maps stay without a zones field.
    expect(normalizeIslandMap(createDefaultIslandMap()).zones).toBeUndefined();
    expect(validateIslandMap({ ...createDefaultIslandMap(), zones: "rich" }).ok).toBe(false);
  });
});
