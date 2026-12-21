import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { DrawDistanceManager, sqDistanceToBuilding } from "../../game3d/culling.js";
mock.module("three", () => THREE);
const { prepareCityBuildingLod } = await import("../../game3d/city-building-lod.js");
const { batchStaticCity, equivalentStaticPaintKey } = await import("../../game3d/static-batches.js");
const mesh = (x, width = 1, mat = new THREE.MeshLambertMaterial()) => {
  const part = new THREE.Mesh(new THREE.BoxGeometry(width, 1, 1), mat);
  part.position.x = x;
  part.castShadow = part.receiveShadow = true;
  return part;
};
const group = () => new THREE.Group();
function setup() {
  const root = group(), building = group(), nested = group();
  root.add(building);
  building.userData.stableId = "landmark-stable";
  const shell = mesh(0, 28), pane = mesh(10), sign = mesh(12), pad = mesh(0, 80), trim = mesh(11);
  pane.name = "WindowGlass";
  pane.userData.cityFineDetail = true; // explicit protection wins
  sign.layers.set(2);
  sign.userData.cityFineDetail = true;
  pad.userData.groundPad = true;
  pad.userData.cityFineDetail = true;
  trim.userData.cityFineDetail = true;
  building.add(shell, pane, sign, pad, nested);
  nested.position.set(2, 1, 3);
  nested.scale.set(1.3, 0.8, 1.1);
  trim.rotation.set(0, -0.2, 0.1);
  nested.add(trim);
  const entry = { tier: "building", x: 0, z: 0, obj: building };
  const world = { group: root, cullables: [entry] };
  return { root, building, shell, pane, sign, pad, trim, entry, world };
}

test("trim moves to a separate LOD without changing its exact transform or structural geometry", () => {
  const { world, root, building, shell, pane, sign, pad, trim, entry } = setup();
  root.updateMatrixWorld(true);
  const original = trim.matrixWorld.toArray();
  prepareCityBuildingLod(world);
  root.updateMatrixWorld(true);
  expect(trim.parent).toBe(entry.buildingDetail);
  trim.matrixWorld.toArray().forEach((n, i) => expect(n).toBeCloseTo(original[i], 12));
  expect(building.userData.stableId).toBe("landmark-stable");
  for (const part of [shell, pane, sign, pad]) expect(part.parent).toBe(building);
  expect(sqDistanceToBuilding(entry.buildingBounds, 45, 0)).toBe(31 ** 2); // façade at 14 m, not the pad edge
});

test("distance and tiny shadow thresholds are independent, hysteretic, and bypassed for the shell in overview", () => {
  const { world, shell, trim, building, entry } = setup();
  prepareCityBuildingLod(world);
  const cull = new DrawDistanceManager(2);
  cull.addMany(world.cullables);
  cull.update(14, 0);
  expect(entry.buildingDetail.visible && trim.castShadow).toBe(true);
  cull.update(41, 0); // 27 m from the façade
  expect(entry.buildingDetail.visible).toBe(true);
  expect(trim.castShadow).toBe(false);
  cull.update(37, 0); // 23 m: not yet restored
  expect(trim.castShadow).toBe(false);
  cull.update(33, 0);
  expect(trim.castShadow).toBe(true);
  cull.update(53, 0); // 39 m: trim hidden, shell visible
  expect(entry.buildingDetail.visible).toBe(false);
  expect(building.visible && shell.castShadow).toBe(true);
  cull.update(49, 0);
  expect(entry.buildingDetail.visible).toBe(false);
  cull.update(45, 0);
  expect(entry.buildingDetail.visible).toBe(true);
  cull.update(0, 0, { isOverview: true });
  expect(entry.buildingDetail.visible).toBe(false);
  expect(building.visible && shell.castShadow).toBe(true);
  cull.update(0, 0);
  expect(entry.buildingDetail.visible && trim.castShadow).toBe(true);
  cull.update(49, 0); // 35 m: keep detail when opening and closing the map here.
  cull.update(49, 0, { isOverview: true });
  expect(entry.buildingDetail.visible).toBe(false);
  cull.update(49, 0);
  expect(entry.buildingDetail.visible).toBe(true);
});

