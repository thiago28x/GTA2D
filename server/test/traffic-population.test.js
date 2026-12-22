import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  computeTrafficShares, solveTrafficWeight,
} from "../../shared/traffic-population.js";
import {
  readTrafficOverrides, saveTrafficOverrides,
} from "../traffic-population-store.js";

const buckets = [
  { zoneId: "housing-rich", weight: 0.6 },
  { zoneId: "housing-budget", weight: 0.4 },
];
// a: everywhere weight 10; b: rich only weight 5; c: enableable, rich only.
const weightFor = (id, trialWeight, zoneId) => {
  const rarity = trialWeight ?? { a: 10, b: 5, c: 0 }[id];
  if (!(rarity > 0)) return 0;
  if ((id === "b" || id === "c") && zoneId !== "housing-rich") return 0;
  return rarity;
};

describe("traffic population math", () => {
  test("shares sum to 1 and respect zones", () => {
    const shares = computeTrafficShares(["a", "b", "c"], buckets, (id, zoneId) =>
      weightFor(id, null, zoneId));
    expect(shares.get("a") + shares.get("b") + shares.get("c")).toBeCloseTo(1, 10);
    expect(shares.get("b")).toBeCloseTo(0.6 * (5 / 15), 10);
    expect(shares.get("c")).toBe(0);
  });

  test("solver hits target share for an existing and an added car", () => {
    for (const [id, target] of [["a", 0.5], ["c", 0.02], ["b", 0.3]]) {
      const weight = solveTrafficWeight(["a", "b", "c"], id, target, buckets, weightFor);
      const shares = computeTrafficShares(["a", "b", "c"], buckets, (otherId, zoneId) =>
        weightFor(otherId, otherId === id ? weight : null, zoneId));
      expect(shares.get(id)).toBeCloseTo(target, 3);
    }
    expect(solveTrafficWeight(["a"], "a", 0, buckets, weightFor)).toBe(0);
  });
});

describe("traffic overrides store", () => {
  const dir = mkdtempSync(join(tmpdir(), "traffic-pop-"));
  const path = join(dir, "overrides.js");
  writeFileSync(path, "// Traffic population overrides authored in cars.html (Map 1 Traffic Population).\n"
    + "// { vehicleId: { weight, traffic? } } — weight replaces rarityWeight for\n"
    + "// ambient traffic only; traffic:true also grants traffic eligibility to a\n"
    + "// vehicle that is not in the traffic pool.\nexport default {};\n");

  test("saves and reads back overrides", () => {
    const result = saveTrafficOverrides(path, {
      kittTransAm: { weight: 2.5, traffic: true },
      redHatchback: { weight: 0 },
    });
    expect(result.status).toBe(200);
    expect(readTrafficOverrides(path)).toEqual({
      kittTransAm: { weight: 2.5, traffic: true },
      redHatchback: { weight: 0 },
    });
    expect(readFileSync(path, "utf8")).toContain("kittTransAm");
  });

  test("rejects boats, planes and bad weights; famous cars allowed", () => {
    expect(saveTrafficOverrides(path, {
      deloreanTimeMachine: { weight: 1, traffic: true },
    }).status).toBe(200);
    for (const bad of [
      { speedboat: { weight: 1, traffic: true } },
      { helicopter: { weight: 1 } },
      { kittTransAm: { weight: -1, traffic: true } },
      { nope: { weight: 1 } },
    ]) {
      expect(saveTrafficOverrides(path, bad).status).toBe(400);
    }
  });
});
