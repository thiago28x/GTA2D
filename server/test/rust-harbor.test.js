import { sampleWalkway } from "../../shared/island-walks.js";
import { canPlayerMoveTo, vehicleObstacle } from "../../shared/player-physics.js";
import { expect, test } from "bun:test";
import { getAssetApproxSize, buildIslandStaticLayout, getViceKeyLots } from "../../shared/island-layout.js";
import { landParts, validateIslandMap } from "../../shared/island-map-schema.js";
import { bridgeHeight, getBasePierDefs, isOnLandOrBridge, landHeight, onCustomLand, surfaceHeight } from "../../shared/island-math.js";
import { getRoadLayout } from "../../shared/road-furniture.js";
import { HARBOR_ASSETS, getHarborAsset, RUST_HARBOR_ID } from "../../shared/rust-harbor.js";
import { getRegion } from "../../shared/regions.js";
import { loadRegionMap } from "../world/map-loader.js";

const originalArea = 32297.55095;
const map = loadRegionMap(RUST_HARBOR_ID);
const polygonArea = (ring) => Math.abs(ring.reduce((sum, [x,z], i) => {
  const [nx,nz] = ring[(i + 1) % ring.length];
  return sum + x * nz - z * nx;
}, 0)) / 2;

test("Rust Harbor triples its first-pass land area and preserves Level 6", () => {
  expect(validateIslandMap(map, RUST_HARBOR_ID).ok).toBe(true);
  expect(polygonArea(map.terrain.polygon) / originalArea).toBeGreaterThan(4);
  const totalLand = landParts(map.terrain).reduce((a,[outer,...holes]) => a + polygonArea(outer) - holes.reduce((b,ring) => b+polygonArea(ring),0),0);
  expect(totalLand / 129546).toBeGreaterThan(2.95);
  expect(totalLand / 129546).toBeLessThan(3.15);
  expect(getViceKeyLots(map)).toEqual([]);
  expect(getBasePierDefs(map)).toEqual([]);
  expect(map.objects.every((entry) => entry.source === "added" && !entry.deleted)).toBe(true);
  const { sampledRoads } = getRoadLayout(map);
  expect(sampledRoads.length).toBeGreaterThanOrEqual(18);
  for (const { samples } of sampledRoads) {
    expect(samples.every(([x,z]) => isOnLandOrBridge(x,z,0,map))).toBe(true);
  }
  expect(isOnLandOrBridge(49,-110,0,map)).toBe(false); // Red Slip stays navigable water.
  expect(getRegion(RUST_HARBOR_ID).minLevel).toBe(6);
});

test("inland grades are drivable without raising the bays or changing Vice Key", () => {
  expect(landHeight(-70,-142,map)).toBe(0);
  expect(landHeight(-161,50,map)).toBeCloseTo(5.8,1);
  expect(landHeight(-268,316,map)).toBeCloseTo(9.2,1);
  expect(landHeight(191,315,map)).toBeCloseTo(8.5,1);
  expect(landHeight(-268,316,loadRegionMap("vice-key-1"))).toBe(0);
  // Wet crossings get the actual deck height, rather than raising sea level.
  for (const [x,z,deck] of [[-120,142,2.25],[202,147,2.25],[0,327,3]]) {
    expect(onCustomLand(x,z,0,map.terrain)).toBe(false);
    expect(landHeight(x,z,map)).toBe(0);
    expect(bridgeHeight(x,z,map)).toBeCloseTo(deck);
    expect(surfaceHeight(x,z,map)).toBeCloseTo(deck);
  }
  for (const { samples } of getRoadLayout(map).sampledRoads) {
    for(let i=1;i<samples.length;i++){
      const [x,z]=samples[i], [px,pz]=samples[i-1];
      const distance=Math.hypot(px-x,pz-z);
      if(distance>.01) expect(Math.abs(surfaceHeight(x,z,map)-surfaceHeight(px,pz,map))/distance).toBeLessThan(.19);
    }
  }
});

