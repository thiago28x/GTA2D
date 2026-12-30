import { getCameraRelativeMoveDir } from "../shared/player-physics.js";

export const MANUAL_ORBIT_COOLDOWN_MS = 1500;

const MIN_WALK_SPEED = 0.6;
const FULL_WALK_SPEED = 5.6;
const MAX_TURN_RAD_PER_SEC = 1.8;

// A held direction must survive the camera moving behind the walker.
// Subtract only automatic turns so manual orbit still steers normally.
export class WalkCameraInput {
  offset = 0;
  anchor = null;

  resolve(input, azimuth) {
    const dir = getCameraRelativeMoveDir(input, 0);
    // Allow small stick corrections. A new push or key combination is
    // relative to the view the player sees when they choose it.
    if (!dir.moving || !this.anchor ||
        dir.x * this.anchor.x + dir.z * this.anchor.z < Math.cos(Math.PI / 6)) {
      this.offset = 0;
      this.anchor = dir.moving ? dir : null;
    }
    const basis = azimuth - this.offset;
    return {
      azimuth: basis,
      heading: dir.moving ? basis + Math.atan2(dir.x, dir.z) : null,
    };
  }

  follow(options) {
    const delta = computeWalkCameraAutoFollowDelta(options);
    this.offset += delta;
    return delta;
  }
}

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
  if (Math.abs(angleDelta) < 1e-4) return 0;

  const speedScale = Math.min(1, speed / FULL_WALK_SPEED);
  const rate = Math.max(0.2, followSpeed) * 0.65 * speedScale;
  const rawDelta = angleDelta * (1 - Math.exp(-rate * dt));
  const maxStep = MAX_TURN_RAD_PER_SEC * dt;
  return Math.max(-maxStep, Math.min(maxStep, rawDelta));
}