test("tiny-shadow and detail switches can be run independently", () => {
  const { world, trim, entry } = setup();
  prepareCityBuildingLod(world, { trim: false, tinyShadows: true });
  const cull = new DrawDistanceManager(2);
  cull.addMany(world.cullables);
  cull.update(80, 0);
  expect(entry.buildingDetail.visible).toBe(true);
  expect(trim.castShadow).toBe(false);
  cull.update(0, 0);
  expect(trim.castShadow).toBe(true);
});

test("equivalent opaque fills preserve texture identity, render state, UVs, and shadow flags", () => {
  const tex = new THREE.Texture();
  const make = opts => new THREE.MeshLambertMaterial({ map: tex, ...opts });
  const a = make(), b = make();
  expect(equivalentStaticPaintKey(a)).toBe(equivalentStaticPaintKey(b));
  expect(equivalentStaticPaintKey(a)).not.toBe(equivalentStaticPaintKey(make({ map: tex.clone() })));
  expect(equivalentStaticPaintKey(a)).not.toBe(equivalentStaticPaintKey(make({ side: THREE.DoubleSide })));
  expect(equivalentStaticPaintKey(a)).not.toBe(equivalentStaticPaintKey(make({ fog: false })));
  expect(equivalentStaticPaintKey(make({ transparent: true }))).toBeNull();
  expect(equivalentStaticPaintKey(make({ emissive: 0xffff00 }))).toBeNull();
  expect(equivalentStaticPaintKey(make({ userData: { nightWindowGlow: true } }))).toBeNull();

  const island = { group: group(), cullables: [] }, root = group(), building = group();
  root.add(building);
  const p1 = mesh(1, 1, a), p2 = mesh(2, 1, b);
  const trim = mesh(3, 1, b);
  trim.userData.cityFineDetail = true;
  const windowPane = mesh(4, 1, a);
  windowPane.name = "WindowGlass";
  building.add(p1, p2, trim, windowPane);
  const entry = { tier: "building", x: 0, z: 0, obj: building };
  const world = { group: root, cullables: [entry] };
  prepareCityBuildingLod(world);
  const dispose = batchStaticCity(island, world, { cityMaterialBatching: true });
  expect(entry.buildingDetail.children).toEqual([trim]);
  expect(windowPane.parent).toBe(building);
  const merged = building.children.find(part => part.isMesh && part !== windowPane);
  expect(merged.material.map).toBe(tex);
  expect(merged.material.vertexColors).toBe(false);
  expect(merged.castShadow && merged.receiveShadow).toBe(true);
  expect(merged.geometry.attributes.uv.array).toEqual(
    new Float32Array([...p1.geometry.attributes.uv.array, ...p2.geometry.attributes.uv.array]),
  );
  let count = 0;
  merged.geometry.addEventListener("dispose", () => count++);
  dispose();
  dispose();
  expect(count).toBe(1);
});

test("garage PBR batching retains the shell, frames, sign and live emissive lamps", async () => {
  const { buildEnclosedGarage } = await import("../../buildings3d/archetypes/enclosedGarage.js");
  const root = group(), building = buildEnclosedGarage({ variant: "multiBay" });
  root.add(building);
  const entry = { tier: "building", x: 0, z: 0, obj: building };
  const world = { group: root, cullables: [entry] };
  const lights = building.children.filter(child => child.material?.emissive?.getHex());
  const counts = () => {
    let draws = 0, triangles = 0;
    building.traverse(child => {
      if (!child.isMesh) return;
      draws++;
      triangles += (child.geometry.index?.count ?? child.geometry.attributes.position.count) / 3;
    });
    return { draws, triangles };
  };
  const before = counts();
  expect(before.draws).toBeGreaterThan(15);
  prepareCityBuildingLod(world);
  batchStaticCity({ group: group(), cullables: [] }, world, { cityMaterialBatching: true });
  const after = counts();
  expect(after.draws).toBeLessThan(before.draws * 0.75);
  expect(after.triangles).toBe(before.triangles);
  for (const light of lights) expect(light.parent).toBe(building);
  expect(entry.buildingDetail.children.length).toBeGreaterThan(0);
  const matA = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.35 });
  const matB = matA.clone();
  expect(equivalentStaticPaintKey(matA)).not.toBeNull();
  expect(equivalentStaticPaintKey(matA)).toBe(equivalentStaticPaintKey(matB));
  matB.roughness = 0.7;
  expect(equivalentStaticPaintKey(matA)).not.toBe(equivalentStaticPaintKey(matB));
  expect(equivalentStaticPaintKey(new THREE.MeshPhysicalMaterial())).toBeNull();
});
