import { expect, test } from "bun:test";
import { loadRegionMap } from "../world/map-loader.js";
import { docksideLocations } from "../../shared/dockside-playtest.js";
import { resolveGround, partsArea } from "../../shared/ground-resolver.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { isRoadPavement, roadFurnitureColliders } from "../../shared/road-furniture.js";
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

test("painted mission approaches remain outside traffic and free of solid objects", () => {
  const pieces = map.objects.filter(o => o.id.startsWith("vk-arrival-") || o.id.startsWith("story-pay-n-spray-frontage-"));
  expect(pieces).toHaveLength(8);
  for (const {pos:[x,,z],assetType} of pieces) {
    expect(isRoadPavement(x,z,map,0)).toBe(false);
    expect(canMoveTo(x,z,colliders,assetType.endsWith("walk") ? .43 : 1.48,.1,map)).toBe(true);
  }
  expect(partsArea(resolveGround(map).getSurface("story-pay-n-spray-frontage-apron").allowed)).toBeGreaterThan(12);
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
  clearLine([140.75,-33.78],[PAY_N_SPRAY.x,PAY_N_SPRAY.z],1.48);
  clearLine([PAY_N_SPRAY.x,PAY_N_SPRAY.z],[garage.bay.x,garage.bay.z],1.48);
  // An existing author-placed garage owns its approach, rather than leaving
  // behind orphaned art or appending duplicate pieces on reload.
  const moved = {...map,objects: map.objects.map(o => o.id === garage.id ? {...o,pos:[150,0,-46]} : o)};
  const repeated = withTravisOpeningAssets(moved);
  const parts = repeated.objects.filter(o => o.parentId === garage.id);
  expect(parts).toHaveLength(3);
  expect(parts[0].pos[0]).toBeCloseTo(150 + Math.sin(-.83576662)*10.66,4);
  expect(parts[0].pos[2]).toBeCloseTo(-46 + Math.cos(-.83576662)*10.66,4);
  expect(base.objects.some(o => o.id.startsWith("story-pay-n-spray-frontage-"))).toBe(false);
});
