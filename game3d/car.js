import { StaticVehicleGroundPose } from "./vehicle-ground-pose.js";
import { DOOR_SWING, buildCar } from "../cars3d/builders.js";
import { attachVehicleDeformation, isHoodDeformableCar } from "../cars3d/deformations.js";
import { OCEAN_SURFACE_Y, hasTerrainGrade, isOnLandOrBridge, surfaceHeight } from "../shared/island-math.js";
import { getMainRoadZ } from "./island.js";
import {
  DEFAULT_VEHICLE_SPEC,
  VEHICLE_SINK_DURATION,
  canMoveTo,
  stepVehicle,
  vehicleSteer,
  vehicleThrottle,
  canVehicleWheelie,
  hasLaunchWheelie,
  isMotorbike,
  detectMotorbikeLaunch,
} from "../shared/vehicle-physics.js";
import { isWaterCapableVehicle } from "../shared/seaplane-physics.js";
import { getVehicleSpec } from "../shared/vehicle-catalog.js";
import {
  applyImpactDamage,
  createDamageState,
  getDamageSpeedMultiplier,
} from "../shared/vehicle-damage.js";
import { VehicleSuspension } from "./suspension.js";
import { vehicleWaterY } from "./vehicle-waterline.js";
import { getYacht } from "../shared/yachts.js";
import { canEmitYachtBubbles, createYachtWake } from "./yacht-wake.js";
import { WatercraftWaveMotion } from "./water-waves.js";

function computeOrientedAabb(x, z, heading, halfW, halfD) {
  const cosH = Math.abs(Math.cos(heading || 0));
  const sinH = Math.abs(Math.sin(heading || 0));
  return {
    x,
    z,
    halfW: cosH * halfW + sinH * halfD,
    halfD: sinH * halfW + cosH * halfD,
  };
}

/**
 * Generic drivable 3D vehicle wrapping any cars3d model (parked cars or
 * hijacked traffic cars) with catalog handling specs, spring-damped visual
 * suspension, wheel animation, and forgiving-then-escalating damage state.
 */
