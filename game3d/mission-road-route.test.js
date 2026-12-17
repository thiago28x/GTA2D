import { describe, expect, test } from "bun:test";
import { MissionNav } from "./mission-nav.js";
import { buildMissionRoadGraph, findMissionRoadRoute } from "./mission-road-route.js";

const street = (...samples) => ({ width: 6, samples });
const at = (x, z) => ({ x, z });
const route = (roads, start, end, options) => findMissionRoadRoute(buildMissionRoadGraph(roads, options), start, end);

describe("mission minimap routes", () => {
  test("follows the rendered elbow instead of the diagonal shortcut", () => {
    expect(route([street([0, 0], [15, 0], [15, 14], [30, 14])], at(1, 1), at(29, 15)))
      .toEqual([[1, 1], [1, 0], [15, 0], [15, 14], [29, 14], [29, 15]]);
  });

  test("splits a crossing between samples and attaches a narrow dirt T to the pavement", () => {
    const dirtLane = { width: 4.6, type: "dirt", samples: [[18, 2.1], [18, 13], [21, 13]] };
    const roads = [street([0, 0], [32, 0]), street([9, -12], [9, 8]), dirtLane];
    expect(route(roads, at(9, -9), at(21, 13)))
      .toEqual([[9, -9], [9, 0], [18, 0], [18, 2.1], [18, 13], [21, 13]]);
  });

  test("does not turn from a raised bridge onto the lower road", () => {
    const bridge = street([0, 0], [30, 0]);
    const streetBelow = street([15, -14], [15, 14]);
    const options = { deckHeights: (road) => road === bridge ? [4, 4] : [0, 0] };
    expect(route([bridge, streetBelow], at(2, 0), at(15, 10), options)).toBeNull();
    expect(route([bridge, streetBelow], at(2, 0), at(25, 0), options)).toEqual([[2, 0], [25, 0]]);
  });

  test("no route between disconnected parallel roads or on unsupported water", () => {
    expect(route([street([0, 0], [30, 0]), street([0, 10], [30, 10])], at(2, 0), at(25, 10))).toBeNull();
    expect(route([street([0, 0], [12, 0], [24, 0], [36, 0])], at(2, 0), at(34, 0), {
      roadPointIsClear: (x) => x < 15 || x > 20,
    })).toBeNull();
  });

  test("rejects blocked or long off-road connectors", () => {
    const roads = [street([0, 0], [8, 0], [16, 0])];
    expect(route(roads, at(1, 0), at(13, 8), {
      approachPointIsClear: (_x, z) => z < 3 || z > 5,
    })).toBeNull();
    expect(route(roads, at(1, 0), at(13, 26))).toBeNull();
  });

  test("replans on real movement or a changed target/map, not every minimap draw", () => {
    const nav = new MissionNav();
    const map = { terrain: { polygon: [[-30, -30], [30, -30], [30, 30], [-30, 30]] } };
    nav.setMap(map, [street([0, 0], [20, 0])], []);
    const first = nav.route(at(1, 0), at(18, 0));
    expect(first).toEqual([[1, 0], [18, 0]]);
    expect(nav.route(at(2, 0), at(18, 0))).toBe(first);
    const moved = nav.route(at(5, 0), at(18, 0));
    expect(moved).not.toBe(first);
    expect(nav.route(at(5, 0), at(16, 0))).toEqual([[5, 0], [16, 0]]);
    nav.setMap(map, [], []);
    expect(nav.route(at(5, 0), at(16, 0))).toBeNull();
  });
});
