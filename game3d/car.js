import * as THREE from "three";
import { createPixelMaterial } from "../buildings3d/textures.js";
import { createWorldBox } from "../buildings3d/geometry.js";
import { buildCar } from "../cars3d/builders.js";
import { getMainRoadZ } from "./island.js";
import {
  DEFAULT_VEHICLE_SPEC,
  canMoveTo,
  stepVehicle,
} from "../shared/vehicle-physics.js";

function computeOrientedAabb(x, z, heading, halfW, halfD) {
  const cosH = Math.abs(Math.cos(heading || 0));
  const sinH = Math.abs(Math.sin(heading || 0));
  return {
    x,
    z,
    halfW: cosH * halfW + sinH * halfD,
    halfD: sinH * halfW + cosH * halfD,
  };
}

/**
 * Generic drivable 3D vehicle wrapping any cars3d model (parked cars or
 * hijacked traffic cars) with the same arcade physics as PlayerCar.
 */
export class DrivableVehicle {
  constructor({
    id,
    carId = "redHatchback",
    name = "Car",
    x = 0,
    z = 0,
    heading = 0,
    speed = 0,
    groundY = 0.05,
    spec = {},
    built = null,
  } = {}) {
    const model = built || buildCar(carId, { forwardAxis: "z" });
    this.id = id || `veh_${Math.random().toString(36).slice(2, 8)}`;
    this.carId = carId;
    this.name = name || model.meta?.name || "Car";
    this.group = model.group;
    this._disposeModel = model.dispose;

    this.x = x;
    this.z = z;
    this.heading = heading;
    this.speed = speed;
    this.groundY = groundY;

    this.halfW = (model.meta?.width ?? 1.5) * 0.52;
    this.halfD = (model.meta?.length ?? 3.0) * 0.5;
    this.spec = {
      ...DEFAULT_VEHICLE_SPEC,
      radius: Math.max(1.28, Math.min(1.52, (model.meta?.length ?? 3.0) * 0.45)),
      ...spec,
    };

    this.syncTransform();
  }

  getCollider() {
    return computeOrientedAabb(this.x, this.z, this.heading, this.halfW * 0.92, this.halfD * 0.92);
  }

  update(dt, input, colliders) {
    stepVehicle(this, input, dt, colliders, this.spec);
    this.syncTransform();
  }

  syncTransform() {
    this.group.position.set(this.x, this.groundY, this.z);
    this.group.rotation.y = this.heading;
  }

  dispose() {
    if (this._disposeModel) this._disposeModel();
  }
}

/**
 * Retro pixel-art 3D sports coupe (styled after the blue coupe in reference images #3 & #5)
 * with smooth arcade driving physics and island/building collision handling.
 */
export class PlayerCar {
  constructor() {
    this.id = "player_coupe";
    this.carId = "sportsCoupe";
    this.name = "Sports Coupe";
    this.halfW = 0.82;
    this.halfD = 1.62;
    this.group = new THREE.Group();
    this.group.name = "PlayerCar";

    // Spawn on the central Main Boulevard right in front of the hero Ref #6 bungalow!
    this.x = -6;
    this.z = getMainRoadZ(-6) + 2.2;
    this.heading = Math.PI * 0.5; // Facing East (+X) along the boulevard
    this.speed = 0;

    this.spec = { ...DEFAULT_VEHICLE_SPEC };
    this.maxSpeed = this.spec.maxSpeed;
    this.reverseMax = this.spec.reverseMax;
    this.accel = this.spec.accel;
    this.brakeDecel = this.spec.brakeDecel;
    this.drag = this.spec.drag;
    this.turnRate = this.spec.turnRate;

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
    stepVehicle(this, input, dt, colliders, this.spec);
    this.syncTransform();
  }

  reconcile(serverSelf, pendingInputs = [], colliders = []) {
    if (!serverSelf) return;
    const sim = {
      x: serverSelf.x,
      z: serverSelf.z,
      heading: serverSelf.heading,
      speed: serverSelf.speed,
    };

    for (let i = 0; i < pendingInputs.length; i++) {
      stepVehicle(sim, pendingInputs[i], pendingInputs[i].dt, colliders, this.spec);
    }

    if (!canMoveTo(sim.x, sim.z, colliders, this.spec.radius)) {
      return;
    }

    const errDist = Math.hypot(sim.x - this.x, sim.z - this.z);
    if (errDist >= 2.5) {
      this.x = sim.x;
      this.z = sim.z;
      this.heading = sim.heading;
      this.speed = sim.speed;
    } else if (errDist > 0.03) {
      const blend = 0.35;
      this.x += (sim.x - this.x) * blend;
      this.z += (sim.z - this.z) * blend;
      const dAngle = Math.atan2(Math.sin(sim.heading - this.heading), Math.cos(sim.heading - this.heading));
      this.heading += dAngle * blend;
      this.speed += (sim.speed - this.speed) * blend;
    }

    this.syncTransform();
  }

  _canMoveTo(x, z, colliders) {
    return canMoveTo(x, z, colliders, this.spec.radius);
  }

  getCollider() {
    return computeOrientedAabb(this.x, this.z, this.heading, this.halfW * 0.92, this.halfD * 0.92);
  }

  syncTransform() {
    this.group.position.set(this.x, 0.04, this.z);
    this.group.rotation.y = this.heading;
  }
}
