import { expect, test } from "bun:test";
import { VEHICLE_SPECS } from "../../shared/vehicle-catalog.js";
import {
  canVehicleWheelie,
  detectMotorbikeLaunch,
  hasLaunchWheelie,
  isMotorbike,
} from "../../shared/vehicle-physics.js";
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

test("Ninja bike only pops a quick launch wheelie on sudden start, then releases unless Shift is held", () => {
  const launchIds = Object.values(VEHICLE_SPECS)
    .filter((spec) => hasLaunchWheelie(spec))
    .map((spec) => spec.id);
  expect(launchIds).toEqual(["sportBike"]);

  // Launch without holding Shift: pops up briefly, then drops back to 0
  const susp = new VehicleSuspension(VEHICLE_SPECS.sportBike.suspension);
  let speed = 0;
  let peak = 0;
  for (let i = 0; i < 24; i++) {
    const prevSpeed = speed;
    speed = Math.min(29, speed + 23.5 / 60);
    susp.update(1 / 60, { speed, prevSpeed, throttle: 1, wheelie: false, launchWheelie: true });
    if (susp.wheelie > peak) peak = susp.wheelie;
  }
  expect(peak).toBeGreaterThan(0.28);

  // Continue accelerating without Shift: should drop back down to 0 cleanly
  for (let i = 0; i < 40; i++) {
    const prevSpeed = speed;
    speed = Math.min(29, speed + 23.5 / 60);
    susp.update(1 / 60, { speed, prevSpeed, throttle: 1, wheelie: false, launchWheelie: true });
  }
  expect(susp.wheelie).toBe(0);

  // Launch while holding Shift: transitions seamlessly into a held wheelie
  const held = new VehicleSuspension(VEHICLE_SPECS.sportBike.suspension);
  speed = 0;
  for (let i = 0; i < 65; i++) {
    const prevSpeed = speed;
    speed = Math.min(29, speed + 23.5 / 60);
    held.update(1 / 60, { speed, prevSpeed, throttle: 1, wheelie: true, launchWheelie: true });
  }
  expect(held.wheelie).toBeGreaterThan(0.45);
});

test("motorbike launch exhaust triggers on sudden start from stop, not on slow acceleration or bicycles", () => {
  const motorbikeIds = Object.values(VEHICLE_SPECS)
    .filter((spec) => isMotorbike(spec))
    .map((spec) => spec.id)
    .sort();
  expect(motorbikeIds).toEqual(["dirtBike", "harleyCruiser", "scooter", "sportBike"]);
  expect(isMotorbike(VEHICLE_SPECS.bicycle)).toBe(false);
  expect(isMotorbike(VEHICLE_SPECS.bmxBike)).toBe(false);

  // Slow acceleration from stop should NOT trigger
  const slowBike = {};
  let slowSpeed = 0;
  const slowEvents = [];
  for (let i = 0; i < 60; i++) {
    const prevSpeed = slowSpeed;
    slowSpeed += 3.0 / 60; // gentle 3 m/s^2 acceleration
    const ev = detectMotorbikeLaunch(slowBike, { speed: slowSpeed, prevSpeed, throttle: 1, brake: false, dt: 1 / 60 });
    if (ev) slowEvents.push(ev);
  }
  expect(slowEvents).toEqual([]);

  // Sudden launch from stop triggers one burst + brief trail, then stops until re-stopped
  const fastBike = {};
  let fastSpeed = 0;
  const fastEvents = [];
  for (let i = 0; i < 40; i++) {
    const prevSpeed = fastSpeed;
    fastSpeed += 18.0 / 60;
    const ev = detectMotorbikeLaunch(fastBike, { speed: fastSpeed, prevSpeed, throttle: 1, brake: false, dt: 1 / 60 });
    if (ev) fastEvents.push(ev);
  }
  expect(fastEvents[0]).toBe("burst");
  expect(fastEvents.filter((e) => e === "burst").length).toBe(1);
  expect(fastEvents.filter((e) => e === "trail").length).toBeGreaterThanOrEqual(2);

  // Coming to a stop re-arms launch exhaust
  detectMotorbikeLaunch(fastBike, { speed: 0, prevSpeed: 0, throttle: 0, brake: false, dt: 1 / 60 });
  const secondLaunch = detectMotorbikeLaunch(fastBike, { speed: 0.3, prevSpeed: 0, throttle: 1, brake: false, dt: 1 / 60 });
  expect(secondLaunch).toBe("burst");
});

