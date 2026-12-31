import { DrawDistanceManager } from "./culling.js";
import { VISUAL_POLISH_SETTINGS_KEY, normalizeVisualPolishMode } from "./visual-polish.js";
import {
  GRAPHICS_SETTINGS_KEY, PIXEL_SCALE_SETTINGS_KEY, SHADOW_MODE_SETTINGS_KEY, GraphicsQualityManager,
  loadGraphicsSettings, loadPixelScale, normalizePixelScale, normalizeShadowMode, recommendedGraphics, resolveShadowMode,
} from "./graphics-quality.js";

const CAMERA_KEY = "viceKeyCameraSettingsV3";
const DRAW_DISTANCE_KEY = "viceKeyDrawDistanceV1";
const AUTO_DISTANCE_KEY = "viceKeyAutoDrawDistanceV1";
export const DEFAULT_CAMERA_SETTINGS = Object.freeze({
  followSpeed: 2.2, drivingViewHeight: 7.5, walkingViewHeight: 6.2, bicycleViewHeight: 5,
  drivingTilt: 13, walkingTilt: 10, mobileAutoFollow: true,
});
// Wider ranges are for loopback testing only, never enabled by admin or a query parameter.
const PRODUCTION_DISTANCE_LIMITS = Object.freeze({ walkingViewHeight: 8, drivingViewHeight: 14, bicycleViewHeight: 14 });
const LOCAL_DISTANCE_LIMITS = Object.freeze({ walkingViewHeight: 30, drivingViewHeight: 50, bicycleViewHeight: 50 });
const LOOPBACK_CAMERA_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
export function cameraDistanceLimits(hostname = globalThis.location?.hostname ?? "") {
  return LOOPBACK_CAMERA_HOSTS.has(hostname) ? LOCAL_DISTANCE_LIMITS : PRODUCTION_DISTANCE_LIMITS;
}
const CAMERA_CONTROLS = [
  ["followSpeed", "cameraSpeed", 0.2, 5, 1, "x"],
  ["drivingViewHeight", "drivingCameraPosition", 4, 14, 1, " m"],
  ["bicycleViewHeight", "bicycleCameraPosition", 3.5, 14, 1, " m"],
  ["drivingTilt", "drivingCameraTilt", 8, 45, 0, "°"],
  ["walkingViewHeight", "walkingCameraPosition", 2.5, 8, 1, " m"],
  ["walkingTilt", "walkingCameraTilt", 8, 45, 0, "°"],
];

function browserStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}

export function normalizeCameraSettings(raw, hostname) {
  const settings = { ...DEFAULT_CAMERA_SETTINGS };
  const limits = cameraDistanceLimits(hostname);
  for (const [key, , min, max] of CAMERA_CONTROLS) {
    if (!Number.isFinite(raw?.[key])) continue;
    let value = raw[key];
    // Match the real slider increments, so scrolling and the menu display the same distance.
    if (Object.hasOwn(limits, key)) {
      const unit = key === "walkingViewHeight" ? 10 : 2;
      value = Math.round(value * unit) / unit;
    }
    settings[key] = Math.max(min, Math.min(limits[key] ?? max, value));
  }
  if (typeof raw?.mobileAutoFollow === "boolean") settings.mobileAutoFollow = raw.mobileAutoFollow;
  return settings;
}

/** Persisted renderer preferences plus the game settings controls. The live
 * frame loop reads profiles and updates visibility through this controller. */
