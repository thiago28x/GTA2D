import * as THREE from "three";

const MAX_PARTICLES = 360;

const _cWhiteHot = new THREE.Color(0xfff7cc);
const _cOrange = new THREE.Color(0xff7a14);
const _cCrimson = new THREE.Color(0xd62812);
const _cCharcoal = new THREE.Color(0x252328);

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
    this._ringGeo = new THREE.RingGeometry(0.68, 1.0, 22);
    this._ringGeo.rotateX(-Math.PI * 0.5);
    this._discGeo = new THREE.CircleGeometry(1.0, 18);
    this._discGeo.rotateX(-Math.PI * 0.5);

    this._particles = [];
    this._explosions = [];
    this._scorches = [];
    this._splashes = [];
    this._emitTimers = new Map();

  }

  _spawnParticle({
    x,
    y,
    z,
    vx = 0,
    vy = 1.5,
    vz = 0,
    size = 0.3,
    scaleX = 1,
    scaleY = 1,
    scaleZ = 1,
    grow = 1.6,
    color = 0x8b929c,
    maxLife = 0.8,
    gravity = 0,
    drag = 0,
    bounce = 0,
    emissive = false,
    additive = false,
    minY = 0.08,
    priority = false,
  }) {
    if (this._particles.length >= MAX_PARTICLES) {
      if (!priority) return;
      const evictIdx = this._particles.findIndex((p) => !p.priority);
      const idx = evictIdx >= 0 ? evictIdx : 0;
      const old = this._particles[idx];
      this.group.remove(old.mesh);
      old.mesh.material.dispose();
      this._particles.splice(idx, 1);
    }
    const mat = emissive
      ? new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.95,
          ...(additive ? { blending: THREE.AdditiveBlending, depthWrite: false } : {}),
        })
      : new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.85 });
    const mesh = new THREE.Mesh(this._boxGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(size * scaleX, size * scaleY, size * scaleZ);
    mesh.rotation.set(Math.random() * 2, Math.random() * 2, Math.random() * 2);
    this.group.add(mesh);

    this._particles.push({
      mesh,
      vx,
      vy,
      vz,
      baseSize: size,
      scaleX,
      scaleY,
      scaleZ,
      grow,
      gravity,
      drag,
      bounce,
      life: 0,
      maxLife,
      minY,
      priority,
      spinX: (Math.random() - 0.5) * 6.5,
      spinY: (Math.random() - 0.5) * 6.5,
      spinZ: (Math.random() - 0.5) * 6.5,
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
   * Triggers a multi-stage low-poly pixel-art explosion: blinding flash core,
   * additive ground blast glow, multi-lobe billowing fireball & rising mushroom
   * cap, dual shockwave rings, temporary scorch mark, flying burning debris,
   * blazing sparks, and a lingering dark smoke plume.
   */
  triggerExplosion(x, z, radius = 10, groundY = 0, impactY = null) {
    const gy = Number.isFinite(groundY) ? groundY : 0;
    const blastY = Number.isFinite(impactY) ? impactY : gy;
    const scaleBoost = Math.max(0.78, Math.min(1.5, radius / 9.2));

    // 1. Instant blinding white-hot flash core (additive)
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flash = new THREE.Mesh(this._sphereGeo, flashMat);
    flash.position.set(x, blastY + 1.15, z);
    flash.scale.setScalar(0.8);
    this.group.add(flash);

    // 2. Additive ground flash glow pool (simulates flash lighting without PointLight shader recompiles)
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xffa030,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const glow = new THREE.Mesh(this._discGeo, glowMat);
    glow.position.set(x, gy + 0.11, z);
    glow.scale.setScalar(1.2);
    this.group.add(glow);

    // 3. Multi-lobe billowing fireball + rising mushroom crown (7 overlapping low-poly lobes)
    const lobes = [];
    const lobeCount = 7;
    for (let i = 0; i < lobeCount; i++) {
      const isCrown = i >= 5;
      const ang = isCrown
        ? (i - 5) * Math.PI + Math.random() * 0.9
        : (i / 5) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spread = isCrown ? 0.35 + Math.random() * 0.5 : 0.9 + Math.random() * 1.15;
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfff7cc,
        transparent: true,
        opacity: 0.96,
      });
      const mesh = new THREE.Mesh(this._sphereGeo, mat);
      mesh.position.set(x, blastY + (isCrown ? 1.3 : 0.85), z);
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      mesh.scale.setScalar(0.4);
      this.group.add(mesh);

      lobes.push({
        mesh,
        dirX: Math.cos(ang),
        dirZ: Math.sin(ang),
        spread: spread * scaleBoost,
        baseY: blastY + (isCrown ? 1.25 : 0.75),
        rise: (isCrown ? 4.4 + Math.random() * 1.5 : 1.7 + Math.random() * 1.2) * scaleBoost,
        maxScale: (isCrown ? 2.75 + Math.random() * 0.65 : 2.15 + Math.random() * 0.6) * scaleBoost,
        delay: isCrown ? 0.05 + (i - 5) * 0.04 : i * 0.014,
        maxLife: (isCrown ? 1.38 : 1.12) + Math.random() * 0.18,
        spinX: (Math.random() - 0.5) * 2.2,
        spinY: (Math.random() - 0.5) * 2.6,
      });
    }

    // 4. Primary hot shockwave ring + secondary outer dust/pressure ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffe38a,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this._ringGeo, ringMat);
    ring.position.set(x, gy + 0.16, z);
    ring.scale.setScalar(0.6);
    this.group.add(ring);

    const dustRingMat = new THREE.MeshBasicMaterial({
      color: 0xd0beaa,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const dustRing = new THREE.Mesh(this._ringGeo, dustRingMat);
    dustRing.position.set(x, gy + 0.12, z);
    dustRing.scale.setScalar(0.8);
    this.group.add(dustRing);

    this._explosions.push({
      x,
      z,
      gy,
      flash,
      glow,
      lobes,
      ring,
      dustRing,
      life: 0,
      maxLife: 1.56,
      scaleBoost,
    });

    // 5. Temporary charred ground scorch mark (capped at 12 active)
    if (this._scorches.length >= 12) {
      const oldest = this._scorches.shift();
      this.group.remove(oldest.mesh);
      oldest.mesh.material.dispose();
    }
    const scorchMat = new THREE.MeshBasicMaterial({
      color: 0x111216,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const scorch = new THREE.Mesh(this._discGeo, scorchMat);
    scorch.position.set(x, gy + 0.06, z);
    scorch.scale.setScalar(3.3 * scaleBoost);
    this.group.add(scorch);
    this._scorches.push({ mesh: scorch, life: 0, maxLife: 7.5 });

    // 6. Blazing high-speed radial sparks / hot embers (16)
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = (6.5 + Math.random() * 9.0) * scaleBoost;
      this._spawnParticle({
        x: x + Math.cos(ang) * 0.45,
        y: blastY + 0.8 + Math.random() * 0.7,
        z: z + Math.sin(ang) * 0.45,
        vx: Math.cos(ang) * spd,
        vy: (4.0 + Math.random() * 6.5) * scaleBoost,
        vz: Math.sin(ang) * spd,
        size: 0.16 + Math.random() * 0.12,
        scaleX: 0.65,
        scaleY: 0.65,
        scaleZ: 2.1,
        grow: 0.35,
        color: i % 3 === 0 ? 0xfff3a0 : i % 3 === 1 ? 0xffae2b : 0xff5a14,
        maxLife: 0.45 + Math.random() * 0.45,
        gravity: 16.5,
        drag: 1.6,
        bounce: 0.38,
        emissive: true,
        additive: true,
        minY: gy + 0.08,
        priority: true,
      });
    }

    // 7. Tumbling jagged car debris & flaming chunks (12)
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const spd = (3.4 + Math.random() * 7.2) * scaleBoost;
      const flaming = i % 3 === 0;
      this._spawnParticle({
        x: x + Math.cos(ang) * 0.55,
        y: blastY + 0.75 + Math.random() * 0.7,
        z: z + Math.sin(ang) * 0.55,
        vx: Math.cos(ang) * spd,
        vy: (6.0 + Math.random() * 6.2) * scaleBoost,
        vz: Math.sin(ang) * spd,
        size: 0.24 + Math.random() * 0.2,
        scaleX: 1.35 + Math.random() * 0.7,
        scaleY: 0.32 + Math.random() * 0.35,
        scaleZ: 0.85 + Math.random() * 0.6,
        grow: flaming ? 0.6 : 0.95,
        color: flaming ? 0xff6b1a : (i % 2 === 0 ? 0x1d1f26 : 0x3b3e47),
        maxLife: 1.05 + Math.random() * 0.55,
        gravity: 15.5,
        drag: 0.45,
        bounce: 0.32,
        emissive: flaming,
        minY: gy + 0.1,
        priority: true,
      });
    }

    // 8. Rising dark mushroom smoke column (12 billowing blocks)
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.5;
      const r = (0.35 + Math.random() * 1.45) * scaleBoost;
      const spd = (0.7 + Math.random() * 2.1) * scaleBoost;
      this._spawnParticle({
        x: x + Math.cos(ang) * r,
        y: blastY + 1.0 + Math.random() * 1.4,
        z: z + Math.sin(ang) * r,
        vx: Math.cos(ang) * spd,
        vy: (3.0 + Math.random() * 3.2) * scaleBoost,
        vz: Math.sin(ang) * spd,
        size: (0.72 + Math.random() * 0.55) * scaleBoost,
        grow: 2.8,
        color: i % 3 === 0 ? 0x1f2127 : i % 3 === 1 ? 0x2e3038 : 0x3e3b3f,
        maxLife: 1.55 + Math.random() * 0.85,
        gravity: -0.75,
        drag: 0.9,
        minY: gy + 0.2,
        priority: true,
      });
    }
  }

  /**
   * Darkens/chars a wrecked vehicle's 3D meshes once when it explodes.
   */
  _charVehicleGroup(v) {
    if (v.restorePaint) return;
    // Batched shells carry paint in vertex colors. Replace the shader input
    // entirely, leaving the shared buffers and original materials untouched.
    const soot = new THREE.MeshLambertMaterial({ color: 0x171514, side: THREE.DoubleSide });
    const originals = new Map();
    v.group.traverse(obj => {
      if (!obj.isMesh || !obj.material) return;
      originals.set(obj, obj.material);
      obj.material = Array.isArray(obj.material) ? obj.material.map(() => soot) : soot;
    });
    v.restorePaint = () => {
      for (const [mesh, material] of originals) mesh.material = material;
      soot.dispose();
      v.restorePaint = null;
    };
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
      if (v.restorePaint && stage !== "wrecked") v.restorePaint();
      if (stage === "intact") continue;

      activeIds.add(v.id);
      if (stage === "wrecked" && v.group) {
        this._charVehicleGroup(v);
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
        const airborne = v.bounceY > 0.08;
        const y = (v.group?.position.y ?? 0) + 0.85;
        timer = airborne ? 0.055 : 0.28;
        if (airborne) {
          this._spawnParticle({
            x: hx, y, z: hz, vx: 0, vy: 3.5, vz: 0,
            size: 0.72, grow: 0.3, color: 0xff6512, emissive: true, maxLife: 0.34,
          });
        }
        this._spawnParticle({
          x: v.x + (Math.random() - 0.5) * 0.9,
          y,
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
      if (p.drag > 0) {
        const damp = Math.exp(-p.drag * step);
        p.vx *= damp;
        p.vz *= damp;
      }
      p.vy -= p.gravity * step;
      p.mesh.position.x += p.vx * step;
      const nextY = p.mesh.position.y + p.vy * step;
      if (nextY <= p.minY) {
        p.mesh.position.y = p.minY;
        if (p.bounce > 0 && p.vy < -1.0) {
          p.vy = -p.vy * p.bounce;
          p.vx *= 0.68;
          p.vz *= 0.68;
        } else {
          p.vy = 0;
        }
      } else {
        p.mesh.position.y = nextY;
      }
      p.mesh.rotation.x += p.spinX * step;
      p.mesh.rotation.y += p.spinY * step;
      p.mesh.rotation.z += p.spinZ * step;
      const s = Math.max(0.02, p.baseSize * (1 + t * (p.grow - 1)));
      p.mesh.scale.set(s * p.scaleX, s * p.scaleY, s * p.scaleZ);
      p.mesh.material.opacity = Math.max(0, 0.92 * (1 - t * t));
    }

    // Update multi-stage explosions (flash, ground glow, multi-lobe fireball, dual rings)
    for (let i = this._explosions.length - 1; i >= 0; i--) {
      const ex = this._explosions[i];
      ex.life += step;
      if (ex.life >= ex.maxLife) {
        this.group.remove(ex.flash);
        this.group.remove(ex.glow);
        this.group.remove(ex.ring);
        this.group.remove(ex.dustRing);
        ex.flash.material.dispose();
        ex.glow.material.dispose();
        ex.ring.material.dispose();
        ex.dustRing.material.dispose();
        for (const lobe of ex.lobes) {
          this.group.remove(lobe.mesh);
          lobe.mesh.material.dispose();
        }
        this._explosions.splice(i, 1);
        continue;
      }

      // 1. Snappy blinding flash core (0 -> 0.28s)
      const flashT = Math.min(1, ex.life / 0.28);
      const flashEase = 1 - Math.pow(1 - flashT, 4);
      ex.flash.visible = flashT < 1;
      if (ex.flash.visible) {
        ex.flash.scale.setScalar((1.0 + flashEase * 3.8) * ex.scaleBoost);
        ex.flash.material.opacity = Math.max(0, 0.98 * (1 - flashT * flashT));
      }

      // 2. Ground blast glow pool (0 -> 0.58s)
      const glowT = Math.min(1, ex.life / 0.58);
      const glowEase = 1 - Math.pow(1 - glowT, 3);
      ex.glow.visible = glowT < 1;
      if (ex.glow.visible) {
        ex.glow.scale.setScalar((2.0 + glowEase * 7.2) * ex.scaleBoost);
        ex.glow.material.opacity = Math.max(0, 0.72 * Math.pow(1 - glowT, 1.5));
      }

      // 3. Multi-lobe billowing fireball -> crimson -> dark smoke
      for (let j = 0; j < ex.lobes.length; j++) {
        const lobe = ex.lobes[j];
        const age = ex.life - lobe.delay;
        if (age <= 0 || age >= lobe.maxLife) {
          lobe.mesh.visible = false;
          continue;
        }
        lobe.mesh.visible = true;
        const lt = age / lobe.maxLife;
        const burst = 1 - Math.pow(1 - lt, 3);
        const swell = 1 - Math.pow(1 - lt, 2);

        lobe.mesh.position.set(
          ex.x + lobe.dirX * lobe.spread * burst,
          lobe.baseY + lobe.rise * swell,
          ex.z + lobe.dirZ * lobe.spread * burst,
        );
        lobe.mesh.rotation.x += lobe.spinX * step;
        lobe.mesh.rotation.y += lobe.spinY * step;
        lobe.mesh.scale.setScalar(0.55 + burst * lobe.maxScale);

        const col = lobe.mesh.material.color;
        if (lt < 0.14) {
          col.copy(_cWhiteHot).lerp(_cOrange, lt / 0.14);
        } else if (lt < 0.36) {
          col.copy(_cOrange).lerp(_cCrimson, (lt - 0.14) / 0.22);
        } else if (lt < 0.62) {
          col.copy(_cCrimson).lerp(_cCharcoal, (lt - 0.36) / 0.26);
        } else {
          col.copy(_cCharcoal);
        }
        lobe.mesh.material.opacity = lt < 0.55
          ? 0.96
          : Math.max(0, 0.96 * (1 - (lt - 0.55) / 0.45));
      }

      // 4. Primary hot shockwave ring (0 -> 0.56s)
      const ringT = Math.min(1, ex.life / 0.56);
      const ringEase = 1 - Math.pow(1 - ringT, 3);
      ex.ring.visible = ringT < 1;
      if (ex.ring.visible) {
        ex.ring.scale.setScalar((0.9 + ringEase * 10.6) * ex.scaleBoost);
        ex.ring.material.color.copy(_cWhiteHot).lerp(_cOrange, Math.min(1, ringT * 1.5));
        ex.ring.material.opacity = Math.max(0, 0.9 * (1 - ringT));
      }

      // 5. Secondary outer dust/pressure ring (0.06s -> 0.92s)
      const dustAge = ex.life - 0.06;
      if (dustAge > 0 && dustAge < 0.86) {
        const dtNorm = dustAge / 0.86;
        const dustEase = 1 - Math.pow(1 - dtNorm, 2.5);
        ex.dustRing.visible = true;
        ex.dustRing.scale.setScalar((1.2 + dustEase * 12.2) * ex.scaleBoost);
        ex.dustRing.material.opacity = Math.max(0, 0.52 * (1 - dtNorm));
      } else {
        ex.dustRing.visible = false;
      }
    }

    // Update temporary ground scorch marks
    for (let i = this._scorches.length - 1; i >= 0; i--) {
      const sc = this._scorches[i];
      sc.life += step;
      if (sc.life >= sc.maxLife) {
        this.group.remove(sc.mesh);
        sc.mesh.material.dispose();
        this._scorches.splice(i, 1);
        continue;
      }
      const fadeStart = sc.maxLife - 2.5;
      if (sc.life > fadeStart) {
        sc.mesh.material.opacity = Math.max(0, 0.62 * (1 - (sc.life - fadeStart) / 2.5));
      }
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
      this.group.remove(ex.flash);
      this.group.remove(ex.glow);
      this.group.remove(ex.ring);
      this.group.remove(ex.dustRing);
      ex.flash.material.dispose();
      ex.glow.material.dispose();
      ex.ring.material.dispose();
      ex.dustRing.material.dispose();
      for (const lobe of ex.lobes) {
        this.group.remove(lobe.mesh);
        lobe.mesh.material.dispose();
      }
    }
    for (const sc of this._scorches) {
      this.group.remove(sc.mesh);
      sc.mesh.material.dispose();
    }
    for (const sp of this._splashes) {
      this.group.remove(sp.ring);
      sp.ring.material.dispose();
    }
    this._splashes.length = 0;
    this._scorches.length = 0;
    this._explosions.length = 0;
    this._boxGeo.dispose();
    this._sphereGeo.dispose();
    this._ringGeo.dispose();
    this._discGeo.dispose();
    this.scene.remove(this.group);
  }
}
