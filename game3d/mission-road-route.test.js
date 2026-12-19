import { describe, expect, test } from "bun:test";
import { hasRoadApproach, MissionNav } from "./mission-nav.js";
import { buildMissionRoadGraph, findMissionRoadRoute } from "./mission-road-route.js";

const street = (...samples) => ({ width: 6, samples });
const at = (x, z) => ({ x, z });
const route = (roads, start, end, options) => findMissionRoadRoute(buildMissionRoadGraph(roads, options), start, end);

describe("mission minimap routes", () => {
  test("follows the rendered elbow instead of the diagonal shortcut", () => {
    expect(route([street([0, 0], [15, 0], [15, 14], [30, 14])], at(1, 1), at(29, 15)))
      .toEqual([[1, 1], [1, 0], [15, 0], [15, 14], [29, 14]]);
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

  test("off-road pins are kept in place; a wall at the pin does not block driving guidance", () => {
    const roads = [street([0, 0], [8, 0], [16, 0])];
    const pin = at(13, 8);
    const path = route(roads, at(1, 0), pin, {
      approachPointIsClear: (_x, z) => z < 3 || z > 5,
    });
    expect(path).toEqual([[1, 0], [8, 0], [13, 0]]);
    expect(hasRoadApproach(path, pin)).toBe(true);
    expect(pin).toEqual(at(13, 8));
    expect(route(roads, at(1, 0), at(13, 27))).toEqual(path);
    expect(route(roads, at(1, 8), pin, {
      approachPointIsClear: (_x, z) => z < 3 || z > 5,
    })).toBeNull();
  });

  test("picks the nearest reachable street instead of the isolated one by the pin", () => {
    const roads = [street([0, 4], [30, 4]), street([0, 12], [30, 12])];
    expect(route(roads, at(4, 4), at(18, 13))).toEqual([[4, 4], [18, 4]]);
  });

  test("uses the destination's shore even if a road across the canal is closer", () => {
    // The two sides are connected at the north end, where a bridge crosses.
    const roads = [
      street([0, 0], [30, 0]), street([0, 8], [30, 8]),
      street([0, 0], [0, 8]), street([0, 8], [0, 17]), street([0, 17], [30, 17]),
    ];
    const dry = (x, z) => x < 0.5 || z <= 8.5 || z >= 13;
    const path = route(roads, at(7, 0), at(22, 13.5), {
      roadPointIsClear: dry, destinationPointIsDry: dry,
    });
    expect(path.at(-1)).toEqual([22, 17]);
    expect(path).toContainEqual([0, 17]);
    expect(route(roads, at(7, 0), at(22, 11), { roadPointIsClear: dry, destinationPointIsDry: dry })).toBeNull();
  });

  test("can stop at a nearby clear road point when the closest projection is blocked", () => {
    const roads = [street([0, 0], [8, 0], [16, 0])];
    const path = route(roads, at(1, 0), at(13, 8), {
      arrivalPointIsClear: (x) => x < 12 || x > 14,
    });
    expect(path.at(-1)).toEqual([16, 0]);
  });

  test("a mission can draw a genuinely drivable driveway, never a blocked connector", () => {
    const roads = [street([0, 0], [16, 0])];
    const clear = buildMissionRoadGraph(roads);
    const start = at(1, 0), end = at(13, 5);
    expect(findMissionRoadRoute(clear, start, end)).toEqual([[1, 0], [13, 0]]);
    expect(findMissionRoadRoute(clear, start, end, { connectDestination: true })).toEqual([[1, 0], [13, 0], [13, 5]]);
    const blocked = buildMissionRoadGraph(roads, { arrivalPointIsClear: (_x, z) => z < 2 });
    expect(findMissionRoadRoute(blocked, start, end, { connectDestination: true })).toEqual([[1, 0], [13, 0]]);
  });

  test("a vehicle route can reach an edge of a trigger without moving the pin", () => {
    const road = street([0, 0], [16, 0]);
    const start = at(1, 0), pin = { ...at(13, 8), radius: 3.5 };
    const graph = buildMissionRoadGraph([road], { arrivalPointIsClear: (_x, z) => z <= 5.3 });
    expect(findMissionRoadRoute(graph, start, pin)).toEqual([[1, 0], [13, 0]]);
    expect(findMissionRoadRoute(graph, start, pin, { connectDestination: true })).toEqual([[1, 0], [13, 0], [13, 4.75]]);
    expect(findMissionRoadRoute(graph, start, { ...pin, radius: 2 }, { connectDestination: true })).toEqual([[1, 0], [13, 0]]);
    expect(pin).toEqual({ x: 13, z: 8, radius: 3.5 });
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
