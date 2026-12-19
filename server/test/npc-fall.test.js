import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { createEjection } from "../../shared/ejection.js";
import { getMainRoadZ } from "../../shared/island-math.js";

mock.module("three", () => THREE);
const { NpcRenderer } = await import("../../game3d/npc-renderer.js");
const { renderNpcFall } = await import("../../game3d/npc-fall.js");

function setup() {
  const renderer = new NpcRenderer(new THREE.Scene());
  const npc = { id: "ped", presetId: "jason_coastal", x: 0, z: getMainRoadZ(0), heading: 0 };
  // Use a real transform without generating browser canvas textures.
  const group = new THREE.Group();
  renderer.group.add(group);
  renderer.entries.set(npc.id, {
    presetId: npc.presetId,
    built: { group, setPose() {}, dispose() {} },
  });
  const frame = (t) => renderer.sync([npc], [], t);
  const splash = () => renderer.group.getObjectByName("Yellow landing splash");
  return { renderer, npc, frame, splash };
}

test("a fallen pedestrian bounces twice and leaves a spreading yellow splash until removal", () => {
  const { renderer, npc, frame, splash } = setup();
  frame(0);
  const body = renderer.entries.get(npc.id).built.group;
  npc.dead = true;
  frame(0.1);
  frame(0.3);
  expect(splash()).toBeUndefined();
  frame(0.45);
  const mesh = splash();
  expect(mesh.material.color.getHex()).toBe(0xffda16);
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(0, matrix);
  const initial = matrix.elements[0];
  frame(0.6);
  const high = body.position.y;
  mesh.getMatrixAt(4, matrix);
  expect(matrix.elements[13]).toBeGreaterThan(0.1);
  frame(0.85);
  const low = body.position.y;
  frame(2);
  expect(high).toBeGreaterThan(low);
  expect(low).toBeGreaterThan(body.position.y);
  mesh.getMatrixAt(0, matrix);
  expect(matrix.elements[0]).toBeGreaterThan(initial);
  mesh.getMatrixAt(4, matrix);
  expect(matrix.elements[13]).toBe(0);
  renderer.sync([]);
  expect(renderer.group.children.length).toBe(0);
});

test("a shot-down pedestrian uses the same animated splash in red instead of yellow", () => {
  const normal = setup();
  const shot = setup();
  shot.npc.shotDown = true;
  for (const actor of [normal, shot]) {
    actor.frame(0);
    actor.npc.dead = true;
    actor.frame(0.1);
    actor.frame(0.3);
  }
  const blood = () => shot.renderer.group.getObjectByName("Blood landing splash");
  expect(blood()).toBeUndefined();
  const matrix = new THREE.Matrix4();
  const reference = new THREE.Matrix4();
  for (const time of [0.45, 0.6, 0.85, 2]) {
    shot.frame(time);
    normal.frame(time);
    const red = blood();
    const yellow = normal.splash();
    expect(red.material.color.getHex()).toBe(0xa81722);
    expect(shot.splash()).toBeUndefined();
    expect(red.count).toBe(yellow.count);
    for (let i = 0; i < red.count; i++) {
      red.getMatrixAt(i, matrix);
      yellow.getMatrixAt(i, reference);
      expect(matrix.elements).toEqual(reference.elements);
    }
  }
  shot.renderer.sync([]);
  expect(blood()).toBeUndefined();
  expect(shot.renderer.group.children.length).toBe(0);
});

test("officer deaths use blue for a shot or any other fall", () => {
  for (const shotDown of [true, false]) {
    const { renderer, npc, frame, splash } = setup();
    npc.routineId = "police_patrol";
    frame(0);
    npc.dead = true;
    npc.shotDown = shotDown;
    frame(0.10);
    const bluePool = () => renderer.group.getObjectByName("Blue landing splash");
    expect(bluePool()).toBeUndefined();
    frame(0.50);
    const blue = bluePool();
    expect(blue.material.color.getHex()).toBe(0x3079e6);
    expect(blue.count).toBe(16);
    expect(renderer.group.getObjectByName("Blood landing splash")).toBeUndefined();
    expect(splash()).toBeUndefined();
    frame(2);
    expect(bluePool()).toBe(blue);
    renderer.clear();
    expect(bluePool()).toBeUndefined();
  }
});

test("pools clear the graded asphalt without lifting the grass effect", () => {
  const map = { roads: { paths: [{ id: "street", type: "local", points: [[-30, 0], [30, 0]] }] } };
  const heightAt = (z) => {
    const group = new THREE.Group();
    new THREE.Group().add(group);
    const entry = { built: { group, setPose() {} } };
    renderNpcFall(entry, { x: 0, z, heading: 0, shotDown: true }, 0, 2, true, true, map);
    return entry.fall.splash.position.y;
  };
  expect(heightAt(0)).toBeGreaterThan(0.116);
  expect(heightAt(20)).toBeCloseTo(0.088);
});

test("a rider lands flat without getting up or replaying the splash", () => {
  const { renderer, npc, frame, splash } = setup();
  npc.dead = true;
  npc.ejection = createEjection({ ...npc, x: -2 }, npc, 8, "bike_crash");
  frame(0);
  frame(0.8);
  expect(splash()).toBeUndefined();
  frame(1.2);
  const mesh = splash();
  expect(mesh).toBeDefined();
  npc.ejection = null;
  frame(1.7);
  expect(splash()).toBe(mesh);
  expect(renderer.entries.get(npc.id).built.group.rotation.x).toBeCloseTo(Math.PI / 2);
  npc.dead = false;
  frame(2);
  expect(splash()).toBeUndefined();
  renderer.clear();
});
