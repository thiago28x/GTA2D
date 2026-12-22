import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  applyGlobalModelScale, getGlobalModelScale, PRESETS, supportsGlobalModelScale,
} from "../../buildings3d/recipes.js";
import { buildIslandStaticLayout, getAssetApproxSize } from "../../shared/island-layout.js";
import { handleBuildingModelScale, readModelScales, saveModelScale } from "../building-model-scale-store.js";

const key = "bluthsFrozenBanana";
const assetType = "house:" + key;
const data = readFileSync(new URL("../../buildings3d/model-scales-data.js", import.meta.url));
function testFile(fn) {
  const folder = mkdtempSync(join(tmpdir(), "turbo-model-scale-"));
  const path = join(folder, "model-scales-data.js");
  writeFileSync(path, data);
  try { return fn(path); }
  finally { rmSync(folder, { recursive: true, force: true }); }
}

test("exact presets share a model multiplier across islands while instances keep their own scale", () => {
  const original = getGlobalModelScale(key);
  const reset = getAssetApproxSize(assetType);
  const originalRecipeScale = PRESETS[key].modelScale;
  const other = getAssetApproxSize("house:badCoconut").body.halfW;
  expect(supportsGlobalModelScale("travis_motorhome_70s")).toBe(false);
  expect(supportsGlobalModelScale("wrongTrailerRamp")).toBe(false);
  expect(supportsGlobalModelScale("pay_n_spray")).toBe(false);
  try {
    const target = original === 1.25 ? 0.75 : 1.25;
    expect(applyGlobalModelScale(key, target)).toBe(true);
    const ratio = target / original;
    expect(PRESETS[key].modelScale).toBeCloseTo(originalRecipeScale * ratio);
    expect(getAssetApproxSize("house:badCoconut").body.halfW).toBe(other);
    const record = { id: "global-test", assetType, source: "added", pos: [32, 0, 23], rotY: .7, scale: 1.4 };
    for (const regionId of ["vice-key-1", "mangrove-bay-2"]) {
      const layout = buildIslandStaticLayout({ map: { regionId, objects: [record] }, seed: 7 });
      const anchor = layout.buildingAnchors.find(record => record.id === "global-test");
      expect(anchor).toMatchObject({ x: 32, z: 23, rotY: .7, scale: 1.4, presetKey: key });
      const collider = layout.colliders.find(row => row.ownerId === "global-test");
      expect(collider.drivingFootprint.halfW).toBeCloseTo(reset.body.halfW * ratio * record.scale);
    }
    expect(record.scale).toBe(1.4);
  } finally {
    applyGlobalModelScale(key, original);
  }
});

test("shared scale write, stale editor conflict, other preset preservation and reset", () => testFile(path => {
  const original = readModelScales(path);
  const base = original[key] ?? 1;
  const target = base === 1.45 ? .6 : 1.45;
  const another = original.badCoconut === 1.25 ? .75 : 1.25;
  expect(saveModelScale(path, key, target, base).status).toBe(200);
  expect(saveModelScale(path, "badCoconut", another, original.badCoconut ?? 1).status).toBe(200);
  expect(saveModelScale(path, key, .65, base).status).toBe(409);
  expect(saveModelScale(path, key, .001, target).status).toBe(400);
  expect(saveModelScale(path, "constructor", 1.3, 1).status).toBe(400);
  expect(readModelScales(path)).toEqual({ ...original, [key]: target, badCoconut: another });
  expect(saveModelScale(path, key, 1, target).status).toBe(200);
  expect(readModelScales(path)[key]).toBeUndefined();
  expect(readModelScales(path).badCoconut).toBe(another);
}));

test("write handler requires JSON and never overwrites an unrecognized registry", async () => {
  const folder = mkdtempSync(join(tmpdir(), "turbo-model-scale-"));
  const path = join(folder, "data.js");
  const unsupported = "export default extraRuntimeLogic();";
  writeFileSync(path, unsupported);
  const url = "http://localhost/__building-model-scale";
  try {
    let result = await handleBuildingModelScale(new Request(url, { method: "PUT", body: "{}" }), path);
    expect(result.status).toBe(415);
    result = await handleBuildingModelScale(new Request(url, {
      method: "PUT", body: "malformed", headers: { "Content-Type": "application/json" },
    }), path);
    expect(result.status).toBe(400);
    expect(() => saveModelScale(path, key, 1.25, 1)).toThrow(/Unrecognized model scale file/);
    expect(readFileSync(path, "utf8")).toBe(unsupported);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
