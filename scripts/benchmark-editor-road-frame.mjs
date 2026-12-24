import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import assert from "node:assert/strict";
import { createNearestRoadFrameQuery,findNearestRoadFrame } from "../game3d/road-plots.js";
const med = values => values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
for(const mapId of ["vice-key-1", "rust-harbor-3"]) {
  const data=JSON.parse(readFileSync(new URL(`../data/island-maps/${mapId}.json`,import.meta.url)));
  const paths=data.roads.paths, queries=[];
  let seed=93212;
  const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<400;i++){
    const road=paths[Math.floor(rng()*paths.length)];
    const [x,z]=road.points[Math.floor(rng()*road.points.length)];
    queries.push([x+(rng()-.5)*48,z+(rng()-.5)*48,{maxDist:i%2 ? 10 : 26}]);
  }
  const direct=(x,z,opts)=>findNearestRoadFrame(x,z,paths,opts);
  const query=createNearestRoadFrameQuery(paths);
  assert.deepEqual(queries.map(args=>query(...args)),queries.map(args=>direct(...args)));
  const base=[],indexed=[],cold=[];
  for(let n=0;n<7;n++){
    let start=performance.now(); for(const args of queries)direct(...args); base.push(performance.now()-start);
    start=performance.now(); const ready=createNearestRoadFrameQuery(paths); cold.push(performance.now()-start);
    start=performance.now(); for(const args of queries)ready(...args); indexed.push(performance.now()-start);
  }
  console.log(mapId,`400 exact queries: linear ${med(base).toFixed(2)} ms, indexed ${med(indexed).toFixed(2)} ms; cold index ${med(cold).toFixed(2)} ms`);
}
