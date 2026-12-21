import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { validateIslandMap } from "../../shared/island-map-schema.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { resolveMapGround } from "../../shared/ground-resolver.js";
import { isOnLandOrBridge } from "../../shared/island-math.js";
import { protectionAt } from "../../shared/island-zones.js";
import { canPlayerMoveTo, vehicleObstacle } from "../../shared/player-physics.js";
import { sampleWalkway } from "../../shared/island-walks.js";
import { MANGROVE_ASSETS } from "../../shared/mangrove-assets.js";

const raw = JSON.parse(readFileSync(new URL("../../data/island-maps/mangrove-bay-2.json", import.meta.url)));
const checked = validateIslandMap(raw,"mangrove-bay-2");
const map = checked.map;
const isInfill = o => o.id.startsWith("mbd-");
const added = map.objects.filter(o=>isInfill(o)&&o.category==="building"&&!o.deleted);
const ground = resolveMapGround(map);
const layout = buildIslandStaticLayout({map});

test("density pass adds real, usable buildings on both halves, not decorative props", () => {
  expect(checked.ok).toBe(true);
  expect(added.length).toBeGreaterThanOrEqual(34);
  for(const prefix of ["mbd-nw-","mbd-sw-","mbd-east-"]){
    expect(added.filter(o=>o.id.startsWith(prefix)).length).toBeGreaterThanOrEqual(9);
  }
  const anchors = new Set(layout.buildingAnchors.map(a=>a.id));
  for(const o of added){
    const [x,,z]=o.pos;
    expect(anchors.has(o.id)).toBe(true);
    expect(isOnLandOrBridge(x,z,0,map)).toBe(true);
    expect(o.parkingSpots).toEqual([]);
    expect(protectionAt(map.zones,x,z)??null)
      .toBe(o.id.startsWith("mbd-civic-") ? "civic" : null);
  }
  for(const key of ["mender","weaver","bindery","pocket"]){
    expect(added.some(o=>o.assetType==="house:mb-"+key)).toBe(true);
    expect(MANGROVE_ASSETS[key].sign).toBeUndefined();
  }
});

test("new blocks preserve existing vehicle and boat locations and expose dry access", () => {
  const oldMap={...map,objects:map.objects.filter(o=>!isInfill(o))};
  for(const seed of [7,42,7777,9183]){
    expect(buildIslandStaticLayout({map,seed}).initialParkedVehicles)
      .toEqual(buildIslandStaticLayout({map:oldMap,seed}).initialParkedVehicles);
  }
  const vehicles = layout.initialParkedVehicles.map(vehicleObstacle);
  const newPaths=map.terrain.walkways.filter(w=>w.id.startsWith("mbd-"));
  expect(newPaths.length).toBeGreaterThanOrEqual(4);
  for(const path of newPaths){
    for(const [x,z] of sampleWalkway(path.points,.3)){
      if(!canPlayerMoveTo(x,z,layout.colliders,vehicles,.42,.55,{map})) {
        throw Error(path.name+" has a blocked walking line at "+x.toFixed(2)+","+z.toFixed(2));
      }
    }
  }
  const access=added.filter(o=>ground.getOwner(o.id)?.driveway).length;
  expect(access).toBeGreaterThanOrEqual(23);
});
