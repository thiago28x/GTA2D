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
  computeSeatedRiderWorldTransform,
  getSeatedRiderPose,
  isSeatedOpenVehicle,
} from "./seated-rider.js";
import { WEAPONS_BY_ID, isDriveByWeapon } from "../shared/weapons.js";
import { buildWeaponMesh, getWeaponMuzzleWorldPosition } from "./weapon-models.js";

function nearbyObstacles(x, z, vehicles) {
  const obstacles = [];
  for (const v of vehicles) {
    if (v && (v.x - x) ** 2 + (v.z - z) ** 2 <= 144) obstacles.push(vehicleObstacle(v));
  }
  return obstacles;
}

// Quick "flying out" transition between driving and on-foot states.
const EJECT_MIN_SPEED = 12;
const EJECT_VARIANTS = {
  speed: { dur: 0.62, fallSplit: 0.56, arc: 0.22, sideKick: 0.55, backCarry: 0.06, tilt: 1.2, spins: 0, lockInput: 0.5 },
  explosion: { dur: 0.85, fallSplit: 0.58, arc: 0.65, sideKick: 1.1, backCarry: 0.1, tilt: 1.25, spins: 1.5, lockInput: 0.72 },
  water: { dur: 0.68, fallSplit: 0.58, arc: 0.32, sideKick: 0.65, backCarry: 0.07, tilt: 1.2, spins: 0, lockInput: 0.55 },
};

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
  if (vehicle?.spec?.category === "watercraft") return "watercraft";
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

    this.eject = null;
    this.entering = null;
    this.npcConfig = null;
    this.npc = null;

    this.equippedWeaponId = "pistol";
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
    this._detachWeaponMesh();
    if (this.npc) {
      this.group.remove(this.npc.group);
      this.npc.dispose();
      this.npc = null;
    }

    this.npcConfig = normalizeNpcConfig(config);
    this.npc = buildNpc(this.npcConfig);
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
    if (this.isSwimming || this.isEnteringVehicle || this.eject) {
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

  _finalizeEnterVehicle() {
    const vehicle = this.vehicle;
    const onComplete = this.entering?.onComplete || null;
    this.entering = null;
    if (!vehicle) return;

    this.x = vehicle.x;
    this.z = vehicle.z;
    this.heading = vehicle.heading;
    this.speed = Math.abs(vehicle.speed || 0);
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
      const targetY = inWater ? -1.70 : isOnPier(this.x, this.z, this.spec.boundsMargin, this.map) ? -0.06 : 0.04;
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
    // Enclosed cars hide immediately upon reaching the driver door.
    if (ent.style === "car") {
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
    const watercraft = prevVehicle?.spec?.category === "watercraft";
    let variant = null;
    if (exploded) variant = "explosion";
    else if (inWater && !watercraft) variant = "water"; // car driven/dropped into the water
    else if (fast) variant = "speed";
    if (!variant) {
      this.eject = null;
      return;
    }
    const cfg = EJECT_VARIANTS[variant];
    const dir = Math.sign(speedSigned) || 1;
    const h = prevVehicle.heading || 0;
    const startDx = prevVehicle.x - spot.x;
    const startDz = prevVehicle.z - spot.z;
    const outLen = Math.hypot(startDx, startDz) || 1;
    // Turn toward the vehicle's travel direction while pushing up off the ground.
    const rawTurn = Math.atan2(Math.sin(h - spot.heading), Math.cos(h - spot.heading));
    const turnDelta = Math.abs(rawTurn) > 0.25 && Math.abs(rawTurn) < 2.6 ? rawTurn : Math.PI * 0.45;
    this.eject = {
      variant,
      cfg,
      t: 0,
      startDx,
      startDz,
      sx: -startDx / outLen,
      sz: -startDz / outLen,
      fx: Math.sin(h) * dir,
      fz: Math.cos(h) * dir,
      backCarry: Math.min(2.2, Math.abs(speedSigned) * cfg.backCarry),
      startHeading: spot.heading,
      turnDelta,
      endHeading: spot.heading + turnDelta,
      rollSide: Math.sign(turnDelta) || 1,
    };
    this._updateEject(0);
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

    const split = e.cfg.fallSplit;
    if (u <= split) {
      // Phase 1: Ejected sideways out of the car and hitting the ground.
      const p = u / split;
      const back = (1 - p) * (1 - p);
      const arcSin = Math.sin(p * Math.PI);
      const ox = e.startDx * back + e.sx * arcSin * e.cfg.sideKick - e.fx * arcSin * e.backCarry;
      const oz = e.startDz * back + e.sz * arcSin * e.cfg.sideKick - e.fz * arcSin * e.backCarry;
      const arcY = arcSin * e.cfg.arc;

      const lean = Math.sin(p * Math.PI * 0.5) * e.cfg.tilt;
      const spin = e.cfg.spins ? p * Math.PI * 2 * e.cfg.spins : 0;
      const pitch = lean + spin;

      this.group.position.set(this.x + ox, this.y + arcY + Math.abs(Math.sin(lean)) * 0.1, this.z + oz);
      this.group.rotation.order = "YXZ";
      this.group.rotation.set(pitch, e.startHeading, 0);
      this.npc.setPose("eject", e.t * 14, { flail: 1 - p * 0.5 });
      return;
    }

    // Phase 2: Roll/push up off the ground while turning to face forward.
    const g = (u - split) / (1 - split);
    const gs = g * g * (3 - 2 * g);
    const pitch = e.cfg.tilt * Math.pow(1 - g, 1.8);
    const roll = Math.sin(g * Math.PI) * 0.45 * e.rollSide;
    const yaw = e.startHeading + e.turnDelta * gs;
    this.heading = yaw;

    this.group.position.set(this.x, this.y + Math.abs(Math.sin(pitch)) * 0.08, this.z);
    this.group.rotation.order = "YXZ";
    this.group.rotation.set(pitch, yaw, roll);
    if (e.variant === "water") {
      this.npc.setPose("swim_idle", e.t * 4);
    } else {
      this.npc.setPose("eject_getup", g, { side: e.rollSide });
    }
  }

  exitVehicle(colliders = [], otherVehicles = []) {
    if (!this.isInVehicle) return false;
    const wasEntering = Boolean(this.entering);
    this.entering = null;
    const prevVehicle = this.vehicle;
    const prevSpeed = prevVehicle.speed || 0;
    const spot = wasEntering
      ? { x: this.x, z: this.z, heading: this.heading }
      : findSafeVehicleExitPoint(prevVehicle, colliders, this.spec, otherVehicles, this.map);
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
    if (!wasEntering || prevVehicle?.damage?.exploded) {
      this._startEject(prevVehicle, spot, inWater, prevSpeed);
    }
    this.syncTransform();
    return true;
  }

  update(dt, input, { azimuth = Math.PI * 0.25, colliders = [], vehicles = [], enterable = vehicles } = {}) {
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
        const steer = (input?.left ? 1 : 0) - (input?.right ? 1 : 0);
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

    if (this.eject && this.eject.t < this.eject.cfg.lockInput) input = {};

    const vehicleObstacles = nearbyObstacles(this.x, this.z, vehicles);
    const context = { azimuth, colliders, vehicleObstacles, spec: this.spec, map: this.map };
    const step = 1 / NET_DEFAULTS.TICK_RATE;
    for (let left = dt; left > 1e-9; left -= step) {
      stepPlayerOnFoot(this, input, Math.min(step, left), context);
    }

    const targetY = this._getTargetY();
    this.y += (targetY - this.y) * Math.min(1, dt * 14);

    this.npc.setPose(this.animState, this.animPhase, {
      weapon: this._buildWeaponPoseOpts(false),
    });
    this.syncTransform();
    if (this.eject) this._updateEject(dt);

    return {
      mode: this.mode,
      nearbyVehicle: this.findNearbyVehicle(enterable),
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

  setPosition(x, z, heading = 0) {
    this.eject = null;
    this.entering = null;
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
    this._detachWeaponMesh();
    if (this.npc) {
      this.group.remove(this.npc.group);
      this.npc.dispose();
      this.npc = null;
    }
  }
}
