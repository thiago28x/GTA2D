import * as THREE from "three";
import { buildRocketProjectileMesh } from "./weapon-models.js";

const HIT_MARKER_STYLE_ID = "turbo-hit-marker-styles";
const TRACER_LIFE = 0.12;
const MAX_TRACERS = 20;
const TRACER_PARTS = 5;
const MAX_IMPACT_SPARKS = 40;
const TRACER_AXIS = new THREE.Vector3(0, 0, 1);
const WARM_TRACER = new THREE.Color("#ffbf38");
const HOT_TRACER = new THREE.Color("#fff2ac");
const COLOR_ONLY_LAYER = 1; // PixelGameRenderer omits this layer from the black outline pass.

function ensureHitMarkerStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(HIT_MARKER_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = HIT_MARKER_STYLE_ID;
  style.textContent = `
    .shooting-reticle {
      position: fixed;
      left: 50%;
      top: 50%;
      width: 34px;
      height: 34px;
      transform: translate(-50%, -50%);
      pointer-events: none;
      z-index: 24;
      opacity: 0;
      transition: opacity 0.1s ease;
      --gap: 6px;
    }
    .shooting-reticle.visible {
      opacity: 0.85;
    }
    .shooting-reticle-dot {
      position: absolute;
      left: 50%;
      top: 50%;
      width: 3px;
      height: 3px;
      border-radius: 50%;
      background: #fff6d6;
      box-shadow: 0 0 4px rgba(0, 0, 0, 0.9);
      transform: translate(-50%, -50%);
    }
    .shooting-reticle-arm {
      position: absolute;
      background: rgba(255, 255, 255, 0.88);
      box-shadow: 0 0 3px rgba(0, 0, 0, 0.85);
      border-radius: 1px;
    }
    .shooting-reticle-arm.top {
      left: 50%; bottom: calc(50% + var(--gap));
      width: 2px; height: 7px; transform: translateX(-50%);
    }
    .shooting-reticle-arm.bottom {
      left: 50%; top: calc(50% + var(--gap));
      width: 2px; height: 7px; transform: translateX(-50%);
    }
    .shooting-reticle-arm.left {
      top: 50%; right: calc(50% + var(--gap));
      width: 7px; height: 2px; transform: translateY(-50%);
    }
    .shooting-reticle-arm.right {
      top: 50%; left: calc(50% + var(--gap));
      width: 7px; height: 2px; transform: translateY(-50%);
    }
    .shooting-reticle.melee .shooting-reticle-arm {
      display: none;
    }
    .shooting-reticle.melee .shooting-reticle-dot {
      width: 6px;
      height: 6px;
      background: rgba(246, 198, 103, 0.85);
      border: 1.5px solid rgba(255, 255, 255, 0.9);
    }
    .shooting-aim-lock {
      position: fixed;
      left: 0;
      top: 0;
      width: 19px;
      height: 19px;
      transform: translate(-50%, -50%);
      color: #ff414d;
      pointer-events: none;
      z-index: 23;
    }
    .shooting-aim-lock::before,
    .shooting-aim-lock::after {
      content: "";
      position: absolute;
      left: 50%;
      top: 50%;
      width: 19px;
      height: 2px;
      background: currentColor;
      box-shadow: 0 0 0 1px rgba(25, 0, 5, 0.85);
      transform: translate(-50%, -50%);
    }
    .shooting-aim-lock::after {
      transform: translate(-50%, -50%) rotate(90deg);
    }
    .shooting-hit-marker {
      position: fixed;
      left: 50%;
      top: 50%;
      width: 26px;
      height: 26px;
      transform: translate(-50%, -50%) scale(0.7);
      pointer-events: none;
      z-index: 25;
      opacity: 0;
      transition: transform 0.06s ease-out, opacity 0.08s ease-out;
    }
    .shooting-hit-marker.active {
      opacity: 1;
      transform: translate(-50%, -50%) scale(1.08);
    }
    .shooting-hit-marker::before,
    .shooting-hit-marker::after {
      content: "";
      position: absolute;
      left: 50%;
      top: 50%;
      width: 22px;
      height: 2.5px;
      background: #ff595e;
      box-shadow: 0 0 6px rgba(255, 89, 94, 0.85);
      border-radius: 2px;
    }
    .shooting-hit-marker.kill::before,
    .shooting-hit-marker.kill::after {
      background: #ffd166;
      box-shadow: 0 0 8px rgba(255, 209, 102, 0.95);
    }
    .shooting-hit-marker::before {
      transform: translate(-50%, -50%) rotate(45deg);
    }
    .shooting-hit-marker::after {
      transform: translate(-50%, -50%) rotate(-45deg);
    }
  `;
  document.head.appendChild(style);
}

