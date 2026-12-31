import { isPlaneVehicle } from "../shared/seaplane-physics.js";
import { padHeight } from "./ground-pads.js";
import { poolSwimmerY, poolWalkingY } from "../shared/pool-depth.js";
import * as THREE from "three";
import { createEjection } from "../shared/ejection.js";
import { renderEjection } from "./ejection.js";
import { buildNpc, generateRandomNpcConfig, normalizeNpcConfig } from "../npcs3d/index.js";
import {
  beginAircraftFall, stepAircraftFall,
  DEFAULT_PLAYER_SPEC,
  findSafeVehicleExitPoint,
  isPlayerInWater,
  stepPlayerOnFoot,
  vehicleObstacle,
} from "../shared/player-physics.js";
import { surfaceHeight, isOnPier, boatRampSurfaceHeight } from "../shared/island-math.js";
import { isVehicleInWater, vehicleSteer } from "../shared/vehicle-physics.js";
import { NET_DEFAULTS, PLAYER_MODE, VEHICLE_STATE } from "../shared/protocol.js";
import {
  applySeatedRiderTransform,
  computeSeatedRiderWorldTransform,
  getSeatedRiderPose,
  isSeatedOpenVehicle,
} from "./seated-rider.js";
import { WEAPONS_BY_ID, isDriveByWeapon } from "../shared/weapons.js";
import { buildWeaponMesh, getWeaponMuzzleWorldPosition } from "./weapon-models.js";
import { isWaterCapableVehicle } from "../shared/seaplane-physics.js";

function nearbyObstacles(x, z, vehicles) {
  const obstacles = [];
  for (const v of vehicles) {
    if (v && (v.x - x) ** 2 + (v.z - z) ** 2 <= 144) obstacles.push(vehicleObstacle(v));
  }
  return obstacles;
}

// Quick "flying out" transition between driving and on-foot states.
const EJECT_MIN_SPEED = 12;

// Vehicle entry animation styles & timings.
const BIKE_VEHICLE_IDS = new Set([
  "bicycle",
  "bmxBike",
  "scooter",
  "harleyCruiser",
  "dirtBike",
  "sportBike",
  "quadBike",
]);
const _enterSeatVec = new THREE.Vector3();

function getVehicleEnterStyle(vehicle) {
  if (isWaterCapableVehicle(vehicle?.spec)) return "watercraft";
  const id = vehicle?.carId || vehicle?.spec?.id || "";
  if (BIKE_VEHICLE_IDS.has(id)) return "bike";
  if (isSeatedOpenVehicle(vehicle)) return "open_car";
  return "car";
}

function vehicleLocalToWorld(vehicle, lx, lz) {
  const h = vehicle.heading || 0;
  const sinH = Math.sin(h);
  const cosH = Math.cos(h);
  return {
    x: vehicle.x + lx * cosH + lz * sinH,
    z: vehicle.z - lx * sinH + lz * cosH,
  };
}

function createRandomSeed() {
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}

/**
 * Local user player controller supporting on-foot exploration (rendered with a
 * randomly generated modular 3D pixel-art NPC) and seamless vehicle entry/exit.
 */
export class UserPlayer {
  constructor({ seed = createRandomSeed(), npcConfig = null, spec = {}, map = null, onEject = null } = {}) {
    this.spec = { ...DEFAULT_PLAYER_SPEC, ...spec };
    this.map = map;
    this.onEject = onEject;

    this.group = new THREE.Group();
    this.group.name = "UserPlayer";

    this.mode = PLAYER_MODE.ON_FOOT; // "foot" | "swim" | "vehicle"
    this.vehicle = null;

    this.x = 0;
    this.y = 0.04;
    this.z = 0;
    this.elevY = 0;
    this.jumpY = 0;
    this.jumpVy = 0;
    this.isJumping = false;
    this.vx = 0;
    this.vz = 0;
    this.heading = 0;
    this.speed = 0;

    this.animState = "idle";
    this.animPhase = 0;
    this.rainTimer = 0;
    this.rainPhase = 0;
    this.rainPower = 1;

    this.eject = null;
    this.entering = null;
    this.npcConfig = null;
    this.npc = null;

    this.equippedWeaponId = "pistol";
    this.interiorMode = false;
    this.holstered = false;
    this.activityWeaponHidden = false;
    this.weaponMesh = null;
    this.weaponAnim = {
      aimTimer: 0,
      aimHeld: false,
      aimYaw: 0,
      recoil: 0,
      swingTimer: 0,
      swingDuration: 0.3,
      swingAlt: 1,
      reloadProgress: 0,
      pumpTimer: 0,
      pumpDuration: 0.34,
    };

    this._setAppearance(npcConfig || generateRandomNpcConfig(seed));
    this.syncTransform();
  }

