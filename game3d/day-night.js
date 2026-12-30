import * as THREE from "three";

const TAU = Math.PI * 2;
const SUNRISE = 4 * 60 + 3;
const SUNSET = 20 * 60 + 47;
const SUNRISE_TIME = SUNRISE / (24 * 60);
const SUNSET_TIME = SUNSET / (24 * 60);
const NIGHT_START = SUNSET_TIME;
const NIGHT_END = SUNRISE_TIME;

const SKY_ZENITH_KEYS = [
  [0.00, "#020308"], // near-black midnight
  [0.06, "#040714"],
  [0.15, "#0c1028"], // pre-dawn blue hour
  [0.21, "#2e1c4a"],
  [0.25, "#623a70"], // sunrise plum-violet zenith
  [0.29, "#3e85a8"],
  [0.36, "#2396b5"],
  [0.50, "#1187a6"], // rich tropical teal zenith
  [0.65, "#1f8eb0"],
  [0.71, "#4b2b6e"],
  [0.75, "#38205c"], // synthwave violet sunset zenith
  [0.79, "#241645"],
  [0.84, "#120e29"], // violet dusk
  [0.90, "#070b1c"], // distinct blue hour
  [0.96, "#03050e"],
  [1.00, "#020308"],
];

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

const SKY_HORIZON_KEYS = [
  [0.00, "#101730"], // subtle midnight coastal haze
  [0.06, "#162040"],
  [0.15, "#37305c"],
  [0.21, "#d86d78"],
  [0.25, "#ffd488"], // luminous sunrise peach-gold horizon
  [0.29, "#ffe8aa"],
  [0.36, "#c5f3e8"],
  [0.50, "#9cf0e6"], // bright coastal aqua mist
  [0.65, "#d4f2db"],
  [0.71, "#ffa66b"],
  [0.75, "#ffc46b"], // glowing tangerine sunset horizon
  [0.79, "#ff7a6b"],
  [0.84, "#7a3b69"],
  [0.90, "#253259"],
  [0.96, "#141d38"],
  [1.00, "#101730"],
];

const CLOUD_TOP_KEYS = [
  [0.00, "#2f3d66"],
  [0.15, "#465280"],
  [0.21, "#f0999d"],
  [0.25, "#ffe7a8"],
  [0.30, "#fff4d1"],
  [0.50, "#fffef7"],
  [0.67, "#fff4dc"],
  [0.72, "#ffbe9e"],
  [0.75, "#ffd494"],
  [0.80, "#d9779c"],
  [0.88, "#414e78"],
  [1.00, "#2f3d66"],
];

const CLOUD_MID_KEYS = [
  [0.00, "#1b2442"],
  [0.15, "#2d365c"],
  [0.21, "#b8647f"],
  [0.25, "#ffa078"],
  [0.31, "#f5d4b8"],
  [0.50, "#dcf6f5"],
  [0.67, "#e3ece8"],
  [0.72, "#e87895"],
  [0.75, "#f57688"],
  [0.80, "#9e497a"],
  [0.88, "#293354"],
  [1.00, "#1b2442"],
];

