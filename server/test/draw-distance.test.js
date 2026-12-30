import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { DrawDistanceManager, coastalHazeBand, getDrawDistancePreset } from "../../game3d/culling.js";
import { getRoadLayout } from "../../shared/road-furniture.js";
import map from "../../data/island-maps/vice-key-1.json";

mock.module("three", () => THREE);
const { NightLighting } = await import("../../game3d/night-lights.js");

test("Near round-trips as zero without changing existing distance preferences", () => {
  expect([0, 1, 2, 3, 4].map(id => getDrawDistancePreset(String(id)).buildingDist))
    .toEqual([65, 95, 135, 180, 265]);
  for (const value of [null, undefined, "", "bad", 7]) {
    expect(getDrawDistancePreset(value).id).toBe(2);
  }
});

test("Near shortens scenery while preserving Low's traffic and rider ranges", () => {
  const distance = new DrawDistanceManager(0);
  const building = { parent: {}, visible: true };
  distance.add({ tier: "building", x: 66, z: 0, obj: building });
  const car = { x: 66, z: 0, group: {} };
  const driven = { x: 200, z: 0, group: {} };
  const rider = { position: car, visible: true };
  const ped = { position: { x: 52, z: 0 }, visible: true };
  const other = { x: 77, z: 0, root: {} };
  const scene = {
    vehicles: [car, driven], activeVehicle: driven, remotePlayers: new Map([[1, other]]),
    npcEntries: new Map([[1, { built: { group: rider }, seated: true }], [2, { built: { group: ped } }]]),
  };
  distance.update(0, 0, scene);
  expect(building.visible).toBe(false);
  expect([car.group, driven.group, rider, ped, other.root].every(o => o.visible)).toBe(true);
  distance.update(-5, 0, scene);
  expect([car.group, rider, ped, other.root].every(o => !o.visible)).toBe(true);
  expect(driven.group.visible).toBe(true);
  distance.update(0, 0, { isOverview: true });
  expect(building.visible).toBe(true);
  distance.update(0, 0);
  expect(building.visible).toBe(false);
  distance.update(1, 0);
  expect(building.visible).toBe(true);
});

test("adaptive distance ignores brief dips and interruptions, and recovers within the selected limit", () => {
  const distance = new DrawDistanceManager(1);
  const sample = (fps, ms = 500) => distance.adjustForFps(fps, ms);
  sample(25);
  sample(25);
  sample(5, 2500);
  expect(sample(25)).toBeNull();
  sample(25);
  sample(25, 0);
  expect(sample(25)).toBeNull();
  sample(35);
  expect(sample(40)?.id).toBe(0);
  expect(distance.limit.id).toBe(1);
  expect(distance.preset.id).toBe(1);
  distance.advanceHaze(0.5);
  expect(distance.preset.id).toBe(0);
  for (let i = 0; i < 40; i++) expect(sample(30)).toBeNull();
  for (let i = 0; i < 29; i++) expect(sample(60)).toBeNull();
  expect(sample(60)?.id).toBe(1);
  for (let i = 0; i < 65; i++) expect(sample(60)).toBeNull();
  expect(distance.setLevel(4).buildingDist).toBe(265);
});

test("coastal haze peaks before the culling edge without changing the near street", () => {
  for (const id of [0, 1, 2, 3, 4]) {
    const { buildingDist } = getDrawDistancePreset(id);
    const { start, end } = coastalHazeBand(buildingDist);
    expect(start).toBeGreaterThanOrEqual(39);
    expect(end).toBeGreaterThan(start);
    expect(buildingDist - end).toBeGreaterThanOrEqual(10);
  }
});

test("shortening a view rolls the haze inward before removing its buildings", () => {
  const distance = new DrawDistanceManager(2);
  const building = { parent: {} };
  distance.add({ obj: building, tier: "building", x: 85, z: 0 });
  distance.setLevel(0, { transition: true });
  expect(distance.limit.id).toBe(0);
  expect(distance.preset.id).toBe(2);
  expect(distance.advanceHaze(0.22)).toBe(false);
  expect(distance.hazeDistance).toBeGreaterThan(65);
  expect(distance.hazeDistance).toBeLessThan(135);
  distance.update(0, 0);
  expect(building.visible).toBe(true);
  expect(distance.advanceHaze(0.24)).toBe(true);
  expect(distance.hazeDistance).toBe(65);
  distance.update(0, 0);
  expect(building.visible).toBe(false);
});

