import { readFileSync } from "node:fs";
import { expect, test } from "bun:test";
import { createWaterfrontActivity } from "../../game3d/waterfront-activity.js";
import { isOnLandOrBridge, isOnPier } from "../../shared/island-math.js";

const map = JSON.parse(readFileSync(new URL("../../data/island-maps/vice-key-1.json", import.meta.url), "utf8"));

test("two unobtrusive fishers stand on the Seagrape pier with rods and clear walk center", () => {
  const activity = createWaterfrontActivity("vice-key-1", map);
  const fishers = activity(-144.8, 63, 0);
  expect(fishers).toHaveLength(2);
  for (const npc of fishers) {
    expect(npc.pose).toBe("fish");
    expect(npc.sceneryProp).toBe("rod");
    expect(isOnPier(npc.x, npc.z, 0.65, map)).toBe(true);
    expect(Math.abs(npc.x + 144.8)).toBeGreaterThan(0.6);
    expect(npc.floorY).toBeCloseTo(-0.06);
  }
});

test("four Sundial visitors stay on dry ground/pier through their animation loops", () => {
  const activity = createWaterfrontActivity("vice-key-1", map);
  const initial = activity(58, 80, 0);
  expect(initial).toHaveLength(4);
  expect(initial.some((npc) => npc.sceneryProp === "board")).toBe(true);
  expect(activity(58, 80, 3000).find((npc) => npc.sceneryProp === "board").x)
    .not.toBe(initial.find((npc) => npc.sceneryProp === "board").x);
  for (let ms = 0; ms <= 12000; ms += 400) {
    for (const npc of activity(58, 80, ms)) {
      expect(isOnLandOrBridge(npc.x, npc.z, 0.65, map)).toBe(true);
      expect(Number.isFinite(npc.heading)).toBe(true);
      expect(npc.id.startsWith("waterfront_")).toBe(true);
    }
  }
});

test("distant, deleted, and off-island scenery does not allocate actors", () => {
  expect(createWaterfrontActivity("vice-key-1", map)(0, 0, 0)).toEqual([]);
  expect(createWaterfrontActivity("mangrove-bay-2", map)(-144.8, 63, 0)).toEqual([]);
  const withoutPier = {
    ...map,
    objects: map.objects.map((object) => object.id === "vk-coastal-pass-pier-1" ? { ...object, deleted: true } : object),
  };
  expect(createWaterfrontActivity("vice-key-1", withoutPier)(-144.8, 63, 0)).toEqual([]);
});
