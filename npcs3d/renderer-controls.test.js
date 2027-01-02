import assert from "node:assert/strict";
import { mock, test } from "bun:test";
import * as THREE from "../game3d/vendor/three.module.min.js";

mock.module("three", () => THREE);

const { PixelNpcRenderer } = await import("./renderer.js");

// Renderer without WebGL: prototype instance + fake canvas capturing listeners.
function fakeRenderer() {
  const listeners = {};
  const canvas = {
    clientWidth: 800,
    clientHeight: 600,
    addEventListener(type, fn) {
      (listeners[type] ??= []).push(fn);
    },
    setPointerCapture() {},
    dispatch(type, e) {
      for (const fn of listeners[type] ?? []) fn(e);
    },
  };
  const r = Object.create(PixelNpcRenderer.prototype);
  r.canvas = canvas;
  r.camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 100);
  r.target = new THREE.Vector3(0, 0.85, 0);
  r.azimuth = Math.PI * 0.22;
  r.elevation = Math.atan(Math.sin(Math.PI / 4));
  r.zoom = 1;
  r.baseFrustumHalfH = 3.6;
  r.distance = 26;
  r.sunLight = { target: new THREE.Object3D(), position: new THREE.Vector3() };
  r.sunAngle = 130;
  r._updateCamera();
  r._setupPointerControls();
  return r;
}

const evt = (button, clientX, clientY, pointerId = 1) => ({
  button,
  clientX,
  clientY,
  pointerId,
  defaultPrevented: false,
  preventDefault() {
    this.defaultPrevented = true;
  },
});

test("middle-mouse drag pans the target along the camera plane, content following the cursor", () => {
  const r = fakeRenderer();
  r.camera.updateMatrixWorld();
  const right = new THREE.Vector3().setFromMatrixColumn(r.camera.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(r.camera.matrixWorld, 1);
  const before = r.target.clone();
  const { azimuth, elevation } = r;

  const down = evt(1, 100, 100);
  r.canvas.dispatch("pointerdown", down);
  assert.equal(down.defaultPrevented, true);

  const autoScroll = evt(1, 100, 100);
  r.canvas.dispatch("mousedown", autoScroll);
  assert.equal(autoScroll.defaultPrevented, true);

  // Drag 60px right, 40px down at zoom 1: world-per-pixel = 2 * 3.6 / 600.
  r.canvas.dispatch("pointermove", evt(1, 160, 140));
  const expected = before
    .clone()
    .addScaledVector(right, -60 * 0.012)
    .addScaledVector(up, 40 * 0.012);
  assert.ok(r.target.distanceTo(expected) < 1e-9, `${r.target} != ${expected}`);
  assert.equal(r.azimuth, azimuth);
  assert.equal(r.elevation, elevation);
  // Sun shadow frustum follows the panned target.
  assert.equal(r.sunLight.target.position.distanceTo(r.target), 0);

  // Release ends the pan: later moves with the same pointer no longer pan.
  r.canvas.dispatch("pointerup", evt(1, 160, 140));
  r.canvas.dispatch("pointermove", evt(1, 260, 240));
  assert.ok(r.target.distanceTo(expected) < 1e-9);
});

test("left-mouse drag still orbits without panning", () => {
  const r = fakeRenderer();
  const before = r.target.clone();
  r.canvas.dispatch("pointerdown", evt(0, 100, 100));
  r.canvas.dispatch("pointermove", evt(0, 150, 120));
  assert.equal(r.target.distanceTo(before), 0);
  assert.ok(Math.abs(r.azimuth - (Math.PI * 0.22 - 50 * 0.008)) < 1e-12);
});
