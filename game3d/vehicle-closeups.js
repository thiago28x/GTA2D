import { buildRoadCustoms, artReady } from "../auto-shop/garage.js";
import { buildShowModelOpeningDoors, DOOR_SWING } from "../cars3d/builders.js";
import { buildStockShowCar } from "../cars3d/show-models/coachwork.js";
import { PROFILES } from "../cars3d/show-models/profiles.js";
import { MAX_CLOSEUP_CARS, selectCloseupVehicles } from "./closeup-vehicle-selection.js";
import { installedPaintFinish } from "../shared/respray-paints.js";
import { hdCarsEnabled } from "./car-detail-setting.js";

const supports = id => Object.hasOwn(PROFILES, id);
const BUILD_INTERVAL = 0.11;

export class VehicleCloseups {
  constructor() {
    this.visible = new Map();
    this.parked = new Map();
    this.cooldown = 0;
  }

  add(vehicle) {
    if (this.visible.has(vehicle)) return true;
    const base = vehicle.bodyGroup?.parent;
    if (!base || base.parent !== vehicle.group) return false;
    const setup = vehicle.upgrades?.build;
    const parked = this.parked.get(vehicle);
    this.parked.delete(vehicle);
    const model = parked?.model ?? (setup ? buildRoadCustoms(vehicle.carId,setup,vehicle.colorHex) : buildStockShowCar(vehicle.carId, { color: vehicle.colorHex, lights: false, decal: vehicle.appearanceDecal, wing: vehicle.appearanceWing, coating: installedPaintFinish(vehicle.upgrades) }));
    if (!model) return false;
    model.group.name = "RemodeledVehicleCloseup";
    model.group.rotation.y = -Math.PI / 2;
    if (!parked) model.doors = buildShowModelOpeningDoors(model.bodyGroup, vehicle.carId, vehicle.colorHex);
    // Sync current door animation state if swapped mid-open
    for (const door of model.doors) {
      const src = vehicle.doors?.find(d => d.side === door.side);
      door.open = src?.open ?? 0;
      door.target = src?.target ?? 0;
      const eased = door.open * door.open * (3 - 2 * door.open);
      door.group.rotation.y = door.side * eased * DOOR_SWING;
      door.group.visible = door.open > 0.005;
      if (door.doorway) door.doorway.visible = door.group.visible;
    }
    // A controller is tied to the exact mesh/door hierarchy it was built
    // against. Release any base controller before exposing the new hierarchy.
    // Numeric damage survives the purely visual LOD swap.
    vehicle.disposeDeformation?.();
    // Match the existing road footprint; the model is visual only.
    model.group.scale.set(2 * vehicle.halfD / model.length, 1, vehicle.halfW / (0.52 * model.width));
    vehicle.group.add(model.group);
    const wasVisible = base.visible;
    base.visible = false;
    vehicle.closeupModel = model;
    this.visible.set(vehicle, { model, base, wasVisible, bodyScaleY: parked?.bodyScaleY ?? model.bodyGroup.scale.y });
    return true;
  }

  remove(vehicle, retain = false) {
    // Only the same vehicle can reclaim its own detached hierarchy. Appearance
    // changes and permanent eviction call remove without retention.
    if (!retain && this.parked.has(vehicle)) {
      this.parked.get(vehicle).model.dispose();
      this.parked.delete(vehicle);
    }
    const entry = this.visible.get(vehicle);
    if (!entry) return;
    const reusable = retain && !vehicle.deformation && !vehicle.sinking &&
      !vehicle.damage?.exploded && !entry.model.waitingForArt;
    vehicle.disposeDeformation?.(entry.model);
    entry.base.visible = entry.wasVisible;
    entry.model.group.removeFromParent();
    if (reusable) {
      this.parked.set(vehicle, entry);
      if (this.parked.size > MAX_CLOSEUP_CARS) this.remove(this.parked.keys().next().value);
    } else entry.model.dispose();
    delete vehicle.closeupModel;
    this.visible.delete(vehicle);
  }

  clear() {
    for (const vehicle of this.visible.keys()) this.remove(vehicle);
    for (const vehicle of this.parked.keys()) this.remove(vehicle);
    this.cooldown = 0;
  }

  update(dt, vehicles, focus, driven, disabled) {
    disabled = disabled || !hdCarsEnabled();
    // A customized car always uses its saved appearance while in interest.
    for (const vehicle of vehicles) {
      if (!vehicle.upgrades?.build || vehicle.sinking || vehicle.damage?.exploded) continue;
      if (this.visible.get(vehicle)?.model.waitingForArt && artReady(this.visible.get(vehicle)?.model.pendingVinyl)) this.remove(vehicle);
      if (!this.visible.has(vehicle)) this.add(vehicle);
    }
    if (disabled) {
      for (const vehicle of this.visible.keys()) if (!vehicle.upgrades?.build) this.remove(vehicle);
    }
    this.cooldown -= dt;
    // Always prioritize the player's car; build at most one new car per tick.
    if (!disabled && (this.cooldown <= 0 || (driven && supports(driven.carId) && !driven.damage?.exploded &&
      !driven.sinking && !this.visible.has(driven)))) {
      const wanted = selectCloseupVehicles(vehicles.filter(v=>!v.upgrades?.build), focus, driven, supports, this.visible);
      for (const vehicle of this.visible.keys()) if (!vehicle.upgrades?.build && !wanted.includes(vehicle)) this.remove(vehicle, true);
      for (const vehicle of wanted) {
        if (!this.visible.has(vehicle) && this.add(vehicle)) break;
      }
      this.cooldown = BUILD_INTERVAL;
    }

    for (const [vehicle, { model, bodyScaleY }] of this.visible) {
      if (vehicle.damage?.exploded || vehicle.sinking) {
        this.remove(vehicle);
        continue;
      }
      model.bodyGroup.position.y = vehicle.bodyGroup.position.y + (model.ride || 0);
      model.bodyGroup.rotation.copy(vehicle.bodyGroup.rotation);
      // The closeup body is a separate model, but crush/repair is vehicle
      // state and must look the same across either visual LOD. Preserve any
      // authored show-body scale instead of repeatedly multiplying it.
      model.bodyGroup.scale.y = bodyScaleY * (vehicle.crushed ? .45 : 1);
      for (const wheel of model.wheels) {
        wheel.rotation.y = wheel.position.x > 0 ? vehicle.suspension.steerVisual * 0.38 : 0;
        wheel.rotation.z -= (vehicle.speed * dt) / wheel.position.y;
      }
    }
  }
}
