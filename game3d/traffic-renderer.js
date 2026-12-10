import * as THREE from "three";
import { buildCar } from "../cars3d/builders.js";

/**
 * Visual counterpart of shared/traffic-ai.js. Keeps one 3D car per traffic
 * vehicle id, reuses meshes while the id/model is unchanged and disposes the
 * geometry/textures of cars that leave the simulation snapshot.
 */
export class TrafficRenderer {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = "Traffic";
    this.scene.add(this.group);
    this.vehicles = new Map();
  }

  sync(trafficVehicles = []) {
    const seen = new Set();

    for (const vehicle of trafficVehicles) {
      if (!vehicle) continue;
      const id = vehicle.id;
      seen.add(id);
      const carId = vehicle.carId || "redHatchback";

      let entry = this.vehicles.get(id);
      if (!entry || entry.carId !== carId) {
        if (entry) this._remove(entry);
        const built = buildCar(carId, { forwardAxis: "z" });
        built.group.position.set(vehicle.x, 0.04, vehicle.z);
        built.group.rotation.y = vehicle.heading;
        this.group.add(built.group);
        entry = { carId, built };
        this.vehicles.set(id, entry);
      }

      entry.built.group.position.set(vehicle.x, 0.04, vehicle.z);
      entry.built.group.rotation.y = vehicle.heading;
    }

    for (const [id, entry] of this.vehicles.entries()) {
      if (!seen.has(id)) {
        this._remove(entry);
        this.vehicles.delete(id);
      }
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
