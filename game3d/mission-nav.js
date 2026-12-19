import { bridgeProfiles, isOnLandOrBridge } from "../shared/island-math.js";
import { canMoveTo } from "../shared/vehicle-physics.js";
import { StaticColliderGrid } from "../shared/island-layout.js";
import { buildMissionRoadGraph, findMissionRoadRoute } from "./mission-road-route.js";

export const WAYPOINT_COLOR = "#8b5cf6";

export function drawRoadRoute(ctx, project, route, color = "#f43f7f") {
  if (!route || route.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  route.forEach(([x, z], i) => {
    const mapped = project(x, z);
    if (i) ctx.lineTo(...mapped);
    else ctx.moveTo(...mapped);
  });
  ctx.strokeStyle = "#fff6e5";
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.restore();
}

export function hasRoadApproach(route, objective) {
  const end = route?.at(-1);
  return !!(end && objective && Math.hypot(end[0] - objective.x, end[1] - objective.z) > 2);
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

  drawMinimap(ctx, worldToMap, player, objective, waypoint = null) {
    const destination = waypoint ?? objective;
    const route = this.route(player, destination, { connectDestination: !waypoint });
    const color = waypoint ? WAYPOINT_COLOR : undefined;
    drawRoadRoute(ctx, worldToMap, route, color);
    drawRoadApproach(ctx, worldToMap, route, destination, color);
    if (waypoint) drawWaypointPin(ctx, worldToMap, waypoint, 5);
  }
}