test("custom docks and buildings have consistent collisions and workable parking", () => {
  const visible = new Set(map.objects.map((entry) => getHarborAsset(entry.assetType)).filter(Boolean));
  expect(visible.size).toBeGreaterThan(0);
  // Shared catalog additions do not have to be placed on this map. Every
  // model still needs valid dimensions and a recognized collision/flat type.
  for (const [key, asset] of Object.entries(HARBOR_ASSETS)) {
    const type="house:rh-"+key;
    expect(getHarborAsset(type)).toBe(asset);
    const size=getAssetApproxSize(type);
    expect(size.radiusX,key).toBeGreaterThan(0);
    expect(size.radiusZ,key).toBeGreaterThan(0);
    expect(Boolean(size.isFlat),key).toBe(Boolean(asset.flat));
  }
  const gasStation = getAssetApproxSize("house:rh-fuel");
  const warehouse = getAssetApproxSize("house:rh-freight");
  expect(warehouse.w * warehouse.d).toBeGreaterThan(gasStation.w * gasStation.d * 5);
  expect(getAssetApproxSize("house:rh-yard").isFlat).toBe(true);

  const layout = buildIslandStaticLayout({ map });
  const building = map.objects.find((entry) => entry.id === "rh-burnoff-fuel");
  expect(layout.colliders.some(({ x,z }) => x === building.pos[0] && z === building.pos[2])).toBe(true);
  for (const entry of map.objects.filter(({assetType}) => assetType.startsWith("car:"))) {
    expect(layout.initialParkedVehicles.some(({modelId,x,z}) => modelId === entry.assetType.slice(4) &&
      x === entry.pos[0] && z === entry.pos[2])).toBe(true);
  }
});

test("all 25 pedestrian shortcuts stay on solid ground and clear the player collider", () => {
  const layout=buildIslandStaticLayout({map});
  const obstacles=layout.initialParkedVehicles.map(vehicleObstacle);
  expect(map.terrain.walkways).toHaveLength(25);
  let distance=0;
  for(const walk of map.terrain.walkways){
    const samples=sampleWalkway(walk.points);
    for(const [i,[x,z]] of samples.entries()){
      expect(onCustomLand(x,z,walk.width*.5,map.terrain),walk.id).toBe(true);
      expect(canPlayerMoveTo(x,z,layout.colliders,obstacles,.45,.55,{allowWater:true,map}),walk.id).toBe(true);
      if(i)distance+=Math.hypot(x-samples[i-1][0],z-samples[i-1][1]);
    }
  }
  expect(distance).toBeGreaterThan(850);
});

test("public civic sites have usable vehicle parking and security leaves the roads clear", () => {
  const layout=buildIslandStaticLayout({map});
  const ids=["rh-rust-harbor-hospital","rh-rust-harbor-police","rh-rust-harbor-fire"];
  expect(ids.map(id=>map.objects.find(o=>o.id===id)?.assetType)).toEqual(["house:hospital","house:policeStation","house:fireStation"]);
  for(const id of ids){
    const [x,,z]=map.objects.find(o=>o.id===id).pos;
    expect(layout.colliders.some(c=>c.x===x&&c.z===z)).toBe(true);
  }
  for(const id of ["rh-vehicle-hospital-ambulance","rh-vehicle-central-police-cruiser","rh-vehicle-fire-station-engine"]){
    const o=map.objects.find(o=>o.id===id);
    expect(layout.initialParkedVehicles.some(v=>v.modelId===o.assetType.slice(4)&&v.x===o.pos[0]&&v.z===o.pos[2])).toBe(true);
  }
  const blockers=map.objects.filter(o=>o.assetType?.startsWith("house:rh-security-"))
    .map(o=>layout.colliders.find(c=>c.x===o.pos[0]&&c.z===o.pos[2])).filter(Boolean);
  expect(blockers.length).toBeGreaterThan(25);
  for(const {samples,road} of getRoadLayout(map).sampledRoads){
    expect(samples.every(([x,z])=>canPlayerMoveTo(x,z,blockers,[],.90,.55,{allowWater:true,map})),road.id).toBe(true);
  }
});