  get isInVehicle() {
    return this.mode === PLAYER_MODE.IN_VEHICLE && this.vehicle !== null;
  }

  get isEnteringVehicle() {
    return this.isInVehicle && this.entering !== null;
  }

  get isSwimming() {
    return this.mode === PLAYER_MODE.SWIMMING;
  }

  get isDriveByVehicle() {
    return this.isInVehicle && !this.isEnteringVehicle && isSeatedOpenVehicle(this.vehicle);
  }

  canDriveBy(weaponId = this.equippedWeaponId) {
    return this.isDriveByVehicle && isDriveByWeapon(weaponId);
  }

  jump() {
    if (this.animState === "falling" || this.isInVehicle || this.isSwimming || this.isJumping || this.eject) return false;
    this.isJumping = true;
    this.jumpVy = 6.2;
    return true;
  }

  makeItRain(duration = 1.45, intensity = 1) {
    if (this.isInVehicle || this.isSwimming || this.eject) return false;
    this.rainTimer = Math.max(this.rainTimer, duration);
    this.rainPower = Math.max(this.rainPower || 1, Math.min(2, intensity));
    return true;
  }

  _getTargetY() {
    if (this.interiorMode) return 0.04 + (this.elevY || 0);
    if ((this.elevY || 0) > 0.01) {
      const lift = surfaceHeight(this.x, this.z, this.map) || 0;
      return 0.04 + lift + this.elevY;
    }
    if (this.mode === PLAYER_MODE.SWIMMING || isPlayerInWater(this.x, this.z, this.spec.boundsMargin, this.map)) {
      return poolSwimmerY(this.x,this.z,this.map) ?? -1.70;
    }
    const poolFloor = poolWalkingY(this.x,this.z,this.map);
    if (poolFloor != null) return poolFloor + .04;
    const ramp = boatRampSurfaceHeight(this.x,this.z,this.map);
    if (ramp !== null) return .04 + ramp;
    const lift = surfaceHeight(this.x, this.z, this.map);
    const floor = Math.max(lift || 0, padHeight(this.map, this.x, this.z));
    if (floor) return 0.04 + floor;
    if (isOnPier(this.x, this.z, this.spec.boundsMargin, this.map)) {
      return -0.06;
    }
    return 0.04;
  }

  get activeSpeed() {
    return this.isInVehicle ? Math.abs(this.vehicle.speed) : this.speed;
  }

  _setAppearance(config) {
    this._detachWeaponMesh();
    if (this.npc) {
      this.group.remove(this.npc.group);
      this.npc.dispose();
      this.npc = null;
    }

    this.npcConfig = normalizeNpcConfig(config);
    // The local avatar also sits, holds cups, and plays social clips.
    // Hinges preserve the neutral limb geometry and ordinary movement.
    this.npc = buildNpc(this.npcConfig,{articulated:true});
    this._attachWeaponMesh();
    this.npc.setPose(this.animState, this.animPhase, { weapon: this._buildWeaponPoseOpts(false) });
    this.group.add(this.npc.group);
  }

  _detachWeaponMesh() {
    if (this.weaponMesh) {
      if (this.weaponMesh.group.parent) {
        this.weaponMesh.group.parent.remove(this.weaponMesh.group);
      }
      this.weaponMesh.dispose();
      this.weaponMesh = null;
    }
  }

  _attachWeaponMesh() {
    this._detachWeaponMesh();
    const mount = this.npc?.parts?.rightHandMount;
    if (!mount) return;
    const built = buildWeaponMesh(this.equippedWeaponId);
    if (built) {
      mount.add(built.group);
      this.weaponMesh = built;
      this._syncWeaponVisibility();
    }
  }

  _syncWeaponVisibility() {
    if (!this.weaponMesh) return;
    if (this.holstered || this.activityWeaponHidden || this.isSwimming || this.isEnteringVehicle || this.eject) {
      this.weaponMesh.group.visible = false;
      return;
    }
    if (this.isInVehicle) {
      const a = this.weaponAnim;
      const activeDriveBy =
        this.canDriveBy() && (a.aimTimer > 0 || a.aimHeld || a.reloadProgress > 0 || a.recoil > 0.02);
      this.weaponMesh.group.visible = activeDriveBy;
      return;
    }
    this.weaponMesh.group.visible = true;
  }

  setHolstered(holstered) {
    this.holstered = Boolean(holstered);
    this._syncWeaponVisibility();
  }

