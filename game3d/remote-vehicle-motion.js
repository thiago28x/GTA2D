import { NET_DEFAULTS, VEHICLE_STATE } from "../shared/protocol.js";

const MAX_EXTRAPOLATION_S = 0.1;
const CLOCK_RESET_GAP_MS = 500;
const OFFSET_RISE_PER_MS = 0.015;

// A snapshot tick describes the fixed-step physics clock, not when the
// packet arrived. Align it to the local monotonic clock using the lower
// envelope of receive times. A late/queued packet cannot jump the clock;
// drift or a consistently slower connection corrects the estimate gradually.
export class RemoteVehicleClock {
  constructor(tickRate) {
    this.reset(tickRate);
  }

  reset(tickRate) {
    this.tickMs = 1000 / (Number.isFinite(tickRate) && tickRate > 0 ? tickRate : NET_DEFAULTS.TICK_RATE);
    this.lastTick = null;
    this.lastArrival = null;
    this.offset = Infinity;
  }

  observe(tick, arrivalMs) {
    if (!Number.isSafeInteger(tick) || tick < 0) return arrivalMs;
    const estimatedServerMs = tick * this.tickMs;
    const elapsed = this.lastArrival === null ? 0 : Math.max(0, arrivalMs - this.lastArrival);
    const observedOffset = arrivalMs - estimatedServerMs;
    if (this.lastTick === null || tick < this.lastTick || elapsed > CLOCK_RESET_GAP_MS) {
      this.offset = observedOffset;
    } else {
      this.offset = Math.min(observedOffset, this.offset + elapsed * OFFSET_RISE_PER_MS);
    }
    this.lastTick = tick;
    this.lastArrival = arrivalMs;
    return estimatedServerMs + this.offset;
  }
}

export function shortestAngleDiff(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

// The extrapolated destination is visual only. Keep targetX/Z as the raw
// snapshot position so an input replay starts its contacts on the same tick.
export function updateRemoteVehiclePose(v, target, alpha, now) {
  const speed = target?.speed ?? v.targetSpeed;
  v.bumpVx = target?.bumpVx ?? v.targetBumpX ?? 0;
  v.bumpVz = target?.bumpVz ?? v.targetBumpZ ?? 0;
  let tx = target?.x ?? v.targetX;
  let tz = target?.z ?? v.targetZ;
  if (
    !target &&
    (v.netState === VEHICLE_STATE.TRAFFIC || v.netState === VEHICLE_STATE.DRIVEN) &&
    !v.damage?.exploded &&
    !v.sinking &&
    (v.altitude || 0) < 0.1 &&
    Math.abs(speed) > 0.2 &&
    Math.hypot(v.bumpVx, v.bumpVz) < 0.5 &&
    Number.isFinite(v.motionSampleAt)
  ) {
    const age = Math.max(0, Math.min(MAX_EXTRAPOLATION_S, (now - v.motionSampleAt) / 1000));
    const travel = v.driftFactor ? v.velHeading : v.targetHeading || 0;
    tx += Math.sin(travel) * speed * age;
    tz += Math.cos(travel) * speed * age;
  }

  const dist = Math.hypot(tx - v.x, tz - v.z);
  const turn = shortestAngleDiff(v.heading, v.targetHeading);
  if (dist > 14) {
    v.x = tx;
    v.z = tz;
    v.heading = v.targetHeading;
    v.speed = speed;
  } else if (dist > 0.005 || Math.abs(turn) > 0.002) {
    v.x += (tx - v.x) * alpha;
    v.z += (tz - v.z) * alpha;
    v.heading += turn * alpha;
    v.speed += (speed - v.speed) * alpha;
  } else {
    v.speed = speed;
  }
}
