import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three", () => THREE);

const {
  compactOpaqueBoxGroups, partitionLargeStaticInstances,
} = await import("../../game3d/vice-key-static-render.js");
const { batchStaticCity } = await import("../../game3d/static-batches.js");

function faceAssignments(mesh) {
  const g = mesh.geometry;
  return g.groups.flatMap(({ start, count, materialIndex }) => {
    const key = mesh.material[materialIndex].id;
    const faces = [];
    for (let i = start; i < start + count; i += 3) {
      faces.push([key, g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2)].join(":"));
    }
    return faces;
  }).sort();
}

test("a painted roof keeps every face, winding, UV and material while dropping duplicate draws", () => {
  const source = new THREE.BoxGeometry(2, .4, 3);
  const side = new THREE.MeshLambertMaterial({ color: 0x883333 });
  const top = new THREE.MeshLambertMaterial({ color: 0x331188 });
  const roof = new THREE.Mesh(source, [side, side, top, side, side, side]);
  const before = faceAssignments(roof);
  expect(compactOpaqueBoxGroups(roof)).toBe(true);
  expect(roof.geometry.groups).toHaveLength(2);
  expect(source.groups).toHaveLength(6);
  expect(faceAssignments(roof)).toEqual(before);
  for (const k of ["position", "normal", "uv"]) {
    expect(roof.geometry.attributes[k].array).toEqual(source.attributes[k].array);
  }
  top.transparent = true;
  const transparent = new THREE.Mesh(source, [side, side, top, side, side, side]);
  expect(compactOpaqueBoxGroups(transparent)).toBe(false);
});

test("spatial batches preserve existing instance colors, transforms and shadows", () => {
  const geo = new THREE.BoxGeometry(), mat = new THREE.MeshLambertMaterial();
  const root = new THREE.Group();
  const array = new THREE.InstancedMesh(geo, mat, 24);
  root.add(array);
  root.rotation.y = .2;
  array.position.x = 5;
  array.userData.staticWorldFrustumBatch = true;
  array.castShadow = array.receiveShadow = true;
  for (let i = 0; i < array.count; i++) {
    array.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i * 10, 1, 0));
    array.setColorAt(i, new THREE.Color().setRGB(i / 32, .5, .25));
  }
  root.updateMatrixWorld(true);
  const key = (obj, i) => {
    const t = new THREE.Matrix4(), color = new THREE.Color();
    obj.getMatrixAt(i, t);
    obj.getColorAt(i, color);
    return JSON.stringify([...t.elements, ...color.toArray()]);
  };
  const before = Array.from({ length: array.count }, (_, i) => key(array, i)).sort();
  const chunks = partitionLargeStaticInstances(array);
  expect(chunks.length).toBeGreaterThan(1);
  expect(chunks.flatMap(chunk => Array.from({ length: chunk.count }, (_, i) => key(chunk, i))).sort()).toEqual(before);
  for (const chunk of chunks) {
    expect(chunk.parent).toBe(root);
    expect(chunk.geometry).toBe(geo);
    expect(chunk.material).toBe(mat);
    expect(chunk.castShadow && chunk.receiveShadow).toBe(true);
    expect(chunk.position.x).toBe(array.position.x);
    expect(chunk.boundingSphere.radius).toBeLessThan(30);
  }
});

test("other callers keep legacy rendering by default", () => {
  const m = new THREE.MeshLambertMaterial();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), Array(6).fill(m));
  const world = { group: new THREE.Group(), cullables: [] };
  const island = { group: new THREE.Group(), cullables: [] };
  world.group.add(mesh);
  batchStaticCity(island, world);
  expect(mesh.geometry.groups).toHaveLength(6);
});
