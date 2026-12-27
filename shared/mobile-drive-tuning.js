// Per-device touch controls. Forward acceleration can only reduce the
// existing global scale; the server and client both enforce the same cap.
export const MOBILE_DRIVE_TUNING = Object.freeze({
  steering: Object.freeze({ min: 50, max: 160, step: 5, initial: 100 }),
  acceleration: Object.freeze({ min: 25, max: 100, step: 5, initial: 50 }),
});

export function mobileForwardAccelScale(value) {
  return Number.isFinite(value)
    ? Math.max(MOBILE_DRIVE_TUNING.acceleration.min / 100, Math.min(1, value))
    : 1;
}
