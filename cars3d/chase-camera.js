// Smooth chase camera for the car studio. Position and look-at both follow one
// damped heading through the car, so the horizon rotates gently instead of
// swinging against a lagging camera orbit during turns.

export const CAMERA_SETTINGS_KEY = "cars3d.camera.v3";

// Higher, slightly further back and a touch narrower than the old defaults:
// less ground rushing past the low camera, less peripheral optical flow.
export const DEFAULT_CAMERA_SETTINGS = Object.freeze({
  follow: true, distance: 7.5, tilt: 3.2, speed: 2.5, lead: 3, fov: 55,
});

// Previously shipped defaults are upgraded on load without discarding custom
// slider choices.
const LEGACY_DEFAULTS = Object.freeze({
  follow: true, distance: 5.5, tilt: 2, speed: 3, lead: 4, fov: 60,
});

const CAMERA_LIMITS = Object.freeze({
  distance: [0, 25],
  tilt: [0, 15],
  speed: [0, 12],
  lead: [0, 30],
  fov: [20, 120],
});

// Comfort limits: steady yaw stays slow, and turns ramp in rather than jerk.
export const MAX_CHASE_YAW_ACCEL = 3.2; // rad/s^2
const HEIGHT_BLEND = 4.0; // s^-1, absorbs terrain / altitude steps
const CAR_EYE_HEIGHT = 1.1;

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const approach = (current, target, maxStep) =>
  current + clamp(target - current, -maxStep, maxStep);
const damp = (current, target, rate, dt) =>
  current + (target - current) * (1 - Math.exp(-rate * dt));

export function normalizeCameraSettings(raw) {
  const out = { ...DEFAULT_CAMERA_SETTINGS };
  if (typeof raw?.follow === "boolean") out.follow = raw.follow;
  for (const key of Object.keys(CAMERA_LIMITS)) {
    const value = raw?.[key];
    if (!Number.isFinite(value)) continue;
    const [min, max] = CAMERA_LIMITS[key];
    out[key] = clamp(value === LEGACY_DEFAULTS[key] ? DEFAULT_CAMERA_SETTINGS[key] : value, min, max);
  }
  return out;
}

export function loadCameraSettings(storage = window.localStorage) {
  let raw = null;
  try { raw = JSON.parse(storage.getItem(CAMERA_SETTINGS_KEY) || "{}"); }
  catch { raw = null; }
  return normalizeCameraSettings(raw);
}

/**
 * Stateful rig producing a steady chase pose. The view line always runs
 * through the car along the damped heading, keeping the car centred while the
 * horizon turns at a bounded rate. Horizontal distance and FOV stay exact.
 */
export function createChaseCameraRig() {
  let state = null;

  function step(car, settings, dt) {
    const stepDt = clamp(dt, 0.001, 0.05);
    const carY = (car.groundY || 0) + (car.altitude || 0);
    const revision = car.polyRevision ?? 0;
    if (!state || state.car !== car || state.revision !== revision) {
      state = { car, revision, heading: car.heading, yawRate: 0, height: carY };
    } else {
      const delta = wrapAngle(car.heading - state.heading);
      const speed = Math.max(0, settings.speed);
      const gain = 0.4 + speed * 0.9;
      const maxRate = 0.9 + Math.min(1.2, speed * 0.25);
      const desiredRate = clamp(delta * gain, -maxRate, maxRate);
      state.yawRate = approach(state.yawRate, desiredRate, MAX_CHASE_YAW_ACCEL * stepDt);
      state.heading = wrapAngle(state.heading + state.yawRate * stepDt);
      state.height = damp(state.height, carY, HEIGHT_BLEND, stepDt);
    }

    const fx = Math.sin(state.heading), fz = Math.cos(state.heading);
    const distance = settings.distance;
    const lead = settings.lead;
    return {
      heading: state.heading,
      yawRate: state.yawRate,
      position: {
        x: car.x - fx * distance,
        y: state.height + settings.tilt,
        z: car.z - fz * distance,
      },
      lookAt: {
        x: car.x + fx * lead,
        y: state.height + CAR_EYE_HEIGHT,
        z: car.z + fz * lead,
      },
      fov: settings.fov,
    };
  }

  return {
    step,
    reset() { state = null; },
    get heading() { return state?.heading ?? null; },
  };
}
