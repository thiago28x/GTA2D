import { expect, test } from "bun:test";
import { loadRegionMap } from "../world/map-loader.js";
import { docksideLocations, soleDocksideMarina } from "../../shared/dockside-playtest.js";
import { partsArea, pointInParts, resolveGround } from "../../shared/ground-resolver.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { getPierDefs, isOnPier, onCustomLand } from "../../shared/island-math.js";
import { districtAt } from "../../shared/island-zones.js";
import { roadFurnitureColliders } from "../../shared/road-furniture.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { DEFAULT_VEHICLE_SPEC, stepVehicle } from "../../shared/vehicle-physics.js";

const map = loadRegionMap("vice-key-1");
const marina = soleDocksideMarina(map);
const ground = resolveGround(map);
const find = (id) => map.objects.find((o) => o.id === id && !o.deleted);
const local = ({ pos: [x, , z], rotY }, u, v) => [
  x + u * Math.cos(rotY) + v * Math.sin(rotY),
  z - u * Math.sin(rotY) + v * Math.cos(rotY),
];

test("Redban's exact placement and whole compound sit on a working waterfront", () => {
  expect(marina.id).toBe("added-1-house-redban");
  expect(marina.pos).toEqual([-23, 0, -37]);
  expect(marina.rotY).toBe(-2.77);
  // Bounds include the dry rack, office, boat staging and concrete apron,
  // not just the central warehouse walls.
  for (const u of [-3.55, 7.03]) for (const v of [-7.25, 5.75]) {
    expect(onCustomLand(...local(marina, u, v), .5, map.terrain)).toBe(true);
  }
  for (const [id, preset] of [["vk-lot-87", "viceIceHouse"], ["vk-lot-90", "viceNetLoft"], ["vk-lot-91", "viceFishPacking"]]) {
    const neighbor = find(id), owner = ground.getOwner(id);
    expect(neighbor.assetType).toBe("house:" + preset);
    expect(districtAt(map.zones, neighbor.pos[0], neighbor.pos[2])).toBe("commercial-budget");
    expect(ground.diagnostics.some((d) => d.severity === "warning" && [d.objectId, d.otherId].includes(id))).toBe(false);
    for (const u of [-owner.halfW, owner.halfW]) for (const v of [-owner.halfD, owner.halfD]) {
      expect(onCustomLand(...local(neighbor, u, v), .15, map.terrain)).toBe(true);
    }
  }
  const pier = getPierDefs(map).find(({ id }) => id === "vk-redban-pier");
  const inland = pier.zCenter + pier.length / 2 - .25;
  expect(onCustomLand(pier.x, inland, 0, map.terrain)).toBe(true);
  expect(onCustomLand(pier.x, pier.zCenter, 0, map.terrain)).toBe(false);
  expect(isOnPier(pier.x, pier.zCenter, 0, map)).toBe(true);
  expect(pointInParts(pier.x, inland, ground.getSurface("vk-redban-pier-walk").allowed)).toBe(true);
});

test("both cars can enter and leave the marina's mission bay and visitor parking", () => {
  const locations = docksideLocations(map);
  const parking = ground.getSurface("vk-redban-parking");
  expect(partsArea(parking.allowed)).toBeCloseTo(parking.fp.w * parking.fp.d, 3);
  expect(pointInParts(locations.car.x, locations.car.z, ground.getSurface("vk-redban-apron").allowed)).toBe(true);
  const arrival = [locations.MARINA.x, locations.MARINA.z];
  const bay = [arrival, [locations.car.x, locations.car.z]];
  const lot = [arrival, [-30.9, -28.8], [-32, -33.5], [-34.6, -35.25], [-36.6, -34.2], [-37.32, -31.0]];
  expect(pointInParts(...lot.at(-1), parking.allowed)).toBe(true);
  const colliders = buildIslandStaticLayout({ map }).colliders.concat(roadFurnitureColliders(map));
  for (const id of ["redHatchback", "elCamino"]) {
    const spec = { ...DEFAULT_VEHICLE_SPEC, ...getVehicleSpec(id), maxSpeed: 4.5 };
    for (const route of [bay, lot, bay.toReversed(), lot.toReversed()]) {
      const [[x, z], [tx, tz]] = route;
      const car = { x, z, heading: Math.atan2(tx - x, tz - z), speed: 0 };
      let next = 1;
      for (let tick = 0; tick < 540 && next < route.length; tick++) {
        const [nx, nz] = route[next];
        const a = Math.atan2(nx - car.x, nz - car.z) - car.heading;
        const turn = Math.atan2(Math.sin(a), Math.cos(a));
        const step = stepVehicle(car, { up: car.speed < 2.6, left: turn > .045, right: turn < -.045,
          brake: Math.abs(turn) > .95 && car.speed > 1.3 }, .03, colliders, spec, map);
        expect(step.collided || Boolean(car.sinking)).toBe(false);
        if (Math.hypot(nx - car.x, nz - car.z) < .50) next++;
      }
      expect(next).toBe(route.length);
    }
  }
});

test("about half the houses stay open and the marina keeps a fence-free working yard", () => {
  const homeCategories = new Set(["family", "stilt", "trailer", "rich"]);
  const homes = ground.owners.filter((o) => homeCategories.has(o.fp.recipe?.category));
  const receivingFences = new Set(ground.fences.flatMap((f) => f.owners));
  const openFraction = homes.filter((o) => !receivingFences.has(o.id)).length / homes.length;
  expect(openFraction).toBeGreaterThan(.44);
  expect(openFraction).toBeLessThan(.56);
  for (const id of [marina.id, "vk-lot-87", "vk-lot-90", "vk-lot-91"]) {
    expect(map.ground.overrides.find((o) => o.objectId === id).autoFence).toBe(false);
    expect(receivingFences.has(id)).toBe(false);
  }
  expect(ground.authoredFences.length).toBe(map.objects.filter((o) => !o.deleted && o.category === "fence").length);
});
