const DEAD_ZONE = 0.22;
const SPRINT_ENTER = 0.86;
const SPRINT_EXIT = 0.70;

// Leave room for thumb drift on each axis and reach full travel just
// inside the rim. Soft steering near center makes lane corrections easier.
function driveAxis(value, deadZone, full, curve) {
  const travel = Math.min(1, (Math.abs(value) - deadZone) / (full - deadZone));
  if (travel <= 0) return 0;
  const strength = travel * (1 - curve + curve * travel);
  return Math.sign(value) * Math.round(strength * 100) / 100;
}

export function touchDriveInput(input, stick, spec) {
  if (!stick || spec.category === "aircraft" || spec.category === "watercraft") return input;
  const { throttle, steer } = stick;
  return {
    ...input, throttle, steer,
    up: throttle > 0, down: throttle < 0, left: steer > 0, right: steer < 0,
  };
}

// Keep the existing axis dead zone, but use radial pressure for sprint so
// diagonals take the same effort. The lower release threshold avoids jitter
// at the edge of the stick; moving back toward the center returns to a walk.
export function sampleTouchStick(dx, dy, radius, wasSprinting = false) {
  const distance = Math.hypot(dx, dy);
  const scale = 1 / Math.max(distance, radius);
  const x = dx * scale;
  const y = dy * scale;
  return {
    dx: x * radius,
    dy: y * radius,
    left: x < -DEAD_ZONE,
    right: x > DEAD_ZONE,
    up: y < -DEAD_ZONE,
    down: y > DEAD_ZONE,
    throttle: driveAxis(-y, 0.16, 0.94, 0.25),
    steer: driveAxis(-x, 0.15, 0.90, 0.60),
    sprint: distance >= radius * (wasSprinting ? SPRINT_EXIT : SPRINT_ENTER),
  };
}
