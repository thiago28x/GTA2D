import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { DrawDistanceManager } from "../../game3d/culling.js";

mock.module("three", () => THREE);
const { batchFoliageInstances, batchSeededFoliage } = await import("../../game3d/foliage-instances.js");

function fixture(points, { geometry = new THREE.BoxGeometry(), material = new THREE.MeshLambertMaterial() } = {}) {
  const parent = new THREE.Group();
  const roots = points.map(([x, z], index) => {
    const obj = new THREE.Mesh(geometry, material);
    obj.position.set(x, index * .2, z);
    obj.rotation.set(0, index * .25, 0);
    obj.scale.set(.8, 2, 1.3);
    obj.castShadow = obj.receiveShadow = true;
    obj.userData.stableId = "tree-" + index;
    parent.add(obj);
    return { obj, entry: { tier: "tree", x, z, obj } };
  });
  return { parent, roots };
}

function matrices(mesh) {
  const m = new THREE.Matrix4();
  return Array.from({ length: mesh.count }, (_, index) => {
    mesh.getMatrixAt(index, m);
    return m.elements.map(n => (Math.round(n * 10000) || 0) / 10000);
  });
}

test("shared tree meshes preserve transforms, materials, shadow flags and original culling roots", () => {
  const { parent, roots } = fixture([[5, 9], [7, 8], [10, 9], [33, 12]]);
  parent.position.set(3, 1, -2);
  parent.rotation.y = .18;
  const { batches } = batchFoliageInstances(parent, roots, { cellSize: 24 });
  expect(batches.length).toBe(1);
  const mesh = batches[0];
  expect(mesh.geometry).toBe(roots[0].obj.geometry);
  expect(mesh.material).toBe(roots[0].obj.material);
  expect(mesh.castShadow && mesh.receiveShadow).toBe(true);
  expect(matrices(mesh)).toEqual(roots.slice(0, 3).map(({obj}) => obj.matrix.elements.map(n => (Math.round(n * 10000) || 0) / 10000)));
  expect(roots.map(r => r.obj.layers.mask)).toEqual([0, 0, 0, 1]);
  expect(roots.every(({ obj }, i) => obj.parent === parent && obj.userData.stableId === "tree-" + i)).toBe(true);
  expect(mesh.boundingSphere.radius).toBeGreaterThan(1);
});

test("per-placement visibility compacts matrices and restores them after overview", () => {
  const { parent, roots } = fixture([[53, 0], [57, 0], [65, 0]]);
  const controller = batchFoliageInstances(parent, roots, { cellSize: 24 });
  const mesh = controller.batches[0];
  const manager = new DrawDistanceManager(0);
  manager.addMany(roots.map(r => r.entry));
  const bound = mesh.boundingSphere.clone();
  function update(x, options) { manager.update(x, 0, options); controller.flush(); }
  update(0);
  expect(matrices(mesh).map(m => m[12])).toEqual([53, 57]);
  update(-10);
  expect(mesh.count).toBe(0);
  expect(mesh.visible).toBe(false);
  update(0, { isOverview: true });
  expect(matrices(mesh).map(m => m[12])).toEqual([53, 57, 65]);
  update(120);
  expect(matrices(mesh).map(m => m[12])).toEqual([65]);
  expect(mesh.boundingSphere.equals(bound)).toBe(true);
  const version = mesh.instanceMatrix.version;
  update(120);
  expect(mesh.instanceMatrix.version).toBe(version);
  expect(mesh.instanceMatrix.updateRanges.length).toBeLessThanOrEqual(1);
});

test("no unsafe transforms, transparent plants or different shadow flags enter a batch", () => {
  const { parent, roots } = fixture([[1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0]]);
  roots[3].obj.material = roots[3].obj.material.clone();
  roots[3].obj.material.transparent = true;
  roots[4].obj.scale.x = -1;
  roots[5].obj.castShadow = false;
  const { batches } = batchFoliageInstances(parent, roots);
  expect(batches.map(mesh => mesh.count)).toEqual([3]);
  expect(roots.slice(3).map(r => r.obj.layers.mask)).toEqual([1, 1, 1]);
});

test("separate render roots cannot be replaced by multiple parts on one tree", () => {
  const { parent, roots } = fixture([[2, 1]]);
  const obj = new THREE.Group();
  const source = roots[0];
  obj.add(source.obj, source.obj.clone(), source.obj.clone());
  parent.add(obj);
  const { batches } = batchFoliageInstances(parent, [{ obj }]);
  expect(batches.length).toBe(0);
  expect(obj.children.length).toBe(3);
});


test("seeded cell retains varied paint and tightens its bounds around visible trees", () => {
  const { parent, roots } = fixture([[53, 0], [57, 0], [65, 0]]);
  for (const [i, {obj}] of roots.entries()) {
    obj.geometry = new THREE.BoxGeometry(1+i*.2, 1, 1);
    obj.material = new THREE.MeshLambertMaterial({color:[0x008800,0x884400,0x999900][i]});
  }
  const controller = batchSeededFoliage(parent, roots, { cellSize: 24 });
  const mesh = controller.batches[0];
  expect(mesh.geometry.drawRange.count).toBe(108);
  const color = mesh.geometry.attributes.color;
  expect(color.getY(0)).toBeCloseTo(roots[0].obj.material.color.g);
  expect(color.getX(24)).toBeCloseTo(roots[1].obj.material.color.r);
  const manager = new DrawDistanceManager(0);
  manager.addMany(roots.map(r => r.entry));
  const bound = mesh.geometry.boundingSphere.clone();
  manager.update(0, 0);
  controller.flush();
  expect(mesh.geometry.drawRange.count).toBe(72);
  expect(mesh.geometry.boundingSphere.radius).toBeLessThan(bound.radius);
  const version = mesh.geometry.index.version;
  manager.update(0, 0);
  controller.flush();
  expect(mesh.geometry.index.version).toBe(version);
  manager.update(0, 0, { isOverview: true });
  controller.flush();
  expect(mesh.geometry.drawRange.count).toBe(108);
  expect(mesh.geometry.boundingSphere.equals(bound)).toBe(true);
  manager.update(-15, 0);
  controller.flush();
  expect(mesh.visible).toBe(false);
});
