import { describe, expect, test } from "bun:test";
import { REGIONS } from "../../shared/regions.js";
import { loadRegionMap } from "../world/map-loader.js";
import { trafficRoadSegments } from "../../shared/traffic-roads.js";

describe("traffic road geometry adapter", () => {
  test("builds rendered-road lanes for all ten island maps", () => {
    for (const { id } of REGIONS) {
      const segments = trafficRoadSegments(loadRegionMap(id));
      expect(segments.length, id).toBeGreaterThan(0);
      expect(segments.every((segment) => segment.samples.length >= 2), id).toBe(true);
      expect(segments.every((segment) => typeof segment.from === "object" && typeof segment.to === "object"), id).toBe(true);
      for (const segment of segments) {
        expect(segment.samples.every((p) => Number.isFinite(p.x) && Number.isFinite(p.z)), id).toBe(true);
        const pathLength = segment.samples.slice(1).reduce((sum, point, index) => {
          const prior = segment.samples[index];
          return sum + Math.hypot(point.x - prior.x, point.z - prior.z);
        }, 0);
        expect(pathLength, id).toBeGreaterThan(6);
      }
    }
  });

  test("shares junction nodes and puts eastbound lanes on positive Z", () => {
    const map = loadRegionMap("vice-key-1");
    const segments = trafficRoadSegments(map);
    const junction = segments.find((s) => s.from.kind === "intersection");
    expect(junction).toBeTruthy();
    expect(segments.some((s) => s.to === junction.from)).toBe(true);

    const eastbound = segments.find((s) => s.direction === "E" && s.corridor === "road-main-boulevard");
    const westbound = segments.find((s) => s.direction === "W" && s.corridor === eastbound?.corridor && s.from === eastbound?.to && s.to === eastbound?.from);
    expect(eastbound).toBeTruthy();
    expect(westbound).toBeTruthy();
    const eMid = eastbound.samples[Math.floor(eastbound.samples.length / 2)];
    const wMid = westbound.samples[Math.floor(westbound.samples.length / 2)];
    expect(eMid.z).toBeGreaterThan(wMid.z);
  });

  test("supports a legacy map without explicit road paths", () => {
    const legacy = { terrain: { halfLen: 124, bridgeExtent: 175 }, roads: {} };
    const segments = trafficRoadSegments(legacy);
    expect(segments.length).toBeGreaterThan(0);
    expect(segments.some((s) => s.corridor === "road-main-boulevard")).toBe(true);
  });
});
