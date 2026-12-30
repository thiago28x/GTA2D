import { expect, mock, test } from "bun:test";
import * as THREE from "./vendor/three.module.min.js";

mock.module("three", () => THREE);
const { TurnMarkers, roadLaneOffsetAt } = await import("./turn-markers.js");

test("turn chevrons lie flat on level and sloping pavement, even around the bend", () => {
  for (const height of [() => 0, (x, z) => 2 + 0.08 * x - 0.12 * z]) {
    const scene = new THREE.Scene();
    const sample = mock(height);
    const markers = new TurnMarkers(scene, sample);
    const route = [[10, 32], [10, 20], [-10, 20]];
    markers.update(route, 10, 32);
    expect(scene.children).toHaveLength(1);
    expect(markers.centers.length).toBeGreaterThan(3);
    expect(markers.centers[0].fz).toBeCloseTo(-1);
    expect(markers.centers.at(-1).fx).toBeCloseTo(-1);
    expect(markers.centers.some(c => c.fx < -0.1 && c.fz < -0.1)).toBe(true);
    const position = markers.mesh.geometry.attributes.position;
    for (let i = 0; i < markers.centers.length * 12; i++) {
      const road = height(position.getX(i), position.getZ(i));
      expect(position.getY(i) - road).toBeCloseTo(0.12, 5);
    }
    const samples = sample.mock.calls.length;
    const version = position.version;
    markers.update(route, 10, 29);
    expect(sample.mock.calls.length).toBe(samples);
    expect(position.version).toBe(version);
  }
});

test("a bounded straight preview stays anchored through replans and fades at both ends", () => {
  const height = mock(() => 0);
  const markers = new TurnMarkers(new THREE.Scene(), height);
  markers.update([[3, 0], [0, 0], [0, -100]], 3, 0, 1);
  const centers = markers.centers;
  expect(centers.length).toBeGreaterThan(6);
  expect(centers.length).toBeLessThanOrEqual(10);
  expect(centers.every(c => c.cx === 0 && c.cz >= -54)).toBe(true);
  expect(centers.at(-1).alpha).toBeLessThan(0.4);
  const calls = height.mock.calls.length;
  markers.update([[0, -4], [0, -100]], 0, -4);
  expect(markers.centers[0].cz).toBeCloseTo(centers[1].cz);
  expect(height.mock.calls.length - calls).toBeLessThanOrEqual(3);
  markers.update([[0, -95], [0, -100]], 0, -95);
  expect(markers.centers.length).toBe(1);
  expect(markers.mesh.geometry.drawRange.count).toBe(48);
  markers.update(null, 0, 0);
  expect(markers.mesh.visible).toBe(false);
});

test("turn chevrons shift onto the right-hand driving lane and space 20% further apart", () => {
  const roads = [
    { width: 7.0, road: { type: "street" }, samples: [[0, 0], [60, 0]] },
    { width: 12.2, road: { type: "boulevard" }, samples: [[60, 0], [60, 60]] },
  ];
  const markers = new TurnMarkers(new THREE.Scene(), () => 0, {
    laneOffsetAt: (x, z) => roadLaneOffsetAt(x, z, roads),
  });
  markers.update([[0, 0], [60, 0]], 0, 0);
  expect(markers.centers.length).toBeGreaterThan(3);
  // Eastbound (+X) right-hand lane is +Z by width * 0.25 (1.75m).
  for (const c of markers.centers) {
    expect(c.cx).toBeGreaterThan(0);
    expect(c.cz).toBeCloseTo(1.75, 4);
  }
  expect(markers.centers[1].cx - markers.centers[0].cx).toBeCloseTo(5.4, 4);

  // Off-road approach stays centered (offset 0).
  expect(roadLaneOffsetAt(200, 200, roads)).toBe(0);
});
