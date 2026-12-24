import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";

mock.module("three", () => THREE);

const {
  BLOOM_BLUR_FRAG,
  BLOOM_EXTRACT_FRAG,
  VISUAL_POLISH_SETTINGS_KEY,
  beginVisualPolishPass,
  bindVisualPolishUniforms,
  endVisualPolishPass,
  getVisualPolishUniformSnapshot,
  installVisualPolishShader,
  normalizeVisualPolishMode,
} = await import("../../game3d/visual-polish.js");
const { SceneRenderTargets } = await import("../../game3d/scene-render-targets.js");
const { createRenderSettings } = await import("../../game3d/render-settings.js");

test("visual polish mode defaults to enhanced and honors classic", () => {
  expect(normalizeVisualPolishMode(null)).toBe("enhanced");
  expect(normalizeVisualPolishMode("enhanced")).toBe("enhanced");
  expect(normalizeVisualPolishMode("classic")).toBe("classic");
  expect(normalizeVisualPolishMode("unknown")).toBe("enhanced");
});

test("installVisualPolishShader patches chunks cleanly and preserves prototype identity", () => {
  expect(installVisualPolishShader()).toBe(true);
  expect(installVisualPolishShader()).toBe(true);
  expect(THREE.ShaderChunk.lights_pars_begin).toContain("uniform float uVpEnabled;");
  expect(THREE.ShaderChunk.lights_fragment_begin).toContain("float _vpSunLit = 0.0;");
  expect(THREE.ShaderChunk.lights_fragment_end).toContain("uVpShadowTint");
  expect(BLOOM_EXTRACT_FRAG).toContain("effectiveThresh");
  expect(BLOOM_BLUR_FRAG).toContain("uStep");

  const mat = new THREE.MeshLambertMaterial();
  expect(mat.onBeforeCompile).toBe(THREE.Material.prototype.onBeforeCompile);
  const shader = { uniforms: {} };
  mat.onBeforeCompile(shader);
  expect(shader.uniforms.uVpEnabled).toBeDefined();

  const custom = { uniforms: {} };
  bindVisualPolishUniforms(custom);
  expect(custom.uniforms.uVpEnabled).toBe(shader.uniforms.uVpEnabled);
});

test("beginVisualPolishPass shifts shadow and rim tints across day, sunset, night, interior, and resets", () => {
  installVisualPolishShader();
  const cam = new THREE.PerspectiveCamera(54, 16 / 9, 0.5, 500);
  cam.position.set(0, 10, 20);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();

  beginVisualPolishPass({ mode: "enhanced", twilight: 0, nightAmount: 0, camera: cam });
  const day = getVisualPolishUniformSnapshot();
  expect(day.enabled).toBe(1);
  expect(day.shadowStrength).toBeGreaterThan(0.5);
  expect(day.shadowTint[2]).toBeGreaterThan(day.shadowTint[0]);

  beginVisualPolishPass({ mode: "enhanced", twilight: 1, nightAmount: 0, camera: cam });
  const sunset = getVisualPolishUniformSnapshot();
  expect(sunset.rimStrength).toBeGreaterThan(day.rimStrength);
  expect(sunset.rimColor[0]).toBeGreaterThan(sunset.rimColor[1]);

  beginVisualPolishPass({ mode: "enhanced", twilight: 0, nightAmount: 0, interior: true, camera: cam });
  expect(getVisualPolishUniformSnapshot().enabled).toBe(1);
  expect(getVisualPolishUniformSnapshot().shadowStrength).toBe(0);
  expect(getVisualPolishUniformSnapshot().rimStrength).toBe(0);

  beginVisualPolishPass({ mode: "classic", twilight: 0, nightAmount: 0, camera: cam });
  expect(getVisualPolishUniformSnapshot().enabled).toBe(0);

  endVisualPolishPass();
  expect(getVisualPolishUniformSnapshot().enabled).toBe(0);
});

test("SceneRenderTargets allocates and releases half-res bloom targets cleanly", () => {
  const targets = new SceneRenderTargets();
  const withBloom = targets.resize(1280, 720, 2, true, true);
  expect(withBloom.lowWidth).toBe(640);
  expect(withBloom.lowHeight).toBe(360);
  expect(targets.bloomA.width).toBe(320);
  expect(targets.bloomA.height).toBe(180);
  expect(targets.bloomB.width).toBe(320);
  expect(targets.bloomB.height).toBe(180);

  const withoutBloom = targets.resize(1280, 720, 2, true, false);
  expect(withoutBloom.passesChanged).toBe(true);
  expect(targets.bloomA).toBeNull();
  expect(targets.bloomB).toBeNull();
});

test("render-settings pairs subtle contact shadows with sun shadows in Enhanced mode and toggles cleanly", () => {
  const controls = new Map();
  const values = new Map();
  const calls = [];
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const at = id => {
    if (!controls.has(id)) {
      const listeners = new Map();
      controls.set(id, {
        addEventListener(name, cb) {
          if (!listeners.has(name)) listeners.set(name, []);
          listeners.get(name).push(cb);
        },
        fire(name) { listeners.get(name)?.forEach(cb => cb()); },
        setAttribute(k, v) { this[k] = v; },
      });
    }
    return controls.get(id);
  };
  const renderer = {
    scene: {},
    setCameraSettings() {},
    setDrawDistance() {},
    setGraphicsQuality() {},
    setPixelScale() {},
    setVisualPolish: mode => calls.push(["polish", mode]),
  };
  const settings = createRenderSettings({ document: { getElementById: at }, storage, isTouchDevice: false, deviceMemory: 16 });
  const bound = settings.bindRenderer(renderer, {
    setAnimatedPools() {},
    makeContactShadows: () => ({
      setStrength: v => calls.push(["contact-strength", v]),
      update: (...args) => calls.push(["contact-update", ...args]),
      hide: () => calls.push(["contact-hide"]),
      dispose: () => {},
    }),
    hdCarsEnabled: () => true,
    setHdCarsEnabled() {},
  });

  expect(calls).toContainEqual(["polish", "enhanced"]);
  expect(calls).toContainEqual(["contact-strength", 0.58]);
  bound.updateContactShadows(false, "t", "p");
  expect(calls).toContainEqual(["contact-update", "t", "p"]);

  expect(bound.toggleVisualPolish()).toBe("classic");
  expect(values.get(VISUAL_POLISH_SETTINGS_KEY)).toBe("classic");
  expect(calls).toContainEqual(["polish", "classic"]);
  expect(calls).toContainEqual(["contact-hide"]);
});
