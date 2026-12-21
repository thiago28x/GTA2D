import { expect, test } from "bun:test";
import {
  drawingBufferSize, GRAPHICS_PROFILES, GRAPHICS_SETTINGS_KEY, GraphicsQualityManager, loadGraphicsSettings, recommendedGraphics,
} from "../../game3d/graphics-quality.js";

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

test("pixel cap preserves output dimensions until needed and bounds high-resolution output", () => {
  expect(drawingBufferSize(1280, 720)).toEqual({ width: 1280, height: 720 });
  expect(drawingBufferSize(852, 393, 540_000)).toEqual({ width: 852, height: 393 });
  const size = drawingBufferSize(3840, 2160, 540_000);
  expect(size.width * size.height).toBeLessThanOrEqual(540_000);
  expect(size.width / size.height).toBeCloseTo(16 / 9, 2);
});

test("auto reduces on sustained slow frames, not paused/background or while distance has priority", () => {
  const manager = new GraphicsQualityManager("balanced", true);
  const next = (opts = {}) => manager.sample({ fps: 52, longFrameRatio: 0.2, elapsedMs: 500, ...opts });
  for (let i = 0; i < 6; i++) expect(next({ playing: false })).toBeNull();
  for (let i = 0; i < 6; i++) expect(next({ allowReduction: false })).toBeNull();
  for (let i = 0; i < 4; i++) expect(next()).toBeNull();
  expect(next().id).toBe("performance");
  for (let i = 0; i < 6; i++) expect(next({ fps: 52, longFrameRatio: 0.01 })).toBeNull();
  manager.setSettings("high", false);
  for (let i = 0; i < 6; i++) expect(next({ fps: 20 })).toBeNull();
  expect(manager.profile.id).toBe("high");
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
