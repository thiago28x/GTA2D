import { describe, expect, test } from "bun:test";
import { REGIONS } from "../../shared/regions.js";
import { loadRegionMap } from "../world/map-loader.js";
import { trafficRoadSegments } from "../../shared/traffic-roads.js";
import { ROAD_TYPE_LIST } from "../../shared/road-network.js";
import { buildRoadLaneGraph, spawnTrafficFleet, stepTraffic } from "../../shared/traffic-ai.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";

describe("traffic road geometry adapter", () => {
  test("excludes short dead-end sections without cutting off the through road", () => {
    const paths = [
      { id: "main", type: "local", points: [[-60, 0], [60, 0]] },
      { id: "stub", type: "local", points: [[0, 0], [0, 20]] },
      { id: "long", type: "local", points: [[40, 0], [40, 45]] },
      { id: "isolated", type: "local", points: [[-50, 40], [-30, 40]] },
    ];
    const graph = buildRoadLaneGraph({ roads: { paths } });
    expect(graph.lanes.some(lane => lane.corridor === "stub")).toBe(false);
    expect(graph.lanes.some(lane => lane.corridor === "isolated")).toBe(false);
    expect(graph.lanes.some(lane => lane.corridor === "main")).toBe(true);
    expect(graph.lanes.some(lane => lane.corridor === "long")).toBe(true);
  });

  test("every mixed road pair connects in both directions at crossings, curbside T joins and bends", () => {
    // Sand tracks are deliberately excluded from the traffic graph.
    const trafficTypes = ROAD_TYPE_LIST.filter(t => t.id !== "sand");
    for (const main of trafficTypes) {
      for (const side of trafficTypes) {
        if (main === side) continue;
        for (const [endX, startZ, arms] of [[40, -36, 4], [40, main.width / 2, 3], [0, 0, 2]]) {
          const paths = [
            { id: "main", type: main.id, points: [[-40, 0], [endX, 0]] },
            { id: "side", type: side.id, points: [[0, 36], [0, startZ]] },
          ];
          const graph = buildRoadLaneGraph({ roads: { paths } });
          const label = `${main.id} to ${side.id}, ${arms} arms`;
          expect(graph.intersections.length, label).toBe(1);
          const node = graph.nodesById.get(graph.intersections[0].id);
          expect(node.lanesIn.length, label).toBe(arms);
          for (const lane of node.lanesIn) {
            const turns = graph.turnsByFromLane.get(lane.id);
            expect(turns.length, label).toBe(arms - 1);
            expect(turns.some(t => graph.lanesById.get(t.toLane).corridor !== lane.corridor), label).toBe(true);
          }
        }
      }
    }
  });

  test("sand roads produce no traffic lanes even when mixed with paved roads", () => {
    const paths = [
      { id: "sand-main", type: "sand", points: [[-40, 0], [40, 0]] },
      { id: "sand-side", type: "sand", points: [[0, -40], [0, 40]] },
      { id: "paved", type: "suburb", points: [[-40, 20], [40, 20]] },
    ];
    const segments = trafficRoadSegments({ roads: { paths } });
    expect(segments.some(s => s.corridor.startsWith("sand"))).toBe(false);
    expect(segments.some(s => s.corridor === "paved")).toBe(true);
  });

  test("cars complete each mixed-road maneuver on Sunset Blvd with buildings present", () => {
    const map = loadRegionMap("sunset-blvd-7");
    const graph = buildRoadLaneGraph(map, buildIslandStaticLayout({ map }).colliders);
    const types = new Map(map.roads.paths.map(r => [r.id, r.type]));
    expect(new Set(graph.lanes.map(l => l.corridor)).size).toBe(types.size);
    const [car] = spawnTrafficFleet(1, graph, () => 0.5);
    for (const turn of graph.turns) {
      const from = graph.lanesById.get(turn.fromLane);
      const to = graph.lanesById.get(turn.toLane);
      if (types.get(from.corridor) === types.get(to.corridor)) continue;
      const v = { ...car, pathId: from.id, laneId: from.id, pathS: from.length - 2, plannedTurnId: turn.id };
      for (let i = 0; i < 120 && v.pathId !== to.id; i++) stepTraffic([v], graph, 0.05);
      expect(v.pathId, turn.id).toBe(to.id);
    }
  });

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
    const map = { roads: { paths: [
      { id: "road-main-boulevard", type: "local", points: [[-60, 0], [60, 0]] },
      { id: "cross", type: "local", points: [[0, -40], [0, 40]] },
    ] } };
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
