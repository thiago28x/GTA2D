import { test, expect } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { PALM_FOLIAGE_PRESETS, PALM_VARIANTS, createPalmMesh, palmMeshData } from "../../game3d/palm-foliage-presets.js";

test("the palm catalog contains only the requested designs and distinct curved variants", () => {
  expect(PALM_FOLIAGE_PRESETS.map(p => p.type)).toEqual([
    "foliage:palm-vk-coconut",
    "foliage:palm-windward-surf",
    "foliage:palm-windward-arc",
    "foliage:palm-windward-s-bend",
    "foliage:palm-windward-low-lean",
    "foliage:palm-retro-sunset",
    "foliage:palm-paper-lagoon",
    "foliage:palm-poolside-pop",
  ]);
  const retained = { "vk-coconut":602, "windward-surf":660, "retro-sunset":144, "paper-lagoon":242 };
  const fingerprints=new Set();
  for (const {id} of PALM_VARIANTS) {
    const data=palmMeshData(id);
    expect(data.positions.length).toBe(data.triangles*9);
    expect(data.normals.length).toBe(data.positions.length);
    expect(data.colors.length).toBe(data.positions.length);
    expect(data.positions.every(Number.isFinite)).toBe(true);
    expect(data.bounds.min[1]).toBeGreaterThan(-.14);
    expect(data.bounds.max[1]).toBeGreaterThan(3.3);
    expect(data.triangles).toBeLessThan(800);
    if (retained[id]) expect(data.triangles).toBe(retained[id]);
    const a=new Bun.CryptoHasher("sha256").update(data.positions).digest("hex");
    const b=new Bun.CryptoHasher("sha256").update(palmMeshData(id).positions).digest("hex");
    expect(a).toBe(b);
    fingerprints.add(a);
  }
  expect(fingerprints.size).toBe(8);
  expect(palmMeshData("poolside-pop").triangles).toBeLessThan(400);
});

test("map instances use shared buffers, but independent maps can rotate and scale them", () => {
  const a=createPalmMesh(THREE,"windward-low-lean",1.02,0.35);
  const b=createPalmMesh(THREE,"windward-low-lean",0.86,2.10);
  const c=createPalmMesh(THREE,"vk-coconut");
  expect(a.isMesh).toBe(true);
  expect(a).not.toBe(b);
  expect(a.geometry).toBe(b.geometry);
  expect(a.material).toBe(b.material);
  expect(a.geometry).not.toBe(c.geometry);
  expect(a.rotation.y).toBe(.35);
  expect(b.rotation.y).toBe(2.10);
  expect(a.scale.x).toBe(1.02);
  const crown = palmMeshData("windward-low-lean").crownRoot;
  expect(a.userData.fruitAnchor.center).toEqual([crown[0], crown[1] - 0.27, crown[2]]);
  expect(a.userData.fruitAnchor.center[0]).toBeGreaterThan(2);
  expect(b.scale.x).toBe(.86);
  a.position.x=12;
  expect(b.position.x).toBe(0);
});
