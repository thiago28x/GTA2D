import { describe, expect, test } from "bun:test";
import {
  ROAD_TYPE_LIST,
  SIDEWALK_STYLE_LIST,
  MEDIAN_STYLE_LIST,
  createRoadPath,
  seedRoadPathsFromLegacy,
  sampleRoadCurve,
  computeRoadIntersections,
  getRoadTypeSpec,
} from "../../shared/road-network.js";
import { createDefaultIslandMap, validateIslandMap } from "../../shared/island-map-schema.js";

describe("Editable road network schema, curves & intersections", () => {
  test("seeds Vice Key legacy layout into editable boulevard & suburb paths", () => {
    const map = createDefaultIslandMap("vice-key-1");
    const seeded = seedRoadPathsFromLegacy(map);
    expect(seeded.length).toBe(9); // main + south + north + 6 cross streets
    const main = seeded.find((r) => r.id === "road-main-boulevard");
    expect(main).toBeTruthy();
    expect(main.type).toBe("boulevard");
    expect(main.median).toBe("planter");
    expect(main.points.length).toBeGreaterThanOrEqual(5);
  });

  test("samples organic Catmull-Rom curves and detects crossings + T-junctions", () => {
    const main = createRoadPath({
      id: "r-main",
      type: "boulevard",
      smooth: true,
      points: [[-60, -6], [-20, 4], [20, -4], [60, 6]],
    });
    const branch = createRoadPath({
      id: "r-branch",
      type: "dirt",
      smooth: true,
      points: [[0, 0], [5, 22], [18, 34]],
    });
    const cross = createRoadPath({
      id: "r-cross",
      type: "suburb",
      smooth: false,
      points: [[-20, -30], [-20, 30]],
    });

    const sampled = [main, branch, cross].map((r) => ({
      id: r.id,
      type: r.type,
      width: r.type === "boulevard" ? 12.2 : r.type === "dirt" ? 4.6 : 7.0,
      crosswalks: r.crosswalks,
      samples: sampleRoadCurve(r.points, r.smooth, 4.0),
    }));

    expect(sampled[0].samples.length).toBeGreaterThan(20);
    const junctions = computeRoadIntersections(sampled);
    expect(junctions.length).toBeGreaterThanOrEqual(2);
    // Cross street intersection around x=-20 should have 4 departing arms
    const fourWay = junctions.find((jc) => Math.abs(jc.x - -20) < 6);
    expect(fourWay).toBeTruthy();
    expect(fourWay.arms.length).toBeGreaterThanOrEqual(3);
  });

  test("beach sand track is a narrow unpaved variant of the dirt road", () => {
    const sand = getRoadTypeSpec("sand");
    const dirt = getRoadTypeSpec("dirt");
    expect(sand.width).toBeLessThan(dirt.width);
    expect(sand.surface).toBe("sand");
    expect(sand.lineStyle).toBe(dirt.lineStyle);
    expect(sand.lanes).toBe(1);
    expect(sand.defaultSidewalk).toBe("none");
  });

  test("validates and normalizes all road types, sidewalks, and medians in island map schema", () => {
    const map = createDefaultIslandMap("mangrove-bay-2");
    map.roads.paths = ROAD_TYPE_LIST.map((spec, idx) =>
      createRoadPath({
        id: `road-${spec.id}`,
        name: spec.label,
        type: spec.id,
        sidewalk: SIDEWALK_STYLE_LIST[idx % SIDEWALK_STYLE_LIST.length].id,
        median: MEDIAN_STYLE_LIST[idx % MEDIAN_STYLE_LIST.length].id,
        crosswalks: idx % 2 === 0,
        poles: idx % 2 === 1,
        smooth: true,
        points: [[-40 + idx * 10, -20], [0 + idx * 10, 0], [40 + idx * 10, 20]],
      })
    );

    const okCheck = validateIslandMap(map, "mangrove-bay-2");
    expect(okCheck.ok).toBe(true);
    expect(okCheck.map.roads.paths.length).toBe(ROAD_TYPE_LIST.length);
    expect(okCheck.map.roads.paths.map((r) => r.type)).toEqual(ROAD_TYPE_LIST.map((t) => t.id));

    const badMap = structuredClone(map);
    badMap.roads.paths = [{ id: "bad", type: "invalid_type", points: [[0, 0]] }];
    const badCheck = validateIslandMap(badMap, "mangrove-bay-2");
    expect(badCheck.ok).toBe(false);
    expect(badCheck.errors.length).toBeGreaterThan(0);
  });
});
