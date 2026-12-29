import { surfaceHeight } from "../shared/island-math.js";
import { isWaterCapableVehicle } from "../shared/seaplane-physics.js";
import { vehicleSteer, vehicleThrottle } from "../shared/vehicle-physics.js";
import * as THREE from "three";

const MAX_SKID_SEGMENTS = 520;
const MAX_SMOKE_PUFFS = 70;

/**
 * Lightweight ring-buffer skidmark ribbon & tire-screech smoke manager.
 * Uses a single InstancedMesh for all ground skid quads (zero GC churn).
 */
export class SkidmarkManager {
  constructor(scene, map = null) {
    this.map = map;
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = "Skidmarks";
    this.scene.add(this.group);

    // 1. Pre-allocated InstancedMesh of flat dark tire-mark quads
    const quadGeo = new THREE.PlaneGeometry(1, 1);
    quadGeo.rotateX(-Math.PI * 0.5);
    const quadMat = new THREE.MeshBasicMaterial({
      color: 0x181a20,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });

    this.skidMesh = new THREE.InstancedMesh(quadGeo, quadMat, MAX_SKID_SEGMENTS);
    this.skidMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.skidMesh.frustumCulled = false;

    this._dummy = new THREE.Object3D();
    this._dummy.scale.set(0, 0, 0);
    this._dummy.updateMatrix();
    for (let i = 0; i < MAX_SKID_SEGMENTS; i++) {
      this.skidMesh.setMatrixAt(i, this._dummy.matrix);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.skidMesh);

    this._cursor = 0;
    this._prevTirePos = new Map(); // vehicleId -> { lx, lz, rx, rz }

    // 2. Small pool of low-poly tire smoke puffs
    const puffGeo = new THREE.BoxGeometry(0.28, 0.22, 0.28);
    this._puffMat = new THREE.MeshLambertMaterial({
      color: 0xdce2e8,
      transparent: true,
      opacity: 0.62,
    });
    this._puffs = [];
    this._puffTimer = 0;
    this._puffGeo = puffGeo;
  }

  setOutdoorVisible(visible) {
    this.group.visible = visible;
    if (!visible) {
      this._prevTirePos.clear();
      this._puffTimer = 0;
    }
  }

  _stampSegment(x0, z0, x1, z1, width = 0.2) {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.08 || len > 3.2) return;

    const midX = (x0 + x1) * 0.5;
    const midZ = (z0 + z1) * 0.5;
    const angle = Math.atan2(dx, dz);

    const a = surfaceHeight(x0,z0,this.map), b = surfaceHeight(x1,z1,this.map);
    this._dummy.position.set(midX, (a+b)/2 + 0.088, midZ);
    this._dummy.rotation.order = "YXZ";
    this._dummy.rotation.set(-Math.atan2(b-a,len), angle, 0);
    this._dummy.scale.set(width, 1, len + 0.08);
    this._dummy.updateMatrix();

    this.skidMesh.setMatrixAt(this._cursor, this._dummy.matrix);
    this.skidMesh.instanceMatrix.needsUpdate = true;
    this._cursor = (this._cursor + 1) % MAX_SKID_SEGMENTS;
  }

  _spawnTirePuff(x, z) {
    if (this._puffs.length >= MAX_SMOKE_PUFFS) return;
    const mesh = new THREE.Mesh(this._puffGeo, this._puffMat.clone());
    mesh.position.set(x + (Math.random() - 0.5) * 0.2, surfaceHeight(x,z,this.map) + 0.16, z + (Math.random() - 0.5) * 0.2);
    mesh.rotation.y = Math.random() * Math.PI;
    this.group.add(mesh);
    this._puffs.push({
      mesh,
      vx: (Math.random() - 0.5) * 0.7,
      vy: 0.65 + Math.random() * 0.55,
      vz: (Math.random() - 0.5) * 0.7,
      life: 0,
      maxLife: 0.48 + Math.random() * 0.22,
    });
  }

  /**
   * Samples a vehicle's rear wheels and stamps dual skidmarks when braking hard,
   * drifting through corners, or doing a high-torque launch.
   */
  recordVehicle(vehicle, input, dt) {
    if (!this.group.visible || !vehicle || vehicle.damage?.exploded || vehicle.sinking || isWaterCapableVehicle(vehicle.spec)) {
      this._prevTirePos.delete(vehicle?.id);
      return false;
    }

    const speed = vehicle.speed || 0;
    const absSpeed = Math.abs(speed);
    const steer = vehicleSteer(input);
    const throttle = vehicleThrottle(input);

    const hardBrake = (input?.brake && absSpeed > 4.2) || (throttle < -0.5 && speed > 8.5);
    const hardDrift = vehicle.drifting || (Math.abs(steer) > 0.45 && absSpeed > 11.5);
    const sportLaunch = throttle > 0.7 && speed > 0.9 && speed < 6.5 && (vehicle.spec?.accel ?? 20) >= 26;
    const isSkidding = hardBrake || hardDrift || sportLaunch;

    if (!isSkidding) {
      this._prevTirePos.delete(vehicle.id);
      return false;
    }

    const fwdX = Math.sin(vehicle.heading || 0);
    const fwdZ = Math.cos(vehicle.heading || 0);
    const rightX = Math.cos(vehicle.heading || 0);
    const rightZ = -Math.sin(vehicle.heading || 0);

    const rearOffset = -(vehicle.halfD ?? 1.55) * 0.62;
    const halfTrack = Math.max(0.52, (vehicle.halfW ?? 0.76) * 0.84);

    const lx = vehicle.x + fwdX * rearOffset - rightX * halfTrack;
    const lz = vehicle.z + fwdZ * rearOffset - rightZ * halfTrack;
    const rx = vehicle.x + fwdX * rearOffset + rightX * halfTrack;
    const rz = vehicle.z + fwdZ * rearOffset + rightZ * halfTrack;

    const prev = this._prevTirePos.get(vehicle.id);
    if (prev) {
      const tireW = (vehicle.halfW ?? 0.76) > 0.88 ? 0.24 : 0.19;
      this._stampSegment(prev.lx, prev.lz, lx, lz, tireW);
      this._stampSegment(prev.rx, prev.rz, rx, rz, tireW);

      this._puffTimer -= dt;
      if (this._puffTimer <= 0 && (hardBrake || hardDrift)) {
        this._puffTimer = 0.055;
        this._spawnTirePuff(lx, lz);
        this._spawnTirePuff(rx, rz);
      }
    }

    this._prevTirePos.set(vehicle.id, { lx, lz, rx, rz });
    return true;
  }

  update(dt) {
    const step = Math.min(0.06, Number(dt) || 0);
    for (let i = this._puffs.length - 1; i >= 0; i--) {
      const p = this._puffs[i];
      p.life += step;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        p.mesh.material.dispose();
        this._puffs.splice(i, 1);
        continue;
      }
      const t = p.life / p.maxLife;
      p.mesh.position.x += p.vx * step;
      p.mesh.position.y += p.vy * step;
      p.mesh.position.z += p.vz * step;
      const s = 0.75 + t * 1.4;
      p.mesh.scale.setScalar(s);
      p.mesh.material.opacity = 0.52 * (1 - t);
    }
  }

  dispose() {
    this.skidMesh.geometry.dispose();
    this.skidMesh.material.dispose();
    this._puffGeo.dispose();
    this._puffMat.dispose();
    for (const p of this._puffs) {
      p.mesh.material.dispose();
    }
    this._puffs.length = 0;
    this.scene.remove(this.group);
  }
}