export class DrivableVehicle {
  constructor({
    id,
    carId = "redHatchback",
    colorHex = null,
    name = null,
    x = 0,
    z = 0,
    heading = 0,
    speed = 0,
    groundY = 0.05,
    map = null,
    staticGround = false,
    spec = {},
    built = null,
    isNpc = false,
    damage = null,
  } = {}) {
    const catalogSpec = getVehicleSpec(carId);
    const model = built || buildCar(carId, { forwardAxis: "z", color: colorHex });
    this.id = id || `veh_${Math.random().toString(36).slice(2, 8)}`;
    this.carId = carId;
    this.colorHex = colorHex;
    this.category = catalogSpec.category;
    this.name = name || catalogSpec.name || model.meta?.name || "Car";
    this.group = model.group;
    this.bodyGroup = model.bodyGroup || model.group.userData?.bodyGroup || null;
    this.wheels = model.wheels || model.group.userData?.wheels || [];
    this.doors = model.doors || model.group.userData?.doors || [];
    this.deformation = null;
    this._driverDoorAutoCloseTimer = 0;
    this.rotors = model.rotors || model.group.userData?.rotors || [];
    this.turret = model.turret || model.group.userData?.turret || null;
    this.turretHeading = heading;
    this.targetTurretHeading = heading;
    this.turretRecoil = 0;
    this.kickstand = model.kickstand || model.group.userData?.kickstand || null;
    this.policeLightbar = model.policeLightbar || model.group.userData?.policeLightbar || null;
    this.modelLights = model.lights;
    this._disposeModel = model.dispose;

    this.x = x;
    this.z = z;
    this.heading = heading;
    this.speed = speed;
    this.prevSpeed = speed;
    this.altitude = 0;
    this.flightPhase = carId === "helicopter" ? "grounded" : "water";
    this.velX = 0;
    this.velZ = 0;
    this.rotorSpool = 0;
    this._heliPitch = 0;
    this._heliRoll = 0;
    // Boats stay on the ocean plane at rest and underway, regardless of
    // pier height or the ground clearance supplied for road vehicles.
    this.baseGroundY = catalogSpec.category === "watercraft"
      ? vehicleWaterY(carId)
      : groundY;
    this.groundY = this.baseGroundY;
    this.map = map;
    // Only the finalized gameplay vehicle registry opts in. Editable or
    // standalone vehicles always use live terrain samples.
    this._groundPoseCache = staticGround && catalogSpec.category !== "watercraft" &&
      catalogSpec.category !== "aircraft" ? new StaticVehicleGroundPose() : null;
    this.sinking = false;
    this.sinkTimer = 0;
    this.bumpVx = 0;
    this.bumpVz = 0;
    this.fallAngle = 0;
    this.fallTarget = 0;
    this.spinVel = 0;
    this.bounceY = 0;
    this.bounceVy = 0;
    this.bumpTip = null;
    this.waveY = 0;
    this.waveSurfaceY = 0;
    this.wavePitch = 0;
    this.waveRoll = 0;
    this.waveAirborne = 0;
    this.group.rotation.order = "YXZ";

    this.halfW = (model.meta?.width ?? 1.52) * 0.52;
    this.halfD = (model.meta?.length ?? 3.2) * 0.5;
    this.spec = {
      ...DEFAULT_VEHICLE_SPEC,
      id: catalogSpec.id || carId,
      category: catalogSpec.category,
      enclosedCabin: catalogSpec.enclosedCabin,
      flight: catalogSpec.flight,
      maxSpeed: catalogSpec.maxSpeed,
      reverseMax: catalogSpec.reverseMax,
      accel: catalogSpec.accel,
      brakeDecel: catalogSpec.brakeDecel,
      drag: catalogSpec.drag,
      turnRate: catalogSpec.turnRate,
      radius: catalogSpec.radius ?? Math.max(1.25, Math.min(2.05, (model.meta?.length ?? 3.2) * 0.44)),
      mass: catalogSpec.mass ?? 1.2,
      maxHp: catalogSpec.maxHp ?? 800,
      ...spec,
    };

    this.isNpc = isNpc;
    this.damage =
      damage ||
      createDamageState(isNpc ? catalogSpec.npcMaxHp : this.spec.maxHp, {
        isNpc,
        graceHits: isNpc ? 0 : 4,
      });
    this.speedMultiplier = getDamageSpeedMultiplier(this.damage.stage);

    this.suspension = new VehicleSuspension(catalogSpec.suspension);
    if (canVehicleWheelie(this)) {
      this.suspension.setWheeliePivotFromWheels(this.wheels);
    }
    // Reuse the bounded stern-water FX for every water-capable craft.
    this.yachtWakeSpec = getYacht(carId) ?? (isWaterCapableVehicle(this.spec)
      ? { length: this.halfD * 2, width: this.halfW * 2 } : null);
    this.yachtWake = null;
    this.waveMotion = isWaterCapableVehicle(this.spec) ? new WatercraftWaveMotion(carId, this.spec) : null;
    this.syncTransform();
  }

  hasDriverDoor() {
    const list = this.closeupModel?.doors?.length ? this.closeupModel.doors : this.doors;
    const d = list?.find((door) => door.side === -1);
    return Boolean(d && d.damageStatus !== "detached");
  }

  /**
   * Opens or closes only the driver-side door (side === -1 in local +X forward space).
   * Passenger door (side === +1) stays closed.
   */
  setDriverDoorOpen(isOpen) {
    this._driverDoorAutoCloseTimer = 0;
    const target = isOpen ? 1 : 0;
    for (const d of this.doors || []) {
      if (d.side === -1) d.target = target;
    }
    for (const d of this.closeupModel?.doors || []) {
      if (d.side === -1) d.target = target;
    }
  }

  /**
   * Opens the driver door briefly on player exit, then swings it shut automatically.
   */
  pulseDriverDoorExit() {
    if (!this.hasDriverDoor()) return;
    this.setDriverDoorOpen(true);
    this._driverDoorAutoCloseTimer = 0.42;
  }

