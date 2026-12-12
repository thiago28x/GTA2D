import * as THREE from "three";
import { buildNpc, generateRandomNpcConfig, normalizeNpcConfig } from "../npcs3d/index.js";
import {
  DEFAULT_PLAYER_SPEC,
  findSafeVehicleExitPoint,
  isPlayerInWater,
  stepPlayerOnFoot,
  vehicleObstacle,
} from "../shared/player-physics.js";
import { isOnPier } from "../shared/island-math.js";
import { NET_DEFAULTS, PLAYER_MODE } from "../shared/protocol.js";
import {
  applySeatedRiderTransform,
  getSeatedRiderPose,
  isSeatedOpenVehicle,
} from "./seated-rider.js";

function nearbyObstacles(x, z, vehicles) {
  const obstacles = [];
  for (const v of vehicles) {
    if (v && (v.x - x) ** 2 + (v.z - z) ** 2 <= 144) obstacles.push(vehicleObstacle(v));
  }
  return obstacles;
}

function createRandomSeed() {
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}

/**
 * Local user player controller supporting on-foot exploration (rendered with a
 * randomly generated modular 3D pixel-art NPC) and seamless vehicle entry/exit.
 */
export class UserPlayer {
  constructor({ seed = createRandomSeed(), npcConfig = null, spec = {}, map = null } = {}) {
    this.spec = { ...DEFAULT_PLAYER_SPEC, ...spec };
    this.map = map;

    this.group = new THREE.Group();
    this.group.name = "UserPlayer";

    this.mode = PLAYER_MODE.ON_FOOT; // "foot" | "swim" | "vehicle"
    this.vehicle = null;

    this.x = 0;
    this.y = 0.04;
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
    return this.mode === PLAYER_MODE.IN_VEHICLE && this.vehicle !== null;
  }

  get isSwimming() {
    return this.mode === PLAYER_MODE.SWIMMING;
  }

  _getTargetY() {
    if (this.mode === PLAYER_MODE.SWIMMING || isPlayerInWater(this.x, this.z, this.spec.boundsMargin, this.map)) {
      return -1.70;
    }
    if (isOnPier(this.x, this.z, this.spec.boundsMargin, this.map)) {
      return -0.06;
    }
    return 0.04;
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
    const spot = findSafeVehicleExitPoint(vehicle, colliders, this.spec, [], this.map);
    const inWater = isPlayerInWater(spot.x, spot.z, this.spec.boundsMargin, this.map);
    this.mode = inWater ? PLAYER_MODE.SWIMMING : PLAYER_MODE.ON_FOOT;
    this.vehicle = null;
    this.x = spot.x;
    this.z = spot.z;
    this.y = this._getTargetY();
    this.vx = 0;
    this.vz = 0;
    this.speed = 0;
    this.heading = spot.heading;
    this.animState = inWater ? "swim_idle" : "idle";
    this.animPhase = 0;
    this.group.visible = true;
    this.npc.setPose(this.animState, 0);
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
    const seated = isSeatedOpenVehicle(vehicle);
    this.group.visible = seated;
    if (seated) {
      const pose = getSeatedRiderPose(vehicle, this.speed, 0);
      this.animState = pose.state;
      this.animPhase = 0;
      this.npc.setPose(this.animState, this.animPhase, pose);
    } else {
      this.animState = "idle";
    }
    this.syncTransform();
    return true;
  }

  exitVehicle(colliders = [], otherVehicles = []) {
    if (!this.isInVehicle) return false;
    const prevVehicle = this.vehicle;
    const spot = findSafeVehicleExitPoint(prevVehicle, colliders, this.spec, otherVehicles, this.map);
    const inWater = isPlayerInWater(spot.x, spot.z, this.spec.boundsMargin, this.map);

    this.mode = inWater ? PLAYER_MODE.SWIMMING : PLAYER_MODE.ON_FOOT;
    this.vehicle = null;
    this.x = spot.x;
    this.z = spot.z;
    this.y = this._getTargetY();
    this.vx = 0;
    this.vz = 0;
    this.speed = 0;
    this.heading = spot.heading;
    this.animState = inWater ? "swim_idle" : "idle";
    this.animPhase = 0;
    this.group.visible = true;
    this.npc.setPose(this.animState, 0);
    this.syncTransform();
    return true;
  }

