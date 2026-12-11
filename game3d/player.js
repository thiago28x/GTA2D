import * as THREE from "three";
import { buildNpc, generateRandomNpcConfig, normalizeNpcConfig } from "../npcs3d/index.js";
import {
  DEFAULT_PLAYER_SPEC,
  findSafeVehicleExitPoint,
  stepPlayerOnFoot,
} from "../shared/player-physics.js";

function createRandomSeed() {
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}

/**
 * Local user player controller supporting on-foot exploration (rendered with a
 * randomly generated modular 3D pixel-art NPC) and seamless vehicle entry/exit.
 */
export class UserPlayer {
  constructor({ seed = createRandomSeed(), npcConfig = null, spec = {} } = {}) {
    this.spec = { ...DEFAULT_PLAYER_SPEC, ...spec };

    this.group = new THREE.Group();
    this.group.name = "UserPlayer";

    this.mode = "foot"; // "foot" | "vehicle"
    this.vehicle = null;

    this.x = 0;
    this.z = 0;
    this.vx = 0;
    this.vz = 0;
    this.heading = 0;
    this.speed = 0;

    this.animState = "idle";
    this.animPhase = 0;

    this.npcConfig = null;
    this.npc = null;
    this._setAppearance(npcConfig || generateRandomNpcConfig(seed));
    this.syncTransform();
  }

  get isInVehicle() {
    return this.mode === "vehicle" && this.vehicle !== null;
  }

  get activeSpeed() {
    return this.isInVehicle ? Math.abs(this.vehicle.speed) : this.speed;
  }

  _setAppearance(config) {
    if (this.npc) {
      this.group.remove(this.npc.group);
      this.npc.dispose();
      this.npc = null;
    }

    this.npcConfig = normalizeNpcConfig(config);
    this.npc = buildNpc(this.npcConfig);
    this.npc.setPose(this.animState, this.animPhase);
    this.group.add(this.npc.group);
  }

  rerollAppearance(seed = createRandomSeed()) {
    this._setAppearance(generateRandomNpcConfig(seed));
    return this.npcConfig;
  }

  /**
   * Places the player on foot cleanly beside a parked vehicle.
   */
  spawnNextToVehicle(vehicle, colliders = []) {
    const spot = findSafeVehicleExitPoint(vehicle, colliders, this.spec);
    this.mode = "foot";
    this.vehicle = null;
    this.x = spot.x;
    this.z = spot.z;
    this.vx = 0;
    this.vz = 0;
    this.speed = 0;
    this.heading = spot.heading;
    this.animState = "idle";
    this.animPhase = 0;
    this.group.visible = true;
    this.npc.setPose("idle", 0);
    this.syncTransform();
  }

  _getEnterRadius(vehicle) {
    const base = this.spec.enterVehicleRadius;
    return vehicle?.spec?.category === "watercraft" ? Math.max(base, 4.8) : base;
  }

  canEnterVehicle(vehicle) {
    if (!vehicle || this.isInVehicle) return false;
    const dist = Math.hypot(this.x - vehicle.x, this.z - vehicle.z);
    return dist <= this._getEnterRadius(vehicle);
  }