test("lengthening restores buildings before lifting haze and slider reversals don't jump", () => {
  const distance = new DrawDistanceManager(0);
  const building = { parent: {} };
  distance.add({ obj: building, tier: "building", x: 85, z: 0 });
  distance.setLevel(2, { transition: true });
  distance.update(0, 0);
  expect(building.visible).toBe(true);
  expect(distance.hazeDistance).toBe(65);
  distance.advanceHaze(0.25);
  const middle = distance.hazeDistance;
  distance.setLevel(0, { transition: true });
  expect(distance.hazeDistance).toBe(middle);
  expect(distance.preset.id).toBe(2);
  distance.advanceHaze(0.2);
  expect(distance.hazeDistance).toBeLessThan(middle);
  distance.advanceHaze(0.3);
  expect(distance.preset.id).toBe(0);
  expect(distance.hazeDistance).toBe(65);
});

test("lamp heads, pools and halos follow culled poles and return in overview", () => {
  const scene = new THREE.Scene();
  const poles = getRoadLayout(map).poles.map(({ x, z }) => {
    const obj = new THREE.Group();
    scene.add(obj);
    return { obj, tier: "pole", x, z };
  });
  const distance = new DrawDistanceManager(0);
  distance.addMany(poles);
  const previous = globalThis.document;
  const ctx = {
    createRadialGradient: () => ({ addColorStop() {} }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    fillRect() {}, putImageData() {},
  };
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  try {
    const lights = new NightLighting(scene, map, poles);
    const camera = new THREE.PerspectiveCamera();
    for (const isOverview of [false, true, false]) {
      distance.update(0, 0, { isOverview });
      lights.update(1 / 60, { camera, worldTime: 0 });
      const visible = poles.filter(p => p.obj.visible);
      if (!isOverview) expect(visible.length).toBeLessThan(poles.length);
      expect(lights.visibleLamps.map(l => l.pole)).toEqual(visible.map(p => p.obj));
      for (const { mesh } of lights.lampBatches) expect(mesh.count).toBe(visible.length);
      expect(lights.halos.count).toBe(visible.length);
    }
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
});

test("venue highlights follow placement, reuse their batch and disappear when inactive", async () => {
  const { venueReflections, updateReflections } = await import("../../game3d/venue-reflections.js");
  const venue = { assetType: "house:clubMarea", pos: [10, 0, 20], scale: 1.5, rotY: Math.PI / 2 };
  const scene = new THREE.Group(), spots = [];
  const batches = venueReflections({ ...map, objects: [venue, { ...venue, deleted: true }] }, scene, null, spots);
  expect(batches).toHaveLength(1);
  const [{ root }] = batches;
  const player = { x: 10, z: 20 };
  updateReflections(batches, player, 0);
  expect(root.children).toHaveLength(0);
  updateReflections(batches, { x: 500, z: 500 }, 1);
  expect(root.children).toHaveLength(0);
  updateReflections(batches, player, 1);
  expect(root.visible).toBeTrue();
  const [mesh] = root.children;
  expect(mesh.isInstancedMesh).toBeTrue();
  expect(mesh.material.depthWrite).toBeFalse();
  const opacity = mesh.material.opacity;
  updateReflections(batches, player, 0);
  expect(root.visible).toBeFalse();
  updateReflections(batches, player, .5);
  expect(root.children[0]).toBe(mesh);
  expect(mesh.material.opacity).toBeCloseTo(opacity / 2);
  const moved = [];
  venueReflections({ ...map, objects: [{ ...venue, pos: [30, 0, 20] }] }, scene, null, moved);
  expect(spots.length).toBeGreaterThan(0);
  for (const [i, spot] of spots.entries()) expect(moved[i].x - spot.x).toBeCloseTo(20);
});
