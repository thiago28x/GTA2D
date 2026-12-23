import { expect, test } from "bun:test";
import { PROFILES } from "../../cars3d/show-models/profiles.js";
import { VEHICLE_SPECS } from "../../shared/vehicle-catalog.js";
import { selectCloseupVehicles, MAX_CLOSEUP_CARS } from "../../game3d/closeup-vehicle-selection.js";

const car = (x, rest = {}) => ({ carId: "blueSportGT", x, z: 0, ...rest });
const pick = (cars, driven = null, prior = []) =>
  selectCloseupVehicles(cars, { x: 0, z: 0 }, driven, id => Object.hasOwn(PROFILES, id), new Set(prior));

test("all detailed bodies map to shared gameplay catalog IDs, including Moonlight", () => {
  expect(Object.keys(PROFILES)).toHaveLength(12);
  expect(PROFILES.moonlight).toBeDefined();
  for (const id of Object.keys(PROFILES)) expect(VEHICLE_SPECS[id]).toBeDefined();
});

test("near LOD is capped and the driven car gets the first slot", () => {
  const parked = [5, 9, 10, 13, 16, 17].map(x => car(x));
  const driven = car(30);
  expect(pick([driven, ...parked], driven)).toEqual([driven, ...parked.slice(0, MAX_CLOSEUP_CARS - 1)]);
});

test("distance hysteresis preserves a closeup only until the exit threshold", () => {
  const moving = car(21);
  expect(pick([moving])).toEqual([]);
  expect(pick([moving], null, [moving])).toEqual([moving]);
  moving.x = 25;
  expect(pick([moving], null, [moving])).toEqual([]);
});

test("unsupported, wrecked and sinking vehicles keep the original mesh", () => {
  expect(pick([car(4, { carId: "helicopter" }), car(5, { damage: { exploded: true } }),
    car(6, { sinking: true })])).toEqual([]);
});
