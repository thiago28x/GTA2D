import * as THREE from "three";

const TAU = Math.PI * 2;
const SUNRISE = 4 * 60 + 3;
const SUNSET = 20 * 60 + 47;
const SUNRISE_TIME = SUNRISE / (24 * 60);
const SUNSET_TIME = SUNSET / (24 * 60);
const NIGHT_START = SUNSET_TIME;
const NIGHT_END = SUNRISE_TIME;

const SKY_KEYS = [
  [0.00, "#03040a"], // near-black midnight
  [0.06, "#070b1b"],
  [0.15, "#171b3b"], // pre-dawn blue hour
  [0.21, "#68365f"],
  [0.25, "#ff704f"], // sunrise
  [0.29, "#ffb56f"],
  [0.36, "#64c9d1"],
  [0.50, "#25b8c0"],
  [0.65, "#56c3c4"],
  [0.71, "#e64d80"],
  [0.75, "#ff653e"], // vivid 6 PM sunset
  [0.79, "#c33278"],
  [0.84, "#38234f"], // violet dusk
  [0.90, "#11172f"], // distinct blue hour
  [0.96, "#070a16"],
  [1.00, "#03040a"],
];

const SUN_KEYS = [
  [0.00, "#465184"],
  [0.16, "#9d6aab"],
  [0.22, "#ff745b"],
  [0.25, "#ff8b4d"],
  [0.30, "#ffd18d"],
  [0.40, "#fff2c8"],
  [0.56, "#fff5d6"],
  [0.68, "#ffc38b"],
  [0.72, "#ff7855"],
  [0.75, "#ff603c"],
  [0.80, "#ec4f87"],
  [0.86, "#8e80c5"],
  [1.00, "#465184"],
];

const HEMI_SKY_KEYS = [
  [0.00, "#10162d"],
  [0.16, "#39436e"],
  [0.22, "#dc6882"],
  [0.25, "#ffad75"],
  [0.34, "#b6e9e5"],
  [0.50, "#e8fff2"],
  [0.67, "#f4d2b5"],
  [0.72, "#f07179"],
  [0.75, "#ff9b66"],
  [0.82, "#765078"],
  [0.90, "#293452"],
  [1.00, "#10162d"],
];

const GROUND_KEYS = [
  [0.00, "#080b16"],
  [0.16, "#202743"],
  [0.22, "#684057"],
  [0.25, "#78505c"],
  [0.36, "#747b89"],
  [0.50, "#777d91"],
  [0.68, "#806578"],
  [0.75, "#784251"],
  [0.83, "#34243e"],
  [0.91, "#171d32"],
  [1.00, "#080b16"],
];

function wrapTime(time) {
  return ((time % 1) + 1) % 1;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function cycleDistance(time, point) {
  const distance = Math.abs(wrapTime(time) - point);
  return Math.min(distance, 1 - distance);
}

function gaussianAt(time, point, width) {
  const distance = cycleDistance(time, point) / width;
  return Math.exp(-0.5 * distance * distance);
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
    this.worldTime = 11 / 24;
    this.serverClock = null; // { skewMs, dayCycleSeconds, offsetSec }
    this.manualTime = null; // when non-null (dev override), clock locks to this normalized hour
    this.lamps = new Set();
    this.lampGlowColor = new THREE.Color("#ffc66b");
    this.sunBaseIntensity = sunLight?.intensity ?? 1;
    this.ambientBaseIntensity = ambientLight?.intensity ?? 1;
    this.backgroundColor = new THREE.Color();
    this.sunColor = new THREE.Color();
    this.hemisphereSkyColor = new THREE.Color();
    this.hemisphereGroundColor = new THREE.Color();
  }

  /** Sync with epoch-anchored server clock (zero drift, survives background tabs). */
  syncServerClock(clock) {
    if (!clock || !Number.isFinite(Number(clock.serverTime))) return;
    const dayCycleSeconds = Math.max(1, Number(clock.dayCycleSeconds) || this.cycleSeconds);
    const offsetSec = Number(clock.offsetSec) || 0;
    this.cycleSeconds = dayCycleSeconds;
    this.serverClock = {
      skewMs: Date.now() - Number(clock.serverTime),
      dayCycleSeconds,
      offsetSec,
    };
    if (this.manualTime === null) {
      this.worldTime = this._computeEpochTime();
    }
  }

  _computeEpochTime() {
    if (!this.serverClock) return this.worldTime;
    const { skewMs, dayCycleSeconds, offsetSec } = this.serverClock;
    const serverSec = (Date.now() - skewMs) / 1000 + offsetSec;
    const mod = ((serverSec % dayCycleSeconds) + dayCycleSeconds) % dayCycleSeconds;
    return mod / dayCycleSeconds;
  }

  /** Lock clock to a fixed hour (dev debugger) or pass null to follow the server clock. */
  setManualOverride(timeOrNull) {
    if (timeOrNull === null || timeOrNull === undefined) {
      this.manualTime = null;
      if (this.serverClock) this.worldTime = this._computeEpochTime();
      return;
    }
    const value = Number(timeOrNull);
    if (!Number.isFinite(value)) return;
    this.manualTime = wrapTime(value);
    this.worldTime = this.manualTime;
  }

  /** Backwards-compatible setter for direct world time updates. */
  setWorldTime(time) {
    const value = Number(time);
    if (!Number.isFinite(value)) return;
    this.worldTime = wrapTime(value);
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
    if (this.manualTime !== null) {
      this.worldTime = this.manualTime;
    } else if (this.serverClock) {
      this.worldTime = this._computeEpochTime();
    } else {
      this.worldTime = wrapTime(this.worldTime + elapsed / this.cycleSeconds);
    }

    const time = this.worldTime;
    const daylightProgress = (time - SUNRISE_TIME) / (SUNSET_TIME - SUNRISE_TIME);
    const solarHeight = daylightProgress >= 0 && daylightProgress <= 1
      ? Math.sin(Math.PI * daylightProgress)
      : -Math.sin(Math.PI * Math.min(1, Math.max(0, (time - SUNSET_TIME) / (1 - SUNSET_TIME + SUNRISE_TIME))));
    const daylight = smoothstep(THREE.MathUtils.clamp((solarHeight + 0.15) / 1.15, 0, 1));
    const dawnGlow = gaussianAt(time, SUNRISE_TIME, 0.055);
    const sunsetGlow = gaussianAt(time, SUNSET_TIME, 0.065);
    const twilight = Math.max(dawnGlow, sunsetGlow);
    const isNight = time < NIGHT_END || time > NIGHT_START;

    this.renderer?.setTimeOfDay?.(time);

    if (this.scene) {
      colorAt(SKY_KEYS, time, this.backgroundColor);
      if (this.scene.background?.isColor) this.scene.background.copy(this.backgroundColor);
      else this.scene.background = this.backgroundColor.clone();
    }

    if (this.sunLight) {
      colorAt(SUN_KEYS, time, this.sunColor);
      this.sunLight.color.copy(this.sunColor);
      this.sunLight.intensity = this.sunBaseIntensity * (0.035 + daylight * 0.82 + twilight * 0.34);

      const solarAngle = Math.PI * daylightProgress;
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
      this.ambientLight.intensity = this.ambientBaseIntensity * (0.32 + daylight * 0.56 + twilight * 0.18);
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
