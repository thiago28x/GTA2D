/**
 * Fun spring-damped visual suspension for 3D vehicles.
 * Computes juicy arcade body roll on cornering, nose dive on braking,
 * squat on acceleration, and vertical bounce/jolt on impacts — purely visual,
 * never altering planar authoritative (x, z) physics.
 */

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class VehicleSuspension {
  constructor(opts = {}) {
    this.rollGain = opts.rollGain ?? 0.145;
    this.pitchGain = opts.pitchGain ?? 0.09;
    this.stiffness = opts.stiffness ?? 46;
    this.damping = opts.damping ?? 8.2;
    this.bounceGain = opts.bounceGain ?? 1.0;

    this.pitch = 0;
    this.pitchVel = 0;
    this.roll = 0;
    this.rollVel = 0;
    this.bounceY = 0;
    this.bounceVel = 0;
    this.rumblePhase = Math.random() * Math.PI * 2;
    this.steerVisual = 0;
    this.kickstandT = 0;
  }

  /**
   * Triggers a crisp cartoon bounce/tilt jolt when bumping walls, cars, or blasts.
   */
  triggerImpact(intensity = 1.0, lateralBias = 0) {
    const k = clamp(intensity, 0.2, 2.5) * this.bounceGain;
    this.bounceVel += 0.95 * k;
    this.pitchVel -= 1.35 * k;
    this.rollVel += (lateralBias || (Math.random() > 0.5 ? 1 : -1) * 0.5) * 1.6 * k;
  }

  /**
   * Steps the spring-damper suspension state and returns `{ pitch, roll, bounceY }`.
   * - Positive `pitch` = nose UP (acceleration squat)
   * - Negative `pitch` = nose DOWN (braking nose-dive)
   * - Positive `roll`  = body leans RIGHT (steering left)
   * - Negative `roll`  = body leans LEFT (steering right)
   */
  update(dt, { speed = 0, prevSpeed = 0, steer = 0, throttle = 0, brake = false } = {}) {
    const step = clamp(Number(dt) || 0, 0, 0.06);
    if (step === 0) {
      return { pitch: this.pitch, roll: this.roll, bounceY: this.bounceY };
    }

    const absSpeed = Math.abs(speed);
    const accelEst = clamp((speed - prevSpeed) / Math.max(0.008, step), -45, 45);

    // Target pitch: squat back under acceleration, dip nose forward under braking
    let targetPitch = (accelEst / 34) * this.pitchGain;
    if (brake && absSpeed > 1.5) {
      targetPitch -= this.pitchGain * 0.85 * Math.min(1, absSpeed / 14) * Math.sign(speed);
    } else if (throttle > 0 && speed >= 0 && speed < 14) {
      targetPitch += this.pitchGain * 0.35;
    }
    targetPitch = clamp(targetPitch, -0.22, 0.2);

    // Target roll: lean outward into corners proportional to steer & speed
    const speedNorm = Math.min(1.25, absSpeed / 16);
    const dir = speed >= -0.2 ? 1 : -1;
    const targetRoll = clamp(steer * speedNorm * dir * this.rollGain * (brake ? 1.25 : 1.0), -0.26, 0.26);

    // Spring-damper integration (2 substeps for rock-solid stability)
    const subDt = step * 0.5;
    for (let i = 0; i < 2; i++) {
      const pAcc = (targetPitch - this.pitch) * this.stiffness - this.pitchVel * this.damping;
      this.pitchVel += pAcc * subDt;
      this.pitch += this.pitchVel * subDt;

      const rAcc = (targetRoll - this.roll) * this.stiffness - this.rollVel * this.damping;
      this.rollVel += rAcc * subDt;
      this.roll += this.rollVel * subDt;

      const bAcc = (0 - this.bounceY) * (this.stiffness * 1.45) - this.bounceVel * (this.damping * 1.05);
      this.bounceVel += bAcc * subDt;
      this.bounceY += this.bounceVel * subDt;
    }

    this.pitch = clamp(this.pitch, -0.28, 0.28);
    this.roll = clamp(this.roll, -0.32, 0.32);
    this.bounceY = clamp(this.bounceY, -0.06, 0.16);

    // Subtle road rumble when cruising fast
    this.rumblePhase += step * (6 + absSpeed * 1.4);
    const rumble = absSpeed > 2 ? Math.sin(this.rumblePhase) * 0.005 * Math.min(1, absSpeed / 18) : 0;

    // Smooth visual front-wheel steering angle
    this.steerVisual += (steer - this.steerVisual) * Math.min(1, step * 14);

    return {
      pitch: this.pitch,
      roll: this.roll,
      bounceY: this.bounceY + rumble,
    };
  }

  /**
   * Applies current suspension pose to a Three.js mesh group.
   * For `cars3d` `bodyGroup` (local +X forward, +Y up, +Z right), pass `localForwardAxis = "x"`.
   * For standard +Z forward groups, pass `localForwardAxis = "z"`.
   */
  applyToMesh(meshGroup, localForwardAxis = "x") {
    if (!meshGroup) return;
    const liftY = Math.max(-0.04, this.bounceY);
    meshGroup.position.y = liftY;

    if (localForwardAxis === "x") {
      // +X forward, +Z right: pitch rotates around Z (+Z lifts nose), roll rotates around X (+X leans right)
      meshGroup.rotation.z = this.pitch;
      meshGroup.rotation.x = this.roll;
    } else {
      // +Z forward, -X right: pitch rotates around X, roll rotates around Z
      meshGroup.rotation.x = -this.pitch;
      meshGroup.rotation.z = -this.roll;
    }
  }

  /**
   * Animates wheel spin & front-wheel steering on `cars3d` wheel entries.
   */
  animateWheels(wheels, speed, dt) {
    if (!wheels || wheels.length === 0) return;
    const step = clamp(Number(dt) || 0, 0, 0.06);
    for (let i = 0; i < wheels.length; i++) {
      const w = wheels[i];
      if (!w) continue;
      if (w.isFront && w.pivot) {
        w.pivot.rotation.y = this.steerVisual * 0.38;
      }
      if (w.mesh) {
        const r = Math.max(0.12, w.radius || 0.24);
        w.mesh.rotation.z -= (speed * step) / r;
      }
    }
  }

  /**
   * Smoothly retracts a bike's kickstand when moving and deploys it when stopped.
   */
  animateKickstand(kickstand, speed, dt) {
    if (!kickstand) return;
    const step = clamp(Number(dt) || 0, 0, 0.06);
    const targetT = Math.abs(speed || 0) > 0.35 ? 1 : 0;
    this.kickstandT += (targetT - this.kickstandT) * Math.min(1, step * 12);
    kickstand.rotation.z = -1.15 * this.kickstandT;
    kickstand.rotation.x = -0.42 * this.kickstandT;
  }
}
