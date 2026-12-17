import { bridgeProfiles, isOnLandOrBridge } from "../shared/island-math.js";
import { canMoveTo } from "../shared/vehicle-physics.js";
import { buildMissionRoadGraph, findMissionRoadRoute } from "./mission-road-route.js";

export class MissionNav {
  setMap(map, sampledRoads, colliders) {
    this.map = map;
    this.sampledRoads = sampledRoads;
    this.colliders = colliders;
    this.graph = this.cached = null;
  }

  route(player, objective) {
    if (!objective || !player || !this.sampledRoads) {
      this.cached = null;
      return null;
    }
    const { x, z } = player;
    const last = this.cached;
    if (last && Math.hypot(last.x - x, last.z - z) < 2.5 &&
        Math.hypot(last.tx - objective.x, last.tz - objective.z) < 0.5) return last.route;

    if (!this.graph) {
      const bridge = bridgeProfiles(this.map);
      // The line represents the center of the road, not a traffic lane:
      // medians are fine on the route, never on a shortcut off the road.
      this.graph = buildMissionRoadGraph(this.sampledRoads, {
        deckHeights: ({ road }) => bridge?.profiles.get(road)?.heights,
        roadPointIsClear: (px, pz) => isOnLandOrBridge(px, pz, 0, this.map),
        approachPointIsClear: (px, pz) => canMoveTo(px, pz, this.colliders, 0.32, 0, this.map),
      });
    }
    const route = findMissionRoadRoute(this.graph, player, objective);
    this.cached = { x, z, tx: objective.x, tz: objective.z, route };
    return route;
  }

  drawMinimap(ctx, worldToMap, player, objective) {
    const route = this.route(player, objective);
    if (!route || route.length < 2) return; // The ordinary objective pin is still drawn.

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    route.forEach(([x, z], i) => {
      const mapped = worldToMap(x, z);
      if (i) ctx.lineTo(...mapped);
      else ctx.moveTo(...mapped);
    });
    ctx.strokeStyle = "#fff6e5";
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = "#f43f7f";
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.restore();
  }
}