  findNearbyVehicle(vehicles = []) {
    if (this.isInVehicle) return null;
    let closest = null;
    let closestDist = Infinity;

    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (!v) continue;
      const dist = Math.hypot(this.x - v.x, this.z - v.z);
      if (dist <= this._getEnterRadius(v) && dist < closestDist) {
        closestDist = dist;
        closest = v;
      }
    }
    return closest;
  }

  enterVehicle(vehicle) {
    if (!vehicle || this.isInVehicle) return false;
    this.mode = "vehicle";
    this.vehicle = vehicle;
    this.vx = 0;
    this.vz = 0;
    this.speed = Math.abs(vehicle.speed || 0);
    this.x = vehicle.x;
    this.z = vehicle.z;
    this.heading = vehicle.heading;
    this.animState = "idle";
    this.group.visible = false;
    this.syncTransform();
    return true;
  }

  exitVehicle(colliders = [], otherVehicles = []) {
    if (!this.isInVehicle) return false;
    const prevVehicle = this.vehicle;
    const spot = findSafeVehicleExitPoint(prevVehicle, colliders, this.spec, otherVehicles);

    this.mode = "foot";
    this.vehicle = null;
    this.x = spot.x;
    this.z = spot.z;
    this.vx = 0;
    this.vz = 0;
    this.speed = 0;
    this.heading = spot.heading;
    this.animState = "idle";
    this.animPhase = 0;
    this.group.visible = true;
    this.npc.setPose("idle", 0);
    this.syncTransform();
    return true;
  }

  update(dt, input, { azimuth = Math.PI * 0.25, colliders = [], vehicles = [] } = {}) {
    if (this.isInVehicle) {
      this.x = this.vehicle.x;
      this.z = this.vehicle.z;
      this.heading = this.vehicle.heading;
      this.speed = Math.abs(this.vehicle.speed || 0);
      this.syncTransform();
      return {
        mode: "vehicle",
        nearbyVehicle: null,
      };
    }

    const vehicleObstacles = [];
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (!v) continue;
      vehicleObstacles.push({
        x: v.x,
        z: v.z,
        heading: v.heading || 0,
        halfW: v.halfW ?? 0.82,
        halfD: v.halfD ?? 1.62,
      });
    }

    stepPlayerOnFoot(this, input, dt, {
      azimuth,
      colliders,
      vehicleObstacles,
      spec: this.spec,
    });

    this.npc.setPose(this.animState, this.animPhase);
    this.syncTransform();

    return {
      mode: "foot",
      nearbyVehicle: this.findNearbyVehicle(vehicles),
    };
  }

  syncTransform() {
    this.group.position.set(this.x, 0.04, this.z);
    this.group.rotation.y = this.heading;
  }

  setPosition(x, z, heading = 0) {
    this.mode = "foot";
    this.vehicle = null;
    this.x = x;
    this.z = z;
    this.vx = 0;
    this.vz = 0;
    this.speed = 0;
    this.heading = heading;
    this.animState = "idle";
    this.animPhase = 0;
    this.group.visible = true;
    this.npc?.setPose?.("idle", 0);
    this.syncTransform();
  }

  reconcileOnFoot(serverSelf, pendingInputs = [], colliders = [], vehicles = []) {
    if (this.isInVehicle) return;
    const vehicleObstacles = [];
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (!v) continue;
      vehicleObstacles.push({
        x: v.x,
        z: v.z,
        heading: v.heading || 0,
        halfW: v.halfW ?? 0.82,
        halfD: v.halfD ?? 1.62,
      });
    }

    const sim = {
      x: serverSelf.x,
      z: serverSelf.z,
      vx: this.vx,
      vz: this.vz,
      heading: serverSelf.heading,
      speed: serverSelf.speed || 0,
      animState: serverSelf.animState || "idle",
      animPhase: this.animPhase,
    };

    for (let i = 0; i < pendingInputs.length; i++) {
      const inp = pendingInputs[i];
      stepPlayerOnFoot(sim, inp, inp.dt, {
        azimuth: inp.azimuth ?? 0,
        colliders,
        vehicleObstacles,
        spec: this.spec,
      });
    }

    const errDist = Math.hypot(sim.x - this.x, sim.z - this.z);
    if (errDist >= 3.0) {
      this.x = sim.x;
      this.z = sim.z;
      this.heading = sim.heading;
    } else if (errDist > 0.06) {
      const blend = Math.min(0.4, 0.15 + errDist * 0.1);
      this.x += (sim.x - this.x) * blend;
      this.z += (sim.z - this.z) * blend;
    }
    this.syncTransform();
  }

  dispose() {
    if (this.npc) {
      this.group.remove(this.npc.group);
      this.npc.dispose();
      this.npc = null;
    }
  }
}
