import { describe, expect, test } from "bun:test";
import { getCameraRelativeMoveDir } from "../shared/player-physics.js";
import { WalkCameraInput, computeWalkCameraAutoFollowDelta, MANUAL_ORBIT_COOLDOWN_MS } from "./camera-follow.js";

const DEG = Math.PI / 180;

describe("walking camera auto-follow", () => {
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

  for (const [name, input] of [
    ["backward key", { down: true }],
    ["sideways key", { right: true }],
    ["backward diagonal stick", { moveX: -0.5, moveY: -0.8 }],
  ]) {
    test(`held ${name} keeps a straight path while the camera settles behind it`, () => {
      const camera = new WalkCameraInput();
      let azimuth = 0.7;
      const initial = getCameraRelativeMoveDir(input, azimuth);
      let travel = 0;
      for (let frame = 0; frame < 360; frame++) {
        const walk = camera.resolve(input, azimuth);
        const move = getCameraRelativeMoveDir(input, walk.azimuth);
        expect(move.x * initial.x + move.z * initial.z).toBeCloseTo(1, 8);
        const delta = camera.follow({ azimuth, heading: walk.heading, speed: 5.6, dt: 1 / 60 });
        travel += Math.abs(delta);
        azimuth += delta;
      }
      expect(travel).toBeLessThanOrEqual(Math.PI + 1e-6);
      const forward = getCameraRelativeMoveDir({ up: true }, azimuth);
      expect(forward.x * initial.x + forward.z * initial.z).toBeGreaterThan(0.999);
      expect(camera.resolve({ up: true }, azimuth).azimuth).toBe(azimuth);
    });
  }

  test("stick jitter preserves the turn, releasing and pushing again uses the new view", () => {
    const camera = new WalkCameraInput();
    const input = { moveX: 0, moveY: -1 };
    const { heading } = camera.resolve(input, 0);
    const turn = camera.follow({ azimuth: 0, heading, speed: 5.6, dt: 0.05 });
    expect(turn).not.toBe(0);
    expect(camera.resolve({ ...input, moveX: 0.02 }, turn).azimuth).toBeCloseTo(0);
    expect(camera.resolve(input, turn + 0.4).azimuth).toBeCloseTo(0.4);
    expect(camera.resolve({}, turn).heading).toBeNull();
    expect(camera.resolve(input, turn).azimuth).toBe(turn);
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
