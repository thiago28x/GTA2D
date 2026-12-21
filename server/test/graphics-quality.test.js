import { expect, test } from "bun:test";
import {
  GRAPHICS_PROFILES, GRAPHICS_SETTINGS_KEY, PIXEL_SCALE_SETTINGS_KEY, GraphicsQualityManager,
  loadGraphicsSettings, loadPixelScale, normalizePixelScale, recommendedGraphics,
} from "../../game3d/graphics-quality.js";
import { PixelGameRenderer } from "../../game3d/renderer.js";

test("mobile/low memory starts in Performance without penalizing other desktop defaults", () => {
  expect(recommendedGraphics(true).id).toBe("performance");
  expect(recommendedGraphics(false, 4).id).toBe("performance");
  expect(recommendedGraphics(false, 8).id).toBe("balanced");
  expect(recommendedGraphics().id).toBe("balanced");
});

test("settings restore an explicit cap and manual choice, including with invalid storage", () => {
  const defaults = { limit: "performance", auto: true, target: 30 };
  expect(loadGraphicsSettings({ getItem: key => key === GRAPHICS_SETTINGS_KEY
    ? '{"limit":"low","auto":false}' : null }, defaults)).toEqual({ limit: "low", auto: false, target: 30 });
  expect(loadGraphicsSettings({ getItem: () => '{oops' }, defaults)).toEqual(defaults);
  expect(loadGraphicsSettings({ getItem: () => '{"limit":"unknown","auto":"no"}' }, defaults)).toEqual(defaults);
});

test("old High graphics settings retain the same effects as Balanced", () => {
  const defaults = { limit: "performance", auto: true, target: 30 };
  expect(loadGraphicsSettings({ getItem: () => '{"limit":"high","auto":false,"target":60}' }, defaults))
    .toEqual({ limit: "balanced", auto: false, target: 60 });
});

test("pixel scale is stored separately and defaults to 2 px", () => {
  const storage = { getItem: key => ({ [GRAPHICS_SETTINGS_KEY]: '{"limit":"low"}', [PIXEL_SCALE_SETTINGS_KEY]: "3" })[key] };
  expect(loadPixelScale(storage)).toBe(3);
  expect(loadPixelScale({ getItem: () => null })).toBe(2);
  expect(loadPixelScale({ getItem() { throw new Error("Unavailable"); } })).toBe(2);
  expect([1, "2", "3", "4", 0, "bad"].map(normalizePixelScale)).toEqual([1, 2, 3, 2, 2, 2]);
});

test("manual and automatic graphics changes keep the chosen render scale", () => {
  const { setGraphicsQuality, setPixelScale } = PixelGameRenderer.prototype;
  const resizedAt = [];
  const renderer = {
    pixelScale: 2, normalOutlines: true, renderer: { shadowMap: { enabled: true } },
    sunLight: { castShadow: true, shadow: {} }, requestShadowUpdate() {},
    resize() { resizedAt.push(this.pixelScale); },
  };
  setPixelScale.call(renderer, 3);
  const manager = new GraphicsQualityManager("balanced", true);
  for (let i = 0; i < 10; i++) {
    const changed = manager.sample({ fps: 20, elapsedMs: 500 });
    if (changed) setGraphicsQuality.call(renderer, changed);
  }
  expect(manager.profile.id).toBe("low");
  expect(renderer.pixelScale).toBe(3);
  expect(renderer.renderer.shadowMap.enabled).toBe(false);
  setGraphicsQuality.call(renderer, manager.setSettings("balanced", false));
  expect(renderer.pixelScale).toBe(3);
  expect(renderer.renderer.shadowMap.enabled).toBe(true);
  expect(resizedAt).toEqual([3, 3, 3]);
  setPixelScale.call(renderer, 1);
  expect(renderer.pixelScale).toBe(1);
});

test("auto reduces on sustained slow frames, not paused/background or while distance has priority", () => {
  const manager = new GraphicsQualityManager("balanced", true);
  const next = (opts = {}) => manager.sample({ fps: 52, longFrameRatio: 0.2, elapsedMs: 500, ...opts });
  for (let i = 0; i < 6; i++) expect(next({ playing: false })).toBeNull();
  for (let i = 0; i < 6; i++) expect(next({ allowReduction: false })).toBeNull();
  for (let i = 0; i < 4; i++) expect(next()).toBeNull();
  expect(next().id).toBe("performance");
  for (let i = 0; i < 6; i++) expect(next({ fps: 52, longFrameRatio: 0.01 })).toBeNull();
  manager.setSettings("balanced", false);
  for (let i = 0; i < 6; i++) expect(next({ fps: 20 })).toBeNull();
  expect(manager.profile.id).toBe("balanced");
});

test("recovery uses a long stable window, backs off, and never exceeds the cap", () => {
  const manager = new GraphicsQualityManager("performance", true);
  const sample = fps => manager.sample({ fps, elapsedMs: 500 });
  for (let i = 0; i < 5; i++) sample(30);
  expect(manager.profile.id).toBe("low");
  for (let i = 0; i < 39; i++) expect(sample(60)).toBeNull();
  expect(sample(60).id).toBe("performance");
  for (let i = 0; i < 5; i++) sample(30);
  for (let i = 0; i < 79; i++) expect(sample(60)).toBeNull();
  expect(sample(60).id).toBe("performance");
  for (let i = 0; i < 200; i++) expect(sample(60)).toBeNull();
  expect(manager.profile.id).toBe("performance");
});


test("30 FPS target keeps clean 30 FPS and still responds to sustained slow frames", () => {
  const manager = new GraphicsQualityManager("performance", true, 30);
  for (let i = 0; i < 10; i++) expect(manager.sample({ fps: 29.8, elapsedMs: 500 })).toBeNull();
  for (let i = 0; i < 5; i++) manager.sample({ fps: 23, elapsedMs: 500 });
  expect(manager.profile.id).toBe("low");
});


test("only Performance and Low skip optional stock showroom close-ups", () => {
  expect(GRAPHICS_PROFILES.filter(profile => !profile.stockCloseups).map(profile => profile.id)).toEqual(["low", "performance"]);
});
