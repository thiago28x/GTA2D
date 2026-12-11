import * as THREE from "three";
import { buildCar } from "../cars3d/builders.js";
import { DrivableVehicle } from "./car.js";
import { stepVehicle, canMoveTo } from "../shared/vehicle-physics.js";
import { VEHICLE_STATE } from "../shared/protocol.js";

function shortestAngleDiff(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/**
 * Authoritative client-side replica of the server's VehicleRegistry.
 * Renders all parked, traffic, coasting, and player-driven vehicles uniformly
 * from server metadata & hot snapshots.
 */
export class WorldVehiclesManager {
  constructor(scene, map = null) {
    this.scene = scene;
    this.map = map;
    this.group = new THREE.Group();
    this.group.name = "AuthoritativeVehicles";
    this.scene.add(this.group);
    this.byNetId = new Map(); // netId -> DrivableVehicle
    this.list = []; // cached array for physics/HUD iteration
  }

  _rebuildList() {
    this.list = Array.from(this.byNetId.values());
  }

  get(netId) {
    return this.byNetId.get(netId) || null;
  }

  applyMetaList(metaList = []) {
    let added = false;
    for (let i = 0; i < metaList.length; i++) {
      const m = metaList[i];
      if (!m || !m.n) continue;
      let v = this.byNetId.get(m.n);
      if (!v) {
        const built = buildCar(m.model, { forwardAxis: "z", color: m.color });
        v = new DrivableVehicle({
          id: `veh_${m.n}`,
          carId: m.model,
          colorHex: m.color ?? null,
          name: built.meta.name,
          x: m.x,
          z: m.z,
          heading: m.h,
          speed: m.s || 0,
          groundY: 0.06,
          built,
        });
        v.netId = m.n;
        v.netState = m.st || VEHICLE_STATE.PARKED;
        v.driverNetId = m.d || 0;
        v.targetX = m.x;
        v.targetZ = m.z;
        v.targetHeading = m.h;
        v.targetSpeed = m.s || 0;
        this.group.add(v.group);
        this.byNetId.set(m.n, v);
        added = true;
      } else {
        v.netState = m.st || v.netState;
        v.driverNetId = m.d || 0;
        v.targetX = m.x;
        v.targetZ = m.z;
        v.targetHeading = m.h;
        v.targetSpeed = m.s || 0;
      }
    }
    if (added) this._rebuildList();
  }

  applySnapshot(vehiclesList = [], localDrivenNetId = 0, pendingInputs = [], colliders = [], map = this.map) {
    for (let i = 0; i < vehiclesList.length; i++) {
      const sv = vehiclesList[i];
      const v = this.byNetId.get(sv.n);
      if (!v) continue;

      v.netState = sv.st || v.netState;
      v.driverNetId = sv.d || 0;
      v.targetX = sv.x;
      v.targetZ = sv.z;
      v.targetHeading = sv.h;
      v.targetSpeed = sv.s || 0;

      if (sv.n === localDrivenNetId) {
        this._reconcileDriven(v, sv, pendingInputs, colliders, map);
      }
    }
  }

  _reconcileDriven(v, serverState, pendingInputs, colliders, map = this.map) {
    const sim = {
      x: serverState.x,
      z: serverState.z,
      heading: serverState.h,
      speed: serverState.s || 0,
      bumpVx: 0,
      bumpVz: 0,
      damage: v.damage,
      speedMultiplier: v.speedMultiplier,
    };

    for (let i = 0; i < pendingInputs.length; i++) {
      stepVehicle(sim, pendingInputs[i], pendingInputs[i].dt, colliders, v.spec, map);
    }

    if (v.spec?.category !== "watercraft" && !canMoveTo(sim.x, sim.z, colliders, v.spec.radius, 1.5, map)) {
      return;
    }

    const errDist = Math.hypot(sim.x - v.x, sim.z - v.z);
    if (errDist >= 3.0) {
      v.x = sim.x;
      v.z = sim.z;
      v.heading = sim.heading;
      v.speed = sim.speed;
    } else if (errDist > 0.04) {
      const blend = Math.min(0.45, 0.16 + errDist * 0.08);
      v.x += (sim.x - v.x) * blend;
      v.z += (sim.z - v.z) * blend;
      v.heading += shortestAngleDiff(v.heading, sim.heading) * blend;
      v.speed += (sim.speed - v.speed) * blend;
    }
    v.syncTransform();
  }

  updateRemote(dt, localDrivenNetId = 0) {
    const alpha = Math.min(1, dt * 12);
    for (let i = 0; i < this.list.length; i++) {
      const v = this.list[i];
      if (v.netId === localDrivenNetId) continue;

      const prevX = v.x;
      const prevZ = v.z;
      const dist = Math.hypot(v.targetX - v.x, v.targetZ - v.z);
      if (dist > 14) {
        v.x = v.targetX;
        v.z = v.targetZ;
        v.heading = v.targetHeading;
        v.speed = v.targetSpeed;
      } else if (dist > 0.005 || Math.abs(shortestAngleDiff(v.heading, v.targetHeading)) > 0.002) {
        v.x += (v.targetX - v.x) * alpha;
        v.z += (v.targetZ - v.z) * alpha;
        v.heading += shortestAngleDiff(v.heading, v.targetHeading) * alpha;
        v.speed += (v.targetSpeed - v.speed) * alpha;
      } else {
        v.speed = v.targetSpeed;
      }

      if (dt > 0.0001 && Math.hypot(v.x - prevX, v.z - prevZ) > 0.0005) {
        v.syncTransform();
      } else if (v.netState === VEHICLE_STATE.TRAFFIC || v.netState === VEHICLE_STATE.DRIVEN) {
        v.syncTransform();
      }
    }
  }

  setHeadlights(isNight) {
    for (let i = 0; i < this.list.length; i++) {
      const v = this.list[i];
      const active = isNight && (v.netState === VEHICLE_STATE.TRAFFIC || v.netState === VEHICLE_STATE.DRIVEN);
      v.setHeadlights?.(active);
    }
  }

  clear() {
    for (const v of this.byNetId.values()) {
      this.group.remove(v.group);
      v.dispose?.();
    }
    this.byNetId.clear();
    this.list = [];
  }
}
