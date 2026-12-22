import { expect, test } from "bun:test";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { bridgeHeight } from "../../shared/island-math.js";
import { loadRegionMap } from "../world/map-loader.js";

test("authored vehicles remain on bridge decks even with ambient parking disabled", () => {
  const map = structuredClone(loadRegionMap("rust-harbor-3"));
  const [x, z] = [-120, 142];
  expect(bridgeHeight(x, z, map)).toBeGreaterThan(0);
  map.terrain.noParkedVehicles = true;
  map.objects.push({ id: "bridge-test-car", source: "added", assetType: "car:yellowTaxiCab", category: "car", pos: [x, 0.06, z], rotY: 0, scale: 1 });
  expect(buildIslandStaticLayout({ map }).initialParkedVehicles.some(v => v.modelId === "yellowTaxiCab" && v.x === x && v.z === z)).toBe(true);
});
