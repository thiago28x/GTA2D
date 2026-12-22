import { bridgeProfiles, isOnLandOrBridge } from "../shared/island-math.js";
import { canMoveTo } from "../shared/vehicle-physics.js";
import { StaticColliderGrid } from "../shared/island-layout.js";
import { buildMissionRoadGraph, findMissionRoadRoute } from "./mission-road-route.js";

import { TRAVIS_CAR_MISSION, WAKE_CAR_ID, WAKE_CAR_PAINT } from "../shared/wake-up-broke.js";

export const WAYPOINT_COLOR = "#8b5cf6";

export function isDrivingTravisCar({ isInVehicle, vehicle, storyVehicleId, storyPaint }) {
  if (!isInVehicle || !vehicle) return false;
  if (storyVehicleId) return vehicle.netId === storyVehicleId;
  const paint = storyPaint || WAKE_CAR_PAINT;
  return (vehicle.carId ?? vehicle.modelId) === WAKE_CAR_ID && vehicle.colorHex === paint;
}

/**
 * Resolves the effective navigation target for the active mission run.
 * On "Get Travis a Car", route to Jake's Caminbro until the player is
 * actually driving it (even if they stepped out or entered a wrong car).
 */
export function resolveNavigationObjective({
  run,
  storyVehicleId = null,
  storyPaint = null,
  storyVehiclePose = null,
  travisScene = null,
  isInVehicle = false,
  vehicle = null,
  storyCar = null,
} = {}) {
  const objective = run?.objective ?? null;
  if (!objective) return null;
  if (run.missionId === TRAVIS_CAR_MISSION && run.status === "active" && !travisScene) {
    if (run.stepIndex === 0) {
      if (storyCar && Number.isFinite(storyCar.x) && Number.isFinite(storyCar.z)) {
        return { ...objective, x: storyCar.x, z: storyCar.z, radius: objective.radius ?? 8, kind: "take_car" };
      }
      return objective;
    }
    if ((run.stepIndex === 1 || run.stepIndex === 2) &&
        !isDrivingTravisCar({ isInVehicle, vehicle, storyVehicleId, storyPaint })) {
      const target = (storyCar && Number.isFinite(storyCar.x) && Number.isFinite(storyCar.z))
        ? storyCar
        : (storyVehiclePose && Number.isFinite(storyVehiclePose.x) && Number.isFinite(storyVehiclePose.z)
          ? storyVehiclePose
          : null);
      if (target) {
        return {
          x: target.x,
          z: target.z,
          radius: 8,
          kind: "take_car",
          label: objective.label,
          vehicleModel: WAKE_CAR_ID,
          redirectedToCar: true,
        };
      }
    }
  }
  return objective;
}

export function drawRoadRoute(ctx, project, route, color = "#f43f7f", { dashed = false } = {}) {
  if (!route || route.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (dashed) ctx.setLineDash([4, 8]);
  ctx.beginPath();
  route.forEach(([x, z], i) => {
    const mapped = project(x, z);
    if (i) ctx.lineTo(...mapped);
    else ctx.moveTo(...mapped);
  });
  ctx.strokeStyle = "#fff6e5";
  ctx.lineWidth = dashed ? 5 : 6;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = dashed ? 3 : 3.5;
  ctx.stroke();
  ctx.restore();
}

export function hasRoadApproach(route, objective) {
  const end = route?.at(-1);
  return !!(end && objective && Math.hypot(end[0] - objective.x, end[1] - objective.z) > 2);
}

/**
 * Finds a point ahead along a traced road route polyline starting from the
 * closest point to (x, z). Returns { x, z, remaining } or null.
 */
export function routeGuidancePoint(route, x, z, lookahead = 16) {
  if (!route || route.length < 2) return null;
  let bestSeg = 0;
  let bestT = 0;
  let bestDistSq = Infinity;
  let bestPx = route[0][0];
  let bestPz = route[0][1];

  for (let i = 0; i < route.length - 1; i++) {
    const [ax, az] = route[i];
    const [bx, bz] = route[i + 1];
    const vx = bx - ax;
    const vz = bz - az;
    const lenSq = vx * vx + vz * vz;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / lenSq)) : 0;
    const px = ax + vx * t;
    const pz = az + vz * t;
    const dx = x - px;
    const dz = z - pz;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestSeg = i;
      bestT = t;
      bestPx = px;
      bestPz = pz;
    }
  }

  let remaining = Math.hypot(route[bestSeg + 1][0] - bestPx, route[bestSeg + 1][1] - bestPz);
  for (let i = bestSeg + 1; i < route.length - 1; i++) {
    remaining += Math.hypot(route[i + 1][0] - route[i][0], route[i + 1][1] - route[i][1]);
  }

  let walk = Math.max(0, lookahead);
  let cx = bestPx;
  let cz = bestPz;
  for (let i = bestSeg; i < route.length - 1; i++) {
    const [bx, bz] = route[i + 1];
    const segLen = Math.hypot(bx - cx, bz - cz);
    if (segLen >= walk && segLen > 1e-6) {
      const ratio = walk / segLen;
      return { x: cx + (bx - cx) * ratio, z: cz + (bz - cz) * ratio, remaining };
    }
    walk -= segLen;
    cx = bx;
    cz = bz;
  }
  const end = route.at(-1);
  return { x: end[0], z: end[1], remaining };
}

