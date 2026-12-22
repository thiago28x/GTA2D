import { describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { resolve } from "path";
import { NPC_PRESETS_BY_ID } from "../../npcs3d/presets.js";
import { districtAt } from "../../shared/island-zones.js";
import { NpcManager } from "../../shared/npc-manager.js";
import {
  NIGHT_CROWD_RATIO,
  NIGHT_WORKER_PRESET_IDS,
  SHADY_NIGHT_PRESET_IDS,
  classifyNightVenue,
  collectNightWorkerSpots,
  isNightTime,
  isShadyNightPreset,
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

  test("shady night presets exist and exclude normal daytime presets like beach_aunt", () => {
    expect(SHADY_NIGHT_PRESET_IDS.length).toBeGreaterThan(0);
    for (const id of SHADY_NIGHT_PRESET_IDS) {
      expect(NPC_PRESETS_BY_ID[id], id).toBeTruthy();
      expect(isShadyNightPreset(id)).toBe(true);
    }
    expect(isShadyNightPreset("beach_aunt")).toBe(false);
    expect(isShadyNightPreset("grandma_hat")).toBe(false);
    expect(isShadyNightPreset("heavy_tourist")).toBe(false);
    expect(isShadyNightPreset("bikini_coral")).toBe(false);
  });

  test("syncNightWorkers spawns only at night, caps civilians at 30% shady presets, and restores at dawn", () => {
    const map = JSON.parse(readFileSync(resolve(ROOT, "data/island-maps/vice-key-1.json"), "utf8"));
    const manager = new NpcManager({ map });
    // Seed a mix of normal daytime NPCs (including beach_aunt) and shady ones + 1 police
    const totalCivilians = 10;
    const daytimePresets = [
      "beach_aunt", "grandma_hat", "heavy_tourist", "resort_sunhat", "yoga_maya",
      "beach_aunt", "biker_heavy", "retro_rocker", "golfer_pro", "lifeguard_ray",
    ];
    for (const presetId of daytimePresets) {
      manager.spawnNpc({ presetId, routineId: "stroll", x: 0, z: 0 });
    }
    manager.spawnNpc({ presetId: "police_officer", routineId: "police_patrol", x: 0, z: 0 });
    const baseline = manager.npcs.length;

    expect(manager.syncNightWorkers(false)).toBe(0);
    expect(manager.npcs.length).toBe(baseline);

    const spawned = manager.syncNightWorkers(true);
    expect(spawned).toBeGreaterThan(0);
    const activeNightWorkers = manager.npcs.filter((n) => n.nightWorker);
    const activePolice = manager.npcs.filter((n) => n.routineId === "police_patrol");
    const activeCivilians = manager.npcs.filter(
      (n) => !n.nightWorker && n.routineId !== "police_patrol",
    );

    expect(activeNightWorkers.length).toBe(spawned);
    expect(activePolice.length).toBe(1);
    expect(activeCivilians.length).toBe(Math.round(totalCivilians * NIGHT_CROWD_RATIO));
    for (const npc of activeCivilians) {
      expect(isShadyNightPreset(npc.presetId)).toBe(true);
      expect(npc.presetId).not.toBe("beach_aunt");
    }

    // Calling again at night does not duplicate or shrink again
    expect(manager.syncNightWorkers(true)).toBe(0);
    expect(manager.npcs.length).toBe(spawned + activePolice.length + activeCivilians.length);

    // Dawn despawns only the night workers and restores the full daytime crowd + original presets
    const removed = manager.syncNightWorkers(false);
    expect(removed).toBe(spawned);
    expect(manager.npcs.length).toBe(baseline);
    expect(manager.npcs.filter((n) => n.nightWorker).length).toBe(0);
    expect(manager.npcs.filter((n) => n.presetId === "beach_aunt").length).toBe(2);
  });
});
