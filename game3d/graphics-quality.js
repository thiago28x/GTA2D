// Profiles change rendering only: gameplay, simulation, and input are unaffected.
export const GRAPHICS_PROFILES = Object.freeze([
  Object.freeze({ id: "low", label: "Low", normalOutlines: false, shadows: false, stockCloseups: false,
    description: "Simpler stock cars and outlines. The default shadow mode is Off." }),
  Object.freeze({ id: "performance", label: "Performance", normalOutlines: false, shadows: true, stockCloseups: false,
    description: "Simpler stock cars and outlines. The default shadow mode is Sun shadows." }),
  Object.freeze({ id: "balanced", label: "Balanced", normalOutlines: true, shadows: true, stockCloseups: true,
    description: "Detailed stock cars and outlines." }),
]);

export const GRAPHICS_SETTINGS_KEY = "viceKeyGraphicsQualityV1";
export const PIXEL_SCALE_SETTINGS_KEY = "viceKeyPixelScaleV1";
export const SHADOW_MODE_SETTINGS_KEY = "viceKeyShadowModeV1";

export function normalizeShadowMode(value) {
  return value === "sun" || value === "contact" || value === "off" ? value : "auto";
}

export function resolveShadowMode(mode, profile) {
  return mode === "auto" ? (profile.shadows ? "sun" : "off") : mode;
}

export function normalizePixelScale(value) {
  if (value === 1 || value === "1") return 1;
  if (value === 3 || value === "3") return 3;
  return 2;
}

export function loadPixelScale(storage) {
  try { return normalizePixelScale(storage.getItem(PIXEL_SCALE_SETTINGS_KEY)); }
  catch { return 2; }
}

function graphicsProfileIndex(limit) {
  // High previously only differed from Balanced in pixel scale.
  return GRAPHICS_PROFILES.findIndex(({ id }) => id === (limit === "high" ? "balanced" : limit));
}

export function recommendedGraphics(touchDevice = false, deviceMemory) {
  return (touchDevice || (Number.isFinite(deviceMemory) && deviceMemory > 0 && deviceMemory <= 4))
    ? GRAPHICS_PROFILES[1] : GRAPHICS_PROFILES[2];
}

export function automaticGraphicsTarget(value, fallback = 60) {
  const fps = Number(value);
  return fps === 30 || fps === 60 ? fps : fallback;
}

export function loadGraphicsSettings(storage, defaults) {
  try {
    const stored = JSON.parse(storage.getItem(GRAPHICS_SETTINGS_KEY));
    if (!stored) return { ...defaults };
    return {
      limit: GRAPHICS_PROFILES[graphicsProfileIndex(stored.limit)]?.id ?? defaults.limit,
      auto: typeof stored.auto === "boolean" ? stored.auto : defaults.auto,
      target: automaticGraphicsTarget(stored.target, defaults.target),
    };
  } catch {
    return { ...defaults };
  }
}

export class GraphicsQualityManager {
  constructor(limit = "balanced", auto = true, target = 60) {
    this.setSettings(limit, auto, target);
  }

  setSettings(limit, auto, target = this.target) {
    let index = graphicsProfileIndex(limit);
    if (index < 0) index = 2;
    this.limit = GRAPHICS_PROFILES[index];
    this.limitIndex = this.activeIndex = index;
    this.auto = auto;
    this.target = automaticGraphicsTarget(target);
    this.resetEvidence();
    this.recoveryMs = 20_000;
    return this.profile;
  }

  get profile() {
    return GRAPHICS_PROFILES[this.activeIndex];
  }

  resetEvidence() {
    this.slowMs = this.fastMs = 0;
  }

  // Use delivered frame intervals, skip transitions/UI/blur, and give scenery
  // distance the first opportunity to save work when it is also automatic.
  sample({ fps, longFrameRatio = 0, elapsedMs, playing = true, allowReduction = true }) {
    if (!this.auto || !playing || !Number.isFinite(fps) || !Number.isFinite(elapsedMs) || elapsedMs <= 0 || elapsedMs > 1000) {
      this.resetEvidence();
      return null;
    }
    const target30 = this.target === 30;
    const slow = fps < (target30 ? 27 : 47) || (fps < (target30 ? 30 : 55) && longFrameRatio > 0.12);
    const fast = fps >= (target30 ? 29 : 57) && longFrameRatio <= 0.02;
    this.slowMs = slow && allowReduction ? this.slowMs + elapsedMs : 0;
    this.fastMs = fast ? this.fastMs + elapsedMs : 0;
    if (this.activeIndex > 0 && this.slowMs >= 2500) {
      this.activeIndex--;
    } else if (this.activeIndex < this.limitIndex && this.fastMs >= this.recoveryMs) {
      this.activeIndex++;
      this.recoveryMs = Math.min(120_000, this.recoveryMs * 2);
    } else {
      return null;
    }
    this.resetEvidence();
    return this.profile;
  }
}
