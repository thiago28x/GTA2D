import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { WASH_SECONDS } from "../../shared/sudden-foam.js";

mock.module("three", () => THREE);
const { FoamWashVfx } = await import("../../game3d/foam-wash-vfx.js");

test("wash jets build foam, rinse it off and release the effect exactly once", () => {
  const scene = new THREE.Scene();
  const fx = new FoamWashVfx(scene);
  const car = { group: new THREE.Group(), halfW: .84, halfD: 2, heading: 1.2 };
  car.group.position.set(108, .2, -18);
  let completed = 0;
  const frame = n => {
    car.washLeft = WASH_SECONDS - n / 60;
    fx.update([car], 1 / 60, car, () => completed++);
    return scene.children[0];
  };
  const mesh = frame(0);
  expect(mesh.position.equals(car.group.position)).toBe(true);
  expect(mesh.rotation.y).toBe(car.heading);
  const start = mesh.count;
  let peak = 0;
  for (let i = 1; i < 180; i++) {
    expect(frame(i)).toBe(mesh);
    expect(mesh.instanceMatrix.array.every(Number.isFinite)).toBe(true);
    expect(mesh.count).toBeLessThanOrEqual(mesh.instanceMatrix.count);
    peak = Math.max(peak, mesh.count);
  }
  expect(peak).toBeGreaterThan(start + 100);
  expect(mesh.count).toBeLessThan(peak / 2);
  expect(completed).toBe(0);
  frame(180);
  frame(180);
  expect(completed).toBe(1);
  expect(scene.children).toHaveLength(0);
});
