import assert from "node:assert/strict";
import { mock, test } from "bun:test";
import * as THREE from "../game3d/vendor/three.module.min.js";
import { installNpcPixelCanvas } from "../scripts/test-fixtures/npc-pixel-canvas.mjs";
import { encodePlayerLook, resolveLookConfig, TOP_COLORS } from "../shared/player-look.js";
mock.module("three", () => THREE);
const { NPC_PRESETS_BY_ID } = await import("./presets.js");
const { getTorsoMaterials, getPrintedSleeve } = await import("./textures.js");

test("shirt openings center on the torso and tropical prints survive recoloring", () => {
  const fixture = installNpcPixelCanvas(THREE);
  try {
    function checkNeck(config) {
      const {width, pixels} = getTorsoMaterials(config)[4].map.image;
      const skin = parseInt(config.skin.slice(1), 16);
      const opening = [];
      for (let x=0; x<width; x++) {
        const i=x*4;
        if ((pixels[i]<<16 | pixels[i+1]<<8 | pixels[i+2]) === skin) opening.push(x);
      }
      assert.ok(opening.length);
      assert.equal(opening[0]+opening.at(-1), width-1);
    }
    checkNeck(NPC_PRESETS_BY_ID.heavy_tourist);
    checkNeck(NPC_PRESETS_BY_ID.jason_coastal);
    for (const topStyle of ["hawaiian","hibiscus","sunsetPalm"]) {
      for (const topColor of [null,...TOP_COLORS]) {
        const config = resolveLookConfig(encodePlayerLook("jason_coastal",{topStyle,topColor}),NPC_PRESETS_BY_ID);
        assert.equal(config.topStyle,topStyle);
        checkNeck(config);
        const mats=getTorsoMaterials(config);
        const sleeve=getPrintedSleeve(config);
        assert.equal(getPrintedSleeve(config),sleeve);
        for (const mat of [mats[5],sleeve]) {
          const colors=new Set(new Uint32Array(mat.map.image.pixels.buffer));
          assert.ok(colors.size>=4);
        }
      }
    }
  } finally { fixture.restore(); }
});