function toVec3(point, defaultY = 1.05) {
  if (!point) return new THREE.Vector3(0, defaultY, 0);
  if (point.isVector3) return point.clone();
  return new THREE.Vector3(
    Number(point.x) || 0,
    point.y != null ? Number(point.y) : defaultY,
    Number(point.z) || 0
  );
}

/**
 * Manages transient 3D shooting & combat feedback:
 * - Muzzle flashes, smoke wisps, & brief flash point light
 * - Glowing tracer lines, flying brass shell casings, & impact sparks
 * - Melee slash swipe arcs for knife & baseball bat
 * - Physical flying RPG rockets with smoke trails & blast fireballs
 * - Dynamic crosshair reticle & hit/kill marker pop
 * - Decaying camera screen-shake offset { offsetX, offsetY }
 */
export class ShootingFxManager {
  constructor(scene = null, { parent = typeof document !== "undefined" ? document.body : null } = {}) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = "ShootingFX";
    if (this.scene) {
      this.scene.add(this.group);
    }

    this._flashGeo = new THREE.OctahedronGeometry(0.22, 0);
    this._sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    this._smokeGeo = new THREE.DodecahedronGeometry(0.18, 0);
    this._casingGeo = new THREE.BoxGeometry(0.032, 0.032, 0.075);
    this._blastGeo = new THREE.IcosahedronGeometry(0.65, 1);
    this._ringGeo = new THREE.RingGeometry(0.45, 0.72, 24);
    this._ringGeo.rotateX(-Math.PI / 2);

