import { mock, test, expect } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { emptyZones, paintZoneCells } from "../../shared/island-zones.js";
mock.module("three", () => THREE);
const { EditorZoneOverlay, rebuildZoneMeshes } = await import("../../game3d/editor-zone-overlay.js");

function triangles(group) {
  const result = [];
  group.traverse(mesh => {
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.getAttribute("position"), index = mesh.geometry.getIndex();
    for (let i = 0; i < index.count; i += 3) {
      const tri = [mesh.material.color.getHex(), mesh.material.opacity];
      for (let k = i; k < i + 3; k++) {
        const j = index.getX(k);
        tri.push(pos.getX(j), pos.getY(j), pos.getZ(j));
      }
      result.push(tri.join(":"));
    }
  });
  return result.sort();
}

test("dirty-tile paint, erase and boundaries match full terrain overlay triangles, including protected districts", () => {
  const root = new THREE.Group(), legacy = new THREE.Group();
  const zones = emptyZones(), terrain = { baseElevation: .6 };
  const height = (x,z) => .1 * Math.sin(x / 17) - .05 * Math.cos(z / 11);
  const tiles = new EditorZoneOverlay(root,height);
  zones.protected["-1,0"] = "civic";
  zones.cells["38,30"] = "housing-rich";
  tiles.rebuild(zones, terrain);
  const distant = tiles.tiles.get("3,2").group.children[0].geometry;
  for (const [x,z,r,id] of [[-2,4,26,"housing-rich"], [2,4,13,"housing-budget"],
    [-96,-96,42,"commercial-budget"], [96,96,29,"housing-rich"], [-40,3,18,null], [91,99,80,null]]) {
    const changed = new Set();
    expect(paintZoneCells(zones,x,z,r,id,key => changed.add(key))).toBe(changed.size);
    tiles.update(zones, terrain, changed);
    rebuildZoneMeshes(legacy,zones,terrain,{heightAt:height});
    expect(triangles(root)).toEqual(triangles(legacy));
    expect(tiles.tiles.get("3,2").group.children[0].geometry).toBe(distant);
  }
  expect(zones.protected["-1,0"]).toBe("civic");
});

test("hidden or replaced island overlay retires exact old draw resources", () => {
  const root = new THREE.Group(), tiles = new EditorZoneOverlay(root);
  const before = emptyZones(), after = emptyZones();
  before.cells["0,0"] = "housing-rich";
  after.cells["25,0"] = "housing-rich";
  const terrain = {};
  tiles.rebuild(before, terrain);
  let disposed = 0;
  for (const tile of tiles.tiles.values()) for (const mesh of tile.group.children) {
    mesh.geometry.addEventListener("dispose", () => disposed++);
    mesh.material.addEventListener("dispose", () => disposed++);
  }
  tiles.update(after, terrain, []);
  expect(disposed).toBe(2);
  expect(tiles.tiles.size).toBe(1);
  expect(tiles.tiles.has("2,0")).toBe(true);
  tiles.update(after, terrain, [], false);
  expect(root.visible).toBe(false);
  expect(root.children).toHaveLength(0);
  expect(tiles.tiles.size).toBe(0);
});
