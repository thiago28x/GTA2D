import { describe, expect, it } from "bun:test";
import fs from "fs";
import path from "path";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { stepVehicle } from "../../shared/vehicle-physics.js";
import {
  HELI_CRASH_LANDING_SPEED,
  HELI_MAX_ALTITUDE,
} from "../../shared/helicopter-physics.js";

const VICE_KEY_MAP = JSON.parse(
  fs.readFileSync(path.resolve("data/island-maps/vice-key-1.json"), "utf8")
);
const spec = getVehicleSpec("helicopter");
const DT = 0.05;

function makeState(overrides = {}) {
  return {
    x: 0, z: 0, heading: 0, speed: 0, altitude: 0,
    flightPhase: "grounded", bumpVx: 0, bumpVz: 0,
    ...overrides,
  };
}

function run(state, input, seconds, colliders = []) {
  let res;
  let crashed = false;
  let landed = false;
  for (let t = 0; t < seconds; t += DT) {
    res = stepVehicle(state, input, DT, colliders, spec, VICE_KEY_MAP);
    crashed = crashed || res.crashed;
    landed = landed || res.landed;
  }
  return { ...res, crashed, landed };
}

describe("Helicopter driving module", () => {
  it("does not taxi on skids, spools up with Shift, climbs, hovers, pitches, yaws and lands with Space", () => {
    const state = makeState();

    // W on the ground is pitch, not throttle: the heli stays put.
    run(state, { up: true }, 2);
    expect(state.altitude).toBe(0);
    expect(Math.hypot(state.x, state.z)).toBeLessThan(0.1);

    // Shift spools the rotor first, then lifts off and climbs.
    run(state, { sprint: true }, 0.3);
    expect(state.rotorSpool).toBeGreaterThan(0);
    expect(state.altitude).toBe(0);
    run(state, { sprint: true }, 3);
    expect(state.flightPhase).toBe("airborne");
    expect(state.altitude).toBeGreaterThan(5);

    // Neutral collective auto-hovers at the same altitude.
    const hoverAltitude = state.altitude;
    run(state, {}, 2);
    expect(state.altitude).toBeCloseTo(hoverAltitude, 5);

    // A yaws in a hover without translating.
    const startHeading = state.heading;
    run(state, { left: true }, 1);
    expect(state.heading).toBeGreaterThan(startHeading + 0.8);
    expect(Math.hypot(state.x, state.z)).toBeLessThan(0.5);
    state.heading = Math.PI / 2; // nose east, stay over land

    // W pitches forward and builds real airspeed; releasing it hover-brakes.
    run(state, { up: true }, 2);
    expect(state.speed).toBeGreaterThan(15);
    expect(state.x).toBeGreaterThan(15);
    run(state, {}, 4);
    expect(Math.abs(state.speed)).toBeLessThan(2);

    // Space descends and lands gently.
    const res = run(state, { brake: true }, 6);
    expect(state.altitude).toBe(0);
    expect(state.flightPhase).toBe("grounded");
    expect(res.crashed).toBe(false);
    expect(res.inWater).toBe(false);
  });

  it("caps climb at max altitude and S brakes then reverses", () => {
    const state = makeState({ altitude: 20, rotorSpool: 1, flightPhase: "airborne" });
    run(state, { sprint: true }, 4);
    expect(state.altitude).toBeLessThanOrEqual(HELI_MAX_ALTITUDE);
    expect(state.altitude).toBeGreaterThan(HELI_MAX_ALTITUDE - 1);

    run(state, { up: true }, 3);
    expect(state.speed).toBeGreaterThan(10);
    run(state, { down: true }, 5);
    expect(state.speed).toBeLessThan(0);
    expect(state.speed).toBeGreaterThanOrEqual(spec.reverseMax - 0.5);
  });

  it("crashes on a fast touchdown, lands hard-but-safe slower", () => {
    const fast = makeState({
      altitude: 1, rotorSpool: 1, flightPhase: "airborne",
      speed: HELI_CRASH_LANDING_SPEED + 6,
      velX: 0, velZ: HELI_CRASH_LANDING_SPEED + 6,
    });
    let res = run(fast, { brake: true }, 2);
    expect(res.crashed).toBe(true);
    expect(fast.altitude).toBe(0);
    expect(fast.speed).toBe(0);

    const slow = makeState({
      altitude: 1, rotorSpool: 1, flightPhase: "airborne",
      speed: 6, velX: 0, velZ: 6,
    });
    res = run(slow, { brake: true }, 3);
    expect(res.crashed).toBe(false);
    expect(slow.altitude).toBe(0);
  });

  it("only collides with buildings low, and ditches in water instead of sinking mid-flight", () => {
    const wall = [{ x: 0, z: 6, halfW: 4, halfD: 1 }];

    // High above the same building: no collision.
    const high = makeState({
      altitude: 12, rotorSpool: 1, flightPhase: "airborne",
      speed: 20, velX: 0, velZ: 20,
    });
    let res = run(high, { up: true }, 0.6, wall);
    expect(res.collided).toBe(false);
    expect(high.z).toBeGreaterThan(6);

    // Low and slow: push-out, no crash. Low and fast: rotor strike crash.
    const lowSlow = makeState({
      altitude: 1.5, rotorSpool: 1, flightPhase: "airborne",
      speed: 5, velX: 0, velZ: 5,
    });
    res = run(lowSlow, {}, 1.2, wall);
    expect(res.crashed).toBe(false);
    expect(lowSlow.z).toBeLessThan(6);

    const lowFast = makeState({
      altitude: 1.5, rotorSpool: 1, flightPhase: "airborne",
      speed: 24, velX: 0, velZ: 24,
    });
    res = run(lowFast, { up: true }, 0.6, wall);
    expect(res.crashed).toBe(true);

    // Over open water south of the island: airborne is fine, touchdown ditches.
    const overWater = makeState({
      x: 41.8, z: 110, altitude: 8, rotorSpool: 1, flightPhase: "airborne",
    });
    res = run(overWater, {}, 1);
    expect(res.inWater).toBe(false);
    res = run(overWater, { brake: true }, 4);
    expect(overWater.altitude).toBe(0);
    expect(res.inWater).toBe(true);
    expect(res.crashed).toBe(false);
  });

  it("auto-lands when coasting driverless (idle brake input)", () => {
    const state = makeState({
      altitude: 9, rotorSpool: 1, flightPhase: "airborne",
      speed: 12, velX: 0, velZ: 12,
    });
    const res = run(state, { brake: true }, 6);
    expect(state.altitude).toBe(0);
    expect(res.crashed).toBe(false);
    expect(Math.abs(state.speed)).toBeLessThan(1);
  });
});
