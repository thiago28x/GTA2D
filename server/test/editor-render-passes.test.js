import { mock, test, expect } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three", () => THREE);
const { PixelGameRenderer } = await import("../../game3d/renderer.js");

function fakeView() {
  const draws = [];
  const scene = new THREE.Scene(), postScene = new THREE.Scene(), camera = new THREE.OrthographicCamera();
  const renderer = {
    autoClear: true, shadowMap: {},
    setRenderTarget() {},
    render(s, c) { draws.push([s, c.layers.mask]); },
    getDrawingBufferSize(v) { return v.set(1440, 900); },
  };
  const view = {
    mode: "overview", scene, postScene, camera, postCamera: camera,
    postUniforms: {
      uInteriorMode: {}, uUseCoastalHaze: {}, uNormalEdges: {},
    },
    targets: { colorTarget: { depthTexture: null }, postTarget: null },
    pixelScale: 3, renderer, _worldSignBufferSize: new THREE.Vector2(),
  };
  return { draws, scene, postScene, camera, renderer, render: PixelGameRenderer.prototype.render.bind(view) };
}

test("Fast editor can omit the separate native sign traversal without changing default render or layered state", () => {
  const detail = fakeView();
  detail.render();
  expect(detail.draws.map(([scene]) => scene)).toEqual([detail.scene, detail.postScene, detail.scene]);
  const fast = fakeView();
  fast.render({ nativeSigns: false });
  expect(fast.draws.map(([scene]) => scene)).toEqual([fast.scene, fast.postScene]);
  expect(fast.draws.map(([, mask]) => mask)).toEqual(detail.draws.slice(0, 2).map(([, mask]) => mask));
  expect(fast.camera.layers.mask).toBe(detail.camera.layers.mask);
  expect(fast.scene.matrixWorldAutoUpdate).toBe(true);
  expect(fast.renderer.autoClear).toBe(true);
});
