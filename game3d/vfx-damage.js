import * as THREE from "three";

const MAX_PARTICLES = 240;

/**
 * Low-poly pixel-art VFX manager for vehicle damage smoke, engine flames,
 * collision bumper sparks, wrecked hull charring, and radial explosions.
 */
export class DamageVfxManager {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = "DamageVFX";
    this.scene.add(this.group);

    this._boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this._sphereGeo = new THREE.IcosahedronGeometry(1, 1);
    this._ringGeo = new THREE.RingGeometry(0.65, 1.0, 18);
    this._ringGeo.rotateX(-Math.PI * 0.5);

    this._particles = [];
    this._explosions = [];
    this._splashes = [];
    this._emitTimers = new Map();
    this._charredMeshes = new WeakSet();
  }

  _spawnParticle({
    x,
    y,
    z,
    vx = 0,
    vy = 1.5,
    vz = 0,
    size = 0.3,
    grow = 1.6,
    color = 0x8b929c,
    maxLife = 0.8,
    gravity = 0,
    emissive = false,
    minY = 0.08,
  }) {
    if (this._particles.length >= MAX_PARTICLES) return;
    const mat = emissive
      ? new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 })
      : new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.85 });
    const mesh = new THREE.Mesh(this._boxGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(size);
    mesh.rotation.set(Math.random() * 2, Math.random() * 2, Math.random() * 2);
    this.group.add(mesh);

    this._particles.push({
      mesh,
      vx,
      vy,
      vz,
      baseSize: size,
      grow,
      gravity,
      life: 0,
      maxLife,
      minY,
      spin: (Math.random() - 0.5) * 4.5,
    });
  }

  /**
   * Spawns squared exhaust smoke puffs behind a motorbike on a sudden launch from a stop.
   */
  triggerExhaustLaunch(vehicle, count = 6) {
    if (!vehicle) return;
    const h = vehicle.heading || 0;
    const fwdX = Math.sin(h);
    const fwdZ = Math.cos(h);
    const rightX = Math.cos(h);
    const rightZ = -Math.sin(h);
    const rearDist = 0.92;
    const baseX = (vehicle.x || 0) - fwdX * rearDist + rightX * 0.14;
    const baseY = (vehicle.groundY || 0) + 0.34;
    const baseZ = (vehicle.z || 0) - fwdZ * rearDist + rightZ * 0.14;
    const colors = [0xd0d7e0, 0xb4beca, 0x8f98a6];

    for (let i = 0; i < count; i++) {
      const kick = 1.6 + Math.random() * 2.1;
      const spread = (Math.random() - 0.5) * 0.9;
      this._spawnParticle({
        x: baseX + (Math.random() - 0.5) * 0.16,
        y: baseY + (Math.random() - 0.5) * 0.1,
        z: baseZ + (Math.random() - 0.5) * 0.16,
        vx: -fwdX * kick + rightX * spread,
        vy: 0.65 + Math.random() * 0.85,
        vz: -fwdZ * kick + rightZ * spread,
        size: 0.15 + Math.random() * 0.09,
        grow: 2.0,
        color: colors[i % colors.length],
        maxLife: 0.4 + Math.random() * 0.24,
        minY: (vehicle.groundY || 0) + 0.08,
      });
    }
  }

  /**
   * Spawns a stylized water splash and expanding foam rings. Scale down the
   * same effect for an individual overboard NPC rather than a whole vehicle.
   */
  triggerWaterSplash(x, z, intensity = 1.0, size = 1) {
    const scaleBoost = Math.max(0.8, Math.min(1.8, intensity));
    const waterY = -0.71;

    for (let r = 0; r < 2; r++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: r === 0 ? 0xffffff : 0x9ef0ff,
        transparent: true,
        opacity: r === 0 ? 0.85 : 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this._ringGeo, ringMat);
      ring.position.set(x, waterY + r * 0.02, z);
      ring.scale.setScalar(0.5 * size);
      this.group.add(ring);

      this._splashes.push({
        ring,
        life: r * -0.1,
        maxLife: 0.9 + r * 0.25,
        scaleBoost: scaleBoost * size * (1 + r * 0.35),
      });
    }

    const count = Math.min(26, Math.max(Math.ceil(14 * size), Math.round(18 * scaleBoost * size)));
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = (1.6 + Math.random() * 3.8) * scaleBoost * size;
      this._spawnParticle({
        x: x + Math.cos(ang) * (0.3 + Math.random() * 0.6) * size,
        y: waterY + 0.1 + Math.random() * 0.25,
        z: z + Math.sin(ang) * (0.3 + Math.random() * 0.6) * size,
        vx: Math.cos(ang) * spd,
        vy: (2.8 + Math.random() * 3.6) * Math.min(1.4, scaleBoost) * Math.sqrt(size),
        vz: Math.sin(ang) * spd,
        size: (0.16 + Math.random() * 0.18) * size,
        grow: 1.4,
        color: i % 3 === 0 ? 0xffffff : i % 3 === 1 ? 0xb5f5ff : 0x52d6f4,
        maxLife: 0.45 + Math.random() * 0.35,
        gravity: 11.5,
        emissive: i % 3 === 0,
        minY: -0.82,
      });
    }
  }

  /**
   * Spawns a fun burst of collision sparks when bumping into walls or vehicles.
   */
  triggerCollisionSparks(x, z, intensity = 1.0) {
    const count = Math.min(12, Math.max(4, Math.round(5 * intensity)));
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 4.2 * Math.min(1.6, intensity);
      this._spawnParticle({
        x: x + (Math.random() - 0.5) * 0.4,
        y: 0.5 + Math.random() * 0.35,
        z: z + (Math.random() - 0.5) * 0.4,
        vx: Math.cos(ang) * spd,
        vy: 2.2 + Math.random() * 2.8,
        vz: Math.sin(ang) * spd,
        size: 0.11 + Math.random() * 0.08,
        grow: 0.2,
        color: i % 2 === 0 ? 0xffe066 : 0xff8c24,
        maxLife: 0.25 + Math.random() * 0.2,
        gravity: 11.5,
        emissive: true,
      });
    }
  }

  /**
   * Triggers a juicy multi-layer low-poly explosion sphere, shockwave ring,
   * flying debris chunks, and rising smoke cloud at (x, z).
   */
  triggerExplosion(x, z, radius = 10) {
    const scaleBoost = Math.max(0.75, Math.min(1.4, radius / 9.5));

    // Inner white-yellow flash core
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfff3a8,
      transparent: true,
      opacity: 0.96,
    });
    const core = new THREE.Mesh(this._sphereGeo, coreMat);
    core.position.set(x, 0.9, z);
    core.scale.setScalar(0.5);
    this.group.add(core);

    // Outer fiery orange fireball
    const fireMat = new THREE.MeshBasicMaterial({
      color: 0xff5a1f,
      transparent: true,
      opacity: 0.88,
    });
    const fireball = new THREE.Mesh(this._sphereGeo, fireMat);
    fireball.position.set(x, 1.0, z);
    fireball.scale.setScalar(0.8);
    this.group.add(fireball);

    // Expanding ground shockwave ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this._ringGeo, ringMat);
    ring.position.set(x, 0.14, z);
    ring.scale.setScalar(0.6);
    this.group.add(ring);

    this._explosions.push({
      core,
      fireball,
      ring,
      life: 0,
      maxLife: 0.72,
      scaleBoost,
    });

    // Flying fiery debris cubes + dark mushroom smoke puffs
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 3.5 + Math.random() * 6.5;
      const isDebris = i < 9;
      this._spawnParticle({
        x: x + Math.cos(ang) * 0.4,
        y: 0.7 + Math.random() * 0.6,
        z: z + Math.sin(ang) * 0.4,
        vx: Math.cos(ang) * spd,
        vy: isDebris ? 5.0 + Math.random() * 4.5 : 2.5 + Math.random() * 2.5,
        vz: Math.sin(ang) * spd,
        size: isDebris ? 0.18 + Math.random() * 0.16 : 0.6 + Math.random() * 0.45,
        grow: isDebris ? 0.8 : 2.6,
        color: isDebris ? (i % 3 === 0 ? 0xff7722 : 0x26282e) : 0x2c2f36,
        maxLife: isDebris ? 0.85 + Math.random() * 0.45 : 1.3 + Math.random() * 0.55,
        gravity: isDebris ? 13.0 : -0.6,
        emissive: isDebris && i % 3 === 0,
      });
    }
  }

  /**
   * Darkens/chars a wrecked vehicle's 3D meshes once when it explodes.
   */
  _charVehicleGroup(group) {
    if (!group || this._charredMeshes.has(group)) return;
    this._charredMeshes.add(group);
    group.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && m.color) {
          m.color.multiplyScalar(0.24);
        }
        if (m && m.emissive) {
          m.emissive.setHex(0x000000);
        }
      }
    });
  }

  /**
   * Emits stage-appropriate smoke/fire/ember particles for all damaged vehicles.
   */
  syncVehicles(vehicles = [], dt = 0.016) {
    const step = Math.min(0.06, Number(dt) || 0.016);
    const activeIds = new Set();

    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (!v || !v.damage) continue;
      const stage = v.damage.stage;
      if (stage === "intact") continue;

      activeIds.add(v.id);
      if (stage === "wrecked" && v.group) {
        this._charVehicleGroup(v.group);
      }

      const prevTimer = this._emitTimers.get(v.id) ?? 0;
      let timer = prevTimer - step;
      if (timer > 0) {
        this._emitTimers.set(v.id, timer);
        continue;
      }

      // Compute hood world position in front of vehicle center
      const fwdX = Math.sin(v.heading || 0);
      const fwdZ = Math.cos(v.heading || 0);
      const hoodDist = Math.max(0.75, (v.halfD ?? 1.45) * 0.52);
      const hx = v.x + fwdX * hoodDist + (Math.random() - 0.5) * 0.45;
      const hz = v.z + fwdZ * hoodDist + (Math.random() - 0.5) * 0.45;

      if (stage === "smoke") {
        timer = 0.14;
        this._spawnParticle({
          x: hx,
          y: 0.92,
          z: hz,
          vx: (Math.random() - 0.5) * 0.6,
          vy: 1.5 + Math.random() * 0.6,
          vz: (Math.random() - 0.5) * 0.6,
          size: 0.28,
          grow: 2.0,
          color: 0xbcc4ce,
          maxLife: 0.72,
        });
      } else if (stage === "heavy_smoke") {
        timer = 0.085;
        this._spawnParticle({
          x: hx,
          y: 0.95,
          z: hz,
          vx: (Math.random() - 0.5) * 0.9,
          vy: 1.9 + Math.random() * 0.8,
          vz: (Math.random() - 0.5) * 0.9,
          size: 0.36,
          grow: 2.3,
          color: 0x3b4048,
          maxLife: 0.9,
        });
        if (Math.random() < 0.38) {
          this._spawnParticle({
            x: hx,
            y: 0.85,
            z: hz,
            vx: (Math.random() - 0.5) * 2.2,
            vy: 2.4 + Math.random() * 1.4,
            vz: (Math.random() - 0.5) * 2.2,
            size: 0.12,
            grow: 0.4,
            color: 0xffa62b,
            maxLife: 0.32,
            gravity: 7,
            emissive: true,
          });
        }
      } else if (stage === "burning") {
        timer = 0.055;
        // Bright flickering fire cubes
        this._spawnParticle({
          x: hx,
          y: 0.95,
          z: hz,
          vx: (Math.random() - 0.5) * 1.1,
          vy: 2.2 + Math.random() * 1.4,
          vz: (Math.random() - 0.5) * 1.1,
          size: 0.38 + Math.random() * 0.18,
          grow: 0.45,
          color: Math.random() > 0.4 ? 0xff5e1a : 0xffd13b,
          maxLife: 0.36 + Math.random() * 0.14,
          emissive: true,
        });
        // Dark smoke plume above fire
        if (Math.random() < 0.7) {
          this._spawnParticle({
            x: hx,
            y: 1.35,
            z: hz,
            vx: (Math.random() - 0.5) * 1.0,
            vy: 2.4 + Math.random() * 0.8,
            vz: (Math.random() - 0.5) * 1.0,
            size: 0.44,
            grow: 2.4,
            color: 0x22252b,
            maxLife: 0.95,
          });
        }
      } else if (stage === "wrecked") {
        timer = 0.28;
        this._spawnParticle({
          x: v.x + (Math.random() - 0.5) * 0.9,
          y: 0.85,
          z: v.z + (Math.random() - 0.5) * 0.9,
          vx: (Math.random() - 0.5) * 0.5,
          vy: 1.2 + Math.random() * 0.5,
          vz: (Math.random() - 0.5) * 0.5,
          size: 0.38,
          grow: 2.2,
          color: 0x2a2d33,
          maxLife: 1.05,
        });
      }

      this._emitTimers.set(v.id, timer);
    }

    for (const key of this._emitTimers.keys()) {
      if (!activeIds.has(key)) this._emitTimers.delete(key);
    }
  }

  update(dt) {
    const step = Math.min(0.06, Number(dt) || 0);

    // Update particles
    for (let i = this._particles.length - 1; i >= 0; i--) {
      const p = this._particles[i];
      p.life += step;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        p.mesh.material.dispose();
        this._particles.splice(i, 1);
        continue;
      }
      const t = p.life / p.maxLife;
      p.vy -= p.gravity * step;
      p.mesh.position.x += p.vx * step;
      p.mesh.position.y = Math.max(p.minY, p.mesh.position.y + p.vy * step);
      p.mesh.position.z += p.vz * step;
      p.mesh.rotation.x += p.spin * step;
      p.mesh.rotation.y += p.spin * step;
      const s = p.baseSize * (1 + t * (p.grow - 1));
      p.mesh.scale.setScalar(Math.max(0.02, s));
      p.mesh.material.opacity = Math.max(0, 0.88 * (1 - t * t));
    }

    // Update expanding explosion fireballs & shockwave rings
    for (let i = this._explosions.length - 1; i >= 0; i--) {
      const ex = this._explosions[i];
      ex.life += step;
      if (ex.life >= ex.maxLife) {
        this.group.remove(ex.core);
        this.group.remove(ex.fireball);
        this.group.remove(ex.ring);
        ex.core.material.dispose();
        ex.fireball.material.dispose();
        ex.ring.material.dispose();
        this._explosions.splice(i, 1);
        continue;
      }
      const t = ex.life / ex.maxLife;
      const easeOut = 1 - (1 - t) * (1 - t);

      const coreScale = (0.6 + easeOut * 2.6) * ex.scaleBoost;
      ex.core.scale.setScalar(coreScale);
      ex.core.material.opacity = Math.max(0, 1 - t * 1.6);

      const fireScale = (0.9 + easeOut * 4.4) * ex.scaleBoost;
      ex.fireball.scale.setScalar(fireScale);
      ex.fireball.position.y = 0.9 + easeOut * 1.4;
      ex.fireball.material.opacity = Math.max(0, 0.9 * (1 - t));
      ex.fireball.material.color.setHex(t < 0.35 ? 0xff7b1f : t < 0.65 ? 0xd9341a : 0x3b302e);

      const ringScale = (0.8 + easeOut * 8.6) * ex.scaleBoost;
      ex.ring.scale.setScalar(ringScale);
      ex.ring.material.opacity = Math.max(0, 0.78 * (1 - t));
    }

    // Update expanding water splash foam rings
    for (let i = this._splashes.length - 1; i >= 0; i--) {
      const sp = this._splashes[i];
      sp.life += step;
      if (sp.life < 0) continue;
      if (sp.life >= sp.maxLife) {
        this.group.remove(sp.ring);
        sp.ring.material.dispose();
        this._splashes.splice(i, 1);
        continue;
      }
      const t = sp.life / sp.maxLife;
      const easeOut = 1 - (1 - t) * (1 - t);
      sp.ring.scale.setScalar((0.7 + easeOut * 4.6) * sp.scaleBoost);
      sp.ring.material.opacity = Math.max(0, 0.82 * (1 - t));
    }
  }

  dispose() {
    for (const p of this._particles) {
      this.group.remove(p.mesh);
      p.mesh.material.dispose();
    }
    this._particles.length = 0;
    for (const ex of this._explosions) {
      this.group.remove(ex.core);
      this.group.remove(ex.fireball);
      this.group.remove(ex.ring);
      ex.core.material.dispose();
      ex.fireball.material.dispose();
      ex.ring.material.dispose();
    }
    for (const sp of this._splashes) {
      this.group.remove(sp.ring);
      sp.ring.material.dispose();
    }
    this._splashes.length = 0;
    this._explosions.length = 0;
    this._boxGeo.dispose();
    this._sphereGeo.dispose();
    this._ringGeo.dispose();
    this.scene.remove(this.group);
  }
}
