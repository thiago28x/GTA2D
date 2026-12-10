import * as THREE from "three";

const TAU = Math.PI * 2;
const NIGHT_START = 0.78;
const NIGHT_END = 0.24;

const SKY_KEYS = [
  [0.00, "#111a38"], // midnight
  [0.18, "#202b52"], // predawn
  [0.25, "#f2a16f"], // sunrise
  [0.34, "#73c8d0"], // morning
  [0.50, "#2bb5b8"], // noon
  [0.66, "#55b5bd"], // afternoon
  [0.75, "#e98562"], // sunset
  [0.83, "#31365f"], // dusk
  [1.00, "#111a38"],
];

const SUN_KEYS = [
  [0.00, "#586da8"],
  [0.18, "#7a8fc2"],
  [0.25, "#ffb16e"],
  [0.34, "#fff0cc"],
  [0.50, "#fff5d9"],
  [0.66, "#ffe7bb"],
  [0.75, "#ff985e"],
  [0.83, "#8392c5"],
  [1.00, "#586da8"],
];

const HEMI_SKY_KEYS = [
  [0.00, "#29385f"],
  [0.20, "#56658c"],
  [0.25, "#f5b58a"],
  [0.36, "#d5f0eb"],
  [0.50, "#e6f5f1"],
  [0.68, "#f2d5bb"],
  [0.75, "#e89b7a"],
  [0.84, "#4f5b86"],
  [1.00, "#29385f"],
];

const GROUND_KEYS = [
  [0.00, "#151c35"],
  [0.20, "#303956"],
  [0.25, "#785d68"],
  [0.36, "#777d91"],
  [0.50, "#777995"],
  [0.68, "#796b7a"],
  [0.75, "#704c5c"],
  [0.84, "#252d4b"],
  [1.00, "#151c35"],
];

