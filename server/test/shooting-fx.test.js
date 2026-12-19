import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { createLoadout, fireWeapon } from "../../shared/weapons.js";

mock.module("three", () => THREE);
const { ShootingFxManager } = await import("../../game3d/shooting-fx.js");

const start = { x: 0, y: 1, z: 0 };
const quiet = { muzzleFlash: "none", shake: 0 };

test("firearms draw one short warm tracer batch with three embers and no black outline", () => {
  const scene = new THREE.Scene();
  const fx = new ShootingFxManager(scene, { parent: null });
  const mesh = scene.getObjectByName("Warm tracer streaks");
  expect(mesh.count).toBe(0);
  fx.spawnShot(start, { x: 0, y: 1, z: 100 }, false, quiet);
  fx.update(0.1);
  expect(mesh.isInstancedMesh).toBe(true);
  expect(mesh.count).toBe(5);
  expect(mesh.layers.mask).toBe(2);
  expect(mesh.material.depthTest).toBe(true);
  expect(mesh.material.depthWrite).toBe(false);
  expect(mesh.material.blending).toBe(THREE.AdditiveBlending);
  const light = new THREE.Color();
  mesh.getColorAt(1, light);
  expect(light.r).toBeGreaterThan(light.b);
  expect(light.g).toBeGreaterThan(light.b);
  const world = new THREE.Matrix4();
  mesh.getMatrixAt(1, world);
  expect(world.elements[14]).toBeLessThan(5);
  const firstZ = world.elements[14];
  fx.update(0.065);
  mesh.getMatrixAt(1, world);
  expect(world.elements[14]).toBeGreaterThan(firstZ);
  fx.update(0.065);
  expect(mesh.visible).toBe(false);
  expect(mesh.count).toBe(0);
  fx.destroy();
  expect(scene.children).toHaveLength(0);
});

test("a blocked shot stops before the wall and tracer opt-outs remain off", () => {
  const weapon = createLoadout({ owned: ["pistol"] });
  const target = { id: "wall", type: "wall", blocker: true, x: 0, z: 1.0, halfW: 1, halfD: 0.2 };
  const result = fireWeapon(weapon, "pistol", start, 0, [target], 1000, () => 0.5);
  const shot = result.tracers[0];
  expect(shot.blockerId).toBe("wall");
  const fx = new ShootingFxManager(new THREE.Scene(), { parent: null });
  fx.spawnShot(start, { ...shot.to, y: 1 }, false, { ...quiet, impact: true });
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), mesh = fx._tracerMesh;
  for (let j = 0; j < 4; j++) {
    fx.update(0.03);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      for (const z of [-0.5, 0.5]) {
        p.set(0, 0, z).applyMatrix4(m);
        expect(p.z).toBeLessThanOrEqual(shot.to.z);
      }
    }
  }
  fx.update(0.09);
  fx.spawnShot(start, { x: 0, z: 6 }, false, { ...quiet, tracer: false });
  fx.update(0.016);
  expect(mesh.count).toBe(0);
  fx.destroy();
});

test("bursts cap GPU work and reuse the same batch after effects expire", () => {
  const fx = new ShootingFxManager(new THREE.Scene(), { parent: null });
  const mesh = fx._tracerMesh;
  for (let i = 0; i < 50; i++) fx.spawnShot(start, { x: i, y: 1, z: 8 }, true, quiet);
  fx.update(0.016);
  expect(mesh.count).toBe(100);
  expect(fx.sparks).toHaveLength(40);
  fx.update(0.10);
  fx.update(0.10);
  expect(mesh.count).toBe(0);
  fx.spawnShot(start, { x: 0, z: 5 }, false, quiet);
  fx.update(0.016);
  expect(fx._tracerMesh).toBe(mesh);
  expect(mesh.count).toBe(5);
  fx.destroy();
});