  update(dt, input, { azimuth = Math.PI * 0.25, colliders = [], vehicles = [], enterable = vehicles } = {}) {
    if (this.isInVehicle) {
      this.x = this.vehicle.x;
      this.z = this.vehicle.z;
      this.heading = this.vehicle.heading;
      this.speed = Math.abs(this.vehicle.speed || 0);
      if (isSeatedOpenVehicle(this.vehicle)) {
        const steer = (input?.left ? 1 : 0) - (input?.right ? 1 : 0);
        const pose = getSeatedRiderPose(this.vehicle, this.speed, steer);
        const rate = pose.isIdle ? 1.8 : 3.2 + Math.min(4.0, this.speed * 0.14);
        this.animPhase = (this.animPhase + dt * rate) % (Math.PI * 2);
        this.animState = pose.state;
        this.group.visible = true;
        this.npc.setPose(this.animState, this.animPhase, pose);
      } else {
        this.group.visible = false;
      }
      this.syncTransform();
      return {
        mode: "vehicle",
        nearbyVehicle: null,
      };
    }

    const vehicleObstacles = nearbyObstacles(this.x, this.z, vehicles);
    const context = { azimuth, colliders, vehicleObstacles, spec: this.spec, map: this.map };
    const step = 1 / NET_DEFAULTS.TICK_RATE;
    for (let left = dt; left > 1e-9; left -= step) {
      stepPlayerOnFoot(this, input, Math.min(step, left), context);
    }

    const targetY = this._getTargetY();
    this.y += (targetY - this.y) * Math.min(1, dt * 14);

    this.npc.setPose(this.animState, this.animPhase);
    this.syncTransform();

    return {
      mode: this.mode,
      nearbyVehicle: this.findNearbyVehicle(enterable),
    };
  }

  syncTransform() {
    if (this.isInVehicle && isSeatedOpenVehicle(this.vehicle)) {
      applySeatedRiderTransform(this.group, this.vehicle);
      return;
    }
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.order = "YXZ";
    this.group.rotation.set(0, this.heading, 0);
  }

  setPosition(x, z, heading = 0) {
    const inWater = isPlayerInWater(x, z, this.spec.boundsMargin, this.map);
    this.mode = inWater ? PLAYER_MODE.SWIMMING : PLAYER_MODE.ON_FOOT;
    this.vehicle = null;
    this.x = x;
    this.z = z;
    this.y = this._getTargetY();
    this.vx = 0;
    this.vz = 0;
    this.speed = 0;
    this.heading = heading;
    this.animState = inWater ? "swim_idle" : "idle";
    this.animPhase = 0;
    this.group.visible = true;
    this.npc?.setPose?.(this.animState, 0);
    this.syncTransform();
  }

  reconcileOnFoot(serverSelf, pendingInputs = [], colliders = [], vehicles = []) {
    if (this.isInVehicle) return;
    const vehicleObstacles = nearbyObstacles(serverSelf.x, serverSelf.z, vehicles);
    const sim = {
      mode: serverSelf.mode || this.mode,
      x: serverSelf.x,
      z: serverSelf.z,
      vx: serverSelf.vx ?? this.vx,
      vz: serverSelf.vz ?? this.vz,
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
        map: this.map,
      });
    }

    const errDist = Math.hypot(sim.x - this.x, sim.z - this.z);
    if (errDist >= 3.0) {
      this.x = sim.x;
      this.z = sim.z;
      this.vx = sim.vx;
      this.vz = sim.vz;
      this.speed = sim.speed;
      this.heading = sim.heading;
      this.mode = sim.mode;
      this.y = this._getTargetY();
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
