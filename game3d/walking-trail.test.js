import { expect, mock, test } from "bun:test";
import * as THREE from "./vendor/three.module.min.js";
import { MissionNav } from "./mission-nav.js";

mock.module("three", () => THREE);
const { WalkingTrail } = await import("./walking-trail.js");

test("the full walking route reaches the pin beyond the road and switching modes restores the car route", () => {
  const nav = new MissionNav();
  const map = { terrain: { polygon: [[-50,-50],[50,-50],[50,50],[-50,50]] } };
  nav.setMap(map, [{ width: 6, samples: [[-40, 0], [0, 0], [40, 0]] }], []);
  const player = { x: -30, z: 1, isInVehicle: false };
  const pin = { x: 30, z: 10 };
  expect(nav.route(player, pin).at(-1)).toEqual([30, 10]);
  player.isInVehicle = true;
  expect(nav.route(player, pin).at(-1)).toEqual([30, 0]);
  player.isInVehicle = false;
  player.x = 25;
  player.z = 8;
  expect(nav.route(player, pin)).toEqual([[25, 8], [30, 10]]);
});

test("a blocked shortcut uses a clear approach to the goal", () => {
  const nav = new MissionNav();
  const map = { terrain: { polygon: [[-40,-40],[40,-40],[40,40],[-40,40]] } };
  const wall = { x: 0, z: 6, halfW: 2, halfD: 1 };
  nav.setMap(map, [{ width: 6, samples: [[-12, 0], [0, 0], [12, 0]] }], [wall]);
  const route = nav.route({ x: 0, z: 0, isInVehicle: false }, { x: 0, z: 12 });
  expect(route.length).toBeGreaterThan(2);
  expect(route.at(-1)).toEqual([0, 12]);
});

test("a pin inside a solid building stops at its accessible edge", () => {
  const nav = new MissionNav();
  const map = { terrain: { polygon: [[-40,-40],[40,-40],[40,40],[-40,40]] } };
  const building = { x: 0, z: 10, halfW: 4, halfD: 3 };
  nav.setMap(map, [{ width: 6, samples: [[-20, 0], [0, 0], [20, 0]] }], [building]);
  const route = nav.route({ x: -20, z: 0, isInVehicle: false }, { x: 0, z: 10 });
  const [, z] = route.at(-1);
  expect(z).toBeGreaterThan(5.9);
  expect(z).toBeLessThan(7);
});

test("a clear walk without any nearby road still reaches a distant goal", () => {
  const nav = new MissionNav();
  nav.setMap({ terrain: { polygon: [[-40,-40],[40,-40],[40,40],[-40,40]] } }, [], []);
  const route = nav.route({ x: -22, z: 0, isInVehicle: false }, { x: 22, z: 2 });
  expect(route).toEqual([[-22, 0], [22, 2]]);
});

test("one mesh spans a long route and only the near dashes move between replans", () => {
  const scene = new THREE.Scene();
  const heightAt = mock((x, z) => z / 10);
  const trail = new WalkingTrail(scene, heightAt);
  const route = [[0, 0], [0, 200], [900, 200]];
  trail.update(route, 0, 0);
  expect(scene.children).toHaveLength(1);
  const mesh = trail.mesh;
  expect(mesh.count).toBeGreaterThan(700);
  expect(mesh.count).toBeLessThanOrEqual(mesh.instanceMatrix.count);
  const first = new THREE.Matrix4(), last = new THREE.Matrix4();
  mesh.getMatrixAt(0, first);
  mesh.getMatrixAt(mesh.count - 1, last);
  expect(first.elements[12]).toBeCloseTo(899.56);
  expect(first.elements[13]).toBeCloseTo(20.14);
  expect(last.elements[14]).toBeLessThan(1.5);
  const samples = heightAt.mock.calls.length;
  trail.update(route, 0, 0);
  expect(heightAt.mock.calls.length).toBe(samples);
  trail.update(route, 0, 2);
  expect(heightAt.mock.calls.length).toBe(samples + 1);
  mesh.getMatrixAt(mesh.count - 1, last);
  expect(last.elements[14]).toBeGreaterThanOrEqual(2);
  trail.update(null, 0, 2);
  expect(mesh.visible).toBe(false);
});

test("the last few meters remain visible after the HUD arrow disappears", () => {
  const trail = new WalkingTrail(new THREE.Scene(), () => 0);
  const route = [[0, 0], [0, 2]];
  trail.update(route, 0, 0);
  expect(trail.mesh.visible).toBe(true);
  expect(trail.mesh.count).toBeGreaterThan(0);
  trail.update(route, 0, 1.9);
  expect(trail.mesh.visible).toBe(false);
});
