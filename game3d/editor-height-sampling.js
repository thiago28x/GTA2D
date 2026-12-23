import { createRoadPavementTest } from "../shared/road-furniture.js";

// Stable map view for frame/hover queries. The shared math caches road
// profiles by map identity; creating a wrapper every frame defeats them.
// Editor road/shore tools can mutate their objects in place, so their live
// rebuild paths must call invalidate(), not rely solely on reference checks.
export class EditorHeightSampling {
  constructor() {
    this.map = null;
    this.pavement = null;
  }

  invalidate() {
    this.map = null;
    this.pavement = null;
  }

  get(terrain, roads, regionId) {
    if (!this.map || this.map.terrain !== terrain || this.map.roads !== roads || this.map.regionId !== regionId) {
      this.map = { terrain, roads, regionId };
      this.pavement = null;
    }
    return this.map;
  }

  pavementTest(terrain, roads, regionId) {
    const map = this.get(terrain, roads, regionId);
    return this.pavement ??= createRoadPavementTest(map);
  }
}
