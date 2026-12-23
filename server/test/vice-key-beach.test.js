import { expect, test } from "bun:test";
import { loadRegionMap } from "../world/map-loader.js";
import { getIslandBoundsZ, getPierDefs, isOnPier, onCustomLand } from "../../shared/island-math.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { closestPointOnSegment2D, sampleRoadCurve } from "../../shared/road-network.js";
import { getRoadLayout, isRoadPavement, roadFurnitureColliders } from "../../shared/road-furniture.js";
import { partsArea, pointInParts, resolveGround } from "../../shared/ground-resolver.js";
import { canMoveTo } from "../../shared/vehicle-physics.js";

const map = loadRegionMap("vice-key-1");
const raw = buildIslandStaticLayout({ map }).colliders;
const roads = getRoadLayout(map);
const furniture = roadFurnitureColliders(map);
const colliders = raw.concat(furniture);

test("widened beaches connect to dry land and walkable fishing piers", () => {
  expect(getIslandBoundsZ(-139, map).southZ).toBeGreaterThan(66);
  expect(getIslandBoundsZ(61, map).southZ).toBeGreaterThan(83);
  const piers = getPierDefs(map).filter(p => p.id.startsWith("vk-coastal-pass-"));
  expect(piers.length).toBe(2);
  for (const pier of piers) {
    const shore = pier.length / 2 - .3;
    expect(onCustomLand(pier.x-Math.sin(pier.rotY)*shore,pier.zCenter-Math.cos(pier.rotY)*shore,0,map.terrain),pier.id).toBe(true);
    expect(onCustomLand(pier.x, pier.zCenter, 0, map.terrain)).toBe(false);
    expect(isOnPier(pier.x, pier.zCenter, 0, map)).toBe(true);
  }
});

test("authored coastal scenery stays dry and off roads", () => {
  const scenery = map.objects.filter(o => o.id.startsWith("vk-coastal-pass-") &&
    (o.category === "foliage" || o.category === "beach"));
  expect(scenery.length).toBeGreaterThan(0);
  for (const { pos: [x, , z] } of scenery) {
    expect(onCustomLand(x,z,0,map.terrain)).toBe(true);
    expect(isRoadPavement(x,z,map,.4)).toBe(false);
  }
});

test("all generated Vice Key lights sit off pavement, on land and outside building colliders", () => {
  expect(roads.poles.length).toBeGreaterThan(54);
  for (const { x,z } of roads.poles) {
    expect(onCustomLand(x,z,0,map.terrain)).toBe(true);
    expect(isRoadPavement(x,z,map,.35)).toBe(false);
    expect(canMoveTo(x,z,raw,.35,.10,map)).toBe(true);
  }
});

test("both marked stalls at each new shop and the marina are reachable from a road", () => {
  const ground=resolveGround(map);
  const parks=map.objects.filter(o=>o.id.startsWith("vk-coastal-pass-")&&o.assetType==="house:rh-guestpair");
  expect(parks.length).toBeGreaterThan(0);
  const segments=roads.sampledRoads.flatMap(({road})=>{
    const points=sampleRoadCurve(road.points,road.smooth,1);
    return points.slice(1).map((p,i)=>[points[i],p]);
  });
  for (const parking of parks) {
    const [x,,z]=parking.pos, c=Math.cos(parking.rotY),s=Math.sin(parking.rotY);
    const lot=ground.getSurface(parking.id);
    expect(partsArea(lot.allowed)).toBeGreaterThan(lot.fp.w * lot.fp.d - .025);
    for (const off of [-1.46,1.46]) {
      const px=x+c*off*parking.scale,pz=z-s*off*parking.scale;
      expect(pointInParts(px,pz,lot.allowed)).toBe(true);
      const from=segments.map(([a,b])=>closestPointOnSegment2D(px,pz,...a,...b))
        .filter(q=>q.dist<12 && (q.x-px)*s+(q.z-pz)*c > 0)
        .sort((a,b)=>a.dist-b.dist);
      expect(from.some(q=>Array.from({length:21},(_,i)=>{
        const t=i/20;return canMoveTo(px+(q.x-px)*t,pz+(q.z-pz)*t,colliders,1.48,.1,map);
      }).every(Boolean))).toBe(true);
    }
  }
});
