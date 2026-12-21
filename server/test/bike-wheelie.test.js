import { expect, test } from "bun:test";
import { VEHICLE_SPECS } from "../../shared/vehicle-catalog.js";
import { canVehicleWheelie } from "../../shared/vehicle-physics.js";
import { VehicleSuspension } from "../../game3d/suspension.js";

test("canVehicleWheelie enables all bikes except Hardly-Davidson Cruiser", () => {
  const wheelieIds = Object.values(VEHICLE_SPECS)
    .filter((spec) => canVehicleWheelie(spec))
    .map((spec) => spec.id)
    .sort();

  expect(wheelieIds).toEqual(["bicycle", "bmxBike", "dirtBike", "scooter", "sportBike"]);
  expect(canVehicleWheelie(VEHICLE_SPECS.harleyCruiser)).toBe(false);
  expect(canVehicleWheelie({ carId: "harleyCruiser", spec: VEHICLE_SPECS.harleyCruiser })).toBe(false);
  expect(canVehicleWheelie(VEHICLE_SPECS.quadBike)).toBe(false);
  expect(canVehicleWheelie(VEHICLE_SPECS.redHatchback)).toBe(false);
});

test("VehicleSuspension pitches nose up on wheelie and keeps rear tire planted on ground", () => {
  const susp = new VehicleSuspension(VEHICLE_SPECS.dirtBike.suspension);
  const rearX = -0.78;
  const rearR = 0.3;
  susp.setWheeliePivotFromWheels([
    { isFront: false, radius: rearR, pivot: { position: { x: rearX, y: rearR, z: 0 } } },
    { isFront: true, radius: 0.32, pivot: { position: { x: 0.82, y: 0.32, z: 0 } } },
  ]);

  // Holding wheelie while moving forward raises nose smoothly
  for (let i = 0; i < 40; i++) {
    susp.update(1 / 60, { speed: 12, prevSpeed: 12, throttle: 1, wheelie: true });
  }
  expect(susp.wheelie).toBeGreaterThan(0.45);
  expect(susp.pitch).toBeGreaterThan(0.45);

  const mesh = { position: { y: 0 }, rotation: { x: 0, z: 0 } };
  susp.applyToMesh(mesh, "x");
  // Rear tire lowest point after rotating by `wheelie` around local origin + lifting by `mesh.position.y`
  const rearBottomY =
    mesh.position.y - Math.max(-0.04, susp.bounceY) +
    rearX * Math.sin(susp.wheelie) +
    rearR * Math.cos(susp.wheelie) -
    rearR;
  expect(Math.abs(rearBottomY)).toBeLessThan(1e-6);

  // Releasing wheelie or braking lowers the front wheel back to ground
  for (let i = 0; i < 60; i++) {
    susp.update(1 / 60, { speed: 12, prevSpeed: 12, throttle: 1, wheelie: false });
  }
  expect(susp.wheelie).toBeLessThan(0.02);
});

test("VehicleSuspension does not wheelie while stopped or braking", () => {
  const susp = new VehicleSuspension(VEHICLE_SPECS.sportBike.suspension);
  for (let i = 0; i < 30; i++) {
    susp.update(1 / 60, { speed: 0, prevSpeed: 0, wheelie: true });
  }
  expect(susp.wheelie).toBe(0);

  for (let i = 0; i < 30; i++) {
    susp.update(1 / 60, { speed: 10, prevSpeed: 10, brake: true, wheelie: true });
  }
  expect(susp.wheelie).toBe(0);
});
