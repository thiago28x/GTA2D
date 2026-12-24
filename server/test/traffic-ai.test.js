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

  test("steers around a road obstacle in smooth curves without sliding sideways", () => {
    const graph = buildRoadLaneGraph();
    const lane = mainEastLaneToward(graph, "main:-82");
    const [car] = spawnTrafficFleet(1, graph, seededRng(23));
    const start = samplePathAt(lane, 12);
    Object.assign(car, {
      pathId: lane.id,
      laneId: lane.id,
      pathKind: "lane",
      pathS: 12,
      x: start.x,
      z: start.z,
      heading: start.heading,
      speed: 9.5,
      cruiseSpeed: 9.5,
      radius: 1.44,
    });

    const player = { ...samplePathAt(lane, 28), speed: 0, radius: 0.5, observer: true };
    let maxLateral = 0;
    let maxSteerAngle = 0;
    let maxSlipAngle = 0;
    let maxHeadingStep = 0;
    let maxSidewaysWhileStopped = 0;
    let minDistance = Infinity;
    let prev = { x: car.x, z: car.z, heading: car.heading, lat: 0 };

    for (let i = 0; i < 140; i++) {
      stepTraffic([car], graph, 0.05, [player], () => 0);
      const dx = car.x - prev.x;
      const dz = car.z - prev.z;
      const moved = Math.hypot(dx, dz);
      const dLat = Math.abs(car.lateralOffset - prev.lat);

      if (Math.abs(car.speed) < 0.05) {
        maxSidewaysWhileStopped = Math.max(maxSidewaysWhileStopped, dLat);
      }
      if (moved > 0.02) {
        const velAngle = Math.atan2(dx, dz);
        const expected = car.speed >= 0 ? car.heading : car.heading + Math.PI;
        maxSlipAngle = Math.max(maxSlipAngle, Math.abs(shortestAngle(expected, velAngle)));
      }
      const roadHeading = samplePathAt(graph.pathsById[car.pathId], car.pathS).heading;
      maxSteerAngle = Math.max(maxSteerAngle, Math.abs(shortestAngle(roadHeading, car.heading)));
      maxHeadingStep = Math.max(maxHeadingStep, Math.abs(shortestAngle(prev.heading, car.heading)));
      maxLateral = Math.max(maxLateral, Math.abs(car.lateralOffset));
      minDistance = Math.min(minDistance, Math.hypot(car.x - player.x, car.z - player.z));
      prev = { x: car.x, z: car.z, heading: car.heading, lat: car.lateralOffset };
      if (car.pathId === lane.id && car.pathS > 44) break;
    }

    expect(car.pathS).toBeGreaterThan(42);
    expect(maxLateral).toBeGreaterThan(1.5);
    expect(car.lateralOffset).toBeCloseTo(0, 2);
    expect(car.lateralSlope).toBeCloseTo(0, 2);
    expect(minDistance).toBeGreaterThan(1.9);
    // Heading must turn into the curve (not stay parallel), stay aligned with motion,
    // and never slide sideways while stopped.
    expect(maxSidewaysWhileStopped).toBe(0);
    expect(maxSteerAngle).toBeGreaterThan(0.25);
    expect(maxSteerAngle).toBeLessThan(0.7);
    expect(maxSlipAngle).toBeLessThan(0.18);
    expect(maxHeadingStep).toBeLessThan(0.25);
  });

  test("backs up to gain steering runway when blocked point-blank instead of crab-walking", () => {
    const graph = buildRoadLaneGraph();
    const lane = mainEastLaneToward(graph, "main:-82");
    const [car] = spawnTrafficFleet(1, graph, seededRng(29));
    const start = samplePathAt(lane, 24.8);
    Object.assign(car, {
      pathId: lane.id,
      laneId: lane.id,
      pathKind: "lane",
      pathS: 24.8,
      x: start.x,
      z: start.z,
      heading: start.heading,
      speed: 0,
      cruiseSpeed: 9.5,
      radius: 1.44,
    });

    const player = { ...samplePathAt(lane, 28), speed: 0, radius: 0.5, observer: true };
    let reversed = false;
    let maxSidewaysWhileStopped = 0;
    let maxSlipAngle = 0;
    let minDistance = Infinity;
    let prev = { x: car.x, z: car.z, lat: 0 };

    for (let i = 0; i < 180; i++) {
      stepTraffic([car], graph, 0.05, [player], () => 0);
      if (car.speed < -0.5) reversed = true;
      const dx = car.x - prev.x;
      const dz = car.z - prev.z;
      const moved = Math.hypot(dx, dz);
      const dLat = Math.abs(car.lateralOffset - prev.lat);
      if (Math.abs(car.speed) < 0.05) {
        maxSidewaysWhileStopped = Math.max(maxSidewaysWhileStopped, dLat);
      }
      if (moved > 0.02) {
        const velAngle = Math.atan2(dx, dz);
        const expected = car.speed >= 0 ? car.heading : car.heading + Math.PI;
        maxSlipAngle = Math.max(maxSlipAngle, Math.abs(shortestAngle(expected, velAngle)));
      }
      minDistance = Math.min(minDistance, Math.hypot(car.x - player.x, car.z - player.z));
      prev = { x: car.x, z: car.z, lat: car.lateralOffset };
      if (car.pathId === lane.id && car.pathS > 44) break;
    }

    expect(reversed).toBe(true);
    expect(car.pathS).toBeGreaterThan(42);
    expect(car.lateralOffset).toBeCloseTo(0, 2);
    expect(minDistance).toBeGreaterThan(1.9);
    expect(maxSidewaysWhileStopped).toBe(0);
    expect(maxSlipAngle).toBeLessThan(0.18);
  });

  test("escalates to tighter squeeze curve with brief collision bypass on 2nd failed attempt instead of looping", () => {
    const graph = buildRoadLaneGraph();
    const lane = mainEastLaneToward(graph, "main:-82");
    const [car] = spawnTrafficFleet(1, graph, seededRng(31));
    const start = samplePathAt(lane, 24.8);
    Object.assign(car, {
      pathId: lane.id,
      laneId: lane.id,
      pathKind: "lane",
      pathS: 24.8,
      x: start.x,
      z: start.z,
      heading: start.heading,
      speed: 0,
      cruiseSpeed: 9.5,
      radius: 1.65,
    });

    // Box the car in tightly: wide obstacle in front and another parked car close behind
    // so the 1st reverse attempt cannot gain enough runway and would otherwise loop.
    const frontBlocker = { ...samplePathAt(lane, 28.0), speed: 0, radius: 1.5 };
    const rearBlocker = { ...samplePathAt(lane, 21.0), speed: 0, radius: 1.4 };

    let reverseCount = 0;
    let wasReversing = false;
    let triggeredCollisionBypass = false;
    let triggeredSqueeze = false;

    for (let i = 0; i < 200; i++) {
      stepTraffic([car], graph, 0.05, [frontBlocker, rearBlocker], () => 0);
      const reversingNow = car.speed < -0.2;
      if (reversingNow && !wasReversing) reverseCount++;
      wasReversing = reversingNow;
      if (car.collisionBypassTimer > 0) triggeredCollisionBypass = true;
      if (car.squeezeRemaining > 0) triggeredSqueeze = true;
      if (car.pathId === lane.id && car.pathS > 44) break;
    }

    expect(reverseCount).toBeLessThanOrEqual(1);
    expect(triggeredSqueeze).toBe(true);
    expect(triggeredCollisionBypass).toBe(true);
    expect(car.pathS).toBeGreaterThan(42);
    expect(car.collisionBypassTimer).toBe(0);
    expect(car.lateralOffset).toBeCloseTo(0, 2);
  });

  test("honks probabilistically with a longer cooldown instead of on every pass", () => {
    const graph = buildRoadLaneGraph();
    const lane = mainEastLaneToward(graph, "main:-82");
    let honkCount = 0;
    const trials = 40;
    for (let t = 0; t < trials; t++) {
      const [car] = spawnTrafficFleet(1, graph, seededRng(100 + t));
      const start = samplePathAt(lane, 12);
      Object.assign(car, {
        pathId: lane.id,
        laneId: lane.id,
        pathKind: "lane",
        pathS: 12,
        x: start.x,
        z: start.z,
        heading: start.heading,
        speed: 9,
        cruiseSpeed: 9,
        radius: 1.44,
        honkTimer: 0,
        honkCooldown: 0,
      });
      const obstacle = { ...samplePathAt(lane, 26), speed: 0, radius: 0.5 };
      const rng = seededRng(500 + t * 17);
      let honked = false;
      for (let i = 0; i < 60; i++) {
        stepTraffic([car], graph, 0.05, [obstacle], rng);
        if (car.honkTimer > 0) {
          honked = true;
          expect(car.honkCooldown).toBeGreaterThanOrEqual(6.0);
          break;
        }
      }
      if (honked) honkCount++;
    }
    expect(honkCount).toBeGreaterThan(0);
    expect(honkCount).toBeLessThan(trials * 0.5);
  });

  test("prefers passing toward the road centerline over climbing the outer sidewalk", () => {
    const graph = buildRoadLaneGraph();
    const lane = mainEastLaneToward(graph, "main:-82");
    // Simulate an undivided 8 m road where negative lateral offset hits the outer curb.
    lane.divided = null;
    lane.halfWidth = 4;
    lane.laneOffset = 2;

    const [car] = spawnTrafficFleet(1, graph, seededRng(41));
    const start = samplePathAt(lane, 12);
    Object.assign(car, {
      pathId: lane.id,
      laneId: lane.id,
      pathKind: "lane",
      pathS: 12,
      x: start.x,
      z: start.z,
      heading: start.heading,
      speed: 9,
      cruiseSpeed: 9,
      radius: 1.44,
    });
    // Slightly toward the centerline (side > 0): old code always swerved negative onto the sidewalk.
    const centerPoint = samplePathAt(lane, 26);
    const obstacle = {
      x: centerPoint.x + centerPoint.dz * 0.3,
      z: centerPoint.z - centerPoint.dx * 0.3,
      speed: 0,
      radius: 0.5,
    };

    let minOffset = 0;
    let maxOffset = 0;
    for (let i = 0; i < 120; i++) {
      stepTraffic([car], graph, 0.05, [obstacle], () => 0.9);
      minOffset = Math.min(minOffset, car.lateralOffset);
      maxOffset = Math.max(maxOffset, car.lateralOffset);
      if (car.pathId === lane.id && car.pathS > 36) break;
    }

    expect(maxOffset).toBeGreaterThan(1.0);
    expect(minOffset).toBeGreaterThan(-0.1);
  });
});
