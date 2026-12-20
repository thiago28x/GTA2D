import { buildShowModelOpeningDoors } from "../cars3d/builders.js";
import { buildStockShowCar } from "../cars3d/show-models/coachwork.js";
import { PROFILES } from "../cars3d/show-models/profiles.js";
import { selectCloseupVehicles } from "./closeup-vehicle-selection.js";

const supports = id => Object.hasOwn(PROFILES, id);
const BUILD_INTERVAL = 0.11;

export class VehicleCloseups {
  constructor() {
    this.visible = new Map();
    this.cooldown = 0;
  }

  add(vehicle) {
    const base = vehicle.bodyGroup?.parent;
    if (!base || base.parent !== vehicle.group) return false;
    const model = buildStockShowCar(vehicle.carId, { color: vehicle.colorHex, lights: false, decal: vehicle.appearanceDecal, wing: vehicle.appearanceWing });
    if (!model) return false;
    model.group.name = "RemodeledVehicleCloseup";
    model.group.rotation.y = -Math.PI / 2;
    model.doors = buildShowModelOpeningDoors(model.bodyGroup, vehicle.carId, vehicle.colorHex);
    // Sync current door animation state if swapped mid-open
    for (let i = 0; i < model.doors.length; i++) {
      const src = vehicle.doors?.find((d) => d.side === model.doors[i].side);
      if (src) {
        model.doors[i].open = src.open;
        model.doors[i].target = src.target;
      }
    }
    // Match the existing road footprint; the model is visual only.
    model.group.scale.set(2 * vehicle.halfD / model.length, 1, vehicle.halfW / (0.52 * model.width));
    vehicle.group.add(model.group);
    const wasVisible = base.visible;
    base.visible = false;
    vehicle.closeupModel = model;
    this.visible.set(vehicle, { model, base, wasVisible });
    return true;
  }

  remove(vehicle) {
    const entry = this.visible.get(vehicle);
    if (!entry) return;
    entry.base.visible = entry.wasVisible;
    entry.model.group.removeFromParent();
    entry.model.dispose();
    delete vehicle.closeupModel;
    this.visible.delete(vehicle);
  }

  clear() {
    for (const vehicle of this.visible.keys()) this.remove(vehicle);
    this.cooldown = 0;
  }

  update(dt, vehicles, focus, driven, disabled) {
    if (disabled) {
      if (this.visible.size) this.clear();
      return;
    }
    this.cooldown -= dt;
    // Always prioritize the player's car; build at most one new car per tick.
    if (this.cooldown <= 0 || (driven && supports(driven.carId) && !driven.damage?.exploded &&
      !driven.sinking && !this.visible.has(driven))) {
      const wanted = selectCloseupVehicles(vehicles, focus, driven, supports, this.visible);
      for (const vehicle of this.visible.keys()) if (!wanted.includes(vehicle)) this.remove(vehicle);
      for (const vehicle of wanted) {
        if (!this.visible.has(vehicle) && this.add(vehicle)) break;
      }
      this.cooldown = BUILD_INTERVAL;
    }

    for (const [vehicle, { model }] of this.visible) {
      if (vehicle.damage?.exploded || vehicle.sinking) {
        this.remove(vehicle);
        continue;
      }
      model.bodyGroup.position.y = vehicle.bodyGroup.position.y;
      model.bodyGroup.rotation.copy(vehicle.bodyGroup.rotation);
      for (const wheel of model.wheels) {
        wheel.rotation.y = wheel.position.x > 0 ? vehicle.suspension.steerVisual * 0.38 : 0;
        wheel.rotation.z -= (vehicle.speed * dt) / wheel.position.y;
      }
    }
  }
}
