import assert from "node:assert/strict";
import fs from "node:fs";
import { mock, test } from "bun:test";
import * as THREE from "../game3d/vendor/three.module.min.js";
mock.module("three", () => THREE);
const { installNpcPixelCanvas } = await import("../scripts/test-fixtures/npc-pixel-canvas.mjs");
const { buildNpc } = await import("./builders.js");
const { NPC_PRESETS, NPC_STUDIO_PRESETS, generateRandomNpcConfig, serializeNpcOneLine } = await import("./presets.js");

test("Fishnet Clubber uses the studio-only roster and articulated outfit", () => {
  const preset = NPC_STUDIO_PRESETS.find((candidate) => candidate.id === "fishnet_clubber");
  assert.ok(preset);
  assert.ok(!NPC_PRESETS.some((candidate) => candidate.id === preset.id));
  const labels = JSON.parse(fs.readFileSync(new URL("./preset-names.pt-BR.json", import.meta.url), "utf8"));
  assert.match(labels.names[preset.id], /Meia Arrast/);
  for (let seed = 1; seed <= 200; seed++) {
    const random = generateRandomNpcConfig(seed * 2654435761);
    assert.notEqual(random.topStyle, "clubCorset");
    assert.equal(random.stockings, "none");
  }
  const compact = JSON.parse(serializeNpcOneLine(preset));
  assert.equal(compact.stockings, "fishnet");
  assert.equal(compact.shoesStyle, "platformBoots");
  assert.equal(compact.pat, preset.patternColor);

  const fixture = installNpcPixelCanvas(THREE);
  try {
    const npc = buildNpc(preset.id, { articulated: true });
    assert.equal(npc.meta.name, "Fishnet Clubber");
    const thigh = npc.parts.leftLegPivot.children.find((o) => o.isMesh && o.userData.part === "bottom");
    const calf = npc.parts.leftKnee.children.find((o) => o.isMesh && o.userData.part === "bottom");
    assert.equal(thigh.material, calf.material);
    const map = calf.material.map;
    assert.equal(map.magFilter, THREE.NearestFilter);
    const pixel = (x, y) => Array.from(map.image.pixels.slice((x + y * map.image.width) * 4, (x + y * map.image.width) * 4 + 4));
    assert.deepEqual(pixel(0, 0), [56, 45, 69, 255]);
    assert.deepEqual(pixel(3, 1), pixel(0, 0));
    assert.notDeepEqual(pixel(1, 1), pixel(0, 0));
    for (const knee of [npc.parts.leftKnee, npc.parts.rightKnee]) {
      const bootPieces = knee.children.filter((o) => o.userData.part === "shoes");
      assert.equal(bootPieces.length, 4);
      assert.ok(bootPieces.some((o) => o.material.color.equals(new THREE.Color(preset.patternColor))));
    }
    const neutral = new THREE.Box3().setFromObject(npc.group);
    assert.ok(neutral.min.y >= -0.01 && neutral.min.y < 0.04);
    for (const [pose, t] of [["idle", 0.1], ["walk", 0.7], ["dance", 1.4], ["sitting", 2.1]]) {
      npc.setPose(pose, t);
      const bounds = new THREE.Box3().setFromObject(npc.group);
      assert.ok([...bounds.min.toArray(), ...bounds.max.toArray()].every(Number.isFinite));
    }
    npc.dispose();
  } finally {
    fixture.restore();
  }
});
