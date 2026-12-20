import { describe, expect, test } from "bun:test";
import { sampleTouchStick } from "./touch-joystick.js";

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
});
