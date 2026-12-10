import * as THREE from "three";
import { createPixelMaterial } from "../buildings3d/textures.js";
import { createWorldBox } from "../buildings3d/geometry.js";
import { isOnLandOrBridge, getMainRoadZ } from "./island.js";

/**
 * Retro pixel-art 3D sports coupe (styled after the blue coupe in reference images #3 & #5)
 * with smooth arcade driving physics and island/building collision handling.
 */
export class PlayerCar {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = "PlayerCar";

    // Spawn on the central Main Boulevard right in front of the hero Ref #6 bungalow!
    this.x = -6;
    this.z = getMainRoadZ(-6) + 2.2;
    this.heading = Math.PI * 0.5; // Facing East (+X) along the boulevard
    this.speed = 0;

    this.maxSpeed = 24;
    this.reverseMax = -9;
    this.accel = 22;
    this.brakeDecel = 32;
    this.drag = 7.5;
    this.turnRate = 2.6;

    this._buildMesh();
    this.syncTransform();
  }

  _buildMesh() {
    const bodyMat = createPixelMaterial("#3498db");
    const hoodStripeMat = createPixelMaterial("#1f4c7a");
    const cabinMat = createPixelMaterial("#1e3148");
    const roofMat = createPixelMaterial("#2c7ec4");
    const tireMat = createPixelMaterial("#1f2328");
    const rimMat = createPixelMaterial("#d8dde2");
    const headLightMat = createPixelMaterial("#fff4b8");
    const tailLightMat = createPixelMaterial("#e03c2c");

    // Main lower chassis (oriented with front along +Z in local space)
    const chassis = createWorldBox(1.55, 0.46, 3.15, bodyMat);
    chassis.position.set(0, 0.4, 0);
    this.group.add(chassis);

    // Dark blue racing hood / rear deck center stripe
    const stripe = createWorldBox(0.86, 0.48, 3.18, hoodStripeMat);
    stripe.position.set(0, 0.41, 0);
    this.group.add(stripe);

    // Cabin / windshield greenhouse
    const cabin = createWorldBox(1.32, 0.44, 1.48, cabinMat);
    cabin.position.set(0, 0.82, -0.15);
    this.group.add(cabin);

    const roof = createWorldBox(1.24, 0.08, 1.15, roofMat);
    roof.position.set(0, 1.06, -0.2);
    this.group.add(roof);

    // 4 wheels
    const wheelPositions = [
      [-0.78, 0.28, 0.96],
      [0.78, 0.28, 0.96],
      [-0.78, 0.28, -0.96],
      [0.78, 0.28, -0.96],
    ];
    for (const [wx, wy, wz] of wheelPositions) {
      const tire = createWorldBox(0.24, 0.52, 0.52, tireMat);
      tire.position.set(wx, wy, wz);
      this.group.add(tire);

      const rim = createWorldBox(0.27, 0.24, 0.24, rimMat);
      rim.position.set(wx, wy, wz);
      this.group.add(rim);
    }

    // Headlights (+Z front) & Taillights (-Z back)
    for (const lx of [-0.52, 0.52]) {
      const hl = createWorldBox(0.28, 0.14, 0.08, headLightMat);
      hl.position.set(lx, 0.46, 1.58);
      this.group.add(hl);

      const tl = createWorldBox(0.32, 0.14, 0.08, tailLightMat);
      tl.position.set(lx, 0.48, -1.58);
      this.group.add(tl);
    }
  }

  update(dt, input, colliders) {
    const throttle = (input.up ? 1 : 0) - (input.down ? 1 : 0);
    const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);

    if (throttle > 0) {
      this.speed += this.accel * dt;
    } else if (throttle < 0) {
      this.speed -= (this.speed > 0 ? this.brakeDecel : this.accel * 0.7) * dt;
    } else {
      // Natural rolling drag
      const sign = Math.sign(this.speed);
      this.speed -= sign * Math.min(Math.abs(this.speed), this.drag * dt);
    }

    if (input.brake) {
      const sign = Math.sign(this.speed);
      this.speed -= sign * Math.min(Math.abs(this.speed), this.brakeDecel * 1.2 * dt);
    }

    this.speed = Math.max(this.reverseMax, Math.min(this.maxSpeed, this.speed));

    // Steering scales smoothly with speed
    if (Math.abs(this.speed) > 0.35) {
      const speedFactor = Math.min(1, Math.abs(this.speed) / 6.5);
      const dir = this.speed >= 0 ? 1 : -1;
      this.heading += steer * this.turnRate * speedFactor * dir * dt;
    }

    const vx = Math.sin(this.heading) * this.speed;
    const vz = Math.cos(this.heading) * this.speed;
    const nextX = this.x + vx * dt;
    const nextZ = this.z + vz * dt;

    // Check island shoreline / bridge bounds & building colliders
    if (this._canMoveTo(nextX, nextZ, colliders)) {
      this.x = nextX;
      this.z = nextZ;
    } else if (this._canMoveTo(nextX, this.z, colliders)) {
      this.x = nextX;
      this.speed *= 0.65;
    } else if (this._canMoveTo(this.x, nextZ, colliders)) {
      this.z = nextZ;
      this.speed *= 0.65;
    } else {
      this.speed *= -0.25;
    }

    this.syncTransform();
  }

  _canMoveTo(x, z, colliders) {
    if (!isOnLandOrBridge(x, z, 1.5)) return false;
    const carR = 1.44;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (Math.abs(x - c.x) < c.halfW + carR && Math.abs(z - c.z) < c.halfD + carR) {
        return false;
      }
    }
    return true;
  }

  syncTransform() {
    this.group.position.set(this.x, 0.04, this.z);
    this.group.rotation.y = this.heading;
  }
}
