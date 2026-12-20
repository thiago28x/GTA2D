const DEAD_ZONE = 0.22;
const SPRINT_ENTER = 0.86;
const SPRINT_EXIT = 0.70;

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
    sprint: distance >= radius * (wasSprinting ? SPRINT_EXIT : SPRINT_ENTER),
  };
}
