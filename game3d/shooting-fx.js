import * as THREE from "three";

const HIT_MARKER_STYLE_ID = "turbo-hit-marker-styles";

function ensureHitMarkerStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(HIT_MARKER_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = HIT_MARKER_STYLE_ID;
  style.textContent = `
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
 * Manages transient 3D shooting feedback:
 * - Muzzle flashes & brief flash point light
 * - Glowing tracer lines & impact sparks
 * - Screen-space hit-marker reticle pop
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

    this._flashGeo = new THREE.OctahedronGeometry(0.24, 0);
    this._sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);

    this.flashes = [];
    this.tracers = [];
    this.sparks = [];

    this.shakeIntensity = 0;
    this.shakeTime = 0;
    this.shakeOffset = { offsetX: 0, offsetY: 0 };

    this.hitMarkerTimer = 0;
    this.hitMarkerEl = null;

    if (typeof document !== "undefined" && parent) {
      ensureHitMarkerStyles();
      const el = document.createElement("div");
      el.className = "shooting-hit-marker";
      el.setAttribute("aria-hidden", "true");
      parent.appendChild(el);
      this.hitMarkerEl = el;
    }
  }

  setReticlePosition(clientX, clientY) {
    if (!this.hitMarkerEl) return;
    if (Number.isFinite(clientX) && Number.isFinite(clientY)) {
      this.hitMarkerEl.style.left = `${clientX}px`;
      this.hitMarkerEl.style.top = `${clientY}px`;
    } else {
      this.hitMarkerEl.style.left = "50%";
      this.hitMarkerEl.style.top = "50%";
    }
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

    // 1. Muzzle flash
    if (flashStyle !== "none") {
      const baseScale = flashStyle === "large" ? 1.55 : flashStyle === "medium" ? 1.2 : 0.95;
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
        light = new THREE.PointLight(0xffd27a, flashStyle === "large" ? 4.0 : 2.5, 9, 2);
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
    }

    // 2. Tracer line
    if (showTracer && start.distanceToSquared(end) > 0.04) {
      const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
      const mat = new THREE.LineBasicMaterial({
        color: new THREE.Color(tracerColor),
        transparent: true,
        opacity: 0.92,
      });
      const line = new THREE.Line(geo, mat);
      this.group.add(line);
      this.tracers.push({
        line,
        geo,
        mat,
        age: 0,
        life: 0.085,
      });
    }

    // 3. Impact spark at endPoint when hitting a target or blocker
    if (hasHit || options.impact) {
      const sparkCount = hasHit ? 4 : 2;
      for (let i = 0; i < sparkCount; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: hasHit ? 0xff6b57 : 0xffdf9e,
          transparent: true,
          opacity: 0.95,
        });
        const mesh = new THREE.Mesh(this._sparkGeo, mat);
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
      this.hitMarkerTimer = 0.16;
      if (this.hitMarkerEl) {
        this.hitMarkerEl.classList.add("active");
      }
    }

    // 5. Screen shake impulse
    if (shakeStrength > 0) {
      this.shakeIntensity = Math.min(1.2, Math.max(this.shakeIntensity, shakeStrength));
    }
  }

  update(dt = 0) {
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

    // Update tracer lines
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.age += step;
      const t = tr.age / tr.life;
      if (t >= 1) {
        this.group.remove(tr.line);
        tr.geo.dispose();
        tr.mat.dispose();
        this.tracers.splice(i, 1);
      } else {
        tr.mat.opacity = (1 - t) * 0.9;
      }
    }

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

    // Update hit marker
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - step);
      if (this.hitMarkerTimer <= 0 && this.hitMarkerEl) {
        this.hitMarkerEl.classList.remove("active");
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
    for (const tr of this.tracers) {
      this.group.remove(tr.line);
      tr.geo.dispose();
      tr.mat.dispose();
    }
    for (const sp of this.sparks) {
      this.group.remove(sp.mesh);
      sp.mat.dispose();
    }
    this.flashes.length = 0;
    this.tracers.length = 0;
    this.sparks.length = 0;
    this._flashGeo.dispose();
    this._sparkGeo.dispose();
    if (this.scene) {
      this.scene.remove(this.group);
    }
    if (this.hitMarkerEl && this.hitMarkerEl.parentNode) {
      this.hitMarkerEl.parentNode.removeChild(this.hitMarkerEl);
    }
    this.hitMarkerEl = null;
  }
}