  setActivityWeaponHidden(hidden) {
    if (this.activityWeaponHidden === Boolean(hidden)) return;
    this.activityWeaponHidden = Boolean(hidden);
    this._syncWeaponVisibility();
  }

  setEquippedWeapon(weaponId) {
    if (!WEAPONS_BY_ID[weaponId]) return false;
    if (this.equippedWeaponId === weaponId && (this.weaponMesh || weaponId === "fists")) {
      this._syncWeaponVisibility();
      return true;
    }
    this.equippedWeaponId = weaponId;
    this.weaponAnim.swingTimer = 0;
    this.weaponAnim.pumpTimer = 0;
    this.weaponAnim.reloadProgress = 0;
    this.weaponAnim.recoil = 0;
    this._attachWeaponMesh();
    return true;
  }

  triggerWeaponAttack(weapon = WEAPONS_BY_ID[this.equippedWeaponId]) {
    if (!weapon) return;
    const a = this.weaponAnim;
    a.aimTimer = this.isInVehicle ? 1.8 : 1.5;
    if (weapon.category === "melee") {
      const dur = weapon.id === "bat" ? 0.48 : weapon.id === "knife" ? 0.28 : 0.26;
      a.swingDuration = dur;
      a.swingTimer = dur;
      a.swingAlt = -a.swingAlt;
    } else {
      a.recoil = Math.min(1.4, a.recoil + (weapon.recoilKick || 0.3));
      if (weapon.id === "shotgun") {
        a.pumpDuration = 0.36;
        a.pumpTimer = 0.36;
      }
    }
    this._syncWeaponVisibility();
  }

  setReloadProgress(progress = 0) {
    this.weaponAnim.reloadProgress = Math.max(0, Math.min(1, Number(progress) || 0));
    if (this.weaponAnim.reloadProgress > 0) {
      this.weaponAnim.aimTimer = Math.max(this.weaponAnim.aimTimer, 0.5);
    }
    this._syncWeaponVisibility();
  }

  setAimState({ worldHeading = null, active = false } = {}) {
    const a = this.weaponAnim;
    a.aimHeld = Boolean(active);
    if (active) {
      a.aimTimer = Math.max(a.aimTimer, this.isInVehicle ? 1.2 : 0.45);
    }
    if (Number.isFinite(worldHeading)) {
      const diff = Math.atan2(
        Math.sin(worldHeading - this.heading),
        Math.cos(worldHeading - this.heading)
      );
      a.aimYaw = diff;
    }
    this._syncWeaponVisibility();
  }

  getMuzzleWorldPosition(out = new THREE.Vector3()) {
    if (this.weaponMesh && this.weaponMesh.group.visible) {
      this.group.updateMatrixWorld(true);
      const pos = getWeaponMuzzleWorldPosition(this.weaponMesh, out);
      if (pos) return pos;
    }
    const h = this.heading || 0;
    return out.set(this.x + Math.sin(h) * 0.45, this.y + 0.92, this.z + Math.cos(h) * 0.45);
  }

  _stepWeaponAnim(dt) {
    const a = this.weaponAnim;
    if (a.aimTimer > 0 && !a.aimHeld) {
      a.aimTimer = Math.max(0, a.aimTimer - dt);
    }
    if (a.recoil > 0) {
      a.recoil = Math.max(0, a.recoil * Math.exp(-13 * dt) - dt * 0.15);
    }
    if (a.swingTimer > 0) {
      a.swingTimer = Math.max(0, a.swingTimer - dt);
    }
    if (a.pumpTimer > 0) {
      a.pumpTimer = Math.max(0, a.pumpTimer - dt);
    }
  }

  _buildWeaponPoseOpts(driveBy = false) {
    if (this.activityWeaponHidden) return null;
    const weapon = WEAPONS_BY_ID[this.equippedWeaponId];
    if (!weapon) return null;
    const a = this.weaponAnim;
    if (driveBy) {
      const active = this.canDriveBy() && (a.aimTimer > 0 || a.aimHeld || a.reloadProgress > 0 || a.recoil > 0.02);
      if (!active) return null;
      return {
        id: weapon.id,
        holdStyle: weapon.holdStyle,
        driveBy: true,
        aimActive: true,
        aimYaw: a.aimYaw,
        recoil: a.recoil,
        reloadProgress: a.reloadProgress,
      };
    }
    const swingPhase = a.swingTimer > 0 ? 1 - a.swingTimer / Math.max(0.01, a.swingDuration) : 0;
    const pumpPhase = a.pumpTimer > 0 ? 1 - a.pumpTimer / Math.max(0.01, a.pumpDuration) : 0;
    return {
      id: weapon.id,
      holdStyle: weapon.holdStyle,
      driveBy: false,
      aimActive: a.aimHeld || a.aimTimer > 0,
      aimYaw: 0,
      recoil: a.recoil,
      swingPhase,
      swingAlt: a.swingAlt,
      reloadProgress: a.reloadProgress,
      pumpPhase,
    };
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
    this.elevY = 0;
    this.y = this._getTargetY();
    this.vx = 0;
    this.vz = 0;
    this.speed = 0;
    this.heading = spot.heading;
    this.animState = inWater ? "swim_idle" : "idle";
    this.animPhase = 0;
    this.rainTimer = 0;
    this.group.visible = true;
    this.npc.setPose(this.animState, 0);
    this.syncTransform();
  }