function wrapTime(time) {
  return ((time % 1) + 1) % 1;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function colorAt(keys, time, target) {
  const t = wrapTime(time);
  for (let i = 0; i < keys.length - 1; i += 1) {
    const [start, startColor] = keys[i];
    const [end, endColor] = keys[i + 1];
    if (t <= end) {
      const amount = smoothstep((t - start) / (end - start));
      return target.set(startColor).lerp(new THREE.Color(endColor), amount);
    }
  }
  return target.set(keys[0][1]);
}

function getPhase(time) {
  if (time >= 0.20 && time <= 0.30) return "dawn";
  if (time >= 0.70 && time <= 0.80) return "sunset";
  return time < NIGHT_END || time > NIGHT_START ? "night" : "day";
}

/** Drives a continuous lighting cycle from normalized world time. */
export class DayNightController {
  constructor({ scene, sunLight, ambientLight, renderer, cycleSeconds = 1200 }) {
    this.scene = scene;
    this.sunLight = sunLight;
    this.ambientLight = ambientLight;
    this.renderer = renderer;
    this.cycleSeconds = Math.max(1, Number(cycleSeconds) || 1200);
    this.worldTime = 0;
    this.serverWorldTime = null;
    this.lamps = new Set();
    this.lampGlowColor = new THREE.Color("#ffc66b");
    this.sunBaseIntensity = sunLight?.intensity ?? 1;
    this.ambientBaseIntensity = ambientLight?.intensity ?? 1;
    this.backgroundColor = new THREE.Color();
    this.sunColor = new THREE.Color();
    this.hemisphereSkyColor = new THREE.Color();
    this.hemisphereGroundColor = new THREE.Color();
  }

  /** Set or correct the authoritative normalized time received from the server. */
  setWorldTime(time) {
    const value = Number(time);
    if (!Number.isFinite(value)) return;
    this.serverWorldTime = wrapTime(value);
  }

  /** Register a light or emissive mesh to glow during nighttime. */
  registerLamp(meshOrLight) {
    if (!meshOrLight || [...this.lamps].some((lamp) => lamp.object === meshOrLight)) return;

    if (meshOrLight.isLight || ("intensity" in meshOrLight && meshOrLight.color?.isColor)) {
      this.lamps.add({
        object: meshOrLight,
        baseIntensity: Number.isFinite(meshOrLight.intensity) ? meshOrLight.intensity : 1,
        isLight: true,
      });
      return;
    }

    const materials = (Array.isArray(meshOrLight.material)
      ? meshOrLight.material
      : [meshOrLight.material])
      .filter(Boolean)
      .map((material) => {
        const hasEmissive = Boolean(material.emissive?.isColor);
        return {
          material,
          baseEmissive: hasEmissive ? material.emissive.clone() : new THREE.Color("#fff0a6"),
          baseIntensity: Number.isFinite(material.emissiveIntensity) ? material.emissiveIntensity : 1,
          hasEmissive,
        };
      });
    if (materials.length) this.lamps.add({ object: meshOrLight, materials, isLight: false });
  }

  update(dt) {
    const elapsed = Math.max(0, Number(dt) || 0);
    if (this.serverWorldTime === null) {
      this.worldTime = wrapTime(this.worldTime + elapsed / this.cycleSeconds);
    } else {
      // Advance the server clock between snapshots, then gently correct snapshot drift.
      this.serverWorldTime = wrapTime(this.serverWorldTime + elapsed / this.cycleSeconds);
      let difference = this.serverWorldTime - this.worldTime;
      if (difference > 0.5) difference -= 1;
      if (difference < -0.5) difference += 1;
      const correction = 1 - Math.exp(-Math.max(elapsed, 1 / 60) * 2.5);
      this.worldTime = wrapTime(this.worldTime + difference * correction);
    }

    const time = this.worldTime;
    const daylight = smoothstep(THREE.MathUtils.clamp((Math.sin(TAU * (time - 0.25)) + 0.12) / 1.12, 0, 1));
    const isNight = time < NIGHT_END || time > NIGHT_START;

    if (this.scene) {
      colorAt(SKY_KEYS, time, this.backgroundColor);
      if (this.scene.background?.isColor) this.scene.background.copy(this.backgroundColor);
      else this.scene.background = this.backgroundColor.clone();
    }

    if (this.sunLight) {
      colorAt(SUN_KEYS, time, this.sunColor);
      this.sunLight.color.copy(this.sunColor);
      this.sunLight.intensity = this.sunBaseIntensity * (0.08 + daylight * 0.92);

      const solarAngle = TAU * (time - 0.25);
      this.sunLight.position.set(
        Math.cos(solarAngle) * 80,
        Math.sin(solarAngle) * 80,
        Math.sin(TAU * time) * 24,
      );
      if (this.sunLight.target?.position) this.sunLight.target.position.set(0, 0, 0);
      if (this.sunLight.shadow && "intensity" in this.sunLight.shadow) {
        this.sunLight.shadow.intensity = 0.12 + daylight * 0.88;
      }
    }

    if (this.ambientLight) {
      colorAt(HEMI_SKY_KEYS, time, this.hemisphereSkyColor);
      this.ambientLight.color?.copy(this.hemisphereSkyColor);
      if (this.ambientLight.groundColor?.isColor) {
        colorAt(GROUND_KEYS, time, this.hemisphereGroundColor);
        this.ambientLight.groundColor.copy(this.hemisphereGroundColor);
      }
      this.ambientLight.intensity = this.ambientBaseIntensity * (0.48 + daylight * 0.52);
    }

    const nightGlow = smoothstep(THREE.MathUtils.clamp((0.30 - daylight) / 0.30, 0, 1));
    for (const lamp of this.lamps) {
      if (lamp.isLight) {
        lamp.object.intensity = lamp.baseIntensity * (0.08 + nightGlow * 1.25);
      } else {
        for (const item of lamp.materials) {
          if (!item.material.emissive?.isColor) item.material.emissive = new THREE.Color("#fff0a6");
          item.material.emissive.copy(item.baseEmissive);
          item.material.emissive.lerp(this.lampGlowColor, nightGlow * 0.45);
          item.material.emissiveIntensity = item.baseIntensity * (item.hasEmissive ? 1 : 0.08) + nightGlow * 1.8;
        }
      }
    }

    return { worldTime: time, phase: getPhase(time), isNight };
  }
}
