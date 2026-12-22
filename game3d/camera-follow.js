export const MANUAL_ORBIT_COOLDOWN_MS = 1500;

const MIN_WALK_SPEED = 0.6;
const FULL_WALK_SPEED = 5.6;
const BACKWARD_FULL_RAD = (80 * Math.PI) / 180;
const BACKWARD_ZERO_RAD = (115 * Math.PI) / 180;
const MAX_TURN_RAD_PER_SEC = 1.8;

/**
 * Computes the azimuth delta (in radians) to gently rotate a third-person
 * walking camera behind the player's movement heading on touch devices.
 *
 * Returns 0 when idle, aiming, orbiting, within the post-orbit grace period,
 * or walking backward toward the camera (preventing a 180-degree spin loop).
 */
export function computeWalkCameraAutoFollowDelta({
  azimuth,
  heading,
  speed,
  dt,
  followSpeed = 2.2,
  enabled = true,
  isOrbiting = false,
  isAiming = false,
  lastManualOrbitAt = 0,
  now = 0,
}) {
  if (!enabled || isOrbiting || isAiming) return 0;
  if (!(dt > 0) || !(speed > MIN_WALK_SPEED)) return 0;
  if (lastManualOrbitAt > 0 && now - lastManualOrbitAt < MANUAL_ORBIT_COOLDOWN_MS) return 0;

  const followAzimuth = Math.atan2(-Math.sin(heading), -Math.cos(heading));
  const angleDelta = Math.atan2(
    Math.sin(followAzimuth - azimuth),
    Math.cos(followAzimuth - azimuth),
  );
  const absDelta = Math.abs(angleDelta);
  if (absDelta < 1e-4 || absDelta >= BACKWARD_ZERO_RAD) return 0;

  const weight = absDelta <= BACKWARD_FULL_RAD
    ? 1
    : 1 - (absDelta - BACKWARD_FULL_RAD) / (BACKWARD_ZERO_RAD - BACKWARD_FULL_RAD);
  const speedScale = Math.min(1, speed / FULL_WALK_SPEED);
  const rate = Math.max(0.2, followSpeed) * 0.65 * weight * speedScale;
  const rawDelta = angleDelta * (1 - Math.exp(-rate * dt));
  const maxStep = MAX_TURN_RAD_PER_SEC * dt;
  return Math.max(-maxStep, Math.min(maxStep, rawDelta));
}
