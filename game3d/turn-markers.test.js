import { expect, mock, test } from "bun:test";
import * as THREE from "./vendor/three.module.min.js";

mock.module("three", () => THREE);
const { TurnMarkers } = await import("./turn-markers.js");

test("turn chevrons lie flat on level and sloping pavement, even around the bend", () => {
  for (const height of [() => 0, (x, z) => 2 + 0.08 * x - 0.12 * z]) {
    const scene = new THREE.Scene();
    const sample = mock(height);
    const markers = new TurnMarkers(scene, sample);
    const turn = { x: 10, z: 20, inX: 0, inZ: -1, outX: -1, outZ: 0 };
    markers.update(turn, 10, 32);
    expect(scene.children).toHaveLength(1);
    const position = markers.mesh.geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const road = height(position.getX(i), position.getZ(i));
      expect(position.getY(i) - road).toBeCloseTo(0.12, 5);
    }
    const samples = sample.mock.calls.length;
    const version = position.version;
    markers.update(turn, 10, 29);
    expect(sample.mock.calls.length).toBe(samples);
    expect(position.version).toBe(version);
  }
});
