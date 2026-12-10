import { describe, expect, test } from "bun:test";
import {
  LANE_OFFSETS,
  buildRoadLaneGraph,
  samplePathAt,
  spawnTrafficFleet,
  stepTraffic,
} from "../../shared/traffic-ai.js";
import { CROSS_STREETS_X, getMainRoadZ, isOnLandOrBridge } from "../../shared/island-math.js";

function seededRng(seed = 1) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function shortestAngle(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function maxDeviationFromChord(samples) {
  const a = samples[0];
  const b = samples[samples.length - 1];
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  let max = 0;
  for (const p of samples) {
    const cross = Math.abs(dx * (p.z - a.z) - dz * (p.x - a.x)) / len;
    max = Math.max(max, cross);
  }
  return max;
}

function mainEastLaneToward(graph, nodeId) {
  return graph.lanes.find((l) => l.corridor === "main" && l.direction === "E" && l.to === nodeId);
}

describe("Road lane graph", () => {
  test("is directed, built from island math, and fully connected", () => {
    const graph = buildRoadLaneGraph();

    expect(graph.nodes.length).toBeGreaterThan(0);
    expect(graph.lanes.length).toBeGreaterThan(0);
    expect(graph.intersections.length).toBeGreaterThan(0);

    for (const cx of CROSS_STREETS_X) {
      expect(graph.nodesById.has(`main:${cx}`)).toBe(true);
      expect(graph.nodesById.has(`north:${cx}`)).toBe(true);
      expect(graph.nodesById.has(`south:${cx}`)).toBe(true);
    }

    const nodeIds = new Set(graph.nodes.map((n) => n.id));
    for (const lane of graph.lanes) {
      expect(nodeIds.has(lane.from)).toBe(true);
      expect(nodeIds.has(lane.to)).toBe(true);
      expect(lane.length).toBeGreaterThan(1);
      expect(lane.samples.length).toBeGreaterThanOrEqual(2);
    }

    const eastOnMain = graph.lanes.find(
      (l) => l.corridor === "main" && l.direction === "E" && l.from === "main:west"
    );
    expect(eastOnMain).toBeDefined();
    const mid = samplePathAt(eastOnMain, eastOnMain.length * 0.5);
    // Lane polylines approximate the S-curve at 2m sampling intervals.
    expect(Math.abs(mid.z - (getMainRoadZ(mid.x) + LANE_OFFSETS.main))).toBeLessThan(0.1);

    const reachable = new Set([graph.lanes[0].id]);
    const queue = [graph.lanes[0].id];
    while (queue.length > 0) {
      const laneId = queue.shift();
      for (const turn of graph.turnsByFromLane.get(laneId) || []) {
        if (!reachable.has(turn.toLane)) {
          reachable.add(turn.toLane);
          queue.push(turn.toLane);
        }
      }
    }
    expect(reachable.size).toBe(graph.lanes.length);

    const turns = graph.turns;
    expect(turns.some((t) => t.type === "straight")).toBe(true);
    expect(turns.some((t) => t.type === "left")).toBe(true);
    expect(turns.some((t) => t.type === "right")).toBe(true);
    expect(turns.some((t) => t.type === "uturn")).toBe(true);
    for (const turn of turns) {
      if (turn.type !== "straight") {
        expect(turn.length).toBeGreaterThan(1);
        expect(turn.samples.length).toBeGreaterThanOrEqual(10);
      }
    }
  });
});

describe("Traffic simulation", () => {
  test("spawned fleet drives for minutes without leaving land or its lane offset", () => {
    const graph = buildRoadLaneGraph();
    const vehicles = spawnTrafficFleet(28, graph, seededRng(2027));
    expect(vehicles.length).toBe(28);

    const rng = seededRng(99);
    let firstViolation = null;
    let maxMainOffset = 0;

    for (let tick = 0; tick < 1600 && !firstViolation; tick++) {
      stepTraffic(vehicles, graph, 0.05, [], rng);
      for (const v of vehicles) {
        if (!isOnLandOrBridge(v.x, v.z)) {
          firstViolation = { tick, id: v.id, x: v.x, z: v.z, pathId: v.pathId };
          break;
        }
        if (v.pathId.startsWith("lane:main:")) {
          const expected = getMainRoadZ(v.x) + (v.pathId.includes(":E:") ? LANE_OFFSETS.main : -LANE_OFFSETS.main);
          maxMainOffset = Math.max(maxMainOffset, Math.abs(v.z - expected));
        }
      }
    }

    expect(firstViolation).toBeNull();
    expect(maxMainOffset).toBeLessThan(0.1);
    expect(vehicles.every((v) => v.turnsCompleted > 0)).toBe(true);
  });

  test("intersection turns follow curved Bezier arcs rather than snapping 90 degrees", () => {
    const graph = buildRoadLaneGraph();
    const lane = mainEastLaneToward(graph, "main:-82");
    expect(lane).toBeDefined();

    const options = (graph.turnsByFromLane.get(lane.id) || []).map((t) => t.type);
    expect(options).toContain("straight");
    expect(options).toContain("right");
    expect(options).toContain("left");

    const leftTurn = graph.turnsByFromLane.get(lane.id).find((t) => t.type === "left");
    expect(leftTurn.length).toBeGreaterThan(2);
    expect(maxDeviationFromChord(leftTurn.samples)).toBeGreaterThan(0.5);

    const vehicle = spawnTrafficFleet(1, graph, seededRng(7))[0];
    vehicle.pathId = lane.id;
    vehicle.pathKind = "lane";
    vehicle.laneId = lane.id;
    vehicle.pathS = lane.length - 2;
    vehicle.speed = 8;
    vehicle.cruiseSpeed = 8;

    const turnPoints = [];
    for (let i = 0; i < 200; i++) {
      stepTraffic([vehicle], graph, 0.05, [], () => 0.95);
      if (vehicle.currentTurnId === leftTurn.id) {
        turnPoints.push({ x: vehicle.x, z: vehicle.z, heading: vehicle.heading });
      }
      if (vehicle.turnsCompleted > 0 && vehicle.pathKind === "lane") break;
    }

    expect(vehicle.turnsCompleted).toBeGreaterThanOrEqual(1);
    expect(vehicle.lastTurnType).toBe("left");
    expect(vehicle.pathId).toBe(leftTurn.toLane);
    expect(turnPoints.length).toBeGreaterThanOrEqual(4);

    for (let i = 1; i < turnPoints.length; i++) {
      expect(Math.abs(shortestAngle(turnPoints[i - 1].heading, turnPoints[i].heading))).toBeLessThan(0.4);
    }
    expect(maxDeviationFromChord(turnPoints)).toBeGreaterThan(0.5);
  });

  test("brakes for a slower car ahead in the same lane and for player vehicles", () => {
    const graph = buildRoadLaneGraph();
    const lane = mainEastLaneToward(graph, "main:-82");
    const [lead, follow] = spawnTrafficFleet(2, graph, seededRng(11));
    for (const v of [lead, follow]) {
      v.pathId = lane.id;
      v.pathKind = "lane";
      v.laneId = lane.id;
    }
    lead.pathS = 30;
    lead.speed = 3;
    lead.cruiseSpeed = 3;
    follow.pathS = 20;
    follow.speed = 12;
    follow.cruiseSpeed = 12;

    const before = follow.speed;
    stepTraffic([lead, follow], graph, 0.05, [], () => 0.5);
    expect(follow.speed).toBeLessThan(before);

    for (let i = 0; i < 80; i++) {
      stepTraffic([lead, follow], graph, 0.05, [], () => 0.5);
    }
    // Steady-state bumper gap approaches MIN_GAP (~2.2m) without overlapping.
    expect(lead.pathS - follow.pathS).toBeGreaterThan(1.5);
    expect(follow.speed).toBeLessThan(before);

    const solo = spawnTrafficFleet(1, graph, seededRng(13))[0];
    solo.pathId = lane.id;
    solo.pathKind = "lane";
    solo.pathS = 30;
    solo.speed = 12;
    solo.cruiseSpeed = 12;
    const path = graph.pathsById[lane.id];
    const ahead = samplePathAt(path, 38);

    stepTraffic([solo], graph, 0.05, [{ x: ahead.x, z: ahead.z, speed: 0 }], () => 0.5);
    expect(solo.speed).toBeLessThan(12);
  });
});