  /**
   * Lazily attaches hood deformation on the first qualifying frontal hit
   * (0 extra GPU meshes/draw calls on intact cars).
   */
  triggerImpactDeformation(impactSpeed, scene, options = {}) {
    if (impactSpeed < 4.8) return null;
    if (!this.deformation) {
      if (!isHoodDeformableCar(this) && !(this.doors?.length || this.closeupModel?.doors?.length)) {
        return null;
      }
      const targetScene = scene || this.group.parent?.parent || this.group.parent;
      if (!targetScene) return null;
      // Temporarily expose closeupModel as `detailed` if active so show-models deform too
      this.detailed = this.closeupModel || null;
      this.deformation = attachVehicleDeformation(this, targetScene);
    }
    return this.deformation?.onImpact(impactSpeed, options) ?? null;
  }

  updateDeformation(dt) {
    if (!this.deformation) return;
    this.deformation.update(dt);
  }

  disposeDeformation(model = null) {
    // A closeup replacement must only release a controller that used that
    // model. Base-model controllers can remain live through other cleanup.
    if (model && this.detailed !== model) return;
    this.deformation?.dispose();
    this.deformation = null;
    this.detailed = null;
  }

  // Tank turret: world-space heading, traversed at a limited rate toward
  // the target (mouse aim locally, snapshot target remotely).
  updateTurret(dt) {
    if (!this.turret) return;
    const step = Math.max(0, Number(dt) || 0);
    const diff = Math.atan2(
      Math.sin(this.targetTurretHeading - this.turretHeading),
      Math.cos(this.targetTurretHeading - this.turretHeading));
    const maxTurn = 1.2 * step;
    this.turretHeading += Math.max(-maxTurn, Math.min(maxTurn, diff));
    this.turretRecoil = Math.max(0, this.turretRecoil - step * 3.2);
    this.applyTurretTransform();
  }

  applyTurretTransform() {
    if (!this.turret) return;
    const rel = this.turretHeading - this.heading;
    this.turret.rotation.y = rel;
    const kick = this.turretRecoil * 0.32;
    this.turret.position.set(-0.1 - Math.cos(rel) * kick, 0, Math.sin(rel) * kick);
  }

  updateDoors(dt) {
    if (this._driverDoorAutoCloseTimer > 0) {
      this._driverDoorAutoCloseTimer -= Math.max(0, Number(dt) || 0);
      if (this._driverDoorAutoCloseTimer <= 0) {
        this._driverDoorAutoCloseTimer = 0;
        this.setDriverDoorOpen(false);
      }
    }
    const step = Math.max(0, Number(dt) || 0) / 0.24;
    const stepList = (list) => {
      if (!list?.length) return;
      for (let i = 0; i < list.length; i++) {
        const door = list[i];
        if (door.damageStatus === "loose" || door.damageStatus === "detached") continue;
        if (door.open !== door.target) {
          door.open = door.target > door.open
            ? Math.min(door.target, door.open + step)
            : Math.max(door.target, door.open - step);
          const eased = door.open * door.open * (3 - 2 * door.open);
          door.group.rotation.y = door.side * eased * DOOR_SWING;
        }
        const isOpen = door.open > 0.005;
        door.group.visible = isOpen;
        if (door.doorway) door.doorway.visible = isOpen;
      }
    };
    stepList(this.doors);
    stepList(this.closeupModel?.doors);
  }

  getCollider() {
    return computeOrientedAabb(this.x, this.z, this.heading, this.halfW * 0.9, this.halfD * 0.9);
  }

