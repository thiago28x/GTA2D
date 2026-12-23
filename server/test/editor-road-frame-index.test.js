import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { findNearestRoadFrame,createNearestRoadFrameQuery } from "../../game3d/road-plots.js";
import { EditorHeightSampling } from "../../game3d/editor-height-sampling.js";
import { seedRoadPathsFromLegacy } from "../../shared/road-network.js";
import { REGIONS } from "../../shared/regions.js";

test("exact road edge-distance, direction, width and tie ordering across every authored island", () => {
  const dir = new URL("../../data/island-maps/", import.meta.url);
  const docs = REGIONS.map(r=>r.id+".json");
  let seed = 6987421, samples = 0;
  const rng = () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296);
  for(const name of docs) {
    const map = JSON.parse(readFileSync(new URL(name,dir)));
    const roads = map.roads?.paths ?? seedRoadPathsFromLegacy(map);
    const query = createNearestRoadFrameQuery(roads);
    const check = (x,z,maxDist) => {
      samples++;
      assert.deepEqual(query(x,z,{maxDist}),findNearestRoadFrame(x,z,roads,{maxDist}),name+` at ${x},${z}`);
    };
    for (let i=0;i<150;i++) {
      check(rng()*800-400,rng()*800-400,i%9===0 ? Infinity : i%2===0 ? 10 : 26);
      if (!roads.length) continue;
      const road=roads[Math.floor(rng()*roads.length)];
      const [x,z]=road.points[Math.floor(rng()*road.points.length)];
      check(x,z,10);
      check(x+(rng()-.5)*64,z+(rng()-.5)*64,26);
    }
  }
  expect(docs.length).toBe(10);
  expect(samples).toBe(4500);
  const tied = [{id:"first",type:"suburb",points:[[-20,0],[20,0]]},{id:"second",type:"suburb",points:[[-20,0],[20,0]]}];
  expect(createNearestRoadFrameQuery(tied)(2,10).roadId).toBe("first");
});

test("map and in-place road edits clear editor alignment caches before the next drag", () => {
  const sampler = new EditorHeightSampling(), terrain={};
  const roads={paths:[{id:"r",type:"suburb",points:[[0,0],[20,0]]}]};
  for(let i=0;i<5;i++) expect(sampler.roadFrame(terrain,roads,"one",2,3).z).toBe(0);
  roads.paths[0].points = [[0,12],[20,12]];
  sampler.invalidate();
  for(let i=0;i<5;i++) expect(sampler.roadFrame(terrain,roads,"one",2,3).z).toBe(12);
  const next={paths:[{id:"q",type:"suburb",points:[[0,5],[20,5]]}]};
  expect(sampler.roadFrame(terrain,next,"two",2,3).roadId).toBe("q");
});
