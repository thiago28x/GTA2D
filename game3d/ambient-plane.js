import * as THREE from "three";
import { buildCar } from "../cars3d/builders.js";
import { getVehicleSpec, rollVehiclePaletteColor } from "../shared/vehicle-catalog.js";

export const AMBIENT_PLANE_MODELS = Object.freeze([
  "seaplane",
  "skyhawk",
  "superCub",
  "pitts",
  "cropDuster",
  "goose",
  "mustang",
  "bonanza",
]);

export const AMBIENT_PLANE_INTERVAL_SEC = 180;
export const AMBIENT_PLANE_INITIAL_DELAY_SEC = 45;
export const AMBIENT_PLANE_SPAWN_RADIUS = 280;

/**
 * Computes a single straight high-altitude background flyover crossing the map
 * from a random edge direction.
 */
export function planAmbientPlanePass(rng = Math.random, { radius = AMBIENT_PLANE_SPAWN_RADIUS } = {}) {
  const modelId = AMBIENT_PLANE_MODELS[Math.floor(rng() * AMBIENT_PLANE_MODELS.length)] ?? "skyhawk";
  const angle = rng() * Math.PI * 2;
  const dirX = Math.sin(angle);
  const dirZ = Math.cos(angle);
  const perpX = dirZ;
  const perpZ = -dirX;
  const lateral = (rng() - 0.5) * radius * 0.65;

  const startX = -dirX * radius + perpX * lateral;
  const startZ = -dirZ * radius + perpZ * lateral;
  const endX = dirX * radius + perpX * lateral;
  const endZ = dirZ * radius + perpZ * lateral;
  const distance = Math.hypot(endX - startX, endZ - startZ);

  const altitude = 18 + rng() * 8;
  const speed = 24 + rng() * 10;
  const duration = distance / speed;
  const heading = Math.atan2(endX - startX, endZ - startZ);

  return { modelId, startX, startZ, endX, endZ, altitude, speed, duration, heading };
}

/**
 * Evaluates the ambient plane's world pose at `elapsed` seconds into `pass`.
 */
export function sampleAmbientPlanePose(pass, elapsed) {
  const t = Math.max(0, Math.min(1, elapsed / Math.max(1e-6, pass.duration)));
  return {
    x: pass.startX + (pass.endX - pass.startX) * t,
    y: pass.altitude,
    z: pass.startZ + (pass.endZ - pass.startZ) * t,
    heading: pass.heading,
    done: elapsed >= pass.duration,
  };
}

/**
 * Decorative client-side background flyover: spawns one random plane roughly
 * every 3 minutes crossing the island high overhead from any direction.
 */
export class AmbientPlaneSystem {
  constructor(
    scene,
    {
      rng = Math.random,
      intervalSec = AMBIENT_PLANE_INTERVAL_SEC,
      initialDelaySec = AMBIENT_PLANE_INITIAL_DELAY_SEC,
      radius = AMBIENT_PLANE_SPAWN_RADIUS,
    } = {}
  ) {
    this.rng = rng;
    this.intervalSec = intervalSec;
    this.radius = radius;
    this.group = new THREE.Group();
    this.group.name = "AmbientPlaneFlyover";
    scene.add(this.group);

    this.cooldown = initialDelaySec;
    this.active = null; // { pass, elapsed, model }
    this._outdoorVisible = true;
  }

  setVisible(visible) {
    this._outdoorVisible = Boolean(visible);
    this.group.visible = this._outdoorVisible;
  }

  _spawnPass() {
    this._clearActive();
    const pass = planAmbientPlanePass(this.rng, { radius: this.radius });
    const spec = getVehicleSpec(pass.modelId);
    const color = rollVehiclePaletteColor(spec, this.rng);
    const model = buildCar(pass.modelId, { forwardAxis: "z", color });
    model.group.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = false;
        child.receiveShadow = false;
      }
    });
    const pose = sampleAmbientPlanePose(pass, 0);
    model.group.position.set(pose.x, pose.y, pose.z);
    model.group.rotation.order = "YXZ";
    model.group.rotation.y = pose.heading;
    this.group.add(model.group);
    this.active = { pass, elapsed: 0, model };
  }

  _clearActive() {
    if (!this.active) return;
    const { model } = this.active;
    this.group.remove(model.group);
    model.dispose?.();
    this.active = null;
  }

  update(dt, { isOverview = false } = {}) {
    this.group.visible = this._outdoorVisible && !isOverview;
    if (!dt || dt <= 0) return;

    if (!this.active) {
      this.cooldown -= dt;
      if (this.cooldown <= 0) {
        this._spawnPass();
      }
      return;
    }

    this.active.elapsed += dt;
    if (this._outdoorVisible) {
      const pose = sampleAmbientPlanePose(this.active.pass, this.active.elapsed);
      this.active.model.group.position.set(pose.x, pose.y, pose.z);
      this.active.model.group.rotation.y = pose.heading;
    }
    const { model } = this.active;

    if (model.rotors?.length) {
      for (let i = 0; i < model.rotors.length; i++) {
        const r = model.rotors[i];
        r.group.rotation[r.axis] += (r.speed || 26) * dt;
      }
    }

    if (this.active.elapsed >= this.active.pass.duration) {
      this._clearActive();
      this.cooldown = this.intervalSec;
    }
  }

  dispose() {
    this._clearActive();
    this.group.removeFromParent();
  }
}
