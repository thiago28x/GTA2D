import { expect, test } from "bun:test";
import { readFileSync } from "fs";
import { resolve } from "path";
import { applyHeightBrushDab, resolveSculptMode } from "../../game3d/height-brush.js";
import { computeIslandBlocks, findBlockAt } from "../../game3d/block-fill.js";
import { createDefaultIslandMap, validateIslandMap } from "../../shared/island-map-schema.js";
import { baseLandHeight, hasTerrainGrade, landHeight, surfaceHeight } from "../../shared/island-math.js";

function flatIslandFixture() {
  const map = createDefaultIslandMap("vice-key-1");
  map.terrain.polygon = [[-120, -120], [120, -120], [120, 120], [-120, 120]];
  return map;
}

function hillIslandFixture() {
  const map = flatIslandFixture();
  map.terrain.elevationZones = [{ bounds: [-10, -10, 10, 10], height: 3.5, feather: 36 }];
  return map;
}

test("raise and lower brushes modify landHeight smoothly and persist through schema validation", () => {
  const map = flatIslandFixture();
  expect(hasTerrainGrade(map)).toBe(false);
  expect(landHeight(0, 0, map)).toBe(0);

  for (let i = 0; i < 4; i++) {
    const res = applyHeightBrushDab(map.terrain, { x: 0, z: 0, radius: 14, strength: 0.8, mode: "raise" });
    expect(res.changed).toBe(true);
    map.terrain.heightEdits = res.heightEdits;
  }

  expect(hasTerrainGrade(map)).toBe(true);
  const peak = landHeight(0, 0, map);
  const slope = landHeight(7, 0, map);
  const outside = landHeight(20, 0, map);
  expect(peak).toBeGreaterThan(2.0);
  expect(slope).toBeGreaterThan(0.2);
  expect(slope).toBeLessThan(peak);
  expect(outside).toBe(0);

  // Persist through JSON round-trip and schema validation.
  const check = validateIslandMap(JSON.parse(JSON.stringify(map)), "vice-key-1");
  expect(check.ok).toBe(true);
  expect(landHeight(0, 0, check.map)).toBeCloseTo(peak, 3);
  expect(surfaceHeight(0, 0, check.map)).toBeCloseTo(peak, 3);

  // Lowering clamps cleanly at 0 without leaving stray negative deltas.
  for (let i = 0; i < 12; i++) {
    const res = applyHeightBrushDab(map.terrain, { x: 0, z: 0, radius: 16, strength: 1.0, mode: "lower" });
    if (res.heightEdits) map.terrain.heightEdits = res.heightEdits;
    else delete map.terrain.heightEdits;
  }
  expect(landHeight(0, 0, map)).toBe(0);
  expect(hasTerrainGrade(map)).toBe(false);
});

test("flatten brush levels an existing elevationZone hill and Shift restores original terrain", () => {
  const map = hillIslandFixture();
  const originalPeak = landHeight(0, 0, map);
  expect(originalPeak).toBeGreaterThan(3.0);

  // Flatten directly down to 0 m across the hill center.
  for (let i = 0; i < 4; i++) {
    const res = applyHeightBrushDab(map.terrain, {
      x: 0, z: 0, radius: 18, strength: 1.0, mode: "flatten", targetHeight: 0,
    });
    expect(res.changed).toBe(true);
    map.terrain.heightEdits = res.heightEdits;
  }
  expect(landHeight(0, 0, map)).toBeCloseTo(0, 2);
  expect(landHeight(4, 4, map)).toBeCloseTo(0, 2);
  expect(baseLandHeight(0, 0, map)).toBeCloseTo(originalPeak, 3);

  // Shift + Flatten restores back toward the original hill.
  for (let i = 0; i < 6; i++) {
    const res = applyHeightBrushDab(map.terrain, {
      x: 0, z: 0, radius: 22, strength: 1.0, mode: "flatten", shift: true,
    });
    if (res.heightEdits) map.terrain.heightEdits = res.heightEdits;
    else delete map.terrain.heightEdits;
  }
  expect(landHeight(0, 0, map)).toBeCloseTo(originalPeak, 2);
});

test("smooth brush softens sharp height spikes while preserving flat ground", () => {
  const map = flatIslandFixture();
  map.terrain.heightEdits = { "0,0": 5.0 };
  const beforeCenter = landHeight(0, 0, map);
  const beforeNeighbor = landHeight(2, 0, map);
  expect(beforeCenter).toBeCloseTo(5.0, 2);
  expect(beforeNeighbor).toBeCloseTo(0, 2);

  const res = applyHeightBrushDab(map.terrain, { x: 0, z: 0, radius: 8, strength: 0.8, mode: "smooth" });
  expect(res.changed).toBe(true);
  map.terrain.heightEdits = res.heightEdits;

  expect(landHeight(0, 0, map)).toBeLessThan(beforeCenter);
  expect(landHeight(2, 0, map)).toBeGreaterThan(beforeNeighbor);
});

