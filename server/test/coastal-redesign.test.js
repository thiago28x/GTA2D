import { expect, test } from "bun:test";
import { getRoadLayout, getLampSpots, roadFurnitureColliders } from "../../shared/road-furniture.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { isOnLandOrBridge, landHeight } from "../../shared/island-math.js";
import { getRoadTypeSpec, closestPointOnSegment2D } from "../../shared/road-network.js";
import { REGIONS } from "../../shared/regions.js";
import { loadRegionMap } from "../world/map-loader.js";

for (const id of ["vice-key-1", "mangrove-bay-2"]) {
  test(id + ": native streets, no static vehicles, and lights use road poles", () => {
    const map = loadRegionMap(id);
    const { sampledRoads, poles, junctions } = getRoadLayout(map);
    const { initialParkedVehicles, buildingAnchors } = buildIslandStaticLayout({ map });
    expect(initialParkedVehicles).toEqual([]);
    expect(map.objects.some(o => !o.deleted && (o.category === "car" || o.assetType === "streetlight"))).toBe(false);
    expect(sampledRoads.every(r => r.road.sidewalk !== "boardwalk")).toBe(true);
    expect(buildingAnchors.length).toBeGreaterThan(35);
    expect(map.terrain.walkways.length).toBeGreaterThan(10);
    expect(map.terrain.walkways.every(w => w.surface !== "boardwalk")).toBe(true);
    const lights = getLampSpots(map, poles);
    expect(lights.length).toBeGreaterThan(15);
    expect(lights.length).toBe(poles.length);
    expect(roadFurnitureColliders(map).length).toBe(poles.length);
    for (const light of lights) {
      expect(light.onUtilityPole).toBe(true);
      const closest = Math.min(...sampledRoads.flatMap(r => r.samples.slice(1).map((p,i)=>
        closestPointOnSegment2D(light.x,light.z,...r.samples[i],...p).dist)));
      expect(closest).toBeLessThan(7);
    }
    expect(getRoadTypeSpec("lane").width).toBeLessThan(getRoadTypeSpec("residential").width);
    const closes = sampledRoads.filter(({road})=>road.id.startsWith("mb-")&&road.culDeSacEnd);
    if (id === "mangrove-bay-2") expect(closes.length).toBe(6);
    else expect(sampledRoads).toHaveLength(24);
    for (const road of closes) {
      expect(junctions.filter(j=>j.arms.some(a=>a.roadId===road.id)).length,road.id).toBe(1);
      expect(road.samples.every(p=>isOnLandOrBridge(...p,0,map)),road.id).toBe(true);
    }
  });
}

test("all islands have gentle inland relief without raising their coastline", () => {
  for (const {id} of REGIONS) {
    const map=loadRegionMap(id);
    const t=map.terrain;
    expect(t.elevationZones?.length,id).toBeGreaterThan(0);
    expect(t.polygon.every(p=>landHeight(...p,map)===0),id).toBe(true);
    expect(t.elevationZones.some(({bounds:[l,t,r,b]})=>landHeight((l+r)*.5,(t+b)*.5,map)>1),id).toBe(true);
  }
});
