import { describe, expect, test } from "bun:test";
import { sampleTouchStick, touchDriveInput } from "./touch-joystick.js";

describe("touch joystick", () => {
  test("center is neutral and lighter motion walks", () => {
    const center = sampleTouchStick(2, -4, 40, true);
    expect(center).toMatchObject({ left: false, right: false, up: false, down: false, sprint: false });
    expect(sampleTouchStick(0, -20, 40)).toMatchObject({ up: true, down: false, sprint: false });
  });
  test("sprints at the edge in every direction without overshooting the ring", () => {
    expect(sampleTouchStick(-100, 0, 40)).toMatchObject({ dx: -40, dy: 0, left: true, sprint: true });
    expect(sampleTouchStick(25, -25, 40)).toMatchObject({ up: true, right: true, sprint: true });
    const capped = sampleTouchStick(60, 80, 40);
    expect(Math.hypot(capped.dx, capped.dy)).toBeCloseTo(40);
  });
  test("small edge movement maintains sprint until the stick moves inward", () => {
    expect(sampleTouchStick(35, 0, 40).sprint).toBe(true);
    expect(sampleTouchStick(32, 0, 40).sprint).toBe(false);
    expect(sampleTouchStick(32, 0, 40, true).sprint).toBe(true);
    expect(sampleTouchStick(26, 0, 40, true)).toMatchObject({ right: true, sprint: false });
  });

  test("road controls ignore drift and map each axis progressively in both directions", () => {
    const drive = (x, y) => touchDriveInput({ sprint: false }, sampleTouchStick(x, y, 40), { category: "sports" });
    expect(drive(5, 6)).toMatchObject({ throttle: 0, steer: 0, up: false, left: false });
    expect(drive(4, -40)).toMatchObject({ throttle: 1, steer: 0, sprint: false });
    expect(drive(0, 60)).toMatchObject({ throttle: -1, steer: 0, down: true });
    expect(drive(-50, 0)).toMatchObject({ throttle: 0, steer: 1, left: true });
    const half = drive(20, -20);
    expect(half.throttle).toBeGreaterThan(0);
    expect(half.throttle).toBeLessThan(0.5);
    expect(half.steer).toBeLessThan(0);
    expect(half.steer).toBeGreaterThan(-0.5);
    expect(drive(-20, 20)).toMatchObject({ throttle: -half.throttle, steer: -half.steer });
    expect(drive(40, -40).throttle).toBeGreaterThan(half.throttle);
    expect(drive(40, -40).steer).toBeLessThan(half.steer);
  });

  test("keeps buttons independent and leaves keyboard, boat and flight inputs alone", () => {
    const input = { up: true, brake: true, horn: true };
    const stick = sampleTouchStick(0, -20, 40);
    expect(touchDriveInput(input, stick, { category: "motorcycle" })).toMatchObject({ ...input, throttle: stick.throttle });
    expect(touchDriveInput(input, null, { category: "sports" })).toBe(input);
    for (const category of ["aircraft", "watercraft"]) {
      expect(touchDriveInput(input, stick, { category })).toBe(input);
    }
  });
});
