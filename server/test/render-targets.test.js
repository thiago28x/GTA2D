import { expect, test } from "bun:test";
import * as THREE from "three";
import { SceneRenderTargets } from "../../game3d/scene-render-targets.js";
import { PixelGameRenderer } from "../../game3d/renderer.js";

test("unchanged CSS dimensions, including 1px rounding, do not recreate any scene pass", () => {
  const targets = new SceneRenderTargets();
  expect(targets.resize(960, 540, 2, true)).toMatchObject({ screenChanged: true, passesChanged: true, lowWidth: 480, lowHeight: 270 });
  const original = [targets.colorTarget, targets.normalTarget, targets.postTarget];
  const disposals = [];
  original.forEach(target => target.addEventListener("dispose", () => disposals.push(target)));
  for (let i = 0; i < 60; i++) {
    targets.resize(960 + (i % 2), 540, 2, true);
    expect(targets.colorTarget).toBe(original[0]);
    expect(targets.normalTarget).toBe(original[1]);
    expect(targets.postTarget).toBe(original[2]);
  }
  expect(disposals).toHaveLength(0);
  expect(targets.colorTarget.depthTexture.image).toMatchObject({ width: 480, height: 270 });
  expect(targets.colorTarget.depthTexture.type).toBe(THREE.UnsignedIntType);
  expect(targets.normalTarget.texture.minFilter).toBe(THREE.NearestFilter);
  expect(targets.postTarget.depthBuffer).toBe(false);
});

test("quality only allocates normals; pixel scale and real resize replace affected targets once", () => {
  const targets = new SceneRenderTargets();
  targets.resize(780, 400, 2, true);
  const color = targets.colorTarget, normal = targets.normalTarget, post = targets.postTarget;
  let disposed = [0, 0, 0];
  [color, normal, post].forEach((target, index) => target.addEventListener("dispose", () => disposed[index]++));
  expect(targets.resize(780, 400, 2, false)).toMatchObject({ screenChanged: false, passesChanged: true });
  expect(disposed).toEqual([0, 1, 0]);
  expect(targets.normalTarget).toBeNull();
  expect(targets.resize(780, 400, 2, true)).toMatchObject({ screenChanged: false, passesChanged: true });
  expect(targets.normalTarget).not.toBe(normal);
  expect(targets.colorTarget).toBe(color);
  expect(targets.postTarget).toBe(post);
  targets.resize(780, 400, 1, true);
  expect(disposed).toEqual([1, 1, 1]);
  expect(targets.postTarget).toBeNull();
  expect(targets.colorTarget.width).toBe(780);
  expect(targets.colorTarget.depthTexture.image.width).toBe(780);
  targets.resize(430, 780, 3, false);
  expect(targets.colorTarget.width).toBe(143);
  expect(targets.colorTarget.height).toBe(260);
  expect(targets.postTarget.width).toBe(143);
  expect(targets.normalTarget).toBeNull();
  expect(disposed).toEqual([1, 1, 1]);
});

test("actual renderer resize keeps CPU uniforms, viewport and profiling source in sync", () => {
  const displayResizes = [];
  const instance = Object.assign(Object.create(PixelGameRenderer.prototype), {
    canvas: { clientWidth: 960, clientHeight: 540 }, pixelScale: 2, normalOutlines: true,
    targets: new SceneRenderTargets(),
    renderer: { setSize: (...args) => displayResizes.push(args) },
    perspectiveCamera: new THREE.PerspectiveCamera(),
    copyMaterial: { uniforms: { pixels: { value: null } } },
    postUniforms: { tColor: {}, tDepth: {}, tNormal: {}, uTexelSize: { value: new THREE.Vector2() } },
  });
  instance.resize();
  const old = instance.colorTarget;
  expect(instance.postUniforms.tDepth.value).toBe(old.depthTexture);
  expect(instance.postUniforms.uTexelSize.value.toArray()).toEqual([1/480, 1/270]);
  instance.resize();
  instance.normalOutlines = false;
  instance.resize();
  expect(instance.postUniforms.tNormal.value).toBeNull();
  expect(instance.colorTarget).toBe(old);
  expect(displayResizes).toEqual([[960, 540, false]]);
  instance.canvas.clientWidth = 961;
  instance.resize();
  expect(displayResizes.at(-1)).toEqual([961, 540, false]);
  expect(instance.perspectiveCamera.aspect).toBe(961/540);
  expect(instance.colorTarget).toBe(old);
  instance.pixelScale = 1;
  instance.resize();
  expect(instance.colorTarget).not.toBe(old);
  expect(instance.postUniforms.tColor.value).toBe(instance.colorTarget.texture);
  expect(instance.copyMaterial.uniforms.pixels.value).toBeNull();
  expect(displayResizes).toHaveLength(2);
});
