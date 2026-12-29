import { expect, test } from "bun:test";
import { clearGroundCache, resolveGround, resolveGroundSteps } from "../../shared/ground-resolver.js";

test("interrupted lot calculations leave a complete, reusable solution equivalent to synchronous resolution", () => {
  const state = {
    regionId: "vice-key-1", terrain: { authoredOnly: true, polygon: [[-50,-50],[50,-50],[50,50],[-50,50]] },
    roads: { paths: [{ id:"street", type:"suburb", points:[[-45,0],[45,0]] }] },
    objects: [{ id:"home", category:"building", source:"added", assetType:"house:bungalow", pos:[0,0,18], rotY:0, scale:1 }],
  };
  clearGroundCache();
  const expected = resolveGround(state);
  clearGroundCache();
  const partial = resolveGroundSteps(state);
  expect(partial.next().done).toBe(false);
  partial.return();
  const steps = resolveGroundSteps(state);
  let result;
  do { result = steps.next(); } while (!result.done);
  const actual = result.value;
  expect(actual.lots.length).toBeGreaterThan(0);
  expect(actual.lots).toEqual(expected.lots);
  expect(actual.diagnostics).toEqual(expected.diagnostics);
  expect(actual.fenceRuns).toEqual(expected.fenceRuns);
  expect(actual.getPadMask("home")).toEqual(expected.getPadMask("home"));
  expect(resolveGround(state)).toBe(actual);
});
