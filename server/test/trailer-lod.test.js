import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { DrawDistanceManager } from "../../game3d/culling.js";

mock.module("three", () => THREE);
const { batchStaticCity } = await import("../../game3d/static-batches.js");
const { createTrailerDetail, trailerShell } = await import("../../buildings3d/archetypes/trailerDetails.js");

function setup() {
  const scene = new THREE.Group();
  const trailer = new THREE.Group();
  scene.add(trailer);
  const detail = createTrailerDetail(trailer);
  return { scene, trailer, detail, entry: { obj: trailer, x: 0, z: 0, tier: "building" } };
}

test("trailer detail uses hysteresis, turns off in overview and returns up close", () => {
  const { trailer, detail, entry } = setup();
  const manager = new DrawDistanceManager();
  manager.addMany([entry]);
  manager.update(35, 0);
  expect(detail.visible).toBe(true);
  manager.update(39, 0);
  expect(detail.visible).toBe(false);
  expect(trailer.visible).toBe(true);
  manager.update(35, 0);
  expect(detail.visible).toBe(false);
  manager.update(31, 0);
  expect(detail.visible).toBe(true);
  manager.update(0, 0, { isOverview: true });
  expect(detail.visible).toBe(false);
  expect(trailer.visible).toBe(true);
  manager.update(0, 0);
  expect(detail.visible).toBe(true);
  manager.update(150, 0);
  expect(trailer.visible).toBe(false);
  expect(detail.visible).toBe(false);
});

test("batching never bakes close trailer parts into the base mesh or breaks fence LOD", () => {
  const { scene, trailer, detail, entry } = setup();
  const fence = new THREE.Group(), fenceNear = new THREE.Group(), fenceFar = new THREE.Group();
  fence.add(fenceNear, fenceFar);
  scene.add(fence);
  const fenceEntry = { obj: fence, x: 0, z: 0, tier: "fence", lodNear: fenceNear, lodFar: fenceFar };
  const mat = new THREE.MeshLambertMaterial();
  const add = (root, xs) => root.add(...xs.map(x => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), mat);
    mesh.position.x = x;
    return mesh;
  }));
  add(trailer, [0, 1]);
  add(detail, [2, 3]);
  batchStaticCity({ group: new THREE.Group(), cullables: [] }, { group: scene, cullables: [entry, fenceEntry] });
  expect(trailer.children.filter(o => o.isMesh)).toHaveLength(1);
  expect(detail.children.filter(o => o.isMesh)).toHaveLength(1);
  expect(trailer.clone(true).children.find(obj => obj.userData.trailerCloseDetail)).toBeTruthy();
  const manager = new DrawDistanceManager();
  manager.addMany([entry, fenceEntry]);
  manager.update(0, 0);
  expect(detail.visible).toBe(true);
  expect(fenceNear.visible).toBe(true);
  expect(fenceFar.visible).toBe(false);
  manager.update(0, 0, { isOverview: true });
  expect(trailer.children.filter(o => o.visible && o.isMesh)).toHaveLength(1);
  expect(detail.visible).toBe(false);
  expect(fenceNear.visible).toBe(false);
  expect(fenceFar.visible).toBe(true);
});

test("the swept trailer shell has outward-facing end caps and a compact mesh", () => {
  const root = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial();
  trailerShell(root,[[-2, .6, 2.6, 1.2], [1, .6, 2.6, 1.2], [2, .8, 2.3, 1.1]],0,mat);
  const { position, normal } = root.children[0].geometry.attributes;
  expect(position.count / 3).toBe(44);
  const capNormals = [];
  for (let i=0;i<position.count;i+=3) {
    if (position.getX(i)!==position.getX(i+1)||position.getX(i)!==position.getX(i+2)) continue;
    capNormals.push([position.getX(i),normal.getX(i)]);
  }
  expect(capNormals).toHaveLength(12);
  for (const [x,n] of capNormals) expect(n).toBe(Math.sign(x));
});
