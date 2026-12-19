import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { createFoliageClearance, EditorRoadFootprints } from "../../game3d/editor-foliage.js";
import { createPalmMesh } from "../../game3d/palm-foliage-presets.js";
import { createRoadPath } from "../../shared/road-network.js";
import { createRoadPavementTest } from "../../shared/road-furniture.js";

mock.module("three", () => THREE);
const { EditorMotionPreview } = await import("../../game3d/editor-motion-preview.js");
const { buildRoadAndPoleGroups } = await import("../../game3d/island.js");
const { createLeafyTree } = await import("../../game3d/foliage.js");
const preview = new EditorMotionPreview(new THREE.Scene());
const stroke = (roads = new EditorRoadFootprints(), records = []) =>
  createFoliageClearance(roads, records, obj => preview.bounds(obj), rec => rec.category === "foliage");

function at(obj, x, z, yaw = 0) {
  obj.position.set(x, 0, z);
  obj.rotation.y = yaw;
  return obj;
}

function roadsFor(paths, roads = new EditorRoadFootprints()) {
  const map = { terrain: { halfLen: 124 }, roads: { paths } };
  const mat = new THREE.MeshLambertMaterial();
  buildRoadAndPoleGroups(map, { roadMat: mat, sidewalkMat: mat, grassMat: mat,
    shoulderMat: mat, whiteLineMat: mat, yellowLineMat: mat }, [], [], roads);
  return roads;
}

test("brush checks the full rotated house and the off-centre crown of a leaning palm", () => {
  const house = at(new THREE.Mesh(new THREE.BoxGeometry(8, 4, 2)), 10, 0, Math.PI/2);
  house.scale.setScalar(1.5);
  const rec = { category: "building", obj: house };
  const place = stroke(undefined, [rec]);
  expect(place(at(createLeafyTree(), 10, 5))).toBe(false);
  expect(place(at(createPalmMesh(THREE, "windward-low-lean"), 6, 0))).toBe(false);
  expect(place(at(createPalmMesh(THREE, "windward-low-lean"), 6, 0, Math.PI))).toBe(true);
  rec.deleted = true;
  expect(stroke(undefined, [rec])(at(createLeafyTree(), 10, 0))).toBe(true);
});

test("small brush dabs avoid existing, same-stroke and automatically planted trees", () => {
  const roads = new EditorRoadFootprints();
  roads.trees.push(at(createLeafyTree(), -10, 0));
  const place = stroke(roads, [{ category: "foliage", obj: at(createLeafyTree(), 10, 0) }]);
  expect(place(at(createLeafyTree(), -8, 0))).toBe(false);
  expect(place(at(createLeafyTree(), 8, 0))).toBe(false);
  expect(place(at(createLeafyTree(), 0, 0))).toBe(true);
  expect(place(at(createLeafyTree(), 0, 0))).toBe(false);
  expect(place(at(createLeafyTree(), 1.4, 0))).toBe(false);
  expect(place(at(createLeafyTree(), 3, 0))).toBe(false);
  expect(place(at(createLeafyTree(), 4, 0))).toBe(true);
  const palm = x => at(createPalmMesh(THREE, "windward-low-lean"), x, 10, x < 0 ? Math.PI : 0);
  expect(place(palm(-0.7))).toBe(true);
  expect(place(palm(0.7))).toBe(false);
});

test("parkway pavement blocks overhang, leaving room on sidewalks and uninterrupted grass", () => {
  const parkway = createRoadPath({ id: "park", type: "parkway", points: [[-60,0],[60,0]],
    lampSpacing: 0, treeSpacing: 0 });
  const cross = createRoadPath({ id: "cross", type: "suburb", points: [[0,-30],[0,30]] });
  const paths = [parkway, cross];
  const roads = roadsFor(paths);
  const place = stroke(roads);
  expect(place(at(createLeafyTree(), 0, 0))).toBe(false);
  expect(place(at(createLeafyTree(), 30, 4))).toBe(false);
  expect(place(at(createLeafyTree(), 30, 8.5))).toBe(false);
  expect(place(at(createLeafyTree(), 30, 9.5, Math.PI/4))).toBe(true);
  expect(place(at(createLeafyTree(), 30, 0, Math.PI/4))).toBe(true);
  expect(place(at(createLeafyTree(), 59, 0))).toBe(false);
  // Loading, undo and redo run the editor's pavement cleanup.
  const cleanup = createRoadPavementTest({ roads: { paths } });
  expect(cleanup(30, 0, 0.35)).toBe(false);
  expect(cleanup(0, 0, 0.35)).toBe(true);
  expect(cleanup(30, 4, 0.35)).toBe(true);
});

test("a rebuilt street blocks its turning circle and releases the old pavement", () => {
  const road = createRoadPath({ id: "end", type: "suburb", points: [[-30,0],[30,0]], culDeSacEnd: true });
  const roads = roadsFor([road]);
  expect(stroke(roads)(at(createLeafyTree(), 32, 5.8))).toBe(false);
  roadsFor([{ ...road, points: [[-30,20],[30,20]] }], roads);
  expect(stroke(roads)(at(createLeafyTree(), 32, 5.8))).toBe(true);
});

test("a diagonal road uses its actual curb and allows a palm to lean away from it", () => {
  const roads = roadsFor([createRoadPath({ id: "diagonal", type: "suburb",
    points: [[-30,-30],[30,30]] })]);
  const place = stroke(roads);
  const offset = 4.2 / Math.SQRT2;
  expect(place(at(createLeafyTree(), -offset, offset))).toBe(false);
  const palm = at(createPalmMesh(THREE, "windward-low-lean"), -offset, offset, Math.PI/4);
  expect(place(palm)).toBe(true);
  expect(palm.position.toArray()).toEqual([-offset, 0, offset]);
  expect(palm.rotation.y).not.toBe(Math.PI/4);
});
