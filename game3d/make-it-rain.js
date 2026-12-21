import * as THREE from "three";
import { BAR_LAYOUTS } from "../shared/bar-layouts.js";

const MAX_BILLS = 160;
const GRAVITY = 4.6;
const AIR_DRAG = 2.15;
const FLOOR_Y = 0.032;

export function isBarInterior(type) {
  return type === "bar" || Object.hasOwn(BAR_LAYOUTS, type);
}

function createBillTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 16;
  const ctx = canvas.getContext("2d");

  // Crisp pixel-art green banknote.
  ctx.fillStyle = "#2b7a37";
  ctx.fillRect(0, 0, 32, 16);
  ctx.fillStyle = "#48b056";
  ctx.fillRect(2, 2, 28, 12);
  ctx.fillStyle = "#7fe089";
  ctx.fillRect(4, 3, 24, 10);

  // Corner pips.
  ctx.fillStyle = "#23612d";
  ctx.fillRect(3, 3, 2, 2);
  ctx.fillRect(27, 3, 2, 2);
  ctx.fillRect(3, 11, 2, 2);
  ctx.fillRect(27, 11, 2, 2);

  // Center oval & "$" emblem.
  ctx.fillStyle = "#3c9a49";
  ctx.fillRect(11, 3, 10, 10);
  ctx.fillStyle = "#b5f5b9";
  ctx.fillRect(15, 4, 2, 8);
  ctx.fillRect(13, 5, 5, 1);
  ctx.fillRect(13, 6, 2, 2);
  ctx.fillRect(13, 7, 5, 1);
  ctx.fillRect(17, 8, 2, 2);
  ctx.fillRect(13, 10, 5, 1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  return texture;
}

/**
 * Instanced flying cash note FX for bar interiors ("make it rain").
 * Lives inside InteriorWorld and is disposed on room exit.
 */
export class CashRainFX {
  constructor(parent) {
    this.parent = parent;
    this.texture = createBillTexture();
    this.geometry = new THREE.PlaneGeometry(0.28, 0.14);
    this.material = new THREE.MeshLambertMaterial({
      map: this.texture,
      emissive: new THREE.Color(0x1f6b29),
      emissiveMap: this.texture,
      emissiveIntensity: 0.55,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, MAX_BILLS);
    this.mesh.name = "MakeItRainBills";
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    parent.add(this.mesh);

    this.bills = [];
    this.emitters = [];
    this.time = 0;
    this._cursor = 0;
    this._dummy = new THREE.Object3D();
    this._zero = new THREE.Matrix4().makeScale(0, 0, 0);
  }

  trigger(origin) {
    // Emit a lively stream of bills for ~1.05s, starting with an immediate burst.
    this.emitters.push({
      remaining: 1.05,
      acc: 0,
      rate: 28,
      x: origin.x,
      y: origin.y ?? 0.04,
      z: origin.z,
      heading: origin.heading ?? 0,
    });
    this._spawnBurst(8, origin);
  }

  _spawnBurst(count, origin) {
    for (let i = 0; i < count; i++) this._spawnOne(origin);
  }

  _spawnOne(origin) {
    const heading = origin.heading ?? 0;
    const fwdX = Math.sin(heading);
    const fwdZ = Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);

    // Spawn near the player's flicking right hand.
    const x = origin.x + fwdX * 0.42 + rightX * 0.24 + (Math.random() - 0.5) * 0.14;
    const y = (origin.y ?? 0.04) + 1.15 + Math.random() * 0.18;
    const z = origin.z + fwdZ * 0.42 + rightZ * 0.24 + (Math.random() - 0.5) * 0.14;

    const spread = (Math.random() - 0.5) * 1.9;
    const angle = heading + spread;
    const speed = 1.2 + Math.random() * 2.5;
    const vx = Math.sin(angle) * speed;
    const vz = Math.cos(angle) * speed;
    const vy = 2.6 + Math.random() * 2.1;

    const bill = {
      x,
      y,
      z,
      vx,
      vy,
      vz,
      rx: Math.random() * Math.PI * 2,
      ry: Math.random() * Math.PI * 2,
      rz: Math.random() * Math.PI * 2,
      vrx: (Math.random() - 0.5) * 8.5,
      vry: (Math.random() - 0.5) * 6.0,
      vrz: (Math.random() - 0.5) * 8.5,
      flutterPhase: Math.random() * Math.PI * 2,
      flutterFreq: 3.8 + Math.random() * 3.0,
      flutterAmp: 0.75 + Math.random() * 0.9,
      restYaw: Math.random() * Math.PI * 2,
      age: 0,
      life: 4.2 + Math.random() * 1.4,
      landed: false,
      active: true,
    };

    if (this.bills.length < MAX_BILLS) {
      this.bills.push(bill);
    } else {
      this.bills[this._cursor] = bill;
      this._cursor = (this._cursor + 1) % MAX_BILLS;
    }
  }

  tick(dt, player) {
    if (!this.emitters.length && !this.bills.length) return;
    this.time += dt;

    // Step active emitters (track player if still walking around).
    for (let i = this.emitters.length - 1; i >= 0; i--) {
      const em = this.emitters[i];
      if (player) {
        em.x = player.x;
        em.y = player.y ?? 0.04;
        em.z = player.z;
        em.heading = player.heading ?? em.heading;
      }
      em.remaining -= dt;
      em.acc += dt * em.rate;
      while (em.acc >= 1) {
        em.acc -= 1;
        this._spawnOne(em);
      }
      if (em.remaining <= 0) this.emitters.splice(i, 1);
    }

    const dummy = this._dummy;
    let liveCount = 0;
    const dragFactor = Math.exp(-AIR_DRAG * dt);

    for (let i = 0; i < this.bills.length; i++) {
      const b = this.bills[i];
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.life) {
        b.active = false;
        this.mesh.setMatrixAt(i, this._zero);
        continue;
      }

      if (!b.landed) {
        b.vy -= GRAVITY * dt;
        b.vx *= dragFactor;
        b.vz *= dragFactor;
        if (b.vy < -1.05) b.vy += ( -1.05 - b.vy ) * Math.min(1, dt * 6.5);

        const sway = Math.sin(this.time * b.flutterFreq + b.flutterPhase) * b.flutterAmp;
        b.x += (b.vx + sway * 0.45) * dt;
        b.z += (b.vz + Math.cos(this.time * b.flutterFreq * 0.8 + b.flutterPhase) * b.flutterAmp * 0.4) * dt;
        b.y += b.vy * dt;

        b.rx += b.vrx * dt;
        b.ry += b.vry * dt;
        b.rz += b.vrz * dt;

        if (b.y <= FLOOR_Y) {
          b.y = FLOOR_Y + (i % 7) * 0.0012;
          b.landed = true;
          b.rx = -Math.PI * 0.5;
          b.ry = 0;
          b.rz = b.restYaw;
        }
      }

      const fadeWindow = 0.55;
      const timeLeft = b.life - b.age;
      const scale = timeLeft < fadeWindow ? Math.max(0.001, timeLeft / fadeWindow) : 1;

      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(b.rx, b.ry, b.rz);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
      liveCount = i + 1;
    }

    this.mesh.count = liveCount;
    this.mesh.instanceMatrix.needsUpdate = true;

    // Trim cleanly once everything has finished.
    if (liveCount === 0 && this.emitters.length === 0) {
      this.bills.length = 0;
      this._cursor = 0;
    }
  }

  dispose() {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
    this.bills.length = 0;
    this.emitters.length = 0;
  }
}
