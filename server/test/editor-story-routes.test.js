import { expect, test } from "bun:test";
import { createStoryRouter, routeLines, storyCatalog, storyScene, storySteps } from "../../game3d/editor-story-routes.js";
import { WORKSHOP_ANCHORS } from "../../shared/story-workshop.js";
import { STORY_POINTS } from "../../shared/story-anchors.js";
import { PAY_N_SPRAY_ID, travisOpeningLocations } from "../../shared/travis-opening-layout.js";
import { WAKE_HOME_ID, wakeUpBrokeLocations } from "../../shared/wake-up-broke.js";
import { loadRegionMap } from "../world/map-loader.js";

const base = loadRegionMap("vice-key-1");
const { map, places } = storyScene(base);
const route = createStoryRouter(map);
const catalog = storyCatalog();
const job = id => catalog.find(m => m.id === id);
const steps = id => storySteps(job(id), places).stops;

test("the editor resolves the Workshop catalog and both optional courier jobs", () => {
  expect(catalog.filter(m => m.overtime)).toHaveLength(2);
  for (const mission of catalog) {
    const preview = storySteps(mission, places);
    expect(preview.missing).toEqual([]);
    expect(route(preview.stops).gaps).toEqual([]);
  }
  expect(route(steps("wake_up_broke")).markers).toHaveLength(1);
  expect(steps("dockside_drop").map(s => s.pin)).toEqual(
    ["wake.redban", "dockside.car", "dockside.load", "dockside.drop"]);
  expect(steps("dockside_drop")[0].label).toContain("Talk to Redban");
  expect(steps("luanas_getaway_test")).toHaveLength(7);
  expect(steps("bob_fixes_it")[2].modifiers.escort).toBe(true);
});

test("the truck route follows streets into the garage approach and back to the shared handoff", () => {
  const stops = steps("get_travis_a_car");
  expect(stops.map(s => s.pin)).toEqual(["wake.car", "travis.spray", "travis.return", "travis.handoff"]);
  const { legs, markers } = route(stops);
  expect(legs).toHaveLength(2);
  expect(legs.every(leg => leg.length > 2 && leg.flat().every(Number.isFinite))).toBe(true);
  const { x, z } = travisOpeningLocations(map).PAY_N_SPRAY;
  expect(legs[0].at(-1)).toEqual([x, expect.any(Number), z]);
  expect(legs[1][0]).toEqual(legs[0].at(-1));
  expect(markers.at(-1).stops.map(s => s.number)).toEqual([3, 4]);
});

test("garage scale, rotation and saved overrides affect the same pin as in play", () => {
  const moved = { ...base, objects: base.objects.map(o => o.id === PAY_N_SPRAY_ID
    ? { ...o, scale: 1.5, rotY: 0, pos: [140, 0, -50] } : o) };
  expect(storyScene(moved).places["travis.spray"]).toMatchObject({ x: 140, z: -36.2 });
  const override = { x: 142, z: -35 };
  expect(storyScene({ ...moved, storyAnchors: { "travis.spray": override } }).places["travis.spray"]).toMatchObject(override);
});

test("a deleted stilt house flags the theft but preserves the garage and trailer", () => {
  const edited = { ...base, objects: base.objects.filter(o => o.id !== WAKE_HOME_ID) };
  expect(() => wakeUpBrokeLocations(edited)).toThrow(WAKE_HOME_ID);
  const partial = storyScene(edited);
  const preview = storySteps(job("get_travis_a_car"), partial.places);
  expect(preview.missing).toEqual([WORKSHOP_ANCHORS.JAKE_BLUE_STILT]);
  expect(preview.stops[1].point).toEqual(places["travis.spray"]);
  expect(partial.places["wake.spawn"]).toEqual(places["wake.spawn"]);
});

test("the authored bait-shop pin stays visible and shared car routes enter its delivery zone", () => {
  const saved = base.storyAnchors["dockside.drop"];
  expect(places["dockside.drop"]).toMatchObject(saved);
  for (const id of ["dockside_drop", "jakes_boat_run", "pay_redban"]) {
    const preview = steps(id), index = preview.findIndex(stop => stop.pin === "dockside.drop");
    const { legs } = route(preview.slice(index - 1, index + 1));
    const [x, , z] = legs[0].at(-1);
    expect(Math.hypot(x - saved.x, z - saved.z)).toBeLessThan(places["dockside.drop"].radius);
  }
});

test("Ray and Jake share the current SUNDIAL storefront, not the old deleted shop", () => {
  const ray = base.objects.find(o => o.id === STORY_POINTS["vicekey.ray_surf"].buildingId);
  expect(ray).toMatchObject({ assetType: "house:surfShop", shopSignText: "SUNDIAL" });
  const rayRoute = steps("rays_beach_rescue");
  const jakeStop = steps("jakes_boat_run").find(stop => stop.pin === "vicekey.ray_surf");
  expect(rayRoute[0].name).toBe("Sundial Surf Repair");
  expect(rayRoute[0].label).toContain(rayRoute[0].name);
  expect(rayRoute[0].point).toEqual(jakeStop.point);
  expect(rayRoute.at(-1).point).toEqual(jakeStop.point);
});

test("Pay Redban previews the selected buyer and reports missing alternatives and reward locations", () => {
  const mission = job("pay_redban");
  const clean = storySteps(mission, places), skim = storySteps(mission, places, { delivery_choice: "skim" });
  expect(clean.stops[2].pin).toBe("dockside.drop");
  expect(skim.stops[2].pin).toBe("marta.hotel");
  expect(skim.stops[2].modifiers.startWantedStars).toBe(2);
  expect(skim.stops[3].pin).toBe("dockside.pickup");
  expect(route(skim.stops).gaps).toEqual([]);
  const incomplete = { ...places, "marta.hotel": undefined, "vicekey.owned_trailer": undefined };
  expect(storySteps(mission, incomplete).missing).toEqual([WORKSHOP_ANCHORS.MARTA_HOTEL, WORKSHOP_ANCHORS.OWNED_TRAILER]);
});

test("missing and invalid stops break the line and disconnected roads never get a shortcut", () => {
  const mission = job("get_travis_a_car");
  const missing = storySteps(mission, { ...places, "travis.spray": undefined });
  expect(missing.missing).toContain(WORKSHOP_ANCHORS.PAY_N_SPRAY);
  expect(route(missing.stops).legs).toHaveLength(0);
  missing.stops[1].point = { x: NaN, z: NaN };
  expect(route(missing.stops).legs).toHaveLength(0);
  missing.stops[1].point = { x: 3900, z: 3900 };
  expect(route(missing.stops).gaps).toEqual(["1 → 2", "2 → 3"]);
  expect(storySteps({ steps: [] }, places).missing).toHaveLength(1);
});

test("repeat visits retain their numbers and mileage without painting over the dashes", () => {
  const { markers, legs, distance, distances } = route(steps("rosas_diner_run"));
  expect(markers[0].stops.map(s => s.number)).toEqual([1, 3]);
  expect(distance).toBeCloseTo(distances.get(2) * 2);
  expect(routeLines(legs)).toEqual([legs[0]]);
});