    this.flashes = [];
    this.tracers = [];
    this._tracerStamp = new THREE.Object3D();
    this._tracerColor = new THREE.Color();
    this._tracerMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.92,
        blending: THREE.AdditiveBlending, depthTest: true, depthWrite: false, toneMapped: false,
      }),
      MAX_TRACERS * TRACER_PARTS,
    );
    this._tracerMesh.name = "Warm tracer streaks";
    this._tracerMesh.layers.set(COLOR_ONLY_LAYER);
    this._tracerMesh.frustumCulled = false;
    this._tracerMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._tracerMesh.setColorAt(0, this._tracerColor);
    this._tracerMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this._tracerMesh.count = 0;
    this._tracerMesh.visible = false;
    this.group.add(this._tracerMesh);
    this.sparks = [];
    this.smoke = [];
    this.casings = [];
    this.slashes = [];
    this.rockets = [];
    this.blasts = [];

    this.shakeIntensity = 0;
    this.shakeTime = 0;
    this.shakeOffset = { offsetX: 0, offsetY: 0 };

    this.hitMarkerTimer = 0;
    this.hitMarkerEl = null;
    this.reticleEl = null;
    this.aimLockEl = null;

    if (typeof document !== "undefined" && parent) {
      ensureHitMarkerStyles();

      const lock = document.createElement("div");
      lock.className = "shooting-aim-lock";
      lock.hidden = true;
      lock.setAttribute("aria-hidden", "true");
      parent.appendChild(lock);
      this.aimLockEl = lock;

      const reticle = document.createElement("div");
      reticle.className = "shooting-reticle";
      reticle.setAttribute("aria-hidden", "true");
      reticle.innerHTML =
        `<span class="shooting-reticle-dot"></span>` +
        `<span class="shooting-reticle-arm top"></span>` +
        `<span class="shooting-reticle-arm bottom"></span>` +
        `<span class="shooting-reticle-arm left"></span>` +
        `<span class="shooting-reticle-arm right"></span>`;
      parent.appendChild(reticle);
      this.reticleEl = reticle;

      const el = document.createElement("div");
      el.className = "shooting-hit-marker";
      el.setAttribute("aria-hidden", "true");
      parent.appendChild(el);
      this.hitMarkerEl = el;
    }
  }

  setAimLock(point) {
    if (!this.aimLockEl) return;
    this.aimLockEl.hidden = !point;
    if (point) {
      this.aimLockEl.style.left = point.x + "px";
      this.aimLockEl.style.top = point.y + "px";
    }
  }

  setHitMarkerPosition(clientX, clientY) {
    if (!this.hitMarkerEl) return;
    this.hitMarkerEl.style.left = Number.isFinite(clientX) ? clientX + "px" : "50%";
    this.hitMarkerEl.style.top = Number.isFinite(clientY) ? clientY + "px" : "50%";
  }

  setReticlePosition(clientX, clientY) {
    if (!this.reticleEl) return;
    this.reticleEl.style.left = Number.isFinite(clientX) ? clientX + "px" : "50%";
    this.reticleEl.style.top = Number.isFinite(clientY) ? clientY + "px" : "50%";
  }

  setReticleState({ visible = false, spread = 2, isMelee = false } = {}) {
    if (!this.reticleEl) return;
    this.reticleEl.classList.toggle("visible", Boolean(visible));
    this.reticleEl.classList.toggle("melee", Boolean(isMelee));
    const gap = Math.max(4, Math.min(20, 4 + (Number(spread) || 0) * 1.15));
    this.reticleEl.style.setProperty("--gap", `${gap.toFixed(1)}px`);
  }

  triggerHitMarker(isKill = false) {
    this.hitMarkerTimer = isKill ? 0.24 : 0.16;
    if (this.hitMarkerEl) {
      this.hitMarkerEl.classList.toggle("kill", Boolean(isKill));
      this.hitMarkerEl.classList.add("active");
    }
  }

  addCameraShake(strength = 0.3) {
    if (strength > 0) {
      this.shakeIntensity = Math.min(1.4, Math.max(this.shakeIntensity, strength));
    }
  }

  /**
   * Spawns a brief curved slash arc for knife and baseball bat swings.
   */
  spawnMeleeSlash(origin, heading, { color = "#e5f0ff", radius = 1.15, swingAlt = 1 } = {}) {
    const pos = toVec3(origin, 0.92);
    const arcGeo = new THREE.RingGeometry(radius * 0.52, radius, 14, 1, -Math.PI * 0.36, Math.PI * 0.72);
    arcGeo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(arcGeo, mat);
    mesh.position.copy(pos);
    mesh.rotation.y = heading - Math.PI * 0.5;
    mesh.rotation.z = swingAlt > 0 ? 0.24 : -0.24;
    this.group.add(mesh);

    this.slashes.push({
      mesh,
      geo: arcGeo,
      mat,
      swingAlt,
      age: 0,
      life: 0.16,
    });
  }

  /**
   * Spawns a tiny tumbling brass/red shell casing ejecting to the right of the gun.
   */
  spawnShellCasing(origin, heading, { isShotgun = false } = {}) {
    if (this.casings.length > 36) return;
    const pos = toVec3(origin, 0.95);
    const mat = new THREE.MeshStandardMaterial({
      color: isShotgun ? 0xc8372d : 0xdcb452,
      roughness: 0.35,
      metalness: isShotgun ? 0.2 : 0.78,
    });
    const mesh = new THREE.Mesh(this._casingGeo, mat);
    mesh.position.copy(pos);
    if (isShotgun) mesh.scale.set(1.4, 1.4, 1.4);
    this.group.add(mesh);

    // Eject to character's right (-X in local => (-cosH, +sinH) in world)
    const rightX = -Math.cos(heading);
    const rightZ = Math.sin(heading);
    const speed = 1.8 + Math.random() * 1.4;
    this.casings.push({
      mesh,
      mat,
      vx: rightX * speed + (Math.random() - 0.5) * 0.6,
      vy: 1.7 + Math.random() * 1.2,
      vz: rightZ * speed + (Math.random() - 0.5) * 0.6,
      rx: (Math.random() - 0.5) * 24,
      ry: (Math.random() - 0.5) * 24,
      age: 0,
      life: 1.1,
    });
  }

  _spawnSmokePuff(pos, { scale = 0.7, life = 0.45, color = 0xcfd6de, opacity = 0.45, vy = 1.1 } = {}) {
    if (this.smoke.length > 60) return;
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this._smokeGeo, mat);
    mesh.position.copy(pos);
    mesh.scale.setScalar(scale);
    this.group.add(mesh);
    this.smoke.push({
      mesh,
      mat,
      vx: (Math.random() - 0.5) * 0.5,
      vy: vy + Math.random() * 0.4,
      vz: (Math.random() - 0.5) * 0.5,
      baseScale: scale,
      baseOpacity: opacity,
      age: 0,
      life,
    });
  }

  /**
   * Spawns a physical flying RPG rocket that detonates on impact or max range.
   */
  spawnRocket(projectile, muzzlePos, onDetonate = null) {
    const start = toVec3(muzzlePos || projectile.origin, 1.05);
    const built = buildRocketProjectileMesh();
    built.group.position.copy(start);
    built.group.rotation.y = projectile.heading;
    this.group.add(built.group);

    const light = new THREE.PointLight(0xff8c33, 3.2, 12, 2);
    light.position.copy(start);
    this.group.add(light);

    // Backblast smoke behind launcher
    const backPos = start.clone().addScaledVector(
      new THREE.Vector3(projectile.dir.x, 0, projectile.dir.z),
      -0.9
    );
    for (let i = 0; i < 4; i++) {
      this._spawnSmokePuff(backPos, { scale: 1.1 + i * 0.25, life: 0.55, color: 0xb8bec6, opacity: 0.5, vy: 1.3 });
    }

    this.addCameraShake(0.85);
    this.rockets.push({
      built,
      light,
      projectile,
      pos: start,
      traveled: 0,
      smokeAcc: 0,
      onDetonate,
    });
  }

  spawnExplosionFx(center, radius = 7.5) {
    const pos = toVec3(center, 0.7);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffa033,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const core = new THREE.Mesh(this._blastGeo, coreMat);
    core.position.copy(pos);
    this.group.add(core);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffe29a,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this._ringGeo, ringMat);
    ring.position.set(pos.x, 0.14, pos.z);
    this.group.add(ring);

    const light = new THREE.PointLight(0xff8c2b, 7.5, Math.max(18, radius * 3), 1.8);
    light.position.set(pos.x, pos.y + 1.2, pos.z);
    this.group.add(light);

    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2 + Math.random() * 0.4;
      const r = 0.6 + Math.random() * 1.4;
      this._spawnSmokePuff(
        new THREE.Vector3(pos.x + Math.cos(angle) * r, pos.y + 0.4, pos.z + Math.sin(angle) * r),
        { scale: 1.5 + Math.random() * 1.2, life: 0.95 + Math.random() * 0.45, color: 0x454952, opacity: 0.65, vy: 2.8 }
      );
    }

    this.addCameraShake(1.25);
    this.blasts.push({
      core,
      coreMat,
      ring,
      ringMat,
      light,
      maxRadius: Math.max(3.5, radius * 0.75),
      age: 0,
      life: 0.42,
    });
  }

  /**
   * Spawns visual feedback for one fired shot/pellet.
   * Accepts (origin, endPoint, hasHit) and optional 4th options bag.
   */
  spawnShot(origin, endPoint, hasHit = false, options = {}) {
    const start = toVec3(origin, 1.05);
    const end = toVec3(endPoint, 1.0);

    const flashStyle = options.muzzleFlash ?? "small";
    const showTracer = options.tracer !== false;
    const tracerColor = options.tracerColor || "#ffe394";
    const shakeStrength = Number.isFinite(options.shake) ? options.shake : 0.3;

    // 1. Muzzle flash + light + subtle smoke wisp
    if (flashStyle !== "none") {
      const baseScale = flashStyle === "large" ? 1.65 : flashStyle === "medium" ? 1.25 : 0.92;
      const mat = new THREE.MeshBasicMaterial({
        color: flashStyle === "large" ? 0xffb347 : 0xfff0a6,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this._flashGeo, mat);
      mesh.position.copy(start);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      mesh.scale.setScalar(baseScale);
      this.group.add(mesh);

      let light = null;
      if (this.flashes.length < 3) {
        light = new THREE.PointLight(0xffd27a, flashStyle === "large" ? 4.4 : 2.6, 10, 2);
        light.position.copy(start);
        this.group.add(light);
      }

      this.flashes.push({
        mesh,
        mat,
        light,
        age: 0,
        life: 0.065,
        baseScale,
      });

      this._spawnSmokePuff(start, {
        scale: flashStyle === "large" ? 0.95 : 0.5,
        life: 0.32,
        color: 0xd8dee6,
        opacity: 0.3,
        vy: 0.9,
      });
    }

    // 2. A short warm streak breaks into a handful of pixel-sized embers.
    if (showTracer) this._spawnTracer(start, end, tracerColor);

    // 3. Impact spark at endPoint when hitting a target or blocker
    if (hasHit || options.impact) {
      const sparkCount = Math.min(hasHit ? 4 : 2, MAX_IMPACT_SPARKS - this.sparks.length);
      for (let i = 0; i < sparkCount; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: hasHit ? 0xff8058 : 0xffdf9e,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
          toneMapped: false,
        });
        const mesh = new THREE.Mesh(this._sparkGeo, mat);
        mesh.layers.set(COLOR_ONLY_LAYER);
        mesh.position.copy(end);
        const angle = Math.random() * Math.PI * 2;
        const speed = 2.2 + Math.random() * 3.2;
        this.group.add(mesh);
        this.sparks.push({
          mesh,
          mat,
          vx: Math.cos(angle) * speed,
          vy: 1.8 + Math.random() * 2.5,
          vz: Math.sin(angle) * speed,
          age: 0,
          life: 0.18 + Math.random() * 0.08,
        });
      }
    }

    // 4. Hit marker reticle pop
    if (hasHit) {
      this.triggerHitMarker(Boolean(options.isKill));
    }

    // 5. Screen shake impulse
    this.addCameraShake(shakeStrength);
  }

  _spawnTracer(start, end, color) {
    const direction = end.clone().sub(start);
    const length = direction.length();
    if (!Number.isFinite(length) || length <= 0.2) return;
    direction.divideScalar(length);
    if (this.tracers.length === MAX_TRACERS) this.tracers.shift();
    this.tracers.push({
      start, direction, age: null,
      // The tracer is clipped to the hit result. Never draw a full-range laser.
      length: length - 0.035,
      side: new THREE.Vector3(-direction.z, 0, direction.x).normalize(),
      rotation: new THREE.Quaternion().setFromUnitVectors(TRACER_AXIS, direction),
      tint: new THREE.Color(color).lerp(WARM_TRACER, 0.28),
    });
  }

  _updateTracers(step) {
    const mesh = this._tracerMesh;
    if (!mesh.count && !this.tracers.length) return;
    let instance = 0;
    const stamp = this._tracerStamp;
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      // Guarantee one readable frame even when a shot lands between slow frames.
      tr.age = tr.age == null ? 0 : tr.age + step;
      const t = tr.age / TRACER_LIFE;
      if (t >= 1) {
        this.tracers.splice(i, 1);
        continue;
      }
      const span = Math.min(3.8, tr.length * 0.72);
      const head = Math.min(tr.length, 0.25 + span + t * Math.min(tr.length * 0.38, 4.2));
      const tail = head - Math.min(head, span * (1 - 0.58 * t));
      const width = 0.063 * (1 - 0.48 * t);
      const fade = (1 - t) * (1 - t * 0.44);
      stamp.quaternion.copy(tr.rotation);

      const join = tail + (head - tail) * 0.44;
      const writeStreak = (from, to, thickness, tint, strength) => {
        stamp.position.copy(tr.start).addScaledVector(tr.direction, (from + to) * 0.5);
        stamp.scale.set(thickness, thickness, to - from);
        this._writeTracerPart(instance++, tint, strength);
      };
      writeStreak(tail, join, width * 0.62, tr.tint, fade * 0.67);
      writeStreak(join, head, width, HOT_TRACER, fade);

      stamp.quaternion.identity();
      for (let j = 0; j < 3; j++) {
        const distance = Math.max(0, tail + (j - 1) * span * 0.19);
        const offset = (j % 2 ? -1 : 1) * (0.10 + 0.22 * t);
        stamp.position.copy(tr.start).addScaledVector(tr.direction, distance)
          .addScaledVector(tr.side, offset);
        stamp.position.y += (j === 1 ? 0.07 : -0.04) * (1 + t);
        stamp.scale.setScalar((0.052 + 0.007 * j) * (1 - 0.6 * t));
        this._writeTracerPart(instance++, j === 1 ? HOT_TRACER : tr.tint, fade * 0.82);
      }
    }
    mesh.count = instance;
    mesh.visible = instance > 0;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }

  _writeTracerPart(index, tint, strength) {
    this._tracerStamp.updateMatrix();
    this._tracerMesh.setMatrixAt(index, this._tracerStamp.matrix);
    this._tracerMesh.setColorAt(index, this._tracerColor.copy(tint).multiplyScalar(strength));
  }

  _checkRocketCollision(prevPos, nextPos, targets = []) {
    const dx = nextPos.x - prevPos.x;
    const dz = nextPos.z - prevPos.z;
    const segLen = Math.hypot(dx, dz);
    if (segLen < 1e-5) return null;
    const midX = (prevPos.x + nextPos.x) * 0.5;
    const midZ = (prevPos.z + nextPos.z) * 0.5;

    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (!t || t.inactive === true || t.dead === true) continue;
      const hitRadius = t.radius != null
        ? t.radius + 0.35
        : Math.max(t.halfW || 0.6, t.halfD || 0.6) + 0.35;
      const dist = Math.hypot(t.x - midX, t.z - midZ);
      if (dist <= hitRadius + segLen * 0.5) {
        return { x: nextPos.x, y: nextPos.y, z: nextPos.z, hitTarget: t };
      }
    }
    return null;
  }

  update(dt = 0, rocketTargets = null) {
    const step = Math.max(0, Math.min(0.1, Number(dt) || 0));

    // Update muzzle flashes
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.age += step;
      const t = f.age / f.life;
      if (t >= 1) {
        this.group.remove(f.mesh);
        f.mat.dispose();
        if (f.light) this.group.remove(f.light);
        this.flashes.splice(i, 1);
      } else {
        const inv = 1 - t;
        f.mesh.scale.setScalar(f.baseScale * (0.55 + inv * 0.65));
        f.mat.opacity = inv;
        if (f.light) f.light.intensity *= inv;
      }
    }

    this._updateTracers(step);

    // Update impact sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.age += step;
      const t = sp.age / sp.life;
      if (t >= 1) {
        this.group.remove(sp.mesh);
        sp.mat.dispose();
        this.sparks.splice(i, 1);
      } else {
        sp.vy -= 9.8 * step;
        sp.mesh.position.x += sp.vx * step;
        sp.mesh.position.y = Math.max(0.08, sp.mesh.position.y + sp.vy * step);
        sp.mesh.position.z += sp.vz * step;
        sp.mesh.scale.setScalar(1 - t * 0.7);
        sp.mat.opacity = 1 - t;
      }
    }

    // Update smoke puffs
    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const sm = this.smoke[i];
      sm.age += step;
      const t = sm.age / sm.life;
      if (t >= 1) {
        this.group.remove(sm.mesh);
        sm.mat.dispose();
        this.smoke.splice(i, 1);
      } else {
        sm.mesh.position.x += sm.vx * step;
        sm.mesh.position.y += sm.vy * step;
        sm.mesh.position.z += sm.vz * step;
        sm.mesh.scale.setScalar(sm.baseScale * (1 + t * 1.4));
        sm.mat.opacity = sm.baseOpacity * (1 - t);
      }
    }

    // Update tumbling shell casings
    for (let i = this.casings.length - 1; i >= 0; i--) {
      const c = this.casings[i];
      c.age += step;
      if (c.age >= c.life) {
        this.group.remove(c.mesh);
        c.mat.dispose();
        this.casings.splice(i, 1);
      } else {
        c.vy -= 11.5 * step;
        c.mesh.position.x += c.vx * step;
        c.mesh.position.y += c.vy * step;
        c.mesh.position.z += c.vz * step;
        if (c.mesh.position.y < 0.05) {
          c.mesh.position.y = 0.05;
          c.vy = -c.vy * 0.38;
          c.vx *= 0.65;
          c.vz *= 0.65;
        }
        c.mesh.rotation.x += c.rx * step;
        c.mesh.rotation.y += c.ry * step;
      }
    }

    // Update melee slash arcs
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const sl = this.slashes[i];
      sl.age += step;
      const t = sl.age / sl.life;
      if (t >= 1) {
        this.group.remove(sl.mesh);
        sl.geo.dispose();
        sl.mat.dispose();
        this.slashes.splice(i, 1);
      } else {
        sl.mesh.rotation.y += sl.swingAlt * step * 9.5;
        sl.mesh.scale.setScalar(0.85 + t * 0.45);
        sl.mat.opacity = (1 - t) * 0.72;
      }
    }

    // Update physical RPG rockets
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      const prevPos = r.pos.clone();
      const move = r.projectile.speed * step;
      r.pos.x += r.projectile.dir.x * move;
      r.pos.z += r.projectile.dir.z * move;
      r.traveled += move;

      r.built.group.position.copy(r.pos);
      r.light.position.copy(r.pos);
      if (r.built.flame) {
        r.built.flame.scale.setScalar(0.8 + Math.random() * 0.45);
      }

      r.smokeAcc += step;
      if (r.smokeAcc >= 0.025) {
        r.smokeAcc = 0;
        this._spawnSmokePuff(r.pos, { scale: 0.75, life: 0.48, color: 0xc2c8d0, opacity: 0.5, vy: 0.65 });
      }

      const targets = typeof rocketTargets === "function" ? rocketTargets() : rocketTargets;
      const hit = Array.isArray(targets) ? this._checkRocketCollision(prevPos, r.pos, targets) : null;
      if (hit || r.traveled >= r.projectile.range) {
        const impact = hit || { x: r.pos.x, y: r.pos.y, z: r.pos.z };
        this.group.remove(r.built.group);
        this.group.remove(r.light);
        r.built.dispose();
        this.rockets.splice(i, 1);

        this.addCameraShake(1.25);
        if (typeof r.onDetonate === "function") {
          r.onDetonate(impact, r.projectile);
        } else {
          this.spawnExplosionFx(impact, r.projectile.splashRadius);
        }
      }
    }

    // Update explosion fireballs & shockwave rings
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const b = this.blasts[i];
      b.age += step;
      const t = b.age / b.life;
      if (t >= 1) {
        this.group.remove(b.core);
        this.group.remove(b.ring);
        this.group.remove(b.light);
        b.coreMat.dispose();
        b.ringMat.dispose();
        this.blasts.splice(i, 1);
      } else {
        const ease = 1 - Math.pow(1 - t, 3);
        b.core.scale.setScalar(0.6 + ease * b.maxRadius * 0.55);
        b.coreMat.opacity = (1 - t) * 0.95;
        b.ring.scale.setScalar(0.5 + ease * b.maxRadius * 1.45);
        b.ringMat.opacity = (1 - t) * 0.8;
        b.light.intensity = 7.5 * (1 - t);
      }
    }

    // Update hit marker
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - step);
      if (this.hitMarkerTimer <= 0 && this.hitMarkerEl) {
        this.hitMarkerEl.classList.remove("active", "kill");
      }
    }

    // Update decaying screen shake
    if (this.shakeIntensity > 0.002) {
      this.shakeTime += step * 52;
      this.shakeIntensity *= Math.exp(-16 * step);
      const amp = this.shakeIntensity * 0.35;
      this.shakeOffset.offsetX = Math.sin(this.shakeTime * 1.7) * amp;
      this.shakeOffset.offsetY = Math.cos(this.shakeTime * 2.3) * amp;
    } else {
      this.shakeIntensity = 0;
      this.shakeOffset.offsetX = 0;
      this.shakeOffset.offsetY = 0;
    }
  }

  getShakeOffset() {
    return {
      offsetX: this.shakeOffset.offsetX,
      offsetY: this.shakeOffset.offsetY,
    };
  }

  destroy() {
    for (const f of this.flashes) {
      this.group.remove(f.mesh);
      f.mat.dispose();
      if (f.light) this.group.remove(f.light);
    }
    this.group.remove(this._tracerMesh);
    this._tracerMesh.geometry.dispose();
    this._tracerMesh.material.dispose();
    this._tracerMesh.dispose();
    for (const sp of this.sparks) {
      this.group.remove(sp.mesh);
      sp.mat.dispose();
    }
    for (const sm of this.smoke) {
      this.group.remove(sm.mesh);
      sm.mat.dispose();
    }
    for (const c of this.casings) {
      this.group.remove(c.mesh);
      c.mat.dispose();
    }
    for (const sl of this.slashes) {
      this.group.remove(sl.mesh);
      sl.geo.dispose();
      sl.mat.dispose();
    }
    for (const r of this.rockets) {
      this.group.remove(r.built.group);
      this.group.remove(r.light);
      r.built.dispose();
    }
    for (const b of this.blasts) {
      this.group.remove(b.core);
      this.group.remove(b.ring);
      this.group.remove(b.light);
      b.coreMat.dispose();
      b.ringMat.dispose();
    }
    this.flashes.length = 0;
    this.tracers.length = 0;
    this.sparks.length = 0;
    this.smoke.length = 0;
    this.casings.length = 0;
    this.slashes.length = 0;
    this.rockets.length = 0;
    this.blasts.length = 0;
    this._flashGeo.dispose();
    this._sparkGeo.dispose();
    this._smokeGeo.dispose();
    this._casingGeo.dispose();
    this._blastGeo.dispose();
    this._ringGeo.dispose();
    if (this.scene) {
      this.scene.remove(this.group);
    }
    if (this.hitMarkerEl && this.hitMarkerEl.parentNode) {
      this.hitMarkerEl.parentNode.removeChild(this.hitMarkerEl);
    }
    if (this.reticleEl && this.reticleEl.parentNode) {
      this.reticleEl.parentNode.removeChild(this.reticleEl);
    }
    this.aimLockEl?.remove();
    this.aimLockEl = null;
    this.hitMarkerEl = null;
    this.reticleEl = null;
  }
}
