import { expect, test } from "bun:test";
import { canReuseModel, historyChanges, refreshPaintedFoliage } from "../../game3d/editor-history.js";

const house = { id: "house", source: "added", category: "building", assetType: "house:random",
  seed: 8, pos: [0,0,0], roadGen: "road-1|residential" };
const tree = { id: "palm", source: "added", category: "foliage", assetType: "palm",
  seed: 3, pos: [2,0,2] };
const map = { terrain: { halfLen: 124 }, roads: { paths: [] }, objects: [house] };

test("painting and erasing only touch the stroke's objects, in either direction", () => {
  const painted = { ...map, objects: [structuredClone(house), tree] };
  const changes = historyChanges(map, painted);
  expect(changes.ids).toEqual(new Set([tree.id]));
  expect(changes.list).toBe(true);
  expect(changes.ground).toBe(false);
  expect(historyChanges(painted, map)).toEqual(changes);
  const moved = historyChanges(painted, { ...map, objects: [house, { ...tree, pos: [7,0,2] }] });
  expect(moved.list).toBe(false);
  expect(moved.ground).toBe(false);
  const erased = historyChanges(map, { ...map, objects: [house, { id: "foliage-1",
    source: "default", category: "foliage", deleted: true }] });
  expect(erased.ground).toBe(false);
});

test("undo distinguishes ground, zone, and story changes from model changes", () => {
  const moved = historyChanges(map, { ...map, objects: [{ ...house, rotY: 1.5 }] });
  expect(moved.ground).toBe(true);
  expect(moved.list).toBe(false);
  expect(moved.ids).toEqual(new Set(["house"]));
  const hedge = { id: "hedge", assetType: "hedge", category: "fence" };
  expect(historyChanges(map, { ...map, objects: [house, hedge] }).ground).toBe(true);
  for (const patch of [{ terrain: { halfLen: 120 } }, { roads: { paths: [{ id: "r" }] } },
    { ground: { overrides: [{ objectId: "house" }] } }]) {
    const changes = historyChanges(map, { ...map, ...patch });
    expect(changes.ground).toBe(true);
    expect(changes.ids.size).toBe(0);
  }
  const zones = historyChanges(map, { ...map, zones: { cells: { "0,0": "hotel" } } });
  expect(zones.zones).toBe(true);
  expect(zones.ground).toBe(false);
  expect(historyChanges(map, { ...map, storyAnchors: { spawn: [1,2] } }).ground).toBe(false);
});

test("only matching models and clone sources are eligible for reuse", () => {
  expect(canReuseModel(house, { ...house, pos: [10,0,10], scale: 2 })).toBe(true);
  expect(canReuseModel(house, { ...house, seed: 5 })).toBe(false);
  expect(canReuseModel(house, { ...house, assetType: "house:randomShop" })).toBe(false);
  expect(canReuseModel(house, undefined)).toBe(false);
  const clone = { source: "clone", category: "building", cloneFrom: "default-1" };
  expect(canReuseModel(clone, { ...clone, rotY: 1 })).toBe(true);
  expect(canReuseModel(clone, { ...clone, cloneFrom: "default-2" })).toBe(false);
});

test("moving a tree off a driveway restores it without changing cached ground", () => {
  const ground = { parkingPolygons: [[[[[0,0],[4,0],[4,4],[0,4]]]]], displacedFoliage: new Set() };
  const obj = { visible: true };
  const records = new Map([[tree.id, { obj }]]);
  const update = entry => refreshPaintedFoliage({ objects: [entry] }, new Set([tree.id]), records, ground);
  update(tree);
  expect(obj.visible).toBe(false);
  update({ ...tree, pos: [8,0,2] });
  expect(obj.visible).toBe(true);
  expect(ground.displacedFoliage.size).toBe(0);
});
