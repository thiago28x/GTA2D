// Handbrake drift (handbrake-induced oversteer), arcade model.
//
// The handbrake is NOT a strong brake: it locks the rear axle, the rear
// tires lose lateral grip, and the car rotates (yaws) faster than its
// velocity direction changes. The gap between heading and velocity
// heading is the slip angle — the visible drift. Momentum is mostly
// preserved; speed only scrubs off through tire slip. Releasing the
// handbrake restores rear grip and the velocity realigns with the nose,
// recoverable with countersteer.
//
// Pure/stateful helper: mutates driftFactor / velHeading / slipAngle on
// the passed state. Shared by the studio, game prediction and server.

export const HANDBRAKE_DRIFT = Object.freeze({
  // Above this forward speed the handbrake breaks rear traction instead
  // of acting as a full brake. Below it, it still stops the car.
  minSpeed: 3.5,
  // Fraction of normal brake decel while handbraking at speed: steering
  // (drifting) vs straight (dragging locked rears).
  decelScaleSteering: 0.22,
  decelScaleStraight: 0.35,
  // Extra yaw authority at full drift (heading rotation multiplier - 1),
  // but total yaw rate is capped: fast cars must slide, not pirouette.
  turnBoost: 0.9,
  maxYawRate: 5.5,
  // Steering further into a big slip angle loses authority (the rear is
  // already out); countersteer keeps full authority to catch it.
  slipYawDamping: 0.25,
  // How fast velocity heading realigns with the nose (1/s): full grip vs
  // rear axle locked. Low grip = velocity lags = slip angle builds.
  gripNormal: 40,
  gripDrift: 1.5,
  // Drift factor ramp rates (1/s): bite on pull, recovery on release.
  engageRate: 6,
  releaseRate: 4,
  // Hard cap on slip angle (rad) so a held handbrake slides, not spins.
  maxSlipAngle: 1.05,
  // Speed scrubbed per second at 90° slip, scaled by sin(slip).
  scrubDecel: 5,
});

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function resetHandbrakeDrift(state) {
  state.driftFactor = 0;
  state.velHeading = state.heading ?? 0;
  state.slipAngle = 0;
  state.drifting = false;
}

// Store the angle relative to the nose so reconciliation can smooth heading
// without changing the direction or amount of slip.
export function restoreHandbrakeDrift(state, factor = 0, lag = 0, heading = state.heading) {
  state.driftFactor = factor;
  state.velHeading = heading - lag;
  state.slipAngle = lag;
  state.drifting = factor > 0.35 && Math.abs(lag) > 0.12;
}

/**
 * Advance the drift state one step. Call before integrating speed /
 * steering / displacement, then use the returned values:
 * - decelScale: multiply brake decel by this while handbraking
 * - scrubDecel: extra decel from tire slip (add while handbraking)
 * - turnBoost: multiply steering turn rate by this
 * - velHeading: direction of travel for displacement (lags the nose)
 */
export function stepHandbrakeDrift(state, { brake = false, steer = 0, dt = 0, eligible = true, baseTurnRate = 0 } = {}) {
  const t = HANDBRAKE_DRIFT;
  if (!Number.isFinite(state.velHeading)) resetHandbrakeDrift(state);
  const speed = state.speed ?? 0;
  const handbrakeActive = Boolean(eligible && brake && speed > t.minSpeed);
  const steering = Math.abs(steer) > 0.05;

  const target = handbrakeActive && steering ? 1 : 0;
  const rate = target > (state.driftFactor ?? 0) ? t.engageRate : t.releaseRate;
  state.driftFactor = Math.max(0, Math.min(1,
    (state.driftFactor ?? 0) + clampStep(target - (state.driftFactor ?? 0), rate * dt)));

  if (speed <= 0.5) {
    // Stopped or reversing: no slip, velocity follows the nose.
    state.velHeading = state.heading ?? 0;
    state.slipAngle = 0;
    state.drifting = false;
  } else {
    const grip = t.gripNormal + (t.gripDrift - t.gripNormal) * state.driftFactor;
    let diff = wrapAngle((state.heading ?? 0) - state.velHeading);
    state.velHeading += diff * (1 - Math.exp(-grip * dt));
    diff = wrapAngle((state.heading ?? 0) - state.velHeading);
    if (Math.abs(diff) > t.maxSlipAngle) {
      state.velHeading = (state.heading ?? 0) - Math.sign(diff) * t.maxSlipAngle;
      diff = Math.sign(diff) * t.maxSlipAngle;
    }
    state.slipAngle = diff;
    state.drifting = state.driftFactor > 0.35 && Math.abs(diff) > 0.12;
  }

  return {
    handbrakeActive,
    decelScale: handbrakeActive
      ? (steering ? t.decelScaleSteering : t.decelScaleStraight)
      : 1,
    scrubDecel: Math.abs(Math.sin(state.slipAngle))
      * (t.scrubDecel + Math.max(0, Math.abs(speed) - 15) * 0.7) * state.driftFactor,
    turnBoost: turnBoost(state, steer, baseTurnRate),
    velHeading: state.velHeading,
    slipAngle: state.slipAngle,
    drifting: state.drifting,
  };
}

function turnBoost(state, steer, baseTurnRate) {
  const t = HANDBRAKE_DRIFT;
  let boost = 1 + t.turnBoost * state.driftFactor;
  if (baseTurnRate > 0) boost = Math.min(boost, t.maxYawRate / baseTurnRate);
  const intoSlip = steer * state.slipAngle > 0;
  if (intoSlip) {
    boost *= 1 - t.slipYawDamping * Math.min(1, Math.abs(state.slipAngle) / t.maxSlipAngle);
  }
  return boost;
}

function clampStep(delta, maxStep) {
  return Math.max(-maxStep, Math.min(maxStep, delta));
}
