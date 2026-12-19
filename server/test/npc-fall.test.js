import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { createEjection } from "../../shared/ejection.js";
import { getMainRoadZ } from "../../shared/island-math.js";

mock.module("three", () => THREE);
const { NpcRenderer } = await import("../../game3d/npc-renderer.js");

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