  _getEnterRadius(vehicle) {
    return isWaterCapableVehicle(vehicle?.spec) ? 5.2 : this.spec.enterVehicleRadius;
  }

  canEnterVehicle(vehicle) {
    if (!vehicle || this.isInVehicle) return false;
    if (vehicle.sinking || vehicle.netState === VEHICLE_STATE.SINKING) return false;
    const dist = Math.hypot(this.x - vehicle.x, this.z - vehicle.z);
    return dist <= this._getEnterRadius(vehicle);
  }

  findNearbyVehicle(vehicles = []) {
    if (this.isInVehicle || this.animState === "falling") return null;
    let closest = null;
    let closestDist = Infinity;

    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (!v || v.altitude > 0 || v.targetAltitude > 0 || v.sinking || v.netState === VEHICLE_STATE.SINKING) continue;
      const dist = Math.hypot(this.x - v.x, this.z - v.z);
      if (dist <= this._getEnterRadius(v) && dist < closestDist) {
        closestDist = dist;
        closest = v;
      }
    }
    return closest;
  }

  _finalizeEnterVehicle() {
    const vehicle = this.vehicle;
    const onComplete = this.entering?.onComplete || null;
    this.entering = null;
    if (!vehicle) return;

    this.x = vehicle.x;
    this.z = vehicle.z;
    this.heading = vehicle.heading;
    this.speed = Math.abs(vehicle.speed || 0);
    vehicle.fallAngle = 0;
    vehicle.fallTarget = 0;
    vehicle.spinVel = 0;
    vehicle.bounceY = 0;
    vehicle.bounceVy = 0;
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
    if (onComplete) onComplete(vehicle);
  }

  _updateEntering(dt) {
    const ent = this.entering;
    const v = this.vehicle;
    if (!ent || !v) {
      this.entering = null;
      return;
    }

    ent.t += dt;

    if (ent.phase === "approach") {
      // Pick current target point in world space (follows moving/drifting vehicles).
      const targetLocal = ent.useWaypoint ? ent.waypointLocal : ent.doorLocal;
      const target = vehicleLocalToWorld(v, targetLocal.lx, targetLocal.lz);
      const dx = target.x - this.x;
      const dz = target.z - this.z;
      const dist = Math.hypot(dx, dz);

      const inWater = isPlayerInWater(this.x, this.z, this.spec.boundsMargin, this.map);
      const moveSpeed = inWater ? 5.2 : 8.5;
      const stepDist = moveSpeed * dt;

      if (dist > 0.05) {
        const desiredHeading = Math.atan2(dx, dz);
        const hDelta = Math.atan2(Math.sin(desiredHeading - this.heading), Math.cos(desiredHeading - this.heading));
        this.heading += hDelta * Math.min(1, dt * 18);
      }

      if (dist <= Math.max(0.28, stepDist)) {
        this.x = target.x;
        this.z = target.z;
        if (ent.useWaypoint) {
          ent.useWaypoint = false;
        } else {
          this._beginBoardPhase();
          return;
        }
      } else {
        this.x += (dx / dist) * stepDist;
        this.z += (dz / dist) * stepDist;
      }

      // Smooth Y height while approaching (ground, pier, or water).
      const targetY = inWater ? poolSwimmerY(this.x,this.z,this.map) ?? -1.70 : this._getTargetY();
      this.y += (targetY - this.y) * Math.min(1, dt * 14);

      this.animState = inWater ? "swim" : "run";
      this.animPhase = (this.animPhase + dt * (inWater ? 5.5 : 8.5)) % (Math.PI * 2);
      this.group.visible = true;
      this.npc.setPose(this.animState, this.animPhase);
      this.group.position.set(this.x, this.y, this.z);
      this.group.rotation.order = "YXZ";
      this.group.rotation.set(0, this.heading, 0);

      // For watercraft approached from a pier/shore, leap aboard once close to the water edge or seat.
      if (ent.style === "watercraft" && !inWater) {
        const seatDist = Math.hypot(v.x - this.x, v.z - this.z);
        if (seatDist <= 1.9 || isPlayerInWater(target.x, target.z, this.spec.boundsMargin, this.map) && dist < 0.75) {
          this._beginBoardPhase();
          return;
        }
      }

      if (ent.t >= ent.maxApproachDur) {
        this._beginBoardPhase();
      }
      return;
    }

    // Phase 2a: Driver door swings open while player stands at driver side.
    if (ent.phase === "door_open") {
      ent.doorT += dt;
      v.updateDoors?.(dt);
      const target = vehicleLocalToWorld(v, ent.doorLocal.lx, ent.doorLocal.lz);
      this.x = target.x;
      this.z = target.z;
      this.group.visible = true;
      this.group.position.set(this.x, this.y, this.z);
      this.npc.setPose("idle", this.animPhase);
      if (ent.doorT >= 0.24) {
        // Player slides into driver seat and pulls driver door shut.
        ent.phase = "door_close";
        ent.doorT = 0;
        this.group.visible = false;
        v.setDriverDoorOpen?.(false);
      }
      return;
    }

    // Phase 2b: Driver door swings shut before finalizing entry (and ejecting NPC driver).
    if (ent.phase === "door_close") {
      ent.doorT += dt;
      v.updateDoors?.(dt);
      this.x = v.x;
      this.z = v.z;
      this.heading = v.heading;
      this.group.visible = false;
      if (ent.doorT >= 0.25) {
        v.updateDoors?.(0.25); // ensure cleanly snapped closed
        this._finalizeEnterVehicle();
      }
      return;
    }

    // Phase 2: Hop/mount onto seat for bikes, open-top cars, and watercraft.
    ent.boardT += dt;
    const u = Math.min(1, ent.boardT / ent.boardDur);
    if (u >= 1) {
      this._finalizeEnterVehicle();
      return;
    }

    const tr = computeSeatedRiderWorldTransform(v, _enterSeatVec);
    if (!tr) {
      this._finalizeEnterVehicle();
      return;
    }

    const ease = u * u * (3 - 2 * u);
    const arcY = Math.sin(u * Math.PI) * ent.hopHeight;
    const px = ent.boardStartX + (tr.position.x - ent.boardStartX) * ease;
    const py = ent.boardStartY + (tr.position.y - ent.boardStartY) * ease + arcY;
    const pz = ent.boardStartZ + (tr.position.z - ent.boardStartZ) * ease;
    const hDelta = Math.atan2(Math.sin(tr.heading - ent.boardStartHeading), Math.cos(tr.heading - ent.boardStartHeading));
    const yaw = ent.boardStartHeading + hDelta * ease;

    this.x = px;
    this.y = py;
    this.z = pz;
    this.heading = yaw;
    this.group.visible = true;
    this.group.position.set(px, py, pz);
    this.group.rotation.order = "YXZ";
    this.group.rotation.set(tr.pitch * ease, yaw, tr.roll * ease);

    const pose = getSeatedRiderPose(v, 0, 0);
    if (pose) {
      this.npc.setPose(pose.state, this.animPhase, pose);
    }
  }

  _beginBoardPhase() {
    const ent = this.entering;
    if (!ent) return;
    // Enclosed cars: open driver door -> slide in -> close driver door -> finalize (eject NPC).
    if (ent.style === "car") {
      if (this.vehicle?.hasDriverDoor?.()) {
        ent.phase = "door_open";
        ent.doorT = 0;
        this.vehicle.setDriverDoorOpen?.(true);
        return;
      }
      this._finalizeEnterVehicle();
      return;
    }
    ent.phase = "board";
    ent.boardT = 0;
    ent.boardStartX = this.x;
    ent.boardStartY = this.y;
    ent.boardStartZ = this.z;
    ent.boardStartHeading = this.heading;
  }

  enterVehicle(vehicle, { animate = false, onComplete = null } = {}) {
    if (!vehicle || this.isInVehicle) return false;
    if (isPlaneVehicle(vehicle.spec) && !vehicle.targetAltitude) {
      vehicle.altitude = 0;
      vehicle.flightPhase = "water";
    }
    this.eject = null;
    this.mode = "vehicle";
    this.vehicle = vehicle;
    this.vx = 0;
    this.vz = 0;

    if (!animate) {
      this.entering = null;
      this._finalizeEnterVehicle();
      if (onComplete) onComplete(vehicle);
      return true;
    }

    const style = getVehicleEnterStyle(vehicle);
    const h = vehicle.heading || 0;
    const sinH = Math.sin(h);
    const cosH = Math.cos(h);
    const { halfW, halfD } = vehicleObstacle(vehicle);
    const relX = this.x - vehicle.x;
    const relZ = this.z - vehicle.z;
    // Vehicle local coordinates: +X is driver side (left), +Z is forward.
    const localX = relX * cosH - relZ * sinH;
    const localZ = relX * sinH + relZ * cosH;

    let doorLocal;
    let waypointLocal = null;
    if (style === "bike") {
      const side = localX >= 0 ? 1 : -1;
      doorLocal = { lx: side * (halfW + 0.32), lz: -0.1 };
    } else if (style === "watercraft") {
      const side = localX >= 0 ? 1 : -1;
      doorLocal = { lx: side * (halfW + 0.4), lz: -0.15 };
    } else {
      // Enclosed & open-top cars: always sprint to the driver door (+X side).
      doorLocal = { lx: halfW + 0.35, lz: -0.05 };
      if (localX < -0.2) {
        const endLz = localZ >= 0 ? halfD + 0.45 : -(halfD + 0.45);
        waypointLocal = { lx: 0.25, lz: endLz };
      }
    }

    const doorWorld = vehicleLocalToWorld(vehicle, doorLocal.lx, doorLocal.lz);
    const alreadyAtDoor = !waypointLocal && Math.hypot(doorWorld.x - this.x, doorWorld.z - this.z) < 0.38;

    this.entering = {
      style,
      phase: "approach",
      t: 0,
      maxApproachDur: style === "watercraft" ? 1.0 : 0.75,
      doorLocal,
      waypointLocal,
      useWaypoint: Boolean(waypointLocal),
      boardT: 0,
      boardDur: style === "watercraft" ? 0.24 : style === "bike" ? 0.16 : 0.14,
      hopHeight: style === "watercraft" ? 0.55 : style === "bike" ? 0.35 : 0.22,
      boardStartX: this.x,
      boardStartY: this.y,
      boardStartZ: this.z,
      boardStartHeading: this.heading,
      onComplete,
    };

    if (alreadyAtDoor) {
      this._beginBoardPhase();
    } else {
      this._updateEntering(0);
    }
    return true;
  }

  _startEject(prevVehicle, spot, inWater, speedSigned) {
    const exploded = Boolean(prevVehicle?.damage?.exploded);
    const fast = Math.abs(speedSigned) >= EJECT_MIN_SPEED;
    const watercraft = isWaterCapableVehicle(prevVehicle?.spec);
    let variant = null;
    if (exploded) variant = "explosion";
    else if (inWater && !watercraft) variant = "water"; // car driven/dropped into the water
    else if (fast) variant = "speed";
    if (!variant) {
      this.eject = null;
      return;
    }
    this.eject = createEjection(prevVehicle, spot, speedSigned, variant);
    this._updateEject(0);
    this.onEject?.(prevVehicle, variant);
  }

  _updateEject(dt) {
    const e = this.eject;
    e.t += dt;
    const u = Math.min(1, e.t / e.cfg.dur);
    if (u >= 1) {
      this.heading = e.endHeading;
      this.eject = null;
      this.group.position.set(this.x, this.y, this.z);
      this.group.rotation.order = "YXZ";
      this.group.rotation.set(0, this.heading, 0);
      return;
    }

    this.heading = renderEjection(this.group, this.npc, e, this.x, this.y, this.z);
  }

  exitVehicle(colliders = [], otherVehicles = [], { animate = true } = {}) {
    if (!this.isInVehicle) return false;
    const wasEntering = Boolean(this.entering);
    this.entering = null;
    const prevVehicle = this.vehicle;
    if (wasEntering && prevVehicle) {
      prevVehicle.setDriverDoorOpen?.(false);
      prevVehicle.updateDoors?.(1);
    }
    const prevSpeed = prevVehicle.speed || 0;
    const preferWater = Boolean(
      !wasEntering &&
        prevVehicle &&
        !isWaterCapableVehicle(prevVehicle.spec) &&
        (prevVehicle.sinking || isVehicleInWater(prevVehicle.x, prevVehicle.z, this.map))
    );
    const spot = wasEntering
      ? { x: this.x, z: this.z, heading: this.heading }
      : findSafeVehicleExitPoint(prevVehicle, colliders, this.spec, otherVehicles, this.map, {
          preferWater,
        });
    const inWater = preferWater || isPlayerInWater(spot.x, spot.z, this.spec.boundsMargin, this.map);
    if (animate && !wasEntering && !inWater && !prevVehicle.damage?.exploded && Math.abs(prevSpeed) < EJECT_MIN_SPEED) {
      prevVehicle.pulseDriverDoorExit?.();
    }

    this.mode = inWater ? PLAYER_MODE.SWIMMING : PLAYER_MODE.ON_FOOT;
    this.vehicle = null;
    this.x = spot.x;
    this.z = spot.z;
    this.elevY = 0;
    this.y = this._getTargetY();
    this.vx = 0;
    this.vz = 0;
    this.speed = 0;
    this.heading = spot.heading;
    this.animState = inWater ? "swim_idle" : "idle";
    this.animPhase = 0;
    this.rainTimer = 0;
    this.group.visible = true;
    const falling = animate && !wasEntering && beginAircraftFall(this, prevVehicle);
    if (falling) {
      this.eject = null;
      this.isJumping = false;
      this.jumpY = this.jumpVy = 0;
      this.y = this._getTargetY();
    }
    this.npc.setPose(this.animState, 0);
    if (!falling && animate && (!wasEntering || prevVehicle?.damage?.exploded)) {
      this._startEject(prevVehicle, spot, inWater, prevSpeed);
    }
    this.syncTransform();
    return true;
  }

  update(dt, input, { azimuth = Math.PI * 0.25, colliders = [], vehicles = [], enterable = vehicles, floorProfile = null } = {}) {
    this._stepWeaponAnim(dt);
    this._syncWeaponVisibility();

    if (this.isInVehicle) {
      if (this.entering) {
        this._updateEntering(dt);
        return {
          mode: "vehicle",
          nearbyVehicle: null,
        };
      }
      this.x = this.vehicle.x;
      this.z = this.vehicle.z;
      this.heading = this.vehicle.heading;
      this.speed = Math.abs(this.vehicle.speed || 0);
      if (isSeatedOpenVehicle(this.vehicle)) {
        const steer = vehicleSteer(input);
        const pose = getSeatedRiderPose(this.vehicle, this.speed, steer);
        const rate = pose.isIdle ? 1.8 : 3.2 + Math.min(4.0, this.speed * 0.14);
        this.animPhase = (this.animPhase + dt * rate) % (Math.PI * 2);
        this.animState = pose.state;
        this.group.visible = true;
        const driveByWeapon = this._buildWeaponPoseOpts(true);
        this.npc.setPose(this.animState, this.animPhase, driveByWeapon ? { ...pose, weapon: driveByWeapon } : pose);
      } else {
        this.group.visible = false;
      }
      this.syncTransform();
      return {
        mode: "vehicle",
        nearbyVehicle: null,
      };
    }

    if (this.animState === "falling") {
      stepAircraftFall(this, dt, this.map);
      this.y = this._getTargetY();
      this.npc.setPose(this.animState, this.animPhase);
      this.syncTransform();
      return { mode: this.mode, nearbyVehicle: null };
    }
    if (this.eject && this.eject.t < this.eject.cfg.lockInput) input = {};

    const vehicleObstacles = this.interiorMode ? [] : nearbyObstacles(this.x, this.z, vehicles);
    const context = {
      azimuth,
      colliders,
      vehicleObstacles,
      spec: this.spec,
      map: this.map,
      interior: this.interiorMode, floorProfile,
    };
    const step = 1 / NET_DEFAULTS.TICK_RATE;
    for (let left = dt; left > 1e-9; left -= step) {
      stepPlayerOnFoot(this, input, Math.min(step, left), context);
    }

    const targetY = this._getTargetY();
    if (this.isJumping) {
      this.jumpVy -= 18.0 * dt;
      this.y += this.jumpVy * dt;
      if (this.y <= targetY) {
        this.y = targetY;
        this.jumpVy = 0;
        this.isJumping = false;
      }
      this.jumpY = Math.max(0, this.y - targetY);
    } else {
      this.jumpY = 0;
      const yRate = (this.elevY || 0) > 0.01 ? 22 : 14;
      if(this.interiorMode&&floorProfile)this.y=targetY;
      else this.y += (targetY - this.y) * Math.min(1, dt * yRate);
    }

    this.npc.setPose(this.animState, this.animPhase, {
      weapon: this._buildWeaponPoseOpts(false),
    });
    if (this.rainTimer > 0) {
      this.rainTimer = Math.max(0, this.rainTimer - dt);
      const power = this.rainPower || 1;
      this.rainPhase += dt * (1 + (power - 1) * 0.65);
      const env = Math.min(1, this.rainTimer / 0.25);
      if (this.rainTimer === 0) this.rainPower = 1;
      const p = this.npc?.parts;
      if (p) {
        const flick = Math.sin(this.rainPhase * 18);
        const sway = Math.sin(this.rainPhase * 9);
        // Left arm holds the stack steady; right arm rapidly flicks bills forward and up.
        p.leftArmPivot.rotation.x = THREE.MathUtils.lerp(p.leftArmPivot.rotation.x, -1.18 + sway * 0.06, env);
        p.leftArmPivot.rotation.y = THREE.MathUtils.lerp(p.leftArmPivot.rotation.y, 0.28, env);
        p.leftArmPivot.rotation.z = THREE.MathUtils.lerp(p.leftArmPivot.rotation.z, 0.14, env);
        p.rightArmPivot.rotation.x = THREE.MathUtils.lerp(p.rightArmPivot.rotation.x, -1.58 - flick * (0.56 + 0.16 * (power - 1)), env);
        p.rightArmPivot.rotation.y = THREE.MathUtils.lerp(p.rightArmPivot.rotation.y, -0.22 + flick * 0.24, env);
        p.rightArmPivot.rotation.z = THREE.MathUtils.lerp(p.rightArmPivot.rotation.z, -0.18 - Math.abs(flick) * (0.18 + 0.08 * (power - 1)), env);
        if (p.rightElbow) p.rightElbow.rotation.x = THREE.MathUtils.lerp(p.rightElbow.rotation.x, -0.5 + flick * 0.42, env);
        if (p.leftElbow) p.leftElbow.rotation.x = THREE.MathUtils.lerp(p.leftElbow.rotation.x, -0.92, env);
        p.bodyPivot.position.y += (0.028 + 0.022 * (power - 1)) * Math.abs(sway) * env;
        p.bodyPivot.rotation.x -= 0.08 * env;
        p.bodyPivot.rotation.z += sway * (0.06 + 0.03 * (power - 1)) * env;
        p.headPivot.rotation.x -= 0.1 * env;
        p.headPivot.rotation.y += sway * 0.14 * env;
      }
    }
    this.syncTransform();
    if (this.eject) this._updateEject(dt);

    return {
      mode: this.mode,
      nearbyVehicle: this.interiorMode ? null : this.findNearbyVehicle(enterable),
    };
  }

  syncTransform() {
    if (this.entering) return;
    if (this.eject && !this.isInVehicle) return;
    if (this.isInVehicle && isSeatedOpenVehicle(this.vehicle)) {
      applySeatedRiderTransform(this.group, this.vehicle);
      return;
    }
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.order = "YXZ";
    this.group.rotation.set(0, this.heading, 0);
  }

  setPosition(x, z, heading = 0, elevY = 0) {
    this.eject = null;
    this.entering = null;
    const inWater = !this.interiorMode && !elevY && isPlayerInWater(x, z, this.spec.boundsMargin, this.map);
    this.mode = inWater ? PLAYER_MODE.SWIMMING : PLAYER_MODE.ON_FOOT;
    this.vehicle = null;
    this.x = x;
    this.z = z;
    this.elevY = elevY;
    this.y = this._getTargetY();
    this.vx = 0;
    this.vz = 0;
    this.speed = 0;
    this.heading = heading;
    this.animState = inWater ? "swim_idle" : "idle";
    this.animPhase = 0;
    this.rainTimer = 0;
    this.group.visible = true;
    this.npc?.setPose?.(this.animState, 0);
    this.syncTransform();
  }

  reconcileOnFoot(serverSelf, pendingInputs = [], colliders = [], vehicles = []) {
    if (this.isInVehicle) return;
    if (serverSelf.animState === "falling") {
      this.x = serverSelf.x;
      this.z = serverSelf.z;
      return;
    }
    if (this.animState === "falling") return;
    const vehicleObstacles = nearbyObstacles(serverSelf.x, serverSelf.z, vehicles);
    const sim = {
      mode: serverSelf.mode || this.mode,
      x: serverSelf.x,
      z: serverSelf.z,
      elevY: serverSelf.elevY ?? this.elevY ?? 0,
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
      this.elevY = sim.elevY ?? 0;
      this.vx = sim.vx;
      this.vz = sim.vz;
      this.speed = sim.speed;
      this.heading = sim.heading;
      this.mode = sim.mode;
      if (!this.isJumping) this.y = this._getTargetY();
    } else if (errDist > 0.06 || Math.abs((sim.elevY ?? 0) - (this.elevY ?? 0)) > 0.15) {
      const blend = Math.min(0.4, 0.15 + errDist * 0.1);
      this.x += (sim.x - this.x) * blend;
      this.z += (sim.z - this.z) * blend;
      this.elevY = sim.elevY ?? 0;
    }
    this.syncTransform();
  }

  dispose() {
    this._detachWeaponMesh();
    if (this.npc) {
      this.group.remove(this.npc.group);
      this.npc.dispose();
      this.npc = null;
    }
  }
}
