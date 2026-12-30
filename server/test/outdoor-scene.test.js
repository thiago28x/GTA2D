import { test, expect, mock } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three", () => THREE);
const { OutdoorScene } = await import("../../game3d/outdoor-scene.js");
const { DocksideCarMarker, MissionMarker } = await import("../../game3d/mission-world.js");
const { DamageVfxManager } = await import("../../game3d/vfx-damage.js");

function isDrawn(scene, object) {
  let drawn = false;
  scene.traverseVisible(node => { if (node === object) drawn = true; });
  return drawn;
}

test("exterior markers and effects stay hidden through interior updates and return outside", () => {
  const scene = new THREE.Scene();
  const outdoor = new OutdoorScene(scene);
  const carMarker = new DocksideCarMarker(outdoor.group);
  const raceMarker = new MissionMarker(outdoor.group);
  const damage = new DamageVfxManager(outdoor.group);
  const interiorCue = new THREE.Group();
  scene.add(interiorCue);
  const car = { x: 4, z: 7 };
  const finish = { objective: { x: 5, z: 8, radius: 7, kind: "race" }, stepIndex: 1 };
  carMarker.update(car, 0, 0);
  raceMarker.update(finish);
  expect(isDrawn(scene, carMarker.group)).toBe(true);
  expect(isDrawn(scene, raceMarker.group)).toBe(true);
  outdoor.setVisible(false);
  carMarker.update(car, 0, 100);
  raceMarker.update(finish);
  expect(isDrawn(scene, carMarker.group)).toBe(false);
  expect(isDrawn(scene, raceMarker.group)).toBe(false);
  expect(isDrawn(scene, damage.group)).toBe(false);
  expect(isDrawn(scene, interiorCue)).toBe(true);
  outdoor.setVisible(true);
  expect(isDrawn(scene, carMarker.group)).toBe(true);
  expect(isDrawn(scene, raceMarker.group)).toBe(true);
});
