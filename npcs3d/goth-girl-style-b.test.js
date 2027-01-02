import assert from "node:assert/strict";
import { mock, test } from "bun:test";
import * as THREE from "../game3d/vendor/three.module.min.js";

mock.module("three", () => THREE);

const { buildGothGirlStyleB, GOTH_GIRL_STYLE_B_PRESET } = await import("./goth-girl-style-b.js");
const { buildCasualChicStyleA, STYLE_A_PRESET } = await import("./casual-chic-style-a.js");

test("Style B Goth Girl builds grounded articulated mesh matching Style A scale and textures", () => {
  const goth = buildGothGirlStyleB(GOTH_GIRL_STYLE_B_PRESET);
  const ref = buildCasualChicStyleA(STYLE_A_PRESET);

  assert.equal(goth.meta.id, "goth_girl_style_b");
  assert.equal(goth.meta.height, ref.meta.height);

  for (const key of [
    "bodyPivot",
    "headPivot",
    "leftArmPivot",
    "rightArmPivot",
    "leftElbow",
    "rightElbow",
    "leftHandMount",
    "rightHandMount",
    "leftLegPivot",
    "rightLegPivot",
    "leftKnee",
    "rightKnee",
  ]) {
    assert.ok(goth.parts[key], `missing rig part ${key}`);
  }

  let meshCount = 0;
  let texturedCount = 0;
  goth.group.traverse((obj) => {
    if (!obj.isMesh) return;
    meshCount++;
    const pos = obj.geometry.getAttribute("position");
    assert.ok(pos && pos.count > 0);
    for (let i = 0; i < pos.array.length; i++) {
      assert.ok(Number.isFinite(pos.array[i]));
    }
    if (obj.material?.map) {
      texturedCount++;
      assert.equal(obj.material.map.magFilter, THREE.NearestFilter);
    }
  });
  assert.ok(meshCount >= 10);
  assert.ok(texturedCount >= 4, "expected fishnet and sheer mesh textured limb meshes");

  goth.group.updateMatrixWorld(true);
  const neutral = new THREE.Box3().setFromObject(goth.group);
  assert.ok(neutral.min.y >= -0.01 && neutral.min.y <= 0.01, `min.y=${neutral.min.y}`);
  assert.ok(neutral.max.y > neutral.min.y + 1.0);

  for (const [state, phase] of [
    ["idle", 0.5],
    ["walk", 1.1],
    ["run", 2.0],
    ["panic", 2.7],
    ["downed", 0],
  ]) {
    goth.setPose(state, phase);
    goth.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(goth.group);
    assert.ok([...box.min.toArray(), ...box.max.toArray()].every(Number.isFinite));
  }

  goth.dispose();
  ref.dispose();
});

test("Style B Goth Girl supports color overrides and debug placeholder mode", () => {
  const custom = buildGothGirlStyleB(
    { ...GOTH_GIRL_STYLE_B_PRESET, topColor: "#111118", patternColor: "#7a3fb8", hairColor: "#1d142b" },
    { debugPlaceholder: true }
  );
  custom.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(custom.group);
  assert.ok([...box.min.toArray(), ...box.max.toArray()].every(Number.isFinite));
  custom.dispose();
});
