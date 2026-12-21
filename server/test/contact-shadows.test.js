import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { GRAPHICS_PROFILES, normalizeShadowMode, resolveShadowMode } from "../../game3d/graphics-quality.js";

mock.module("three", () => THREE);
const { ContactShadows } = await import("../../game3d/contact-shadows.js");

test("the explicit shadow choice overrides only the profile shadow flag", () => {
  expect(normalizeShadowMode(null)).toBe("auto");
  expect(normalizeShadowMode("invalid")).toBe("auto");
  for (const mode of ["sun", "contact", "off"]) {
    for (const profile of GRAPHICS_PROFILES) {
      expect(resolveShadowMode(normalizeShadowMode(mode), profile)).toBe(mode);
    }
  }
  expect(GRAPHICS_PROFILES.map(profile => resolveShadowMode("auto", profile))).toEqual(["off", "sun", "sun"]);
});

test("contact decals use one batched color-only draw and reject distant, airborne and water actors", () => {
  const scene = new THREE.Scene();
  const shadows = new ContactShadows(scene);
  const target = new THREE.Vector3(), player = { group: new THREE.Group(), isInVehicle: true };
  const car = x => {
    const group = new THREE.Group();
    group.position.x = x;
    return { group, heading: 0, groundY: 1.2, baseGroundY: 0.2 };
  };
  player.vehicle = car(0);
  const npc = { built: { group: new THREE.Group() } };
  shadows.update(target, player, [player.vehicle, car(12), car(80),
    { ...car(5), altitude: 1 }, { ...car(6), spec: { category: "watercraft" } }],
    new Map([[1, npc], [2, { ...npc, seated: true }]]));
  expect(shadows.mesh.count).toBe(3);
  expect(shadows.mesh.isInstancedMesh).toBe(true);
  expect(shadows.mesh.castShadow).toBe(false);
  expect(shadows.mesh.layers.isEnabled(0)).toBe(false);
  expect(shadows.mesh.layers.isEnabled(1)).toBe(true);
  const pose = new THREE.Matrix4();
  shadows.mesh.getMatrixAt(0, pose);
  expect(pose.elements[13]).toBeCloseTo(1.033);
  shadows.hide();
  expect(shadows.mesh.visible).toBe(false);
  shadows.dispose();
  expect(scene.children).toHaveLength(0);
});

test("on-foot shadows stay on the ground while jumping and don't follow swimmers", () => {
  const shadows = new ContactShadows(new THREE.Scene());
  const target = new THREE.Vector3();
  const group = new THREE.Group();
  group.position.y = 0.8;
  const player = { group, jumpY: 0.8 };
  shadows.update(target, player, [], new Map());
  const pose = new THREE.Matrix4();
  shadows.mesh.getMatrixAt(0, pose);
  expect(pose.elements[13]).toBeCloseTo(0.033);
  player.isSwimming = true;
  shadows.update(target, player, [], new Map());
  expect(shadows.mesh.visible).toBe(false);
});
