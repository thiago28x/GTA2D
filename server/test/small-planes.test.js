import { describe, expect, it } from "bun:test";
import fs from "fs";
import path from "path";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { stepVehicle } from "../../shared/vehicle-physics.js";
import {
  isPlaneVehicle, isWaterCapableVehicle, SEAPLANE_CRUISE_ALTITUDE,
} from "../../shared/seaplane-physics.js";

const MAP = JSON.parse(
  fs.readFileSync(path.resolve("data/island-maps/vice-key-1.json"), "utf8")
);
const PLANES = ["skyhawk", "superCub", "pitts", "cropDuster", "goose", "mustang", "bonanza"];

function landingState(x, z) {
  return { x, z, heading: 0, speed: 14, altitude: 0.4, flightPhase: "landing", bumpVx: 0, bumpVz: 0 };
}
function runUntil(state, spec, input, steps = 60) {
  let res = {};
  for (let i = 0; i < steps; i++) {
    res = stepVehicle(state, input, 0.05, [], spec, MAP);
    if (res.landed || res.crashed || res.inWater) break;
  }
  return res;
}

describe("small planes", () => {
  it("catalog: 7 new aircraft with flight surfaces", () => {
    for (const id of PLANES) {
      const spec = getVehicleSpec(id);
      expect(spec.category).toBe("aircraft");
      expect(isPlaneVehicle(spec)).toBe(true);
      expect(["land", "amphibian"]).toContain(spec.flight);
    }
    expect(getVehicleSpec("goose").flight).toBe("amphibian");
    expect(isWaterCapableVehicle(getVehicleSpec("goose"))).toBe(true);
    expect(isWaterCapableVehicle(getVehicleSpec("skyhawk"))).toBe(false);
    expect(isPlaneVehicle(getVehicleSpec("helicopter"))).toBe(false);
  });

  it("land plane takes off from land and cruises", () => {
    const spec = getVehicleSpec("skyhawk");
    const state = { x: -25, z: 0, heading: Math.PI / 2, speed: 0, altitude: 0, flightPhase: "water", bumpVx: 0, bumpVz: 0 };
    for (let i = 0; i < 200 && state.flightPhase !== "cruise"; i++) {
      const res = stepVehicle(state, { up: true }, 0.05, [], spec, MAP);
      expect(res.crashed).toBe(false);
    }
    expect(state.flightPhase).toBe("cruise");
    expect(state.altitude).toBeCloseTo(SEAPLANE_CRUISE_ALTITUDE, 4);
  });

  it("land plane lands on land and enters water on splashdown", () => {
    const spec = getVehicleSpec("mustang");
    const onLand = landingState(0, 0);
    expect(runUntil(onLand, spec, { down: true }).landed).toBe(true);
    const onWater = landingState(41.8, 110);
    const splash = runUntil(onWater, spec, { down: true });
    expect(splash.inWater).toBe(true);
    expect(splash.crashed).toBe(false);
    expect(onWater.altitude).toBe(0);
  });

  it("amphibian Goose lands on both surfaces", () => {
    const spec = getVehicleSpec("goose");
    expect(runUntil(landingState(0, 0), spec, { down: true }).landed).toBe(true);
    expect(runUntil(landingState(41.8, 110), spec, { down: true }).landed).toBe(true);
  });
});
