import * as THREE from "three";
import { BAR_LAYOUTS } from "../shared/bar-layouts.js";

const MAX_BILLS = 300;
const MAX_RINGS = 6;
const GRAVITY = 4.6;
const AIR_DRAG = 2.15;
const FLOOR_Y = 0.032;

const COLOR_NORMAL = new THREE.Color(0xffffff);
const COLOR_GOLD = new THREE.Color(0xffdf66);
const COLOR_CYAN = new THREE.Color(0x88ffff);
const COLOR_PINK = new THREE.Color(0xff9ad0);

export function isBarInterior(type) {
  return type === "bar" || Object.hasOwn(BAR_LAYOUTS, type);
}

function tierVisuals(multiplier = 1) {
  if (multiplier >= 10) {
    return { burst: 32, rate: 84, speedMul: 1.48, vyBoost: 1.35, scale: 1.18, duration: 1.25, color: 0xffd166, ringScale: 4.8 };
  }
  if (multiplier >= 5) {
    return { burst: 20, rate: 58, speedMul: 1.28, vyBoost: 0.85, scale: 1.1, duration: 1.15, color: 0xff52a8, ringScale: 3.9 };
  }
  if (multiplier >= 2) {
    return { burst: 13, rate: 40, speedMul: 1.14, vyBoost: 0.45, scale: 1.04, duration: 1.08, color: 0x56f0fc, ringScale: 3.2 };
  }
  return { burst: 8, rate: 28, speedMul: 1.0, vyBoost: 0, scale: 1.0, duration: 1.0, color: 0x5ef083, ringScale: 2.5 };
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
 * Instanced flying cash note FX + tier-colored floor pulse rings for bar interiors.
 * Lives inside InteriorWorld and is disposed on room exit.
 */
export class CashRainFX {
  constructor(parent) {
    this.parent = parent;
    this.texture = createBillTexture();
    this.geometry = new THREE.PlaneGeometry(0.28, 0.14);
    this.material = new THREE.MeshLambertMaterial({
      map: this.texture,
      emissive: new THREE.Color(0x286b32),
      emissiveMap: this.texture,
      emissiveIntensity: 0.65,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, MAX_BILLS);
    this.mesh.name = "MakeItRainBills";
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    // Initialize instanceColor buffer so setColorAt works safely across frames.
    for (let i = 0; i < MAX_BILLS; i++) this.mesh.setColorAt(i, COLOR_NORMAL);
    if (this.mesh.instanceColor) this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    parent.add(this.mesh);

    this.ringGeo = new THREE.RingGeometry(0.76, 0.96, 36);
    this.rings = [];

    this.bills = [];
    this.emitters = [];
    this.time = 0;
    this._cursor = 0;
    this._dummy = new THREE.Object3D();
    this._zero = new THREE.Matrix4().makeScale(0, 0, 0);
  }

  trigger(origin, multiplier = 1) {
    const v = tierVisuals(multiplier);
    this.emitters.push({
      remaining: v.duration,
      acc: 0,
      rate: v.rate,
      multiplier,
      vis: v,
      x: origin.x,
      y: origin.y ?? 0.04,
      z: origin.z,
      heading: origin.heading ?? 0,
    });
    this._spawnBurst(v.burst, origin, multiplier, v);
    this._spawnRing(origin, v.color, v.ringScale);
  }

  _spawnRing(origin, color, maxScale) {
    if (this.rings.length >= MAX_RINGS) {
      const oldest = this.rings.shift();
      oldest.mesh.removeFromParent();
      oldest.mesh.material.dispose();
    }
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(this.ringGeo, mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(origin.x, 0.055, origin.z);
    ring.scale.setScalar(0.45);
    this.parent.add(ring);
    this.rings.push({ mesh: ring, age: 0, life: 0.65, maxScale });
  }

  _spawnBurst(count, origin, multiplier, vis) {
    for (let i = 0; i < count; i++) this._spawnOne(origin, multiplier, vis);
  }

  _pickTint(multiplier) {
    const r = Math.random();
    if (multiplier >= 10) return r < 0.55 ? COLOR_GOLD : r < 0.78 ? COLOR_PINK : COLOR_NORMAL;
    if (multiplier >= 5) return r < 0.36 ? COLOR_PINK : r < 0.64 ? COLOR_GOLD : COLOR_NORMAL;
    if (multiplier >= 2) return r < 0.25 ? COLOR_CYAN : COLOR_NORMAL;
    return COLOR_NORMAL;
  }

  _spawnOne(origin, multiplier, vis) {
    const heading = origin.heading ?? 0;
    const fwdX = Math.sin(heading);
    const fwdZ = Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);

    const x = origin.x + fwdX * 0.42 + rightX * 0.24 + (Math.random() - 0.5) * 0.18;
    const y = (origin.y ?? 0.04) + 1.15 + Math.random() * 0.2;
    const z = origin.z + fwdZ * 0.42 + rightZ * 0.24 + (Math.random() - 0.5) * 0.18;

    const spread = (Math.random() - 0.5) * (multiplier >= 5 ? 3.2 : 2.1);
    const angle = heading + spread;
    const speed = (1.2 + Math.random() * 2.5) * vis.speedMul;
    const vx = Math.sin(angle) * speed;
    const vz = Math.cos(angle) * speed;
    const vy = 2.6 + Math.random() * 2.2 + vis.vyBoost;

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
      vrx: (Math.random() - 0.5) * 9.5,
      vry: (Math.random() - 0.5) * 6.5,
      vrz: (Math.random() - 0.5) * 9.5,
      flutterPhase: Math.random() * Math.PI * 2,
      flutterFreq: 3.8 + Math.random() * 3.0,
      flutterAmp: 0.78 + Math.random() * 0.95,
      restYaw: Math.random() * Math.PI * 2,
      baseScale: vis.scale * (0.9 + Math.random() * 0.22),
      tint: this._pickTint(multiplier),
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
    if (!this.emitters.length && !this.bills.length && !this.rings.length) return;
    this.time += dt;

    // Step floor hype rings.
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      if (r.age >= r.life) {
        r.mesh.removeFromParent();
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const p = r.age / r.life;
      const eased = 1 - Math.pow(1 - p, 3);
      r.mesh.scale.setScalar(0.45 + eased * r.maxScale);
      r.mesh.material.opacity = (1 - p) * 0.78;
    }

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
        this._spawnOne(em, em.multiplier, em.vis);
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
        if (b.vy < -1.05) b.vy += (-1.05 - b.vy) * Math.min(1, dt * 6.5);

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
      const scale = b.baseScale * (timeLeft < fadeWindow ? Math.max(0.001, timeLeft / fadeWindow) : 1);

      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(b.rx, b.ry, b.rz);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
      this.mesh.setColorAt(i, b.tint);
      liveCount = i + 1;
    }

    this.mesh.count = liveCount;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;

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
    for (const r of this.rings) {
      r.mesh.removeFromParent();
      r.mesh.material.dispose();
    }
    this.rings.length = 0;
    this.ringGeo.dispose();
    this.bills.length = 0;
    this.emitters.length = 0;
  }
}
