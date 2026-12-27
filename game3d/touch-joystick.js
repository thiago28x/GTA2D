import { isWaterCapableVehicle } from "../shared/seaplane-physics.js";
import { MOBILE_DRIVE_TUNING } from "../shared/mobile-drive-tuning.js";

const LEGACY_DEAD_ZONE = 0.22;
const WALK_DEAD_ZONE = 0.13;
const STEER_DEAD_ZONE = 0.16;
const rounded = value => Math.round(value * 100) / 100 || 0;
const roundedSteer = value => Math.round(value * 1000) / 1000 || 0;
const smoothstep = value => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

export function usesTouchRoadControls(spec) {
  return Boolean(spec && spec.category !== "aircraft" && !isWaterCapableVehicle(spec));
}

// Road mode projects onto one horizontal axis. Neither pressing a pedal
// nor drifting vertically with the left thumb can change the other axis.
export function sampleTouchStick(dx, dy, radius, road = false) {
  if (road) {
    const x = Math.max(-1, Math.min(1, dx / radius));
    const travel = Math.max(0, Math.min(1, (Math.abs(x) - STEER_DEAD_ZONE) / (0.95 - STEER_DEAD_ZONE)));
    return { dx: x * radius, dy: 0, roadAxis: -x,
      steer: roundedSteer(-Math.sign(x) * travel * travel * (0.5 + 0.5 * travel)),
      deliberate: Math.abs(x) > 0.18,
    };
  }
  const distance = Math.hypot(dx, dy);
  const scale = 1 / Math.max(distance, radius);
  const x = dx * scale, y = dy * scale;
  const travel = Math.max(0, Math.min(1, (distance / radius - WALK_DEAD_ZONE) / (0.95 - WALK_DEAD_ZONE)));
  const strength = travel * (0.70 + 0.30 * travel);
  return {
    dx: x * radius, dy: y * radius,
    moveX: distance ? rounded(dx / distance * strength) : 0,
    moveY: distance ? rounded(-dy / distance * strength) : 0,
    // Aircraft and watercraft retain their existing four-way controls.
    left: x < -LEGACY_DEAD_ZONE, right: x > LEGACY_DEAD_ZONE,
    up: y < -LEGACY_DEAD_ZONE, down: y > LEGACY_DEAD_ZONE,
  };
}

export function touchWalkInput(input, stick, sprintHeld = false) {
  if (!stick) return sprintHeld ? { ...input, sprint: true } : input;
  const { moveX, moveY } = stick;
  return { ...input, moveX, moveY, left: moveX < 0, right: moveX > 0,
    up: moveY > 0, down: moveY < 0, sprint: input.sprint || sprintHeld };
}

export function touchLegacyInput(input, stick) {
  if (!stick) return input;
  const { left, right, up, down } = stick;
  return { ...input, left, right, up, down };
}

export function createTouchPedals() {
  return { gas: false, brake: false, gasTime: 0, stoppedTime: 0, reversing: false };
}

// A short gas press is useful for parking. A longer hold builds up smoothly.
// Brake wins if both pedals are down; holding it beyond a short full stop
// selects reverse, never an immediate brake-to-reverse lurch.
export function sampleTouchPedals(pedals, speed, dt) {
  if (pedals.brake) {
    pedals.gasTime = 0;
    if (!pedals.reversing) {
      pedals.stoppedTime = Math.abs(speed) <= 0.12 ? pedals.stoppedTime + dt : 0;
      if (pedals.stoppedTime >= 0.24) pedals.reversing = true;
    }
    if (!pedals.reversing) return { throttle: 0, serviceBrake: true };
    pedals.stoppedTime += dt;
    return { throttle: -rounded(0.29 + 0.39 * smoothstep((pedals.stoppedTime - 0.24) / 0.85)),
      serviceBrake: false };
  }
  pedals.stoppedTime = 0;
  pedals.reversing = false;
  if (!pedals.gas || speed < -0.12) {
    pedals.gasTime = 0;
    return { throttle: 0, serviceBrake: pedals.gas };
  }
  pedals.gasTime += dt;
  return { throttle: rounded(0.23 + 0.77 * smoothstep((pedals.gasTime - 0.26) / 1.12)), serviceBrake: false };
}

export function touchDriveInput(input, stick, pedals, speed, dt, assist = 0, tuning) {
  // A physical keyboard on a hybrid device can still drive normally.
  if (!stick && !pedals.gas && !pedals.brake &&
      (input.up || input.down || input.left || input.right || input.brake || input.sprint)) return input;
  let { throttle, serviceBrake } = sampleTouchPedals(pedals, speed, dt);
  // Apply mobile steering gain only to the driver's thumb, not to Road
  // Assist. The client and server still receive the same final steer input.
  const gain = 1 - 0.72 * smoothstep((Math.abs(speed) - 3) / 8);
  const sensitivity = (tuning?.steering ?? MOBILE_DRIVE_TUNING.steering.initial) / 100;
  const thumb = (stick?.steer ?? 0) * gain * sensitivity;
  const assistedSteer = assist && typeof assist === "object"
    ? thumb * (1 - assist.blend) + assist.steer * assist.blend : thumb + assist;
  if (throttle > 0 && assist && typeof assist === "object") {
    throttle = Math.min(throttle, assist.throttleLimit);
    if (assist.slowDown) { throttle = 0; serviceBrake = true; }
  }
  const steer = Math.max(-1, Math.min(1, roundedSteer(assistedSteer)));
  const mobileAccelScale = (tuning?.acceleration ?? MOBILE_DRIVE_TUNING.acceleration.initial) / 100;
  return { ...input, throttle, steer, serviceBrake, mobileAccelScale,
    up: throttle > 0, down: throttle < 0, left: steer > 0, right: steer < 0 };
}
