import { expect, test } from "bun:test";
import {clearRoadApproach} from "./map-reachability.js";
import { loadRegionMap } from "../world/map-loader.js";
import { docksideLocations } from "../../shared/dockside-playtest.js";
import { resolveGround, partsArea } from "../../shared/ground-resolver.js";
import clip from "../../game3d/vendor/polygon-clipping.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { roadFurnitureColliders } from "../../shared/road-furniture.js";
import { PAY_N_SPRAY_ID, resprayGarage } from "../../shared/pay-n-spray-location.js";
import { withTravisOpeningAssets, travisOpeningLocations } from "../../shared/travis-opening-layout.js";
import { canMoveTo } from "../../shared/vehicle-physics.js";

const base = loadRegionMap("vice-key-1");
const map = withTravisOpeningAssets(base);
const colliders = buildIslandStaticLayout({ map }).colliders.concat(roadFurnitureColliders(map));
const clearLine = (a,b,radius) => {
  for (let i = 0; i <= 30; i++) {
    const t = i / 30;
    expect(canMoveTo(a[0] + (b[0]-a[0])*t,a[1] + (b[1]-a[1])*t,colliders,radius,.1,map)).toBe(true);
  }
};

test("painted mission approaches remain traversable and visible ground is clipped off roads", () => {
  const pieces = map.objects.filter(o => o.id.startsWith("vk-arrival-") || o.id.startsWith("story-pay-n-spray-frontage-"));
  expect(pieces.length).toBeGreaterThan(0);
  const ground=resolveGround(map);
  for (const {id,pos:[x,,z],assetType} of pieces) {
    const surface=ground.getSurface(id);
    if(surface?.allowed?.length)expect(partsArea(clip.intersection(surface.allowed,ground.roadReserve)),id).toBeLessThan(.0001);
    expect(canMoveTo(x,z,colliders,assetType.endsWith("walk") ? .43 : 1.48,.1,map)).toBe(true);
  }
  expect(partsArea(ground.getSurface("story-pay-n-spray-frontage-apron").allowed)).toBeGreaterThan(0);
});

test("walking routes from Redban and fish counter parking are clear", () => {
  const {meet} = docksideLocations(map);
  clearLine([-35.87,-29.75],[-33.35,-31.35],.43);
  clearLine([-33.35,-31.35],[-29.63,-33.75],.43);
  clearLine([-29.63,-33.75],[meet.x,meet.z],.43);
  clearLine([-99.0,67.05],[-99.12,69.98],.43);
  clearLine([-99.12,69.98],[-98.145,71.17],.43);
});

test("the Caminbro clears the marked garage apron and decorations follow its garage", () => {
  const { PAY_N_SPRAY, garage } = travisOpeningLocations(map);
  const road=clearRoadApproach(map,[PAY_N_SPRAY.x,PAY_N_SPRAY.z],colliders,1.48);
  expect(road).not.toBeNull();
  clearLine(road,[PAY_N_SPRAY.x,PAY_N_SPRAY.z],1.48);
  clearLine([PAY_N_SPRAY.x,PAY_N_SPRAY.z],[garage.bay.x,garage.bay.z],1.48);
  // An existing author-placed garage owns its approach, rather than leaving
  // behind orphaned art or appending duplicate pieces on reload.
  const moved = {...map,objects: map.objects.map(o => o.id === garage.id ? {...o,pos:[150,0,-46]} : o)};
  const repeated = withTravisOpeningAssets(moved);
  const parts = repeated.objects.filter(o => o.parentId === garage.id);
  expect(parts).toHaveLength(3);
  const movedGarage=moved.objects.find(o=>o.id===garage.id);
  expect(parts[0].pos[0]).toBeCloseTo(150 + Math.sin(movedGarage.rotY)*10.66*movedGarage.scale,4);
  expect(parts[0].pos[2]).toBeCloseTo(-46 + Math.cos(movedGarage.rotY)*10.66*movedGarage.scale,4);
  expect(base.objects.filter(o => o.id === PAY_N_SPRAY_ID)).toHaveLength(1);
  expect(base.objects.filter(o => o.parentId === PAY_N_SPRAY_ID)).toHaveLength(3);
});

test("ordinary Vice Key and Travis Workshop share one usable physical garage", () => {
  const regular = resprayGarage(base);
  const workshop = resprayGarage(map);
  expect(regular).toEqual(workshop);
  expect(regular.approach).toEqual(travisOpeningLocations(map).PAY_N_SPRAY);
  expect(resprayGarage(loadRegionMap("mangrove-bay-2"))).toBeNull();
  const ordinaryColliders = buildIslandStaticLayout({ map: base }).colliders.concat(roadFurnitureColliders(base));
  const road = clearRoadApproach(base,[regular.approach.x,regular.approach.z],ordinaryColliders,1.48);
  expect(road).not.toBeNull();
  for (const vehicleRadius of [1.32, 1.48]) {
    const waypoints = [road, [regular.approach.x, regular.approach.z], [regular.bay.x, regular.bay.z]];
    for (let n = 1; n < waypoints.length; n++) {
      const [x,z] = waypoints[n - 1], [tx,tz] = waypoints[n];
      for (let i = 0; i <= 30; i++) {
        expect(canMoveTo(x + (tx - x) * i / 30, z + (tz - z) * i / 30, ordinaryColliders, vehicleRadius, .1, base)).toBe(true);
      }
    }
  }
});