test("shoreline stays sealed at y = 0 when raising near the coast", () => {
  const map = flatIslandFixture();
  // Coastline edge is at x = 120. Paint right near the coast.
  for (let i = 0; i < 5; i++) {
    const res = applyHeightBrushDab(map.terrain, { x: 118, z: 0, radius: 10, strength: 1.0, mode: "raise" });
    if (res.heightEdits) map.terrain.heightEdits = res.heightEdits;
  }
  // At shoreline (shoreDistance <= 2m), height must remain 0 so shore walls never split.
  expect(landHeight(119.5, 0, map)).toBe(0);
  expect(landHeight(118.5, 0, map)).toBe(0);
  // Further inland, height rises smoothly.
  expect(landHeight(112, 0, map)).toBeGreaterThan(0.1);
});

test("islands 1 and 2 are flat at y = 0 and graded hills on other islands can be leveled cleanly", () => {
  for (const id of ["vice-key-1", "mangrove-bay-2"]) {
    const p = resolve(import.meta.dir, "..", "..", "data", "island-maps", `${id}.json`);
    const flatMap = validateIslandMap(JSON.parse(readFileSync(p, "utf8")), id).map;
    expect(hasTerrainGrade(flatMap)).toBe(false);
    expect(landHeight(0, 0, flatMap)).toBe(0);
  }

  const mapPath = resolve(import.meta.dir, "..", "..", "data", "island-maps", "coral-heights-5.json");
  const map = validateIslandMap(JSON.parse(readFileSync(mapPath, "utf8")), "coral-heights-5").map;
  const zone = map.terrain.elevationZones[0];
  const cx = (zone.bounds[0] + zone.bounds[2]) / 2;
  const cz = (zone.bounds[1] + zone.bounds[3]) / 2;
  expect(landHeight(cx, cz, map)).toBeGreaterThan(1.0);

  for (let i = 0; i < 4; i++) {
    const res = applyHeightBrushDab(map.terrain, {
      x: cx, z: cz, radius: 28, strength: 1.0, mode: "flatten", targetHeight: 0,
    });
    if (res.heightEdits) map.terrain.heightEdits = res.heightEdits;
  }
  expect(landHeight(cx, cz, map)).toBeCloseTo(0, 2);
  expect(validateIslandMap(map, "coral-heights-5").ok).toBe(true);
});

test("resolveSculptMode maps Shift modifiers properly", () => {
  expect(resolveSculptMode("raise", false)).toBe("raise");
  expect(resolveSculptMode("raise", true)).toBe("lower");
  expect(resolveSculptMode("lower", false)).toBe("lower");
  expect(resolveSculptMode("lower", true)).toBe("raise");
  expect(resolveSculptMode("flatten", false)).toBe("flatten");
  expect(resolveSculptMode("flatten", true)).toBe("restore");
  expect(resolveSculptMode("smooth", false)).toBe("smooth");
  expect(resolveSculptMode("smooth", true)).toBe("restore");
});

test("concrete and asphalt surface strokes validate, normalize, and reject invalid surfaces", () => {
  const map = flatIslandFixture();
  map.terrain.beachStrokes = [
    { radius: 8, erase: false, points: [0, 0, 12, 0] },
    { radius: 10, erase: false, surface: "concrete", points: [-20, -10, 20, -10] },
    { radius: 6, erase: false, surface: "asphalt", points: [5, 15] },
    { radius: 6, erase: true, surface: "concrete", points: [0, -10] },
  ];
  const check = validateIslandMap(JSON.parse(JSON.stringify(map)), "vice-key-1");
  expect(check.ok).toBe(true);
  expect(check.map.terrain.beachStrokes).toEqual([
    { radius: 8, erase: false, points: [0, 0, 12, 0] },
    { radius: 10, erase: false, surface: "concrete", points: [-20, -10, 20, -10] },
    { radius: 6, erase: false, surface: "asphalt", points: [5, 15] },
    { radius: 6, erase: true, surface: "concrete", points: [0, -10] },
  ]);

  const bad = flatIslandFixture();
  bad.terrain.beachStrokes = [{ radius: 8, erase: false, surface: "lava", points: [0, 0] }];
  expect(validateIslandMap(bad, "vice-key-1").ok).toBe(false);
});

test("polygon surface strokes validate and Fill Block finds Mangrove Bay Hospital block", () => {
  const mapPath = resolve(import.meta.dir, "..", "..", "data", "island-maps", "mangrove-bay-2.json");
  const map = validateIslandMap(JSON.parse(readFileSync(mapPath, "utf8")), "mangrove-bay-2").map;
  const blocks = computeIslandBlocks(map);
  expect(blocks.length).toBeGreaterThan(5);

  const hospital = map.objects.find(o => /hospital/i.test(o.name || o.id || ""));
  expect(hospital).toBeTruthy();
  const block = findBlockAt(hospital.pos[0], hospital.pos[2], map);
  expect(block).toBeTruthy();
  expect(block.length).toBeGreaterThanOrEqual(4);

  const polyStroke = {
    shape: "polygon",
    erase: false,
    surface: "concrete",
    points: block.flat(),
  };
  map.terrain.beachStrokes = [...(map.terrain.beachStrokes ?? []), polyStroke];
  const check = validateIslandMap(JSON.parse(JSON.stringify(map)), "mangrove-bay-2");
  expect(check.ok).toBe(true);
  expect(check.map.terrain.beachStrokes.at(-1)).toEqual(polyStroke);
});
