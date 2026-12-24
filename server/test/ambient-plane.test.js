import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three", () => THREE);

const {
  AMBIENT_PLANE_INTERVAL_SEC,
  AMBIENT_PLANE_MODELS,
  AMBIENT_PLANE_SPAWN_RADIUS,
  planAmbientPlanePass,
  sampleAmbientPlanePose,
} = await import("../../game3d/ambient-plane.js");
const { VEHICLE_SPECS } = await import("../../shared/vehicle-catalog.js");
const { SEAPLANE_CRUISE_ALTITUDE } = await import("../../shared/seaplane-physics.js");

function seeded(seed = 12345) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

test("all ambient plane models exist in the vehicle catalog", () => {
  expect(AMBIENT_PLANE_INTERVAL_SEC).toBe(180);
  expect(AMBIENT_PLANE_MODELS.length).toBeGreaterThanOrEqual(4);
  for (const id of AMBIENT_PLANE_MODELS) {
    expect(VEHICLE_SPECS[id]).toBeDefined();
    expect(VEHICLE_SPECS[id].category).toBe("aircraft");
  }
});

test("planAmbientPlanePass generates valid edge-to-edge routes from random directions", () => {
  const rng = seeded(2027);
  const headings = new Set();
  const models = new Set();

  for (let i = 0; i < 60; i++) {
    const pass = planAmbientPlanePass(rng);
    expect(AMBIENT_PLANE_MODELS).toContain(pass.modelId);
    expect(pass.altitude).toBeGreaterThan(SEAPLANE_CRUISE_ALTITUDE + 5);
    expect(pass.altitude).toBeLessThan(30);
    const dist = Math.hypot(pass.endX - pass.startX, pass.endZ - pass.startZ);
    expect(dist).toBeCloseTo(AMBIENT_PLANE_SPAWN_RADIUS * 2, 4);
    expect(pass.duration).toBeCloseTo(dist / pass.speed, 4);
    headings.add(Math.round(pass.heading * 10));
    models.add(pass.modelId);
  }

  expect(headings.size).toBeGreaterThan(15);
  expect(models.size).toBe(AMBIENT_PLANE_MODELS.length);
});

test("sampleAmbientPlanePose interpolates smoothly from start to end and marks done", () => {
  const pass = planAmbientPlanePass(seeded(99));
  const start = sampleAmbientPlanePose(pass, 0);
  const mid = sampleAmbientPlanePose(pass, pass.duration / 2);
  const end = sampleAmbientPlanePose(pass, pass.duration);

  expect(start.x).toBeCloseTo(pass.startX, 6);
  expect(start.z).toBeCloseTo(pass.startZ, 6);
  expect(start.y).toBe(pass.altitude);
  expect(start.done).toBe(false);

  expect(mid.x).toBeCloseTo((pass.startX + pass.endX) / 2, 6);
  expect(mid.z).toBeCloseTo((pass.startZ + pass.endZ) / 2, 6);
  expect(mid.done).toBe(false);

  expect(end.x).toBeCloseTo(pass.endX, 6);
  expect(end.z).toBeCloseTo(pass.endZ, 6);
  expect(end.done).toBe(true);
});