  update(dt, input, colliders, map = null) {
    this.prevSpeed = this.speed;
    this.speedMultiplier = getDamageSpeedMultiplier(this.damage.stage);
    const res = stepVehicle(this, input, dt, colliders, this.spec, map);
    const steer = vehicleSteer(input);
    const throttle = vehicleThrottle(input);

    let damageResult = null;
    if (res.collided && res.impactSpeed > 2.2) {
      this.suspension.triggerImpact(Math.min(2.2, res.impactSpeed / 10), steer * 0.5);
      damageResult = applyImpactDamage(this, res.impactSpeed);
      if (res.impactSpeed >= 4.8) {
        const hasNorm = Math.hypot(res.normalX || 0, res.normalZ || 0) > 0.1;
        const nx = hasNorm ? res.normalX : -Math.sin(this.heading);
        const nz = hasNorm ? res.normalZ : -Math.cos(this.heading);
        const frontFactor = -(Math.sin(this.heading) * nx + Math.cos(this.heading) * nz);
        this.triggerImpactDeformation(res.impactSpeed, null, {
          nx,
          nz,
          frontFactor,
        });
      }
    }

    this.suspension.update(dt, {
      speed: this.speed,
      prevSpeed: this.prevSpeed,
      steer,
      throttle,
      brake: Boolean(input?.brake),
      // Bike tricks from cars.html: Shift wheelie, Ninja launch pop,
      // stoppie on hard braking.
      wheelie: Boolean(input?.sprint) && canVehicleWheelie(this),
      launchWheelie: hasLaunchWheelie(this),
      stoppie: canVehicleWheelie(this),
    });
    const exhaustLaunch = isMotorbike(this)
      ? detectMotorbikeLaunch(this, {
          speed: this.speed,
          prevSpeed: this.prevSpeed,
          throttle,
          brake: Boolean(input?.brake),
          dt,
        })
      : null;
    this.suspension.applyToMesh(this.bodyGroup, "x");
    if (this.carId === "helicopter" && this.bodyGroup) {
      // Nose drops under pitch input / forward speed, body banks into yaw.
      const airborne = (this.altitude || 0) > 0.05;
      const speedNorm = Math.min(1, Math.abs(this.speed) / Math.max(1, this.spec.maxSpeed));
      const targetPitch = airborne ? -(throttle * 0.16 + Math.sign(this.speed) * speedNorm * 0.13) : 0;
      const targetRoll = airborne ? -steer * (0.1 + speedNorm * 0.16) : 0;
      const blend = Math.min(1, dt * 5);
      this._heliPitch += (targetPitch - this._heliPitch) * blend;
      this._heliRoll += (targetRoll - this._heliRoll) * blend;
      this.bodyGroup.rotation.z = this._heliPitch;
      this.bodyGroup.rotation.x = this._heliRoll;
    }
    if (this.carId === "seaplane" && this.bodyGroup) {
      if ((this.altitude || 0) > 0.05) {
        const targetPitch = this.flightPhase === "takeoff" ? -0.1 : this.flightPhase === "landing" ? 0.08 : 0;
        const targetRoll = -steer * 0.22;
        this.bodyGroup.rotation.z += (targetPitch - this.bodyGroup.rotation.z) * Math.min(1, dt * 6);
        this.bodyGroup.rotation.x += (targetRoll - this.bodyGroup.rotation.x) * Math.min(1, dt * 6);
      }
    }
    this.updateTurret(dt);
    this.suspension.animateWheels(this.wheels, this.speed, dt);
    this.suspension.animateKickstand(this.kickstand, this.speed, dt);
    this.updateDoors(dt);
    this.updateDeformation(dt);
    if (this.rotors.length > 0 && !this.damage?.exploded) {
      const spinScale = this.carId === "helicopter"
        ? Math.max(this.rotorSpool || 0, (this.altitude || 0) > 0.05 ? 1.0 : 0)
        : (this.altitude || 0) > 0.05 ? 1.0 : Math.min(1, 0.25 + Math.abs(this.speed) / 14);
      for (let i = 0; i < this.rotors.length; i++) {
        const r = this.rotors[i];
        r.group.rotation[r.axis] += (r.speed || 20) * spinScale * dt;
      }
    }

    this.syncTransform();
    return { ...res, damageResult, exhaustLaunch };
  }

  startSinking() {
    if (this.sinking || isWaterCapableVehicle(this.spec)) return false;
    this.sinking = true;
    this.sinkTimer = 0;
    return true;
  }

  updateSinking(dt) {
    if (!this.sinking) return;
    this.sinkTimer += Math.max(0, dt || 0);
    const plungeT = Math.min(1, this.sinkTimer / 0.25);
    const sinkT = Math.min(1, Math.max(0, (this.sinkTimer - 0.15) / Math.max(0.1, VEHICLE_SINK_DURATION - 0.15)));
    const waterSurfaceY = OCEAN_SURFACE_Y;
    if (this.sinkTimer < 0.25) {
      this.groundY = this.baseGroundY + (waterSurfaceY - this.baseGroundY) * plungeT;
    } else {
      this.groundY = waterSurfaceY - sinkT * (this.spec.category === "aircraft" ? 5 : 2.2);
    }
    this.group.rotation.x = sinkT * 0.32;
    this.group.rotation.z = Math.sin(this.sinkTimer * 2.6) * 0.08 + sinkT * 0.12;
    this.syncTransform();
  }

