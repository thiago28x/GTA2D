import * as THREE from "three";
import { buildCar } from "../cars3d/builders.js";
import { getVehicleSpec } from "../shared/vehicle-catalog.js";
import { VehicleSuspension } from "./suspension.js";
import { canVehicleWheelie, hasLaunchWheelie } from "../shared/vehicle-physics.js";

function shortestAngle(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/**
 * Visual counterpart of shared/traffic-ai.js. Keeps one 3D car per traffic
 * vehicle id, reuses meshes while the id/model/color/wrecked state is unchanged,
 * applies subtle spring suspension + wheel rotation, and disposes old meshes cleanly.
 */
export class TrafficRenderer {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.castShadow = options.castShadow ?? true;
    this.animateDetails = options.animateDetails ?? true;
    this.group = new THREE.Group();
    this.group.name = "Traffic";
    this.scene.add(this.group);
    this.vehicles = new Map();
    this._seen = new Set();
  }

  sync(trafficVehicles = [], dt = 0.016, heightAt) {
    const seen = this._seen;
    seen.clear();
    const step = Math.min(0.05, Number(dt) || 0.016);

    for (const vehicle of trafficVehicles) {
      if (!vehicle) continue;
      const id = vehicle.id;
      seen.add(id);
      const carId = vehicle.carId || "redHatchback";
      const colorHex = vehicle.colorHex ?? null;
      const exploded = Boolean(vehicle.damage?.exploded);

      let entry = this.vehicles.get(id);
      const needsRebuild =
        !entry ||
        entry.carId !== carId ||
        entry.colorHex !== colorHex ||
        (entry.wasExploded && !exploded);

      if (needsRebuild) {
        if (entry) this._remove(entry);
        const built = buildCar(carId, { forwardAxis: "z", color: colorHex });
        if (!this.castShadow) {
          built.group.traverse((obj) => {
            if (obj.isMesh) obj.castShadow = false;
          });
        }
        this.group.add(built.group);

        const spec = getVehicleSpec(carId);
        entry = {
          carId,
          colorHex,
          built,
          suspension: new VehicleSuspension(spec.suspension),
          prevSpeed: vehicle.speed || 0,
          prevHeading: vehicle.heading || 0,
          wasExploded: exploded,
        };
        if (canVehicleWheelie(spec)) {
          entry.suspension.setWheeliePivotFromWheels(built.wheels);
        }
        this.vehicles.set(id, entry);
      }

      entry.wasExploded = exploded;
      vehicle.group = entry.built.group;
      vehicle.halfW = (entry.built.meta?.width ?? 1.52) * 0.52;
      vehicle.halfD = (entry.built.meta?.length ?? 3.2) * 0.5;

      // Subtle traffic suspension pitch/roll + wheel spin
      if (this.animateDetails) {
        const dHeading = shortestAngle(entry.prevHeading, vehicle.heading || 0);
        const steerApprox = Math.max(-1, Math.min(1, (dHeading / Math.max(0.01, step)) * 0.5));
        entry.suspension.update(step, {
          speed: vehicle.speed || 0,
          prevSpeed: entry.prevSpeed,
          steer: steerApprox,
          throttle: (vehicle.speed || 0) > entry.prevSpeed + 0.02 ? 1 : 0,
          brake: (vehicle.speed || 0) < entry.prevSpeed - 0.15,
          launchWheelie: hasLaunchWheelie(entry),
          stoppie: canVehicleWheelie(entry),
        });
        entry.suspension.applyToMesh(entry.built.bodyGroup, "x");
        entry.suspension.animateWheels(entry.built.wheels, vehicle.speed || 0, step);
        entry.suspension.animateKickstand(entry.built.kickstand, vehicle.speed || 0, step);
      }

      entry.prevSpeed = vehicle.speed || 0;
      entry.prevHeading = vehicle.heading || 0;

      entry.built.group.position.set(vehicle.x, 0.04 + (heightAt?.(vehicle.x, vehicle.z) ?? 0), vehicle.z);
      entry.built.group.rotation.y = vehicle.heading;
    }

    for (const [id, entry] of this.vehicles.entries()) {
      if (!seen.has(id)) {
        this._remove(entry);
        this.vehicles.delete(id);
      }
    }
  }

  triggerImpact(vehicleId, intensity = 1.0) {
    const entry = this.vehicles.get(vehicleId);
    if (entry?.suspension) {
      entry.suspension.triggerImpact(intensity);
    }
  }

  _remove(entry) {
    this.group.remove(entry.built.group);
    entry.built.dispose();
  }

  clear() {
    for (const entry of this.vehicles.values()) this._remove(entry);
    this.vehicles.clear();
  }
}
