import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { createFoliageClearance, createFoliageEraseQuery, EditorRoadFootprints, findOverlappingFoliageRecords } from "../../game3d/editor-foliage.js";
import { createPalmMesh } from "../../game3d/palm-foliage-presets.js";
import { createRoadPath } from "../../shared/road-network.js";
import { createRoadPavementTest } from "../../shared/road-furniture.js";

mock.module("three", () => THREE);
const { EditorMotionPreview } = await import("../../game3d/editor-motion-preview.js");
const { buildRoadAndPoleGroups } = await import("../../game3d/island.js");
const { createLeafyTree, createMangroveTree } = await import("../../game3d/foliage.js");

test("mangroves expose finite harvest points on the returned tree", () => {
  const points = createMangroveTree(42).userData.fruitPoints;
  expect(points.length).toBeGreaterThan(0);
  for (const point of points) {
    expect(point).toHaveLength(3);
    expect(point.every(Number.isFinite)).toBe(true);
  }
});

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
  expect(place(at(createLeafyTree(), -8.1, 0))).toBe(false);
  expect(place(at(createLeafyTree(), 8.1, 0))).toBe(false);
  expect(place(at(createLeafyTree(), 0, 0))).toBe(true);
  expect(place(at(createLeafyTree(), 0, 0))).toBe(false);
  expect(place(at(createLeafyTree(), 1.4, 0))).toBe(false);
  expect(place(at(createLeafyTree(), 3, 0))).toBe(true);
  expect(place(at(createLeafyTree(), 4, 0))).toBe(false);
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

test("ordered indexed placement keeps first pavement heading, same-stroke reservations and revisioned rebuilds",()=>{
 const roads=new EditorRoadFootprints();
 // Put many unrelated spans first, then two diagonal overlaps in opposite
 // directions. Index must preserve the original first SAT hit.
 for(let i=0;i<300;i++)roads.addStrip([[i*16+200,0,0,1],[i*16+208,0,0,1]],-3,3);
 for(let i=0;i<400;i++)roads.addStrip([[i*16+200,100,0,1],[i*16+208,100,0,1]],-3,3);
 for(let i=0;i<350;i++)roads.addStrip([[i*16+200,200,0,1],[i*16+208,200,0,1]],-3,3);
 roads.addStrip([[-20,-20,Math.SQRT1_2,-Math.SQRT1_2],[20,20,Math.SQRT1_2,-Math.SQRT1_2]],-3,3);
 roads.addStrip([[20,20,-Math.SQRT1_2,Math.SQRT1_2],[-20,-20,-Math.SQRT1_2,Math.SQRT1_2]],-3,3);
 const indexed=createFoliageClearance(roads,[],obj=>preview.bounds(obj),()=>false);
 const linear=createFoliageClearance(roads,[],obj=>preview.bounds(obj),()=>false,{indexed:false});
 function check(x,z,yaw){
  const a=at(createPalmMesh(THREE,"windward-low-lean"),x,z,yaw);
  const b=at(createPalmMesh(THREE,"windward-low-lean"),x,z,yaw);
  expect(indexed(a)).toBe(linear(b));
  expect(a.rotation.y).toBe(b.rotation.y);
 }
 for(let i=0;i<15;i++)check(-70+i*6,40,Math.PI/4);
 check(-3,3,Math.PI/4);check(-3,3,Math.PI/4);
 roads.clear();
 for(let i=0;i<1100;i++)roads.addStrip([[i*16+200,0,0,1],[i*16+208,0,0,1]],-3,3);
 roads.addStrip([[-10,70,0,1],[10,70,0,1]],-4,4);
 check(0,70,0);
});
test("erase stroke returns original-order candidates through lazy indexing and large-sweep fallback",()=>{
 const records=Array.from({length:600},(_,i)=>({id:i,obj:{position:{x:(i%30)*8,z:Math.floor(i/30)*8}}}));
 const q=createFoliageEraseQuery(records);
 for(let i=0;i<20;i++){
  const bounds={minX:i*2-8,maxX:i*2+8,minZ:16,maxZ:32};
  const inside=r=>r.obj.position.x>=bounds.minX&&r.obj.position.x<=bounds.maxX&&r.obj.position.z>=bounds.minZ&&r.obj.position.z<=bounds.maxZ;
  expect(q(bounds).filter(inside).map(r=>r.id)).toEqual(records.filter(inside).map(r=>r.id));
 }
 const huge={minX:-100,maxX:1000,minZ:-100,maxZ:1000};
 expect(q(huge)).toEqual(records);
});

test("findOverlappingFoliageRecords finds trees overlapping rotated houses and leaning palm crowns", () => {
  const house = at(new THREE.Mesh(new THREE.BoxGeometry(8, 4, 4)), 10, 0, Math.PI / 2);
  const houseRec = { id: "house-1", category: "building", obj: house };
  const deletedHouse = { id: "house-del", category: "building", deleted: true, obj: at(new THREE.Mesh(new THREE.BoxGeometry(6, 4, 6)), -20, 0) };
  const clippingLeafy = { id: "tree-hit", category: "foliage", obj: at(createLeafyTree(), 10, 4.5) };
  const leaningPalmHit = { id: "palm-hit", category: "foliage", obj: at(createPalmMesh(THREE, "windward-low-lean"), 7, 0) };
  const leaningPalmAway = { id: "palm-ok", category: "foliage", obj: at(createPalmMesh(THREE, "windward-low-lean"), 7, 0, Math.PI) };
  const clearTree = { id: "tree-ok", category: "foliage", obj: at(createLeafyTree(), -20, 0) };
  const deletedTree = { id: "tree-del", category: "foliage", deleted: true, obj: at(createLeafyTree(), 10, 0) };
  const propRec = { id: "prop-1", category: "prop", obj: at(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)), 10, 0) };

  const records = [houseRec, deletedHouse, clippingLeafy, leaningPalmHit, leaningPalmAway, clearTree, deletedTree, propRec];
  const hits = findOverlappingFoliageRecords(records, obj => preview.bounds(obj));
  expect(hits.map(r => r.id)).toEqual(["tree-hit", "palm-hit"]);

  // Broad-phase AABB index path (>=32 buildings) produces identical hits.
  const manyBuildings = Array.from({ length: 40 }, (_, i) => ({
    id: `filler-${i}`,
    category: "building",
    obj: at(new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4)), 100 + i * 12, 100),
  }));
  const indexedHits = findOverlappingFoliageRecords([...manyBuildings, ...records], obj => preview.bounds(obj));
  expect(indexedHits.map(r => r.id)).toEqual(["tree-hit", "palm-hit"]);

  // Subset buildingRecs scopes the check to just the passed buildings.
  expect(findOverlappingFoliageRecords(records, obj => preview.bounds(obj), { buildingRecs: manyBuildings })).toEqual([]);
});
