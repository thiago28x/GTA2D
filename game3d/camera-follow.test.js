import { describe, expect, test } from "bun:test";
import { computeWalkCameraAutoFollowDelta, MANUAL_ORBIT_COOLDOWN_MS } from "./camera-follow.js";

const DEG = Math.PI / 180;

describe("mobile walking camera auto-follow", () => {
  test("rotates gently toward the player heading when moving forward-diagonally", () => {
    // Camera azimuth 0 looks along -Z (heading PI). Heading PI - 45deg is forward-right.
    const delta = computeWalkCameraAutoFollowDelta({
      azimuth: 0,
      heading: Math.PI - 45 * DEG,
      speed: 5.6,
      dt: 1 / 60,
      followSpeed: 2.2,
    });
    expect(delta).toBeLessThan(0);
    expect(Math.abs(delta)).toBeGreaterThan(0);
    expect(Math.abs(delta)).toBeLessThan(1.8 / 60 + 1e-6);
  });

  test("does not rotate when disabled, orbiting, aiming, or standing still", () => {
    const base = { azimuth: 0, heading: Math.PI - 45 * DEG, speed: 5.6, dt: 1 / 60 };
    expect(computeWalkCameraAutoFollowDelta({ ...base, enabled: false })).toBe(0);
    expect(computeWalkCameraAutoFollowDelta({ ...base, isOrbiting: true })).toBe(0);
    expect(computeWalkCameraAutoFollowDelta({ ...base, isAiming: true })).toBe(0);
    expect(computeWalkCameraAutoFollowDelta({ ...base, speed: 0.3 })).toBe(0);
    expect(computeWalkCameraAutoFollowDelta({ ...base, dt: 0 })).toBe(0);
  });

  test("does not flip the camera when walking back toward it", () => {
    // Camera azimuth 0 looks along -Z; heading 0 walks toward +Z (directly at camera).
    expect(computeWalkCameraAutoFollowDelta({
      azimuth: 0,
      heading: 0,
      speed: 5.6,
      dt: 1 / 60,
    })).toBe(0);
    // 120 deg away from camera forward is also suppressed.
    expect(computeWalkCameraAutoFollowDelta({
      azimuth: 0,
      heading: Math.PI - 120 * DEG,
      speed: 5.6,
      dt: 1 / 60,
    })).toBe(0);
  });

  test("waits for the manual orbit cooldown before resuming", () => {
    const base = {
      azimuth: 0,
      heading: Math.PI - 45 * DEG,
      speed: 5.6,
      dt: 1 / 60,
      lastManualOrbitAt: 1000,
    };
    expect(computeWalkCameraAutoFollowDelta({ ...base, now: 1000 + MANUAL_ORBIT_COOLDOWN_MS - 1 })).toBe(0);
    expect(computeWalkCameraAutoFollowDelta({ ...base, now: 1000 + MANUAL_ORBIT_COOLDOWN_MS })).not.toBe(0);
  });

  test("caps angular velocity even with high followSpeed", () => {
    const dt = 0.05;
    const delta = computeWalkCameraAutoFollowDelta({
      azimuth: 0,
      heading: Math.PI - 75 * DEG,
      speed: 9.4,
      dt,
      followSpeed: 5.0,
    });
    expect(Math.abs(delta)).toBeCloseTo(1.8 * dt, 5);
  });
});
