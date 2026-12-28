import { describe, expect, test } from "bun:test";
import { resetHandbrakeDrift, stepHandbrakeDrift } from "../../shared/handbrake-drift.js";

// Simulate the cars.html studio loop: handbrake decel, boosted steering,
// displacement along velHeading.
function simulate({ seconds = 1, brake = true, steer = 1, speed = 20, turnRate = 2.6 } = {}) {
  const state = { heading: 0, speed, x: 0, z: 0 };
  resetHandbrakeDrift(state);
  const dt = 1 / 60, brakeDecel = 32;
  let maxSlip = 0;
  for (let i = 0; i < seconds / dt; i++) {
    const drift = stepHandbrakeDrift(state, { brake, steer, dt, baseTurnRate: turnRate * Math.min(1, 0.35 + state.speed / 8) });
    if (brake) state.speed = Math.max(0, state.speed - (brakeDecel * drift.decelScale + drift.scrubDecel) * dt);
    if (steer && state.speed > 0.08) {
      const speedFactor = Math.min(1, 0.35 + state.speed / 8);
      state.heading += steer * turnRate * speedFactor * drift.turnBoost * dt;
    }
    state.x += Math.sin(drift.velHeading) * state.speed * dt;
    state.z += Math.cos(drift.velHeading) * state.speed * dt;
    maxSlip = Math.max(maxSlip, Math.abs(state.slipAngle));
  }
  return { state, maxSlip };
}

describe("handbrake drift", () => {
  test("handbrake + steer drifts: rear steps out, momentum mostly kept", () => {
    const { state, maxSlip } = simulate({ seconds: 1 });
    expect(maxSlip).toBeGreaterThan(0.35); // clear slip angle, not a grip turn
    expect(state.speed).toBeGreaterThan(8.5); // not stopped dead (was 20)
    expect(state.heading).toBeGreaterThan(1.6); // strong yaw, capped below pirouette
  });

  test("normal steering barely slips", () => {
    const { maxSlip } = simulate({ seconds: 1, brake: false });
    expect(maxSlip).toBeLessThan(0.12);
  });

  test("handbrake straight slows more than drifting, still not instant stop", () => {
    const straight = simulate({ seconds: 1, steer: 0 }).state.speed;
    const drifting = simulate({ seconds: 1, steer: 1 }).state.speed;
    expect(straight).toBeLessThan(drifting);
    expect(straight).toBeGreaterThan(5);
  });

  test("low speed handbrake is a full brake again", () => {
    const state = { heading: 0, speed: 3 };
    resetHandbrakeDrift(state);
    const drift = stepHandbrakeDrift(state, { brake: true, steer: 1, dt: 1 / 60 });
    expect(drift.handbrakeActive).toBe(false);
    expect(drift.decelScale).toBe(1);
  });

  test("release recovers grip and realigns velocity with the nose", () => {
    const { state } = simulate({ seconds: 0.8 });
    expect(Math.abs(state.slipAngle)).toBeGreaterThan(0.2);
    for (let i = 0; i < 60; i++) {
      stepHandbrakeDrift(state, { brake: false, steer: 0, dt: 1 / 60 });
    }
    expect(state.driftFactor).toBe(0);
    expect(Math.abs(state.slipAngle)).toBeLessThan(0.02);
  });

  test("fastest car held handbrake does not pirouette", () => {
    // 68 m/s, turnRate 3.8, held Space+steer to a stop.
    const { state, maxSlip } = simulate({ seconds: 3, speed: 68, turnRate: 3.8 });
    expect(maxSlip).toBeGreaterThan(0.3);
    // Fast yaw is the fun; total rotations held-to-stop stay ~2, not 4+.
    expect(state.heading).toBeLessThan(Math.PI * 2 * 2.2);
  });

  test("slip angle is capped, held handbrake slides instead of spinning", () => {
    const { maxSlip } = simulate({ seconds: 3 });
    expect(maxSlip).toBeLessThanOrEqual(1.05 + 1e-9);
  });
});
