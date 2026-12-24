import { expect, test } from "bun:test";
import { normalizeGround, normalizeIslandMap } from "../../shared/island-map-schema.js";
import { resolveGround, resolveMapGround, resolveStandaloneFences } from "../../shared/ground-resolver.js";

const terrain = { polygon: [[-30,-30],[30,-30],[30,30],[-30,30]] };
const options = { roadLayout: { sampledRoads: [] } };

test("redrawing a shared boundary replaces every render piece and survives a map round trip", () => {
  const objects = [-9,9].map(x => ({
    id: "house" + x, source: "added", category: "building",
    assetType: "house:ref7", pos: [x,0,0], scale: 1, rotY: 0,
  }));
  const overrides = objects.map(o => ({ objectId: o.id, autoFence: true }));
  const map = normalizeIslandMap({regionId:"vice-key-1", terrain, objects, ground:{overrides}});
  const original = resolveGround(map, options);
  expect(original.fenceRuns).toHaveLength(1);
  expect(original.fences.length).toBeGreaterThan(1);
  const hiddenFences = [original.fenceRuns[0].key];
  const line = { a:[1,-9], b:[-1,9], kind:"hedge" };
  const edited = normalizeIslandMap({...map, ground:{overrides, hiddenFences, fenceLines:[line]}});
  const result = resolveGround(edited, options);
  expect(result.fenceRuns).toHaveLength(1);
  expect(result.fenceRuns[0]).toMatchObject(line);
  expect(result.fences.every(f => f.kind === "hedge" && !f.shared)).toBe(true);
  expect(result.fences[0].a).toEqual(line.a);
  expect(result.fences.at(-1).b).toEqual(line.b);
  expect(resolveGround({...map, ground:{overrides, hiddenFences}}, options).fences).toHaveLength(0);
  expect(resolveGround(map, options)).toBe(original);
  expect(original.fences.length).toBeGreaterThan(1);
});

test("a line crossing water stays editable as one run with a gap", () => {
  const line = { a:[-12,0], b:[12,0], kind:"wall" };
  const map = {
    regionId:"vice-key-1", terrain:{...terrain, holes:[[[-2,-2],[2,-2],[2,2],[-2,2]]]},
    ground:{fenceLines:[line]},
  };
  const ground = resolveGround(map, options);
  expect(ground.fenceRuns[0].segments).toEqual([
    {a:[-12,0], b:[-2,0]}, {a:[2,0], b:[12,0]},
  ]);
  expect(ground.fences).toHaveLength(4);
  expect(ground.clipFenceLine([-1,0],[1,0])).toEqual([]);
});

test("long mask edges are indexed across every cell they cross", () => {
  const map = {
    regionId: "vice-key-1",
    terrain: {
      polygon: [[-60,-120],[60,-120],[60,120],[-60,120]],
      holes: [[[-1,-100],[1,-100],[1,100],[-1,100]]],
    },
    ground: { fenceLines: [{ a:[-10,60], b:[10,60], kind:"picket" }] },
  };
  const ground = resolveGround(map, options);
  expect(ground.clipFenceLine([-10,60],[10,60])).toEqual([
    {a:[-10,60], b:[-1,60]}, {a:[1,60], b:[10,60]},
  ]);
  expect(ground.fenceRuns[0].segments).toEqual([
    {a:[-10,60], b:[-1,60]}, {a:[1,60], b:[10,60]},
  ]);
});

test("drawing on an island without auto landscaping leaves it opted out", () => {
  const line = { a:[-10,12], b:[10,12], kind:"picket" };
  const ground = normalizeGround({fenceLines:[null, {...line,b:line.a}, {...line,kind:"bogus"}, line]});
  expect(ground.fenceLines).toEqual([line]);
  const map = normalizeIslandMap({ regionId:"mangrove-bay-2", terrain, ground });
  expect(resolveMapGround(map)).toBeNull();
  expect(resolveStandaloneFences(map).fenceRuns[0]).toMatchObject(line);
});
