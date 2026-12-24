import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { getLampSpots, getRoadLayout, roadFurnitureColliders } from "../../shared/road-furniture.js";

function readMap(id) {
  return JSON.parse(readFileSync(new URL("../../data/island-maps/" + id + ".json", import.meta.url)));
}

test("Rust Harbor street lamps follow the authored streets without duplicating pole colliders", () => {
  const map = readMap("rust-harbor-3");
  const { poles } = getRoadLayout(map);
  const lamps = getLampSpots(map, poles);
  expect(lamps.length).toBeGreaterThan(100);
  expect(lamps.length).toBe(poles.length);
  expect(roadFurnitureColliders(map).length).toBe(poles.length);
  for (const [i, lamp] of lamps.entries()) {
    expect(lamp.onUtilityPole).toBe(true);
    expect(lamp.x).toBe(poles[i].x);
    expect(lamp.z).toBe(poles[i].z);
    expect(Math.hypot(lamp.dirX, lamp.dirZ)).toBeCloseTo(1);
  }
  // There are lamps in walking distance of the shop row, not only by the grid's origin.
  expect(lamps.some(lamp => Math.hypot(lamp.x + 181, lamp.z - 219) < 30)).toBe(true);
});

test("legacy standalone streetlights still match their collision on Pelican Strip", () => {
  const current = readMap("pelican-strip-4");
  const {paths: _paths, ...legacyRoads} = current.roads;
  const map = {...current, roads: legacyRoads, terrain: {...current.terrain, roadsideLights: false}};
  const lamps = getLampSpots(map);
  expect(lamps.length).toBeGreaterThan(0);
  expect(lamps.every(lamp => !lamp.onUtilityPole)).toBe(true);
  expect(roadFurnitureColliders(map).length).toBe(getRoadLayout(map).poles.length + lamps.length);
});
