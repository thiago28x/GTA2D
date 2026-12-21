import { expect, test } from "bun:test";
import { ASSET_SHELVES, groupEditorAssets } from "../../game3d/editor-menu-groups.js";
import { HARBOR_ASSETS } from "../../shared/rust-harbor.js";
import { VEHICLE_IDS } from "../../shared/vehicle-catalog.js";

test("large palette sections split into named groups without adding, dropping, or rewriting assets", () => {
  const harbor = Object.keys(HARBOR_ASSETS).map(id => ({ type: "house:rh-" + id }));
  const cars = VEHICLE_IDS.map(id => ({ type: "car:" + id }));
  const home = { type: "house:random" };
  const groups = groupEditorAssets([
    { section: "Rust Harbor", items: harbor },
    { section: "Cars", items: cars },
    { section: "Middle Class", categoryId: "family", items: [home] },
  ]);
  expect(new Set(groups.flatMap(group => group.items))).toEqual(new Set([...harbor, ...cars, home]));
  expect(groups.flatMap(group => group.items)).toHaveLength(harbor.length + cars.length + 1);
  expect(Math.max(...groups.map(group => group.items.length))).toBeLessThan(45);
  expect(groups.find(group => group.items.includes(home)).shelf).toBe("homes");
  expect(groups.every(group => ASSET_SHELVES.some(([key]) => key === group.shelf))).toBe(true);
});