export function drawRoadApproach(ctx, project, route, objective, color = "#f43f7f") {
  if (!hasRoadApproach(route, objective)) return;
  const [x, y] = project(...route.at(-1));
  ctx.save();
  ctx.fillStyle = "#1e1935";
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawWaypointPin(ctx, project, waypoint, radius = 6, color = WAYPOINT_COLOR) {
  const [x, y] = project(waypoint.x, waypoint.z);
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y - radius);
  ctx.lineTo(x + radius, y);
  ctx.lineTo(x, y + radius);
  ctx.lineTo(x - radius, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export class MissionNav {
  setMap(map, sampledRoads, colliders) {
    this.map = map;
    this.sampledRoads = sampledRoads;
    this.colliders = colliders;
    this.graph = this.cached = null;
  }

  route(player, objective, { connectDestination = false } = {}) {
    if (!objective || !player || !this.sampledRoads) {
      this.cached = null;
      return null;
    }
    const { x, z } = player;
    const last = this.cached;
    if (last && last.connectDestination === connectDestination && last.radius === objective.radius &&
        Math.hypot(last.x - x, last.z - z) < 2.5 &&
        Math.hypot(last.tx - objective.x, last.tz - objective.z) < 0.5) return last.route;

    if (!this.graph) {
      const bridge = bridgeProfiles(this.map);
      const grid = new StaticColliderGrid(this.colliders);
      const clear = (px, pz, radius) => canMoveTo(px, pz, grid.query(px, pz), radius, 0, this.map);
      // The line represents the center of the road, not a traffic lane:
      // medians are fine on the route, never on a shortcut off the road.
      this.graph = buildMissionRoadGraph(this.sampledRoads, {
        deckHeights: ({ road }) => bridge?.profiles.get(road)?.heights,
        roadPointIsClear: (px, pz) => isOnLandOrBridge(px, pz, 0, this.map),
        approachPointIsClear: (px, pz) => clear(px, pz, 0.32),
        arrivalPointIsClear: (px, pz) => clear(px, pz, 1.44),
      });
    }
    const route = findMissionRoadRoute(this.graph, player, objective, { connectDestination });
    this.cached = { x, z, tx: objective.x, tz: objective.z, radius: objective.radius, connectDestination, route };
    return route;
  }

  drawMinimap(ctx, worldToMap, player, objective, waypoint = null, { dashed = false } = {}) {
    const destination = waypoint ?? objective;
    const route = this.route(player, destination, { connectDestination: !waypoint });
    const color = waypoint ? WAYPOINT_COLOR : undefined;
    drawRoadRoute(ctx, worldToMap, route, color, { dashed });
    drawRoadApproach(ctx, worldToMap, route, destination, color);
    if (waypoint) drawWaypointPin(ctx, worldToMap, waypoint, 5);
  }
}
