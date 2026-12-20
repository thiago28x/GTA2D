import { describe, expect, it } from "bun:test";
import fs from "fs";
import {
  FEMALE_PRESETS, GLAM_PRESETS, MALE_PRESETS,
  driverPoolForVehicle, isPinkColor, pickDriverPreset,
} from "../../shared/driver-profiles.js";

const GIRLS = new Set([...FEMALE_PRESETS, ...GLAM_PRESETS]);

describe("driver profiles", () => {
  it("pink cars get girl drivers only (model, alt color, wake complaint)", () => {
    for (const v of [
      { carId: "homerPinkSedan" },
      { carId: "wakeComplaint" },
      { carId: "tanCompactSedan", colorHex: "#f2a8c8" },
      { carId: "redConvertible", spec: { id: "redConvertible", category: "sports" }, colorHex: "#e83e9e" },
    ]) {
      const pool = driverPoolForVehicle(v);
      expect(pool.length).toBeGreaterThan(0);
      for (const id of pool) expect(GIRLS.has(id)).toBe(true);
    }
    expect(isPinkColor("#f62988")).toBe(true);
    expect(isPinkColor("#e8452c")).toBe(false); // red is not pink
    expect(isPinkColor("#18a8c8")).toBe(false);
    expect(isPinkColor(null)).toBe(false);
  });

  it("work trucks get worker guys, never glam", () => {
    for (const carId of ["garbageTruck", "dumpTruck", "cementMixer", "towTruck", "excavator", "semiTruck"]) {
      const pool = driverPoolForVehicle({ carId, spec: { id: carId, category: "heavy" } });
      for (const id of pool) expect(MALE_PRESETS.includes(id)).toBe(true);
    }
  });

  it("signature matches: lifeguard, food truck, taxi, scooter", () => {
    expect(driverPoolForVehicle({ carId: "lifeguardTruck" })).toEqual(["lifeguard_ray"]);
    expect(driverPoolForVehicle({ carId: "foodTruckTaco" })).toContain("chef_heavy");
    expect(driverPoolForVehicle({ carId: "yellowTaxiCab" })).toContain("tropical_dad");
    for (const id of driverPoolForVehicle({ carId: "scooter" })) expect(GIRLS.has(id)).toBe(true);
  });

  it("ordinary cars accept anyone; pick falls back to civilian pool", () => {
    expect(driverPoolForVehicle({ carId: "tanCompactSedan", spec: { category: "sedan" } })).toBeNull();
    expect(driverPoolForVehicle(null)).toBeNull();
    const fallback = ["jason_coastal"];
    expect(pickDriverPreset({ carId: "tanCompactSedan" }, () => 0, fallback)).toBe("jason_coastal");
    expect(pickDriverPreset({ carId: "garbageTruck" }, () => 0, fallback)).toBe("mechanic_bob");
  });

  it("every pool preset exists in npcs3d presets", () => {
    const src = fs.readFileSync("npcs3d/presets.js", "utf8");
    const known = new Set([...src.matchAll(/\{ id: "([^"]+)"/g)].map((m) => m[1]));
    const pools = [
      driverPoolForVehicle({ carId: "homerPinkSedan" }),
      driverPoolForVehicle({ carId: "garbageTruck" }),
      driverPoolForVehicle({ carId: "jetSki" }),
      driverPoolForVehicle({ carId: "x", spec: { category: "exotic" } }),
      FEMALE_PRESETS, GLAM_PRESETS, MALE_PRESETS,
    ];
    for (const pool of pools) for (const id of pool) expect(known.has(id)).toBe(true);
  });
});
