import { describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { resolve } from "path";
import { NPC_PRESETS_BY_ID } from "../../npcs3d/presets.js";
import { districtAt } from "../../shared/island-zones.js";
import { NpcManager } from "../../shared/npc-manager.js";
import {
  NIGHT_WORKER_PRESET_IDS,
  classifyNightVenue,
  collectNightWorkerSpots,
  isNightTime,
} from "../../shared/night-workers.js";

const ROOT = resolve(import.meta.dir, "../..");

describe("night workers", () => {
  test("all presets are glam girls carrying a purse and wearing a dress or mini-skirt", () => {
    expect(NIGHT_WORKER_PRESET_IDS.length).toBeGreaterThan(0);
    for (const id of NIGHT_WORKER_PRESET_IDS) {
      const preset = NPC_PRESETS_BY_ID[id];
      expect(preset, id).toBeTruthy();
      expect(preset.body).toBe("glam");
      expect(typeof preset.handbagColor).toBe("string");
      expect(preset.handbagColor.length).toBeGreaterThan(0);
      expect(
        preset.topStyle === "dress" ||
          preset.topStyle === "sundress" ||
          preset.bottomStyle === "miniSkirt" ||
          preset.bottomStyle === "skirt",
      ).toBe(true);
    }
  });

  test("isNightTime matches the day/night cycle boundaries", () => {
    expect(isNightTime(0)).toBe(true); // midnight
    expect(isNightTime(0.1)).toBe(true); // ~2:24 AM
    expect(isNightTime(0.9)).toBe(true); // ~9:36 PM
    expect(isNightTime(0.25)).toBe(false); // 6:00 AM
    expect(isNightTime(0.5)).toBe(false); // noon
    expect(isNightTime(0.75)).toBe(false); // 6:00 PM
    expect(isNightTime(NaN)).toBe(false);
  });

  test("classifyNightVenue matches clubs, parking, and suspicious spots without false positives", () => {
    expect(classifyNightVenue("house:rh-club")).toBe("club");
    expect(classifyNightVenue("house:midnightBar")).toBe("club");
    expect(classifyNightVenue("house:neonBar")).toBe("club");
    expect(classifyNightVenue("house:parkingSmall")).toBe("parking");
    expect(classifyNightVenue("house:enclosedGaragePublic")).toBe("parking");
    expect(classifyNightVenue("house:rh-pawn")).toBe("suspicious");
    expect(classifyNightVenue("house:afterhoursCustoms")).toBe("suspicious");
    expect(classifyNightVenue("house:barberShop")).toBeNull();
    expect(classifyNightVenue("house:rh-barge")).toBeNull();
    expect(classifyNightVenue("barrel")).toBeNull();
  });

  test("vice-key-1 spots include clubs/poor areas and never rich areas", () => {
    const map = JSON.parse(readFileSync(resolve(ROOT, "data/island-maps/vice-key-1.json"), "utf8"));
    const manager = new NpcManager({ map });
    const spots = collectNightWorkerSpots({
      map,
      sidewalkNodes: manager.network.nodes,
    });

    expect(spots.length).toBeGreaterThan(0);
    expect(spots.some((s) => s.kind === "club")).toBe(true);
    expect(spots.some((s) => s.kind === "poor_area")).toBe(true);
    for (const spot of spots) {
      expect(districtAt(map.zones, spot.x, spot.z)).not.toBe("housing-rich");
    }
  });

  test("syncNightWorkers spawns only at night and cleans up at dawn", () => {
    const map = JSON.parse(readFileSync(resolve(ROOT, "data/island-maps/vice-key-1.json"), "utf8"));
    const manager = new NpcManager({ map });
    const baseline = manager.spawnDefaultPopulation({ strollers: 3, police: 1, drivers: 0 }).length;

    expect(manager.syncNightWorkers(false)).toBe(0);
    expect(manager.npcs.length).toBe(baseline);

    const spawned = manager.syncNightWorkers(true);
    expect(spawned).toBeGreaterThan(0);
    expect(manager.npcs.length).toBe(baseline + spawned);
    expect(manager.npcs.filter((n) => n.nightWorker).length).toBe(spawned);

    // Calling again at night does not duplicate
    expect(manager.syncNightWorkers(true)).toBe(0);
    expect(manager.npcs.length).toBe(baseline + spawned);

    // Dawn despawns only the night workers
    const removed = manager.syncNightWorkers(false);
    expect(removed).toBe(spawned);
    expect(manager.npcs.length).toBe(baseline);
    expect(manager.npcs.filter((n) => n.nightWorker).length).toBe(0);
  });
});
