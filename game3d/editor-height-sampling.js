import { createRoadPavementTest } from "../shared/road-furniture.js";
import { createNearestRoadFrameQuery, findNearestRoadFrame } from "./road-plots.js";

// Stable map view for frame/hover queries. The shared math caches road
// profiles by map identity; creating a wrapper every frame defeats them.
// Editor road/shore tools can mutate their objects in place, so their live
// rebuild paths must call invalidate(), not rely solely on reference checks.
export class EditorHeightSampling {
  constructor() {
    this.map = null;
    this.pavement = null;
    this.nearestRoad = null;
    this.nearestCalls = 0;
  }

  invalidate() {
    this.map = null;
    this.pavement = null;
    this.nearestRoad = null;
    this.nearestCalls = 0;
  }

  get(terrain, roads, regionId) {
    if (!this.map || this.map.terrain !== terrain || this.map.roads !== roads || this.map.regionId !== regionId) {
      this.map = { terrain, roads, regionId };
      this.pavement = null;
      this.nearestRoad = null;
      this.nearestCalls = 0;
    }
    return this.map;
  }

  roadFrame(terrain, roads, regionId, x, z, options) {
    const map = this.get(terrain, roads, regionId), paths = map.roads?.paths ?? [];
    // A one-off click does not pay the cost of constructing an index.
    if (++this.nearestCalls <= 2) return findNearestRoadFrame(x, z, paths, options);
    this.nearestRoad ??= createNearestRoadFrameQuery(paths);
    return this.nearestRoad(x, z, options);
  }

  pavementTest(terrain, roads, regionId) {
    const map = this.get(terrain, roads, regionId);
    return this.pavement ??= createRoadPavementTest(map);
  }
}