test("VehicleSuspension lifts rear axle in a stoppie on sudden stop, keeps front tire planted, then drops", () => {
  const susp = new VehicleSuspension(VEHICLE_SPECS.sportBike.suspension);
  const frontX = 0.82;
  const frontR = 0.32;
  susp.setWheeliePivotFromWheels([
    { isFront: false, radius: 0.3, pivot: { position: { x: -0.78, y: 0.3, z: 0 } } },
    { isFront: true, radius: frontR, pivot: { position: { x: frontX, y: frontR, z: 0 } } },
  ]);

  // Ride forward to arm stoppie
  for (let i = 0; i < 20; i++) {
    susp.update(1 / 60, { speed: 18, prevSpeed: 18, throttle: 1, stoppie: true });
  }
  expect(susp.stoppie).toBe(0);

  // Slam brakes down to 0
  let speed = 18;
  let peakStoppie = 0;
  for (let i = 0; i < 30; i++) {
    const prevSpeed = speed;
    speed = Math.max(0, speed - 58.9 / 60);
    susp.update(1 / 60, { speed, prevSpeed, brake: true, stoppie: true });
    if (susp.stoppie > peakStoppie) peakStoppie = susp.stoppie;
  }
  expect(peakStoppie).toBeGreaterThan(0.28);

  // Check front tire bottom stays tangent to ground during stoppie
  const peakSusp = new VehicleSuspension(VEHICLE_SPECS.sportBike.suspension);
  peakSusp.setWheeliePivotFromWheels([
    { isFront: false, radius: 0.3, pivot: { position: { x: -0.78, y: 0.3, z: 0 } } },
    { isFront: true, radius: frontR, pivot: { position: { x: frontX, y: frontR, z: 0 } } },
  ]);
  peakSusp.stoppie = 0.35;
  peakSusp.pitch = -0.35;
  const mesh = { position: { y: 0 }, rotation: { x: 0, z: 0 } };
  peakSusp.applyToMesh(mesh, "x");
  const frontBottomY =
    mesh.position.y - Math.max(-0.04, peakSusp.bounceY) +
    frontX * Math.sin(-peakSusp.stoppie) +
    frontR * Math.cos(-peakSusp.stoppie) -
    frontR;
  expect(Math.abs(frontBottomY)).toBeLessThan(1e-6);

  // After holding briefly at stop, rear axle falls cleanly back down to 0
  for (let i = 0; i < 40; i++) {
    susp.update(1 / 60, { speed: 0, prevSpeed: 0, brake: true, stoppie: true });
  }
  expect(susp.stoppie).toBe(0);
});

test("stepVehicle reduces steering authority during a Shift wheelie (game + server)", async () => {
  const { stepVehicle } = await import("../../shared/vehicle-physics.js");
  const spec = VEHICLE_SPECS.sportBike;
  const run = (input) => {
    const state = { x: 0, z: 0, heading: 0, speed: 12 };
    for (let i = 0; i < 30; i++) stepVehicle(state, input, 1 / 60, [], spec, null);
    return state.heading;
  };
  const normal = run({ up: true, left: true });
  const wheelie = run({ up: true, left: true, sprint: true });
  expect(normal).toBeGreaterThan(0.1);
  expect(wheelie).toBeGreaterThan(0);
  expect(wheelie).toBeLessThan(normal * 0.85);
  // Sprint in a car does nothing to steering.
  const carSpec = VEHICLE_SPECS.redHatchback;
  const carRun = (input) => {
    const state = { x: 0, z: 0, heading: 0, speed: 12 };
    for (let i = 0; i < 30; i++) stepVehicle(state, input, 1 / 60, [], carSpec, null);
    return state.heading;
  };
  expect(carRun({ up: true, left: true, sprint: true }))
    .toBeCloseTo(carRun({ up: true, left: true }), 10);
});
