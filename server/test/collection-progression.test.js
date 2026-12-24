import { expect, test } from "bun:test";
import { collectionIds, collectionLevel, rotationId, nextRotation, upgrades, upgradeCost, previewUpgrade, MAX_RANK } from "../../shared/collection-progression.js";

test("six-hour UTC windows survive restarts and midnight", () => {
  const t = Date.UTC(2026, 11, 25);
  expect(nextRotation(t - 1)).toBe(t);
  expect(rotationId(t + 86400000) - rotationId(t)).toBe(4);
  expect(nextRotation(t)).toBe(t + 21600000);
});

test("recipes use playable items and scale through the rank cap", () => {
  for (const key of Object.keys(upgrades)) {
    let prior = 0;
    for (let i = 0; i < MAX_RANK; i++) {
      const cost = upgradeCost(key, i);
      for (const id of Object.keys(cost)) expect(collectionIds).toContain(id);
      const total = Object.values(cost).reduce((a,b) => a + b, 0);
      expect(total).toBeGreaterThan(prior);
      prior = total;
    }
    expect(upgradeCost(key, MAX_RANK)).toBeNull();
  }
  expect(collectionIds).not.toContain("holidayPostcard");
  expect(collectionIds).not.toContain("xmas-velvet-kiss");
});

test("shared hubcaps cannot pay twice and failures leave inventory intact", () => {
  const state = { ranks: {}, inventory: { hubcap: 3, sparkPlug: 5, goldenFlamingo: 1, seaGlass:5 } };
  const result = previewUpgrade(state, "motorhead", 0);
  expect(result.inventory.hubcap).toBe(0);
  expect(previewUpgrade(result, "capacity", 0)).toBeNull();
  expect(previewUpgrade(result, "motorhead", 0)).toBeNull();
  expect(previewUpgrade(state, "__proto__", 0)).toBeNull();
  expect(state.inventory.hubcap).toBe(3);
  expect(previewUpgrade(state, "capacity", 0).inventory.sparkPlug).toBe(5);
});

test("levels have increasing thresholds", () => {
  expect([0,99,100,399,400].map(collectionLevel)).toEqual([1,1,2,2,3]);
  expect(() => collectionLevel(-1)).toThrow();
});
