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
    this.wheelie = 0;
    this.wheelieVel = 0;
    this.wheeliePhase = 0;
    this.wheeliePivot = opts.wheeliePivot ?? null;
    this.stoppie = 0;
    this.stoppieVel = 0;
    this.stoppieHoldTimer = 0;
    this._stoppiePeak = 0;
    this._stoppieArmed = false;
    this.stoppiePivot = opts.stoppiePivot ?? null;
    this.launchWheelieTimer = 0;
    this._launchWheelieArmed = true;
  }

  /**
   * Extracts rear & front wheel geometry from `cars3d` wheel entries
   * so wheelies keep the rear tire planted and stoppies keep the front tire planted.
   */
  setWheeliePivotFromWheels(wheels) {
    if (!Array.isArray(wheels)) {
      this.wheeliePivot = null;
      this.stoppiePivot = null;
      return null;
    }
    const rear = wheels.find((w) => w && !w.isFront);
    const rPos = rear?.pivot?.position || rear?.mesh?.position;
    if (rPos && Number.isFinite(rPos.x) && rPos.x < 0) {
      this.wheeliePivot = {
        rearX: rPos.x,
        rearR: Math.max(0.12, Number(rear.radius) || Math.max(0.12, rPos.y || 0.28)),
      };
    } else {
      this.wheeliePivot = null;
    }

    const front = wheels.find((w) => w && w.isFront);
    const fPos = front?.pivot?.position || front?.mesh?.position;
    if (fPos && Number.isFinite(fPos.x) && fPos.x > 0) {
      this.stoppiePivot = {
        frontX: fPos.x,
        frontR: Math.max(0.12, Number(front.radius) || Math.max(0.12, fPos.y || 0.28)),
      };
    } else {
      this.stoppiePivot = null;
    }

    return this.wheeliePivot;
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
  update(dt, { speed = 0, prevSpeed = 0, steer = 0, throttle = 0, brake = false, wheelie = false, launchWheelie = false, stoppie = false } = {}) {
    const step = clamp(Number(dt) || 0, 0, 0.06);
    if (step === 0) {
      return { pitch: this.pitch, roll: this.roll, bounceY: this.bounceY, wheelie: this.wheelie, stoppie: this.stoppie };
    }

    const absSpeed = Math.abs(speed);
    const accelEst = clamp((speed - prevSpeed) / Math.max(0.008, step), -45, 45);

    // Target pitch: squat back under acceleration, dip nose forward under braking
    let targetPitch = (accelEst / 34) * this.pitchGain;
    if (brake && absSpeed > 1.5) {
      targetPitch -= this.pitchGain * 0.85 * Math.min(1, absSpeed / 14) * Math.sign(speed);
    } else if (throttle > 0 && speed >= 0 && speed < 14) {
      targetPitch += throttle * this.pitchGain * 0.35;
    }
    targetPitch = clamp(targetPitch, -0.22, 0.2);

    // Sudden-start launch wheelie (Ninja bike): pops nose up briefly off the line,
    // then drops unless the player keeps holding Shift.
    if (launchWheelie) {
      if ((speed < 1.2 && throttle <= 0) || speed < 0.2) {
        this._launchWheelieArmed = true;
      }
      if (this._launchWheelieArmed && throttle > 0 && !brake && speed >= 0 && speed < 4.5) {
        this._launchWheelieArmed = false;
        this.launchWheelieTimer = 0.42;
      }
      if (this.launchWheelieTimer > 0) {
        if (throttle <= 0 || brake) {
          this.launchWheelieTimer = 0;
        } else {
          this.launchWheelieTimer = Math.max(0, this.launchWheelieTimer - step);
        }
      }
    } else {
      this.launchWheelieTimer = 0;
    }

    // Target wheelie angle: nose-up ~32 deg when holding wheelie while moving forward,
    // or a quick ~25 deg pop during a launch wheelie.
    const manualWheelie = Boolean(wheelie) && !brake && speed > 1.0;
    const autoLaunch = this.launchWheelieTimer > 0 && !brake && speed > 0.15;
    const wantWheelie = manualWheelie || autoLaunch;
    const wheelieSpeedScale = manualWheelie
      ? clamp((speed - 1.0) / 4.0, 0.35, 1.0)
      : (autoLaunch ? 1.0 : 0);
    this.wheeliePhase += step * 5.2;
    const wheelieWobble = manualWheelie ? Math.sin(this.wheeliePhase) * 0.022 * wheelieSpeedScale : 0;
    const targetWheelie = manualWheelie
      ? 0.56 * wheelieSpeedScale + wheelieWobble
      : (autoLaunch ? 0.44 : 0);

    // Target stoppie angle: rear axle lifts on a sudden hard stop from forward speed,
    // peaks briefly, then drops back down under gravity.
    let wantStoppie = false;
    let targetStoppie = 0;
    if (stoppie && this.wheelie < 0.05) {
      if (speed >= 3.0) {
        this._stoppieArmed = true;
      }
      const hardBraking = (brake || throttle < 0) && prevSpeed > 0.2 && speed >= 0 && accelEst <= -8.0;
      if (hardBraking && this._stoppieArmed) {
        const intensity = clamp((prevSpeed - 2.0) / 14.0, 0.35, 1.0);
        this._stoppiePeak = Math.max(this._stoppiePeak, 0.42 * intensity);
        if (speed > 0.5) {
          wantStoppie = true;
          targetStoppie = this._stoppiePeak;
        } else {
          // Reached a full stop from hard braking: hold apex briefly, then drop
          this._stoppieArmed = false;
          this.stoppieHoldTimer = 0.14;
        }
      }
      if (this.stoppieHoldTimer > 0) {
        if (throttle > 0 || speed < -0.2) {
          this.stoppieHoldTimer = 0;
          this._stoppiePeak = 0;
        } else {
          this.stoppieHoldTimer = Math.max(0, this.stoppieHoldTimer - step);
          wantStoppie = true;
          targetStoppie = this._stoppiePeak;
          if (this.stoppieHoldTimer === 0) {
            this._stoppiePeak = 0;
          }
        }
      } else if (!hardBraking && this.stoppie <= 0.001) {
        this._stoppiePeak = 0;
        if (speed < 1.0) this._stoppieArmed = false;
      }
    } else {
      this.stoppieHoldTimer = 0;
      this._stoppiePeak = 0;
    }

    // Target roll: lean outward into corners proportional to steer & speed
    const speedNorm = Math.min(1.25, absSpeed / 16);
    const dir = speed >= -0.2 ? 1 : -1;
    const targetRoll = clamp(steer * speedNorm * dir * this.rollGain * (brake ? 1.25 : 1.0), -0.26, 0.26);

    // Integrate base suspension pitch separately from wheelie/stoppie pitch so normal bumps still work
    let basePitch = this.pitch - this.wheelie + this.stoppie;

    // Spring-damper integration (2 substeps for rock-solid stability)
    const subDt = step * 0.5;
    const wStiff = autoLaunch && !manualWheelie ? 46 : (targetWheelie > this.wheelie ? 34 : 55);
    const wDamp = autoLaunch && !manualWheelie ? 9.5 : (targetWheelie > this.wheelie ? 9.0 : 10.0);
    const dropGravity = brake ? 24 : 15;
    for (let i = 0; i < 2; i++) {
      const pAcc = (targetPitch - basePitch) * this.stiffness - this.pitchVel * this.damping;
      this.pitchVel += pAcc * subDt;
      basePitch += this.pitchVel * subDt;

      if (!wantWheelie && this.wheelie > 0) {
        // Gravity-driven drop so the front wheel comes down fast and crisp
        this.wheelieVel -= dropGravity * subDt;
        this.wheelie += this.wheelieVel * subDt;
        if (this.wheelie <= 0) {
          if (this.wheelieVel < -0.6) {
            this.pitchVel -= Math.min(0.65, -this.wheelieVel * 0.2);
          }
          this.wheelie = 0;
          this.wheelieVel = 0;
        }
      } else {
        const wAcc = (targetWheelie - this.wheelie) * wStiff - this.wheelieVel * wDamp;
        this.wheelieVel += wAcc * subDt;
        this.wheelie += this.wheelieVel * subDt;
        if (this.wheelie < 0) {
          this.wheelie = 0;
          if (this.wheelieVel < 0) this.wheelieVel = 0;
        }
      }

      if (!wantStoppie && this.stoppie > 0) {
        // Gravity-driven drop so the rear wheel falls back onto the road crisply
        this.stoppieVel -= 16 * subDt;
        this.stoppie += this.stoppieVel * subDt;
        if (this.stoppie <= 0) {
          if (this.stoppieVel < -0.5) {
            this.pitchVel += Math.min(0.55, -this.stoppieVel * 0.18);
          }
          this.stoppie = 0;
          this.stoppieVel = 0;
        }
      } else if (wantStoppie) {
        const sAcc = (targetStoppie - this.stoppie) * 48 - this.stoppieVel * 10.0;
        this.stoppieVel += sAcc * subDt;
        this.stoppie += this.stoppieVel * subDt;
        if (this.stoppie < 0) {
          this.stoppie = 0;
          if (this.stoppieVel < 0) this.stoppieVel = 0;
        }
      }

      const rAcc = (targetRoll - this.roll) * this.stiffness - this.rollVel * this.damping;
      this.rollVel += rAcc * subDt;
      this.roll += this.rollVel * subDt;

      const bAcc = (0 - this.bounceY) * (this.stiffness * 1.45) - this.bounceVel * (this.damping * 1.05);
      this.bounceVel += bAcc * subDt;
      this.bounceY += this.bounceVel * subDt;
    }

    basePitch = clamp(basePitch, -0.28, 0.28);
    this.wheelie = clamp(this.wheelie, 0, 0.68);
    this.stoppie = clamp(this.stoppie, 0, 0.52);
    this.pitch = basePitch + this.wheelie - this.stoppie;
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
      wheelie: this.wheelie,
      stoppie: this.stoppie,
    };
  }

  /**
   * Computes vertical lift needed so the rear wheel stays tangent to the ground
   * when pitching nose-up around local origin during a wheelie.
   */
  getWheelieLiftY() {
    if (this.wheelie <= 0.0005 || !this.wheeliePivot) return 0;
    const { rearX, rearR } = this.wheeliePivot;
    if (rearX >= 0) return 0;
    return -rearX * Math.sin(this.wheelie) + rearR * (1 - Math.cos(this.wheelie));
  }

  /**
   * Computes vertical lift needed so the front wheel stays tangent to the ground
   * when pitching nose-down around local origin during a stoppie.
   */
  getStoppieLiftY() {
    if (this.stoppie <= 0.0005 || !this.stoppiePivot) return 0;
    const { frontX, frontR } = this.stoppiePivot;
    if (frontX <= 0) return 0;
    return frontX * Math.sin(this.stoppie) + frontR * (1 - Math.cos(this.stoppie));
  }

  /**
   * Applies current suspension pose to a Three.js mesh group.
   * For `cars3d` `bodyGroup` (local +X forward, +Y up, +Z right), pass `localForwardAxis = "x"`.
   * For standard +Z forward groups, pass `localForwardAxis = "z"`.
   */
  applyToMesh(meshGroup, localForwardAxis = "x") {
    if (!meshGroup) return;
    const liftY = Math.max(-0.04, this.bounceY) + this.getWheelieLiftY() + this.getStoppieLiftY();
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
    const airborneFront = this.wheelie > 0.12;
    const airborneRear = this.stoppie > 0.12;
    for (let i = 0; i < wheels.length; i++) {
      const w = wheels[i];
      if (!w) continue;
      if (w.isFront && w.pivot) {
        w.pivot.rotation.y = this.steerVisual * 0.38;
      }
      if (w.mesh) {
        const r = Math.max(0.12, w.radius || 0.24);
        const wheelSpeed = (w.isFront && airborneFront) || (!w.isFront && airborneRear) ? speed * 0.3 : speed;
        w.mesh.rotation.z -= (wheelSpeed * step) / r;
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