  // Roll the entire model, including the wheels, around the outer tire
  // contact line. Local +X is left when looking forward from behind.
  tipFromBump(side, strength) {
    if (this.bumpTip || this.sinking) return;
    this.bumpTip = { time: 0, peak: -side * (0.28 + 0.18 * strength), angle: 0 };
  }

  advanceBumpTip(dt) {
    const tip = this.bumpTip;
    tip.time += dt;
    const t = tip.time;
    if (t >= 0.34 || this.sinking) {
      this.bumpTip = null;
      return;
    }
    // Snap up in 90 ms, slap down, then one much smaller tire rebound.
    const arc = t < 0.09 ? Math.sin(t / 0.09 * Math.PI / 2)
      : t < 0.24 ? Math.cos((t - 0.09) / 0.15 * Math.PI / 2)
      : 0.16 * Math.sin((t - 0.24) / 0.10 * Math.PI);
    tip.angle = tip.peak * arc;
  }

  syncTransform() {
    const tailGear = this.bodyGroup?.userData?.retractableTailGear;
    if (tailGear) tailGear.visible = (this.altitude || 0) <= 0.3;
    const waterCapable = isWaterCapableVehicle(this.spec);
    const terrainGraded = hasTerrainGrade(this.map);
    const graded = terrainGraded && !this.sinking && !waterCapable && (this.altitude || 0) < .10;
    const fallAngle = this.fallAngle || 0;
    let pitch = 0, roll = 0;
    if (this._groundPoseCache && terrainGraded && this.map && !this.sinking &&
        !waterCapable && this.spec.category !== "aircraft" &&
        this.spec.flight !== "water" && this.spec.flight !== "amphibian") {
      const pose = this._groundPoseCache.resolve(this.map,this.x,this.z,this.heading,this.baseGroundY,graded);
      this.groundY = pose.groundY;
      pitch = pose.pitch;
      roll = pose.roll;
    } else {
      if (!this.sinking) {
        if (this.spec.flight === "water" || this.spec.flight === "amphibian") {
          this.groundY = isOnLandOrBridge(this.x, this.z, 0, this.map)
            ? this.baseGroundY + surfaceHeight(this.x, this.z, this.map)
            : vehicleWaterY(this.carId);
        } else if (!waterCapable) {
          this.groundY = this.baseGroundY + surfaceHeight(this.x, this.z, this.map);
        }
      }
      if (graded) {
        const f = Math.sin(this.heading), g = Math.cos(this.heading);
        const h = (x,z) => surfaceHeight(this.x+x,this.z+z,this.map);
        pitch = -Math.atan2(h(f*1.65,g*1.65)-h(-f*1.65,-g*1.65),3.3);
        roll = Math.atan2(h(g*.84,-f*.84)-h(-g*.84,f*.84),1.68);
      }
    }
    const tip = this.bumpTip?.angle || 0;
    const tipLift = tip ? this.halfW * Math.abs(Math.sin(tip)) : 0;
    const fallLift = Math.abs(Math.sin(fallAngle)) * 0.22;
    const waveY = this.sinking ? 0 : (this.waveY || 0);
    const wavePitch = this.sinking ? 0 : (this.wavePitch || 0);
    const waveRoll = this.sinking ? 0 : (this.waveRoll || 0);
    this.group.position.set(
      this.x,
      this.groundY + (this.altitude || 0) + (this.bounceY || 0) + waveY + fallLift + tipLift,
      this.z
    );
    this.group.rotation.y = this.heading;
    if (this.bodyGroup) this.bodyGroup.scale.y = this.crushed ? 0.45 : 1;
    this.applyTurretTransform();
    if (!this.sinking) {
      if (terrainGraded || wavePitch || waveRoll) {
        this.group.rotation.order = "YXZ";
        this.group.rotation.x = pitch + wavePitch;
      }
      this.group.rotation.z = fallAngle + roll + waveRoll + tip;
    }
  }

