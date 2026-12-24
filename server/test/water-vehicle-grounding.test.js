import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three", () => THREE);

const { DrivableVehicle } = await import("../../game3d/car.js");
const { vehicleWaterY } = await import("../../game3d/vehicle-waterline.js");
const { VEHICLE_SPECS } = await import("../../shared/vehicle-catalog.js");
const { surfaceHeight } = await import("../../shared/island-math.js");
const { OCEAN_SURFACE_Y } = await import("../../shared/island-math.js");

function built(name = "fixture") {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);
  return {
    group,
    bodyGroup,
    wheels: [],
    rotors: [],
    doors: [],
    meta: { name, width: 1.6, length: 3.5 },
    dispose() {},
  };
}

// Synthetic flat island spanning [-20, 20] x [-20, 20]; open water outside.
const syntheticMap = {
  terrain: {
    polygon: [
      [-20, -20],
      [20, -20],
      [20, 20],
      [-20, 20],
    ],
  },
  roads: { paths: [] },
  objects: [],
};

test("DrivableVehicle copies flight and grounds water/amphibian aircraft on water immediately", () => {
  for (const carId of ["seaplane", "goose"]) {
    const v = new DrivableVehicle({
      carId,
      map: syntheticMap,
      x: 100,
      z: 100,
      groundY: 0.06,
      built: built(carId),
    });
    expect(v.spec.flight).toBe(VEHICLE_SPECS[carId].flight);
    expect(v.groundY).toBeCloseTo(vehicleWaterY(carId), 6);
    expect(v.group.position.y).toBeCloseTo(vehicleWaterY(carId), 6);
    expect(v.group.position.y).toBeLessThan(OCEAN_SURFACE_Y);
    v.dispose();
  }
});

test("amphibian aircraft stays on dry land height when parked on land", () => {
  const v = new DrivableVehicle({
    carId: "goose",
    map: syntheticMap,
    x: 0,
    z: 0,
    groundY: 0.06,
    built: built("goose"),
  });
  const expected = 0.06 + surfaceHeight(0, 0, syntheticMap);
  expect(v.groundY).toBeCloseTo(expected, 6);
  expect(v.group.position.y).toBeCloseTo(expected, 6);
  v.dispose();
});

test("every watercraft sits at its waterline immediately on spawn", () => {
  const watercraft = Object.values(VEHICLE_SPECS).filter((s) => s.category === "watercraft");
  expect(watercraft.length).toBeGreaterThan(0);
  for (const spec of watercraft) {
    const v = new DrivableVehicle({
      carId: spec.id,
      map: syntheticMap,
      x: 100,
      z: 100,
      groundY: 0.06,
      built: built(spec.id),
    });
    expect(v.groundY).toBeCloseTo(vehicleWaterY(spec.id), 6);
    expect(v.group.position.y).toBeCloseTo(vehicleWaterY(spec.id), 6);
    expect(v.group.position.y).toBeLessThan(OCEAN_SURFACE_Y);
    v.dispose();
  }
});