const CLOUD_SHADOW_KEYS = [
  [0.00, "#0c1024"],
  [0.15, "#191e3a"],
  [0.21, "#633559"],
  [0.25, "#8e446b"],
  [0.32, "#7daab8"],
  [0.50, "#6ebbc9"],
  [0.67, "#76a8ba"],
  [0.72, "#7d3d6b"],
  [0.75, "#693166"],
  [0.81, "#442654"],
  [0.89, "#161d36"],
  [1.00, "#0c1024"],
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

// Surface lighting is independent of sky, cloud and water colors.
const HEMI_SKY_KEYS = [
  [0, "#abb8ca"], [.17, "#a8b2c7"], [.25, "#f5dbcc"], [.34, "#e5eef1"],
  [.50, "#f4faf6"], [.67, "#f1e5d7"], [.75, "#f3d1b9"],
  [.86, "#aeb6cb"], [1, "#abb8ca"],
];

const WATER_DEEP_KEYS = [
  [0.00, "#080e24"],
  [0.15, "#111a3b"],
  [0.21, "#222959"],
  [0.25, "#26366b"],
  [0.32, "#197591"],
  [0.50, "#148c9e"],
  [0.66, "#1b7d94"],
  [0.72, "#2c2b66"],
  [0.75, "#282661"],
  [0.82, "#19193d"],
  [0.90, "#0d1430"],
  [1.00, "#080e24"],
];

const WATER_MID_KEYS = [
  [0.00, "#101b3b"],
  [0.15, "#1c2852"],
  [0.21, "#393a75"],
  [0.25, "#3d4d85"],
  [0.32, "#2fa3b0"],
  [0.50, "#24b3b8"],
  [0.66, "#2fa6b0"],
  [0.72, "#463c7d"],
  [0.75, "#423778"],
  [0.82, "#27234f"],
  [0.90, "#162145"],
  [1.00, "#101b3b"],
];

const WATER_SHOAL_KEYS = [
  [0.00, "#192a52"],
  [0.15, "#293b6e"],
  [0.21, "#5c4a7a"],
  [0.25, "#78608a"],
  [0.33, "#54c9c7"],
  [0.50, "#4ed4cc"],
  [0.66, "#54c4c2"],
  [0.72, "#755282"],
  [0.75, "#6e4778"],
  [0.82, "#393263"],
  [0.90, "#21315c"],
  [1.00, "#192a52"],
];

const WATER_CREST_KEYS = [
  [0.00, "#2b3e6e"],
  [0.15, "#44588a"],
  [0.21, "#a86985"],
  [0.25, "#f09b7d"],
  [0.33, "#8de3dc"],
  [0.50, "#7df0e6"],
  [0.66, "#8de0d8"],
  [0.72, "#e07d8e"],
  [0.75, "#f28e72"],
  [0.82, "#614980"],
  [0.90, "#354878"],
  [1.00, "#2b3e6e"],
];

const WATER_FOAM_KEYS = [
  [0.00, "#3a4f7a"],
  [0.15, "#5a6e99"],
  [0.21, "#d99ea6"],
  [0.25, "#ffd4b0"],
  [0.33, "#dcf7ee"],
  [0.50, "#e2faf2"],
  [0.66, "#dff5ec"],
  [0.72, "#f5b5b5"],
  [0.75, "#ffc7a6"],
  [0.82, "#7d6894"],
  [0.90, "#495d87"],
  [1.00, "#3a4f7a"],
];

const GROUND_KEYS = [
  [0, "#9298a5"], [.17, "#8f929b"], [.26, "#b2a397"], [.40, "#bdb9ae"],
  [.65, "#beb9ad"], [.75, "#b2a096"], [.87, "#888b97"], [1, "#9298a5"],
];

const HARBOR_HAZE = new THREE.Color("#9baab4");
const HARBOR_ZENITH = new THREE.Color("#68829b");

// Sky-matched hemisphere bounce targets for Enhanced visual mode (midday cool sky + sunset violet).
const VP_HEMI_DAY_SKY = new THREE.Color("#cde6ff");
const VP_HEMI_SUNSET_SKY = new THREE.Color("#e8a5c8");
const VP_HEMI_NIGHT_SKY = new THREE.Color("#7f96c8");
const VP_HEMI_DAY_GROUND = new THREE.Color("#8d99ad");
const VP_HEMI_SUNSET_GROUND = new THREE.Color("#6e4d82");
const VP_HEMI_NIGHT_GROUND = new THREE.Color("#525c7a");

// Dreamy tropical turquoise water lift for Enhanced mode (brighter aquamarine shallows & teal open sea).
const VP_WATER_SHOAL = new THREE.Color("#72f8ef");
const VP_WATER_MID = new THREE.Color("#29d6dc");
const VP_WATER_DEEP = new THREE.Color("#1ba8c0");
const VP_WATER_CREST = new THREE.Color("#b4fff6");
const VP_WATER_FOAM = new THREE.Color("#f6fffe");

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

// Sample the same clear midday palette without changing the simulation clock.
export function noonSkyAtmosphere() {
  const noon = keys => colorAt(keys, .5, new THREE.Color());
  return {
    zenithColor: noon(SKY_ZENITH_KEYS), midColor: noon(SKY_KEYS),
    horizonColor: noon(SKY_HORIZON_KEYS), sunColor: noon(SUN_KEYS),
    sunDir: new THREE.Vector3(0, 1, 0), sunIntensity: .9,
    cloudTopColor: noon(CLOUD_TOP_KEYS), cloudMidColor: noon(CLOUD_MID_KEYS),
    cloudShadowColor: noon(CLOUD_SHADOW_KEYS),
  };
}

function getPhase(time) {
  if (time >= 0.20 && time <= 0.30) return "dawn";
  if (time >= 0.70 && time <= 0.80) return "sunset";
  return time < NIGHT_END || time > NIGHT_START ? "night" : "day";
}

/** Drives a continuous lighting cycle from normalized world time. */
export class DayNightController {
  constructor({ scene, sunLight, ambientLight, renderer, skyWeather = null, waterSystem = null, cycleSeconds = 1200 }) {
    this.scene = scene;
    this.sunLight = sunLight;
    this.ambientLight = ambientLight;
    this.renderer = renderer;
    this.skyWeather = skyWeather;
    this.waterSystem = waterSystem;
    this.cycleSeconds = Math.max(1, Number(cycleSeconds) || 1200);
    this.worldTime = 11 / 24;
    this.serverClock = null; // { skewMs, dayCycleSeconds, offsetSec }
    this.manualTime = null; // when non-null (dev override), clock locks to this normalized hour
    this.lamps = new Set();
    this.lampGlowColor = new THREE.Color("#ffc66b");
    this.sunBaseIntensity = sunLight?.intensity ?? 1;
    this.ambientBaseIntensity = ambientLight?.intensity ?? 1;
    this.backgroundColor = new THREE.Color();
    this.sceneSkyBackground = new THREE.Color();
    this.zenithColor = new THREE.Color();
    this.horizonColor = new THREE.Color();
    this.sunColor = new THREE.Color();
    this.hemisphereSkyColor = new THREE.Color();
    this.hemisphereGroundColor = new THREE.Color();
    this.cloudTopColor = new THREE.Color();
    this.cloudMidColor = new THREE.Color();
    this.cloudShadowColor = new THREE.Color();
    this.waterDeepColor = new THREE.Color();
    this.waterMidColor = new THREE.Color();
    this.waterShoalColor = new THREE.Color();
    this.waterCrestColor = new THREE.Color();
    this.waterFoamColor = new THREE.Color();
    this._sunDir = new THREE.Vector3();
  }

  setWaterSystem(waterSystem) {
    this.waterSystem = waterSystem;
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

  update(dt, backgroundOverride = null, outdoors = true) {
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
    const harbor = this.scenePalette === "harbor";
    // Mission Studio preview overrides only the atmosphere, not gameplay.
    const previewHaze = this.previewSky === "hazy" ? .56 : 0;
    const coastalHaze = Math.max(previewHaze, harbor ? Math.min(.53,daylight*.52+twilight*.24) : 0);

    this.renderer?.setTimeOfDay?.(time);
    colorAt(SKY_HORIZON_KEYS, time, this.horizonColor);
    if (coastalHaze) this.horizonColor.lerp(HARBOR_HAZE, coastalHaze);
    this.renderer?.setHorizonColor?.(this.horizonColor);

    if (this.scene) {
      colorAt(SKY_KEYS, time, this.backgroundColor);
      if (coastalHaze) this.backgroundColor.lerp(HARBOR_HAZE, coastalHaze * .74);
      // Never overwrite a room's backdrop with the outdoor clock color.
      this.sceneSkyBackground.copy(this.backgroundColor);
      this.scene.background = backgroundOverride ?? this.sceneSkyBackground;
    }

    if (outdoors && this.skyWeather) {
      colorAt(SKY_ZENITH_KEYS, time, this.zenithColor);
      if (coastalHaze) this.zenithColor.lerp(HARBOR_ZENITH, coastalHaze * .84);
      colorAt(SUN_KEYS, time, this.sunColor);
      colorAt(CLOUD_TOP_KEYS, time, this.cloudTopColor);
      colorAt(CLOUD_MID_KEYS, time, this.cloudMidColor);
      colorAt(CLOUD_SHADOW_KEYS, time, this.cloudShadowColor);

      const skySolarAngle = TAU * (time - 0.25);
      this._sunDir.set(
        Math.cos(skySolarAngle),
        Math.sin(skySolarAngle),
        Math.sin(TAU * time) * 0.30,
      ).normalize();

      const nightAmount = (1 - daylight) * (1 - twilight * 0.75);
      const sunIntensity = THREE.MathUtils.clamp(daylight * 0.9 + twilight * 0.85, 0, 1);

      this.skyWeather.setAtmosphere({
        zenithColor: this.zenithColor,
        midColor: this.backgroundColor,
        horizonColor: this.horizonColor,
        sunColor: this.sunColor,
        sunDir: this._sunDir,
        sunIntensity,
        twilight,
        nightAmount,
        cloudTopColor: this.cloudTopColor,
        cloudMidColor: this.cloudMidColor,
        cloudShadowColor: this.cloudShadowColor,
        cloudOpacity: this.previewSky === "clear" ? 0 : 0.94 - nightAmount * 0.16,
      });

      if (this.waterSystem) {
        const enhancedWater = this.renderer?.visualPolish === "enhanced";
        colorAt(WATER_DEEP_KEYS, time, this.waterDeepColor);
        colorAt(WATER_MID_KEYS, time, this.waterMidColor);
        colorAt(WATER_SHOAL_KEYS, time, this.waterShoalColor);
        colorAt(WATER_CREST_KEYS, time, this.waterCrestColor);
        colorAt(WATER_FOAM_KEYS, time, this.waterFoamColor);

        if (enhancedWater) {
          const dayLift = daylight * (1 - twilight * 0.45);
          this.waterShoalColor.lerp(VP_WATER_SHOAL, dayLift * 0.62);
          this.waterMidColor.lerp(VP_WATER_MID, dayLift * 0.56);
          this.waterDeepColor.lerp(VP_WATER_DEEP, dayLift * 0.54);
          this.waterCrestColor.lerp(VP_WATER_CREST, dayLift * 0.50);
          this.waterFoamColor.lerp(VP_WATER_FOAM, dayLift * 0.55);
        }

        this.waterSystem.setAtmosphere({
          deepColor: this.waterDeepColor,
          midColor: this.waterMidColor,
          shoalColor: this.waterShoalColor,
          crestColor: this.waterCrestColor,
          foamColor: this.waterFoamColor,
          skyMidColor: this.backgroundColor,
          horizonColor: this.horizonColor,
          sunColor: this.sunColor,
          sunDir: this._sunDir,
          sunIntensity,
          twilight,
          nightAmount,
          enhanced: enhancedWater,
        });
      }
    }

    const enhanced = this.renderer?.visualPolish === "enhanced";
    const nightAmount = (1 - daylight) * (1 - twilight * 0.75);

    if (this.sunLight) {
      colorAt(SUN_KEYS, time, this.sunColor);
      this.sunLight.color.copy(this.sunColor);
      const sunScale = enhanced ? (1.16 + twilight * 0.12) : 1.0;
      this.sunLight.intensity = this.sunBaseIntensity * (0.035 + daylight * 0.82 + twilight * 0.34) * sunScale;

      const solarAngle = Math.PI * daylightProgress;
      this.sunLight.position.set(
        Math.cos(solarAngle) * 80,
        Math.sin(solarAngle) * 80,
        Math.sin(TAU * time) * 24,
      );
      if (this.sunLight.target?.position) this.sunLight.target.position.set(0, 0, 0);
      if (this.sunLight.shadow && "intensity" in this.sunLight.shadow) {
        this.sunLight.shadow.intensity = enhanced
          ? (0.20 + daylight * 0.80)
          : (0.12 + daylight * 0.88);
      }
    }

    if (this.ambientLight) {
      colorAt(HEMI_SKY_KEYS, time, this.hemisphereSkyColor);
      if (enhanced) {
        this.hemisphereSkyColor.lerp(VP_HEMI_DAY_SKY, daylight * 0.45);
        this.hemisphereSkyColor.lerp(VP_HEMI_SUNSET_SKY, twilight * 0.52);
        this.hemisphereSkyColor.lerp(VP_HEMI_NIGHT_SKY, nightAmount * 0.40);
      }
      this.ambientLight.color?.copy(this.hemisphereSkyColor);
      if (this.ambientLight.groundColor?.isColor) {
        colorAt(GROUND_KEYS, time, this.hemisphereGroundColor);
        if (enhanced) {
          this.hemisphereGroundColor.lerp(VP_HEMI_DAY_GROUND, daylight * 0.55);
          this.hemisphereGroundColor.lerp(VP_HEMI_SUNSET_GROUND, twilight * 0.65);
          this.hemisphereGroundColor.lerp(VP_HEMI_NIGHT_GROUND, nightAmount * 0.45);
        }
        this.ambientLight.groundColor.copy(this.hemisphereGroundColor);
      }
      const hemiScale = enhanced ? (0.82 + nightAmount * 0.16) : 1.0;
      this.ambientLight.intensity = this.ambientBaseIntensity * (1.06 + daylight * 0.14) * hemiScale;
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
