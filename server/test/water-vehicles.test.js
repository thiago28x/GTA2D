import { describe, expect, it } from "bun:test";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { isOnLandOrBridge } from "../../shared/island-math.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { stepVehicle } from "../../shared/vehicle-physics.js";

describe("Water vehicles: pier spawning & driving physics", () => {
  it("spawns random watercraft next to ~30% of piers in water", () => {
    const watercraftIds = new Set(["jetSki", "speedboat", "sailboat"]);
    let totalWatercraft = 0;
    const seeds = [101, 202, 303, 404, 505];

    for (const seed of seeds) {
      const { initialParkedVehicles } = buildIslandStaticLayout(seed);
      const boats = initialParkedVehicles.filter((v) => watercraftIds.has(v.modelId));
      totalWatercraft += boats.length;
      for (const b of boats) {
        expect(isOnLandOrBridge(b.x, b.z, 0.5)).toBe(false);
      }
    }

    // 22 piers * 5 seeds = 110 pier rolls; 30% ~= 33 (allow wide statistical margin)
    expect(totalWatercraft).toBeGreaterThan(10);
    expect(totalWatercraft).toBeLessThan(65);
  });

  it("jetSki and speedboat feel noticeably quicker to accelerate and turn than sailboat", () => {
    const dt = 1 / 60;
    const driveFor = (modelId, seconds) => {
      const spec = getVehicleSpec(modelId);
      const state = { x: 0, z: 120, heading: 0, speed: 0, bumpVx: 0, bumpVz: 0 };
      const steps = Math.round(seconds / dt);
      for (let i = 0; i < steps; i++) {
        stepVehicle(state, { up: true, left: true }, dt, [], spec);
      }
      return state;
    };

    const jetSki = driveFor("jetSki", 2.0);
    const speedboat = driveFor("speedboat", 2.0);
    const sailboat = driveFor("sailboat", 2.0);

    expect(jetSki.speed).toBeGreaterThan(sailboat.speed * 1.8);
    expect(speedboat.speed).toBeGreaterThan(sailboat.speed * 1.8);
    expect(Math.abs(jetSki.heading)).toBeGreaterThan(Math.abs(sailboat.heading) * 1.5);
    expect(Math.abs(speedboat.heading)).toBeGreaterThan(Math.abs(sailboat.heading) * 1.2);
  });

  it("keeps watercraft off land and bridges", () => {
    const spec = getVehicleSpec("jetSki");
    // Start in water just south of the island, drive north toward land
    const state = { x: 0, z: 75, heading: Math.PI, speed: 15, bumpVx: 0, bumpVz: 0 };
    let hitLand = false;
    for (let i = 0; i < 240; i++) {
      const res = stepVehicle(state, { up: true }, 1 / 60, [], spec);
      if (res.collided) {
        hitLand = true;
        break;
      }
    }
    expect(hitLand).toBe(true);
    expect(isOnLandOrBridge(state.x, state.z, 0.5)).toBe(false);
  });
});