  updateWaterMotion(dt, waveTime, waveMask = null) {
    if (!this.waveMotion) return 0;
    const res = this.waveMotion.update(dt, this, waveTime, waveMask);
    const changed =
      Math.abs(res.y - this.waveY) > 0.0002 ||
      Math.abs(res.pitch - this.wavePitch) > 0.0002 ||
      Math.abs(res.roll - this.waveRoll) > 0.0002;
    this.waveY = res.y;
    this.waveSurfaceY = res.surfaceY;
    this.wavePitch = res.pitch;
    this.waveRoll = res.roll;
    this.waveAirborne = res.airborne;
    if (res.splashIntensity > 0) {
      this.suspension?.triggerImpact?.(res.splashIntensity * 0.42, 0);
      if (this.yachtWakeSpec && !this.yachtWake) {
        this.yachtWake = createYachtWake(this.yachtWakeSpec);
        this.group.add(this.yachtWake.mesh);
      }
      this.yachtWake?.triggerWaveSplash?.(this, res.splashIntensity);
    }
    if (changed) this.syncTransform();
    return res.splashIntensity;
  }

  updateYachtWake(dt) {
    if (!this.yachtWakeSpec) return;
    if (!this.yachtWake) {
      if (!canEmitYachtBubbles(this)) return;
      this.yachtWake = createYachtWake(this.yachtWakeSpec);
      this.group.add(this.yachtWake.mesh);
    }
    this.yachtWake.update(this, dt);
  }

  dispose() {
    this.restorePaint?.();
    this.disposeDeformation();
    this._disposeLightRig?.();
    this.yachtWake?.dispose();
    this.yachtWake = null;
    const releaseModel = this._disposeModel;
    this._disposeModel = null;
    releaseModel?.();
  }
}

/**
 * Player starting car: sleek Porch Nine-Eleven GT built with the sculpted cars3d pipeline,
 * complete with suspension, forgiving bumper physics, damage/explosions, and
 * multiplayer server reconciliation.
 */
export class PlayerCar extends DrivableVehicle {
  constructor() {
    const startX = -6;
    const startZ = getMainRoadZ(startX) + 2.2;
    super({
      id: "player_coupe",
      carId: "blueSportGT",
      name: "Porch Nine-Eleven GT",
      x: startX,
      z: startZ,
      heading: Math.PI * 0.5,
      speed: 0,
      groundY: 0.04,
      isNpc: false,
    });
    this.group.name = "PlayerCar";
    this.maxSpeed = this.spec.maxSpeed;
    this.reverseMax = this.spec.reverseMax;
    this.accel = this.spec.accel;
    this.brakeDecel = this.spec.brakeDecel;
    this.drag = this.spec.drag;
    this.turnRate = this.spec.turnRate;
  }

  reconcile(serverSelf, pendingInputs = [], colliders = []) {
    if (!serverSelf) return;
    const sim = {
      x: serverSelf.x,
      z: serverSelf.z,
      heading: serverSelf.heading,
      speed: serverSelf.speed,
      damage: this.damage,
      speedMultiplier: this.speedMultiplier,
    };

    for (let i = 0; i < pendingInputs.length; i++) {
      stepVehicle(sim, pendingInputs[i], pendingInputs[i].dt, colliders, this.spec);
    }

    if (!canMoveTo(sim.x, sim.z, colliders, this.spec.radius, 0, null, { allowWater: true })) {
      return;
    }

    const errDist = Math.hypot(sim.x - this.x, sim.z - this.z);
    if (errDist >= 2.5) {
      this.x = sim.x;
      this.z = sim.z;
      this.heading = sim.heading;
      this.speed = sim.speed;
    } else if (errDist > 0.03) {
      const blend = 0.35;
      this.x += (sim.x - this.x) * blend;
      this.z += (sim.z - this.z) * blend;
      const dAngle = Math.atan2(
        Math.sin(sim.heading - this.heading),
        Math.cos(sim.heading - this.heading)
      );
      this.heading += dAngle * blend;
      this.speed += (sim.speed - this.speed) * blend;
    }

    this.syncTransform();
  }

  _canMoveTo(x, z, colliders) {
    return canMoveTo(x, z, colliders, this.spec.radius);
  }


}
