import { describe, test, expect } from "bun:test";
import viceKey from "../../data/island-maps/vice-key-1.json";
import { createDefaultIslandMap, normalizeIslandMap } from "../../shared/island-map-schema.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { getBasePierDefs, getPierDefs, isOnLandOrBridge } from "../../shared/island-math.js";
import { localOffsetToWorldSpot, isPierParkingModel } from "../../shared/parking-spots.js";
import { findOpenPierBerth, isPierParkingClear, pierParkingSize } from "../../shared/pier-parking.js";
import { VehicleRegistry } from "../../shared/vehicle-registry.js";

const modelBerth = (id, model, extra = {}) => ({ id, offset: [0, 0], headingOffset: 0,
  allowedCategories: [], allowedModels: [model], spawnChance: 1, respawnDelay: 30, ...extra });
const pierId = "vk-coastal-pass-pier-1";
const mapOf = objects => normalizeIslandMap({
  ...viceKey,
  terrain: { ...viceKey.terrain, noParkedVehicles: true },
  objects,
}, viceKey.regionId);
const added = (id = pierId) => structuredClone(viceKey.objects.find(o => o.id === pierId && !o.deleted));

describe("pier parking", () => {
  test("only boats, Caravan and Goose are legitimate pier vehicles", () => {
    expect(["seaplane", "goose", "jetSki", "speedboat", "airboat", "sailboat"].every(isPierParkingModel)).toBe(true);
    expect(["helicopter", "skyhawk", "mustang", "redHatchback", "unknown"].some(isPierParkingModel)).toBe(false);
    const berth = modelBerth("mixed", "helicopter", { allowedCategories: ["aircraft", "seaplane", "watercraft", "any"],
      allowedModels: ["skyhawk", "goose", "redHatchback", "speedboat"] });
    const map = mapOf([{ ...added(), parkingSpots: [berth] }]);
    expect(map.objects[0].parkingSpots[0].allowedModels).toEqual(["goose", "speedboat"]);
    expect(map.objects[0].parkingSpots[0].allowedCategories).toEqual(["seaplane", "watercraft"]);
  });

  test("both valid guaranteed water berths survive normalization and run in editor and server", () => {
    const p = added();
    p.parkingSpots = [modelBerth("boat", "speedboat"), modelBerth("goose", "goose")];
    const map = mapOf([p]);
    const entry = map.objects[0];
    const [boat, plane] = entry.parkingSpots;
    Object.assign(boat, findOpenPierBerth(entry, boat, [], map));
    Object.assign(plane, findOpenPierBerth(entry, plane, [boat], map));
    const expected = [boat, plane].map(spot => localOffsetToWorldSpot(entry, spot));
    expect(expected.every((pose, i) => isPierParkingClear(pose, pierParkingSize([boat, plane][i]), map))).toBe(true);
    const saved = normalizeIslandMap(JSON.parse(JSON.stringify(map)), viceKey.regionId);
    const virtual = buildIslandStaticLayout({ map: saved, generatedLotsOnly: true });
    const live = buildIslandStaticLayout({ map: saved });
    for (const [i, id] of ["speedboat", "goose"].entries()) {
      const near = v => v.modelId === id && Math.hypot(v.x - expected[i].x, v.z - expected[i].z) < .014;
      const preview = virtual.initialParkedVehicles.find(near);
      expect(preview).toBeDefined();
      expect(live.initialParkedVehicles.find(near)).toEqual(preview);
      expect(preview.respawnDelay).toBe(30);
      expect(isOnLandOrBridge(preview.x, preview.z, 0, map)).toBe(false);
    }
    const registry = new VehicleRegistry({ map: saved, parkedVehicles: live.initialParkedVehicles, trafficCount: 0 });
    expect([...registry.vehicles.values()].some(v => v.modelId === "goose")).toBe(true);
  });

  test("deck center, overlapping footprint and blocked craft are safely suppressed", () => {
    const p = { ...added(), parkingSpots: [modelBerth("on-deck", "speedboat"), modelBerth("wrong-model", "skyhawk")] };
    const map = mapOf([p]);
    const [x, , z] = p.pos;
    expect(isOnLandOrBridge(x, z, 0, map)).toBe(true);
    const layout = buildIslandStaticLayout({ map, generatedLotsOnly: true });
    expect(layout.initialParkedVehicles.some(v => v.modelId === "speedboat" || v.modelId === "skyhawk")).toBe(false);
    const [pier] = getPierDefs(map, true).filter(d => d.id === p.id);
    const edge = localOffsetToWorldSpot(p, { offset: [pier.width / 2 + .3, 0] });
    expect(isOnLandOrBridge(edge.x, edge.z, 0, map)).toBe(false);
    expect(isPierParkingClear(edge, { width: 3, length: 4 }, map)).toBe(false);
  });

  test("empty list disables inherited berth while omitted spots preserve legacy moorings", () => {
    const p = added();
    const inherited = mapOf([p]), disabled = mapOf([{ ...p, parkingSpots: [] }]);
    const nearPier = v => Math.hypot(v.x - p.pos[0], v.z - p.pos[2]) < 8;
    const array = map => [...Array(10).keys()].map(seed => buildIslandStaticLayout({ map, seed }).initialParkedVehicles.filter(nearPier));
    expect(array(inherited).some(boats => boats.length)).toBe(true);
    expect(array(disabled).every(boats => !boats.length)).toBe(true);
  });

  test("default, cloned and all authored pier types and the Ferris pier can carry overrides", () => {
    const map = createDefaultIslandMap("vice-key-1");
    const base = getBasePierDefs(map)[0];
    const p = (id, source, extra = {}) => ({
      id, source, category: "pier", scale: 1, rotY: base.rotY, pos: [base.x, 0, base.zCenter], parkingSpots: [], ...extra,
    });
    map.objects = [
      p(base.id, "default"),
      p("cloned-pier", "clone", { cloneFrom: base.id }),
      ...["short", "medium", "long", "wide"].map(kind => p(kind, "added", { assetType:"pier:" + kind })),
      p("ferris", "added", { category: "building", assetType: "house:ferris_pier" }),
    ];
    const saved = normalizeIslandMap(map, "vice-key-1");
    const defs = new Set(getPierDefs(saved, true).map(pier => pier.id));
    for (const entry of saved.objects) {
      expect(defs.has(entry.id)).toBe(true);
      expect(entry.parkingSpots).toEqual([]);
    }
  });
});
