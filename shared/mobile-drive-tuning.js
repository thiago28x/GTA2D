// Per-device touch controls. The server and client enforce the same
// bounded forward acceleration range independently of the global scale.
export const MOBILE_DRIVE_TUNING = Object.freeze({
  steering: Object.freeze({ min: 10, max: 300, step: 5, initial: 240 }),
  acceleration: Object.freeze({ min: 10, max: 200, step: 5, initial: 35 }),
  roadAssist: Object.freeze({ min: 0, max: 100, step: 5, initial: 100 }),
});

export function mobileForwardAccelScale(value) {
  return Number.isFinite(value)
    ? Math.max(MOBILE_DRIVE_TUNING.acceleration.min / 100, Math.min(MOBILE_DRIVE_TUNING.acceleration.max / 100, value))
    : 1;
}

// Road Assist needs enough steering lock for small-radius junctions.
// Both prediction and the room derive the same bounded yaw from speed.
export function assistedTurnRate(speed, turnRate) {
  return Math.max(turnRate, Math.min(17, speed / 2.4));
}
