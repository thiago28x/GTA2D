import { isOnLandOrBridge } from "../shared/island-math.js";
import { restoreHandbrakeDrift } from "../shared/handbrake-drift.js";
import * as THREE from "three";
import { buildRoadCar } from "../cars3d/builders.js";
import { batchVehicleBody } from "./static-batches.js";
import { DrivableVehicle } from "./car.js";
import { VehicleCloseups } from "./vehicle-closeups.js";
import { replayDriving } from "./vehicle-prediction.js";
import { RemoteVehicleClock, shortestAngleDiff, updateRemoteVehiclePose } from "./remote-vehicle-motion.js";
import { canMoveTo, isTwoWheeler } from "../shared/vehicle-physics.js";
import { isPlaneVehicle, isWaterCapableVehicle } from "../shared/seaplane-physics.js";
import { createDamageState, repairVehicle } from "../shared/vehicle-damage.js";
import { VEHICLE_STATE } from "../shared/protocol.js";
import { getVehicleSpec } from "../shared/vehicle-catalog.js";
import { applyUpgradesToSpec } from "../shared/vehicle-registry.js";
import { installedAfterhoursDecal } from "../shared/afterhours-decals.js";
import { installedMoonlightWing } from "../shared/moonlight.js";
import { installedPaintFinish } from "../shared/respray-paints.js";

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
    this.metadata = new Map();
    this.inactive = new Map();
    this.roadAssets = new Map();
    this.closeups = new VehicleCloseups();
    this.motionClock = new RemoteVehicleClock();
    this.list = []; // cached array for physics/HUD iteration
  }

  _rebuildList() {
    this.list.length = 0;
    for (const v of this.byNetId.values()) this.list.push(v);
  }

  get(netId) {
    return this.byNetId.get(netId) || null;
  }

  applyMetaList(metaList = []) {
    // Welcome and interest messages share the same metadata path. Build
    // meshes only once a nearby snapshot arrives, including parked vehicles.
    for (const m of metaList) {
      if (!m?.n) continue;
      // A recycled ID can describe an entirely different vehicle class.
      const prior = this.inactive.get(m.n);
      if (prior && m.model && prior.carId !== m.model) {
        this.closeups.remove(prior);
        prior.dispose();
        this.inactive.delete(m.n);
      }
      const vehicle = this.byNetId.get(m.n) ?? this.inactive.get(m.n);
      if (!vehicle) {
        this.metadata.set(m.n, m);
        continue;
      }
      const finish = installedPaintFinish(m.upgrades);
      const decal = installedAfterhoursDecal(m.upgrades);
      const wing = installedMoonlightWing(m.model, m.upgrades);
      const buildChanged = JSON.stringify(vehicle.upgrades?.build) !== JSON.stringify(m.upgrades?.build);
      if ((m.color !== undefined && vehicle.colorHex !== m.color) || installedPaintFinish(vehicle.upgrades) !== finish || vehicle.appearanceDecal !== decal || (vehicle.appearanceWing ?? "stock") !== wing) {
        this.closeups.remove(vehicle);
        const color = m.color === undefined ? vehicle.colorHex : m.color;
        const model = buildRoadCar(this.roadAssets, vehicle.carId, { forwardAxis: "z", color, decal, wing, finish });
        batchVehicleBody(model);
        const prior = vehicle.group;
        const parent = prior.parent;
        prior.removeFromParent();
        vehicle.dispose();
        Object.assign(vehicle, {
          group: model.group, bodyGroup: model.bodyGroup, wheels: model.wheels, doors: model.doors ?? [],
          rotors: model.rotors ?? [], kickstand: model.kickstand ?? null,
          turret: model.turret ?? model.group.userData?.turret ?? null,
          policeLightbar: model.policeLightbar || model.group.userData?.policeLightbar || null,
          colorHex: color, appearanceDecal: decal, appearanceWing: wing, modelLights: model.lights, _disposeModel: model.dispose,
        });
        vehicle.group.rotation.order = "YXZ";
        if (parent) parent.add(vehicle.group);
        vehicle.syncTransform();
      } else if (buildChanged) {
        this.closeups.remove(vehicle);
      }
      if (m.engineLocked !== undefined) vehicle.engineLocked = Boolean(m.engineLocked);
      vehicle.storyUnavailable = Boolean(m.storyUnavailable);
      vehicle.ownedVehicleId = m.ownedVehicleId || null;
      vehicle.upgrades = m.upgrades || null;
      vehicle.spec = applyUpgradesToSpec(getVehicleSpec(vehicle.carId), m.upgrades);
      this.metadata.set(m.n, m);
    }
  }

  updateInterest(snapshot = [], removed = []) {
    let changed = false;
    for (const id of removed) {
      const v = this.byNetId.get(id);
      if (!v) continue;
      this.closeups.remove(v, !v.sinking);
      v.bumpTip = null;
      this.group.remove(v.group);
      v.yachtWake?.clear();
      this.byNetId.delete(id);
      if (v.sinking) {
        v.dispose?.();
      } else {
        v.deformation?.reset();
        this.inactive.set(id, v);
      }
      changed = true;
    }
    for (const sv of snapshot) {
      if (this.byNetId.has(sv.n)) continue;
      const m = this.metadata.get(sv.n);
      if (!m) continue;
      let v = this.inactive.get(sv.n);
      if (v) {
        this.inactive.delete(sv.n);
        v.x = sv.x;
        v.z = sv.z;
        v.heading = sv.h;
        v.speed = sv.s;
        v.fallAngle = sv.fa ?? 0;
        v.bounceY = sv.by ?? 0;
        v.waveY = 0;
        v.waveSurfaceY = 0;
        v.wavePitch = 0;
        v.waveRoll = 0;
        v.waveAirborne = 0;
        v.waveMotion?.reset();
        v.ownerEjected = false;
        v.ownerEjectedAt = 0;
        v.riderDead = Boolean(sv.rd);
        v.syncTransform();
      } else {
        const built = buildRoadCar(this.roadAssets, m.model, { forwardAxis: "z", color: m.color, decal: installedAfterhoursDecal(m.upgrades), wing: installedMoonlightWing(m.model, m.upgrades), finish: installedPaintFinish(m.upgrades) });
        batchVehicleBody(built);
        v = new DrivableVehicle({
          map: this.map,
          staticGround: true,
          id: `veh_${m.n}`,
          carId: m.model,
          colorHex: m.color ?? null,
          name: built.meta.name,
          x: sv.x,
          z: sv.z,
          heading: sv.h,
          speed: sv.s || 0,
          groundY: 0.06,
          built,
        });
        v.netId = m.n;
      }
      v.ownedVehicleId = m.ownedVehicleId || null;
      v.upgrades = m.upgrades || null;
      v.appearanceDecal = installedAfterhoursDecal(m.upgrades);
      v.appearanceWing = installedMoonlightWing(m.model, m.upgrades);
      v.spec = applyUpgradesToSpec(getVehicleSpec(v.carId), m.upgrades);
      v.engineLocked = Boolean(m.engineLocked);
      v.storyUnavailable = Boolean(m.storyUnavailable);
      if (sv.st === VEHICLE_STATE.WRECKED) {
        // Already wrecked before entering interest: render charred without re-exploding.
        v.damage.exploded = true;
        v.damage.stage = "wrecked";
        v.damage.hp = 0;
        v.altitude = 0;
        v.flightPhase = "water";
      } else if (v.damage?.exploded) {
        v.damage = createDamageState(v.spec?.maxHp ?? 800, { isNpc: v.isNpc });
        v.speedMultiplier = 1;
      }
      v.syncTransform();
      this.group.add(v.group);
      this.byNetId.set(m.n, v);
      changed = true;
    }
    // Avoid rebuilding cars that briefly cross the visibility boundary.
    while (this.inactive.size > 40) {
      const id = this.inactive.keys().next().value;
      this.closeups.remove(this.inactive.get(id));
      this.inactive.get(id).dispose();
      this.inactive.delete(id);
    }
    if (changed) this._rebuildList();
  }

  applySnapshot(vehiclesList = [], localDrivenNetId = 0, pendingInputs = [], colliders = [], map = this.map, onWaterSplash = null, tick = null, receivedAt = performance.now(), onExploded = null) {
    const motionSampleAt = this.motionClock.observe(tick, receivedAt);
    let driven;
    for (let i = 0; i < vehiclesList.length; i++) {
      const sv = vehiclesList[i];
      const v = this.byNetId.get(sv.n);
      if (!v) continue;

      v.washLeft = sv.wash ?? 0;
      if (sv.rv && sv.rv !== v.repairVersion) {
        repairVehicle(v);
        v.repairVersion = sv.rv;
      }
      v.netState = sv.st || v.netState;
      // If the room resolved contact before local prediction, play it once.
      if (sv.rb && !v.lastRearBump) v.tipFromBump(Math.sign(sv.rb), Math.abs(sv.rb));
      v.lastRearBump = sv.rb;
      if (v.netState !== VEHICLE_STATE.TRAFFIC) v.bumpTip = null;
      v.riderDead = Boolean(sv.rd);
      v.driverNetId = sv.d || 0;
      v.targetX = sv.x;
      v.targetZ = sv.z;
      v.targetHeading = sv.h;
      v.targetSpeed = sv.s || 0;
      if (sv.n !== localDrivenNetId && (sv.df || v.driftFactor)) {
        // Extrapolation and replay start from the snapshot, not the smoothed mesh.
        restoreHandbrakeDrift(v, sv.df, sv.dl, sv.h);
      }
      // A floating plane never enters SINKING. Use consecutive server heights
      // so residual mesh interpolation cannot retrigger the touchdown sound.
      if (v.targetAltitude > 0 && !sv.y && isPlaneVehicle(v.spec) &&
          isWaterCapableVehicle(v.spec) && sv.st !== VEHICLE_STATE.WRECKED &&
          !isOnLandOrBridge(sv.x, sv.z, 0, map)) {
        onWaterSplash?.(v);
      }
      const wasFlying = v.targetAltitude > 0 || v.altitude > 0;
      v.targetAltitude = sv.y ?? 0;
      if (sv.n !== localDrivenNetId && !v.targetAltitude && v.flightPhase !== "water" && isPlaneVehicle(v.spec)) {
        v.flightPhase = "water";
        if (v.bodyGroup) v.bodyGroup.rotation.x = v.bodyGroup.rotation.z = 0;
      }

      v.targetBumpX = sv.bx ?? 0;
      v.targetBumpZ = sv.bz ?? 0;
      v.targetFallAngle = sv.fa ?? 0;
      if (sv.th !== undefined) v.targetTurretHeading = sv.th;
      v.crushed = Boolean(sv.cr);
      v.targetBounceY = sv.by ?? 0;
      v.motionSampleAt = motionSampleAt;
      v.contactTarget = null;
      if (sv.st === VEHICLE_STATE.SINKING && !v.sinking) {
        if (v.startSinking()) {
          onWaterSplash?.(v);
        }
      }
      if (sv.st === VEHICLE_STATE.WRECKED) {
        v.speed = 0;
        v.targetSpeed = 0;
        v.bumpVx = 0;
        v.bumpVz = 0;
        v.targetBumpX = 0;
        v.targetBumpZ = 0;
        v.driverNetId = 0;
        v.speedMultiplier = 0;
        if (!v.damage?.exploded) {
          v.x = sv.x;
          v.z = sv.z;
          v.heading = sv.h;
          v.damage.exploded = true;
          v.damage.stage = "wrecked";
          v.damage.hp = 0;
          v.altitude = 0;
          v.flightPhase = "water";
          onExploded?.(v);
        }
      } else if (v.damage?.exploded) {
        // Vehicle slot was garbage-collected & recycled out of sight by the server
        v.damage = createDamageState(v.spec?.maxHp ?? 800, { isNpc: v.isNpc });
        v.speedMultiplier = 1;
      }
      // Keep the raw snapshot object `sv` (not `v`): _reconcileDriven expects `sv.n`/server coords,
      // and throwing here aborts onSnapshot before npcManager.syncDrivers() can mount traffic drivers.
      if (sv.n === localDrivenNetId) driven = sv;
    }
    // Replay only after every nearby vehicle has its target for this tick.
    if (driven?.sm) {
      const v = this.get(driven.n);
      Object.assign(v, { x: driven.x, z: driven.z, heading: driven.h, speed: driven.s, bumpVx: 0, bumpVz: 0 });
      restoreHandbrakeDrift(v);
      v.syncTransform();
    } else if (driven) this._reconcileDriven(this.get(driven.n), driven, pendingInputs, colliders, map);
  }

  _reconcileDriven(v, serverState, pendingInputs, colliders, map = this.map) {
    const sim = replayDriving(v, serverState, pendingInputs, this.list, colliders, map);

    if (!isWaterCapableVehicle(v.spec) && !canMoveTo(sim.x, sim.z, colliders, v.spec.radius, 0, map, { allowWater: true })) {
      return;
    }

    // Vertical divergence can happen even with identical horizontal positions.
    if (isPlaneVehicle(v.spec)) {
      v.flightPhase = sim.flightPhase;
      v.altitude = sim.altitude;
    }
    const errDist = Math.hypot(sim.x - v.x, sim.z - v.z);
    if (errDist >= 3.0) {
      v.x = sim.x;
      v.z = sim.z;
      v.heading = sim.heading;
      v.speed = sim.speed;
      v.altitude = sim.altitude ?? 0;
      v.flightPhase = sim.flightPhase ?? "water";
      v.bumpVx = sim.bumpVx;
      v.bumpVz = sim.bumpVz;
    } else if (errDist > 0.04) {
      const blend = Math.min(0.45, 0.16 + errDist * 0.08);
      v.x += (sim.x - v.x) * blend;
      v.z += (sim.z - v.z) * blend;
      v.heading += shortestAngleDiff(v.heading, sim.heading) * blend;
      v.speed += (sim.speed - v.speed) * blend;
      v.altitude += ((sim.altitude ?? 0) - (v.altitude ?? 0)) * blend;
    }
    if (sim.driftFactor || v.driftFactor) {
      restoreHandbrakeDrift(v, sim.driftFactor, sim.driftFactor ? sim.heading - sim.velHeading : 0);
    }
    if (isTwoWheeler(v)) {
      v.bounceY = 0;
      v.bounceVy = 0;
      v.fallAngle = 0;
      v.fallTarget = 0;
      v.spinVel = 0;
    }
    v.syncTransform();
  }

  updateRemote(dt, localDrivenNetId = 0, now = performance.now()) {
    const alpha = 1 - Math.exp(-14 * dt);
    for (let i = 0; i < this.list.length; i++) {
      const v = this.list[i];
      if (v.netId === localDrivenNetId) continue;

      const prevAlt = v.altitude || 0;
      const prevFall = v.fallAngle || 0;
      const prevBounce = v.bounceY || 0;
      if (v.bumpTip) v.advanceBumpTip(dt);
      updateRemoteVehiclePose(v, localDrivenNetId ? v.contactTarget : null, alpha, now);
      v.altitude = prevAlt + ((v.targetAltitude || 0) - prevAlt) * alpha;
      if (!v.targetAltitude && v.altitude < 0.05) v.altitude = 0;
      v.fallAngle = prevFall + ((v.targetFallAngle || 0) - prevFall) * alpha;
      v.bounceY = prevBounce + ((v.targetBounceY || 0) - prevBounce) * alpha;

      if (v.rotors?.length > 0 && !v.damage?.exploded && (v.netState === VEHICLE_STATE.DRIVEN || v.altitude > 0 || Math.abs(v.speed) > 0.2)) {
        const spinScale = (v.altitude || 0) > 0.05 ? 1.0 : Math.min(1, 0.25 + Math.abs(v.speed) / 14);
        for (let rIdx = 0; rIdx < v.rotors.length; rIdx++) {
          const r = v.rotors[rIdx];
          r.group.rotation[r.axis] += (r.speed || 20) * spinScale * dt;
        }
      }

      if (v.wheels?.length > 0 && !v.damage?.exploded && Math.abs(v.speed) > 0.05) {
        v.suspension?.animateWheels(v.wheels, v.speed, dt);
      }
      if (v.suspension && v.bodyGroup && (
        Math.abs(v.suspension.pitchVel) > 1e-4 || Math.abs(v.suspension.pitch) > 1e-4 || Math.abs(v.suspension.roll) > 1e-4 ||
        Math.abs(v.suspension.bounceY) > 1e-4 || Math.abs(v.suspension.wheelie) > 1e-4 ||
        Math.abs(v.suspension.stoppie) > 1e-4
      )) {
        v.suspension.update(dt, { speed: v.speed, prevSpeed: v.speed, steer: 0, throttle: 0, brake: false });
        v.suspension.applyToMesh(v.bodyGroup, "x");
      }

      if (v.kickstand) {
        v.suspension.animateKickstand(v.kickstand, v.speed, dt);
      }

      v.updateTurret?.(dt);
      v.updateDoors?.(dt);
      v.updateDeformation?.(dt);
      if (v.sinking) {
        v.updateSinking(dt);
      } else if (
        dt > 0.0001 &&
        // Compare to the rendered pose, rather than only this frame's
        // delta: a parked correction can change yaw or accumulate subpixel
        // translation without changing net state. Crush/repair snapshots
        // can also change body height while the car remains stationary.
        (Math.hypot(v.x - v.group.position.x, v.z - v.group.position.z) > 0.0005 ||
          Math.abs(shortestAngleDiff(v.group.rotation.y, v.heading)) > 0.0005 ||
          (v.bodyGroup && v.bodyGroup.scale.y !== (v.crushed ? 0.45 : 1)) ||
          Math.abs((v.altitude || 0) - prevAlt) > 0.0005 ||
          Math.abs((v.fallAngle || 0) - prevFall) > 0.001 ||
          Math.abs((v.bounceY || 0) - prevBounce) > 0.001)
      ) {
        v.syncTransform();
      } else if (v.netState === VEHICLE_STATE.TRAFFIC || v.netState === VEHICLE_STATE.DRIVEN) {
        v.syncTransform();
      }
    }
  }

  updateWaterMotion(dt, waveTime, activeVehicle = null, waveMask = null) {
    let activeSplash = 0;
    for (const vehicle of this.list) {
      if (!vehicle.waveMotion) continue;
      if (!vehicle.group.visible && vehicle !== activeVehicle) continue;
      const splash = vehicle.updateWaterMotion(dt, waveTime, waveMask);
      if (vehicle === activeVehicle && splash > activeSplash) activeSplash = splash;
    }
    return activeSplash;
  }

  updateYachtWakes(dt) {
    for (const vehicle of this.list) vehicle.updateYachtWake(dt);
  }

  updateCloseups(dt, focus, activeVehicle, overview) {
    this.closeups.update(dt, this.list, focus, activeVehicle, overview || !this.group.visible);
  }

  clear() {
    this.closeups.clear();
    for (const v of this.byNetId.values()) {
      this.group.remove(v.group);
      v.dispose?.();
    }
    this.byNetId.clear();
    for (const v of this.inactive.values()) v.dispose();
    this.inactive.clear();
    this.metadata.clear();
    this.list.length = 0;
  }
}
