import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { validateIslandMap } from "../../shared/island-map-schema.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { resolveGround } from "../../shared/ground-resolver.js";

const raw = JSON.parse(readFileSync(new URL("../../data/island-maps/vice-key-1.json", import.meta.url), "utf8"));

test("Vice Key grass paint survives save normalization without altering beach strokes", () => {
  const check = validateIslandMap(raw, "vice-key-1");
  expect(check.ok).toBe(true);
  expect(check.map.terrain.beachStrokes).toEqual(raw.terrain.beachStrokes);
  const types = check.map.terrain.beachStrokes.map(({ surface }) => surface);
  for (const type of ["turf-neat", "turf-worn", "turf-straw", "concrete"]) expect(types).toContain(type);
  const invalid = structuredClone(raw);
  invalid.terrain.beachStrokes.push({ radius: 2, erase: false, surface: "turf-unknown", points: [0, 0] });
  expect(validateIslandMap(invalid, "vice-key-1").ok).toBe(false);
});

test("neat and worn grass paint does not change collider or driveway data", () => {
  const unpainted = structuredClone(raw);
  unpainted.terrain.beachStrokes = unpainted.terrain.beachStrokes
    .filter(({ surface }) => !surface?.startsWith("turf-"));
  expect(buildIslandStaticLayout({ map: raw }).colliders)
    .toEqual(buildIslandStaticLayout({ map: unpainted }).colliders);
  expect(resolveGround(raw).driveways).toEqual(resolveGround(unpainted).driveways);
});