export function createRenderSettings({
  document, isTouchDevice, deviceMemory, storage = browserStorage(), translate = text => text, missionStudio = false, hostname = globalThis.location?.hostname ?? "",
}) {
  const byId = id => document.getElementById(id);
  const read = key => { try { return storage?.getItem(key) ?? null; } catch { return null; } };
  const write = (key, value) => { if (missionStudio) return; try { storage?.setItem(key, value); } catch { /* keep session changes */ } };
  const suggested = recommendedGraphics(isTouchDevice, deviceMemory);
  const conservative = suggested.id === "performance";
  const graphicsDefaults = { limit: suggested.id, auto: true, target: conservative ? 30 : 60 };
  const saved = missionStudio ? { limit: "low", auto: false, target: 60 } : loadGraphicsSettings(storage, graphicsDefaults);
  const graphicsQuality = new GraphicsQualityManager(saved.limit, saved.auto, saved.target);
  let shadowMode = missionStudio ? "auto" : normalizeShadowMode(read(SHADOW_MODE_SETTINGS_KEY));
  let visualPolish = missionStudio ? "classic" : normalizeVisualPolishMode(read(VISUAL_POLISH_SETTINGS_KEY));
  const pixelScale = missionStudio ? 3 : loadPixelScale(storage);
  const drawDistance = new DrawDistanceManager(missionStudio ? 0 : (read(DRAW_DISTANCE_KEY) ?? (conservative ? 1 : 2)), { staticWindowMeters: 8 });

  function bindRenderer(renderer, { setAnimatedPools, makeContactShadows, hdCarsEnabled, setHdCarsEnabled }) {
    let contacts;
    const drawDistanceInput = byId("drawDistance");
    const autoDrawDistance = byId("autoDrawDistance");
    const drawDistanceOutput = byId("drawDistanceValue");
    const graphicsInput = byId("graphicsQuality");
    const autoGraphics = byId("autoGraphicsQuality");
    const frameTarget = byId("graphicsFrameTarget");
    const pixelInput = byId("pixelScale");
    const pixelOutput = byId("pixelScaleValue");
    const shadowInput = byId("shadowMode");
    const visualPolishInput = byId("visualPolish");
    const hdToggle = byId("hdCarsToggle");
    const mobileAutoFollow = byId("mobileAutoFollow");

    let cameraSettings;
    const cameraReadouts = [];
    const distanceLimits = cameraDistanceLimits(hostname);
    try {
      const saved = read(CAMERA_KEY);
      const raw = JSON.parse(saved ?? read("viceKeyCameraSettingsV2") ?? "{}");
      // V2 saved every field even if only the follow toggle changed.
      if (saved == null && raw) {
        const oldDefaults = { drivingViewHeight: 10.5, walkingViewHeight: 6.2, drivingTilt: 18, walkingTilt: 21 };
        for (const [key, value] of Object.entries(oldDefaults)) {
          if (raw[key] === value) delete raw[key];
        }
      }
      cameraSettings = normalizeCameraSettings(raw, hostname);
    }
    catch { cameraSettings = normalizeCameraSettings(null, hostname); }
    function updateCamera(changes = null) {
      if (changes) cameraSettings = normalizeCameraSettings({ ...cameraSettings, ...changes }, hostname);
      renderer.setCameraSettings(cameraSettings);
      for (const show of cameraReadouts) show();
      if (changes) write(CAMERA_KEY, JSON.stringify(cameraSettings));
    }
    // Wheel input, menu sliders and storage all use the same setting.
    renderer.onCameraDistanceChange = updateCamera;
    updateCamera();
    if (mobileAutoFollow) {
      mobileAutoFollow.checked = cameraSettings.mobileAutoFollow;
      mobileAutoFollow.addEventListener("change", () => updateCamera({ mobileAutoFollow: mobileAutoFollow.checked }));
    }
    for (const [key, id, min, max, precision, unit] of CAMERA_CONTROLS) {
      const control = byId(id), output = byId(id + "Value");
      if (!control) continue;
      control.min = String(min);
      control.max = String(distanceLimits[key] ?? max);
      const show = () => {
        control.value = String(cameraSettings[key]);
        if (output) output.value = cameraSettings[key].toFixed(precision) + unit;
      };
      cameraReadouts.push(show);
      show();
      control.addEventListener("input", () => updateCamera({ [key]: Number(control.value) }));
    }

    drawDistanceInput.value = String(drawDistance.limit.id);
    // The persisted ceiling remains user-owned; automatic changes are session-only.
    autoDrawDistance.checked = !missionStudio && read(AUTO_DISTANCE_KEY) !== "false";
    function applyDrawDistance(preset) {
      renderer.setDrawDistance(preset);
      const { limit } = drawDistance;
      const auto = autoDrawDistance.checked;
      byId("drawDistanceLabel").textContent = translate(auto ? "Maximum draw distance" : "Draw distance");
      drawDistanceOutput.value = `${limit.buildingDist} m`;
      drawDistanceInput.setAttribute("aria-valuetext", drawDistanceOutput.value);
      byId("autoDistanceStatus").hidden = !auto;
      byId("currentDrawDistanceLabel").textContent = translate("Current draw distance");
      byId("currentDrawDistanceValue").value = `${preset.buildingDist} m`;
    }
    function saveDrawDistance() {
      applyDrawDistance(drawDistance.setLevel(drawDistanceInput.value, { transition: true }));
      write(DRAW_DISTANCE_KEY, drawDistanceInput.value);
      write(AUTO_DISTANCE_KEY, String(autoDrawDistance.checked));
    }
    applyDrawDistance(drawDistance.preset);
    drawDistanceInput.addEventListener("input", saveDrawDistance);
    autoDrawDistance.addEventListener("change", saveDrawDistance);

    function showPixelScale(scale) {
      pixelInput.value = String(scale);
      pixelOutput.value = `${scale} px`;
      pixelInput.setAttribute("aria-valuetext", `${scale} ${scale === 1 ? "pixel" : "pixels"}`);
    }
    showPixelScale(pixelScale);
    pixelInput.addEventListener("input", () => {
      const scale = normalizePixelScale(pixelInput.value);
      renderer.setPixelScale(scale);
      showPixelScale(scale);
      write(PIXEL_SCALE_SETTINGS_KEY, String(scale));
    });

    graphicsInput.value = graphicsQuality.limit.id;
    autoGraphics.checked = graphicsQuality.auto;
    frameTarget.value = String(graphicsQuality.target);
    shadowInput.value = shadowMode;
    function updateTargetAvailability() {
      frameTarget.disabled = !autoGraphics.checked && !autoDrawDistance.checked;
    }
    updateTargetAvailability();
    autoDrawDistance.addEventListener("change", updateTargetAvailability);
    let contactActive = false;
    function applyGraphicsQuality() {
      const { profile, limit, auto } = graphicsQuality;
      const resolved = resolveShadowMode(shadowMode, profile);
      renderer.setGraphicsQuality({ ...profile, shadows: resolved === "sun" });
      setAnimatedPools(profile.animatedPools);
      const pairContactWithSun = Boolean(renderer.setVisualPolish) && visualPolish === "enhanced" && resolved === "sun";
      contactActive = resolved === "contact" || pairContactWithSun;
      if (contactActive) {
        contacts ??= makeContactShadows(renderer.scene);
        contacts.setStrength?.(resolved === "contact" ? 1.0 : 0.58);
      } else {
        contacts?.hide();
      }
      byId("shadowModeValue").value = shadowMode === "auto"
        ? translate(resolved === "sun" ? "Currently sun shadows" : "Currently off") : "";
      byId("graphicsQualityLabel").textContent = translate(auto ? "Graphics quality limit" : "Graphics quality");
      byId("graphicsQualityValue").value = profile.id === limit.id ? "" : translate(`Currently ${translate(profile.label)}`);
      byId("graphicsQualityHint").textContent = translate(profile.description);
    }
    function applyVisualPolish(nextMode, persist = false) {
      visualPolish = normalizeVisualPolishMode(nextMode);
      renderer.setVisualPolish?.(visualPolish);
      if (visualPolishInput) visualPolishInput.value = visualPolish;
      applyGraphicsQuality();
      if (persist) write(VISUAL_POLISH_SETTINGS_KEY, visualPolish);
      return visualPolish;
    }
    renderer.setVisualPolish?.(visualPolish);
    applyGraphicsQuality();
    if (visualPolishInput) {
      visualPolishInput.value = visualPolish;
      if (missionStudio) visualPolishInput.disabled = true;
      else visualPolishInput.addEventListener("change", () => applyVisualPolish(visualPolishInput.value, true));
    }
    if (hdToggle) {
      hdToggle.checked = hdCarsEnabled();
      if (missionStudio) hdToggle.disabled = true;
      else hdToggle.addEventListener("change", () => setHdCarsEnabled(hdToggle.checked));
    }
    shadowInput.addEventListener("change", () => {
      shadowMode = normalizeShadowMode(shadowInput.value);
      applyGraphicsQuality();
      write(SHADOW_MODE_SETTINGS_KEY, shadowMode);
    });
    function saveGraphicsQuality() {
      graphicsQuality.setSettings(graphicsInput.value, autoGraphics.checked, frameTarget.value);
      updateTargetAvailability();
      applyGraphicsQuality();
      write(GRAPHICS_SETTINGS_KEY, JSON.stringify({
        limit: graphicsQuality.limit.id, auto: graphicsQuality.auto, target: graphicsQuality.target,
      }));
    }
    graphicsInput.addEventListener("change", saveGraphicsQuality);
    autoGraphics.addEventListener("change", saveGraphicsQuality);
    frameTarget.addEventListener("change", () => {
      saveGraphicsQuality();
      // New target, new evidence window; old FPS readings do not carry over.
      applyDrawDistance(drawDistance.setLevel(drawDistanceInput.value, { transition: true }));
    });

    return {
      applyDrawDistance, applyGraphicsQuality,
      toggleVisualPolish() {
        return applyVisualPolish(visualPolish === "enhanced" ? "classic" : "enhanced", true);
      },
      setMissionStudioFast(fast) {
        if (!missionStudio) return;
        graphicsQuality.setSettings(fast ? "low" : "balanced", false, 60);
        graphicsInput.value = graphicsQuality.limit.id;
        autoGraphics.checked = false;
        frameTarget.value = String(graphicsQuality.target);
        autoDrawDistance.checked = false;
        updateTargetAvailability();
        applyGraphicsQuality();
        renderer.setPixelScale(fast ? 3 : 2);
        showPixelScale(fast ? 3 : 2);
        drawDistanceInput.value = fast ? "0" : "2";
        applyDrawDistance(drawDistance.setLevel(drawDistanceInput.value));
      },
      sample({ fps, elapsedMs, longFrameRatio, playing }) {
        // Draw-distance thresholds were calibrated around a 60 FPS budget.
        const distanceFps = fps * (60 / graphicsQuality.target);
        const distanceChanged = autoDrawDistance.checked
          ? drawDistance.adjustForFps(distanceFps, playing ? elapsedMs : 0) : null;
        if (distanceChanged) applyDrawDistance(drawDistance.preset);
        const qualityChanged = graphicsQuality.sample({ fps, longFrameRatio, elapsedMs,
          playing: playing && !distanceChanged,
          allowReduction: !autoDrawDistance.checked || drawDistance.preset.id === 0 || distanceFps >= 50,
        });
        if (qualityChanged) applyGraphicsQuality();
      },
      updateContactShadows(hidden, ...args) {
        if (!contacts || !contactActive) return;
        if (hidden) contacts.hide();
        else contacts.update(...args);
      },
      dispose() { contacts?.dispose(); contacts = null; if (renderer.onCameraDistanceChange === updateCamera) renderer.onCameraDistanceChange = null; },
    };
  }

  return {
    drawDistance, graphicsQuality, pixelScale, bindRenderer,
    bindReflections(apply) {
      const key = "viceKeyNightReflectionsV1";
      const slider = byId("nightReflections");
      const output = byId("nightReflectionsValue");
      const fallback = conservative || missionStudio ? 0 : 65;
      const update = value => {
        const percent = Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : fallback;
        if (slider) slider.value = String(percent);
        if (output) output.textContent = percent + "%";
        apply(percent / 100);
        return percent;
      };
      update(missionStudio ? 0 : Number(read(key) ?? fallback));
      if (!slider) return;
      if (missionStudio) slider.disabled = true;
      else slider.addEventListener("input", () => write(key, String(update(Number(slider.value)))));
    },
    initialProfile: { ...graphicsQuality.profile, shadows: resolveShadowMode(shadowMode, graphicsQuality.profile) === "sun" },
  };
}
