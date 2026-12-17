import { expect, test } from "bun:test";
import { isOnLandOrBridge } from "../../shared/island-math.js";
import { buildRoadLaneGraph } from "../../shared/traffic-ai.js";
import { trafficRoadSegments } from "../../shared/traffic-roads.js";

test("reports the exact reason and location when short or blocked stretches lose their lanes", () => {
  const map = { roads: { paths: [
    { id: "blocked", name: "Market Bend", type: "local", points: [[-38, 0], [38, 0]] },
    { id: "stub", name: "Tiny Access", type: "local", points: [[0, 20], [4, 20]] },
    { id: "clear", type: "local", points: [[-38, 34], [38, 34]] },
  ] } };
  const blockedBy = [{ x: 0, z: 0, halfW: 2, halfD: 3 }];
  const warnings = [];
  const withWarnings = trafficRoadSegments(map, blockedBy, warnings);
  expect(withWarnings).toEqual(trafficRoadSegments(map, blockedBy));
  expect(withWarnings.map(lane => lane.corridor)).toEqual(["clear", "clear"]);
  expect(warnings).toHaveLength(2);
  expect(warnings[0]).toMatchObject({ roadId: "blocked", roadName: "Market Bend", reason: "blocked", blocker: { x: 0, z: 0 } });
  expect(Math.abs(warnings[0].x)).toBeLessThan(3);
  expect(warnings[1]).toMatchObject({ roadId: "stub", reason: "short", length: 4, x: 2, z: 20 });
  const viaGraph = [];
  buildRoadLaneGraph(map, blockedBy, viaGraph);
  expect(viaGraph).toEqual(warnings);
  const cleared = [];
  buildRoadLaneGraph(map, [], cleared);
  expect(cleared.map(w => w.roadId)).toEqual(["stub"]);
});

test("reports unsupported lanes at the actual position outside land or deck", () => {
  // A legacy road network has no authored bridge decks around this tiny shore.
  const map = { terrain: { polygon: [[-10,-10], [10,-10], [10,10], [-10,10]] }, roads: {} };
  const warnings = [];
  trafficRoadSegments(map, [], warnings);
  const water = warnings.filter(w => w.reason === "unsupported");
  expect(water.length).toBeGreaterThan(0);
  expect(water.every(w => !isOnLandOrBridge(w.x, w.z, 0.55, map))).toBe(true);
});
