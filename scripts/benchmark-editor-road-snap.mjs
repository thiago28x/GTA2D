import fs from "node:fs";
import assert from "node:assert/strict";
import {sampleRoadCurve,closestPointOnSegment2D} from "../shared/road-network.js";
import {normalizeIslandMap} from "../shared/island-map-schema.js";
import {EditorRoadSnap} from "../game3d/editor-road-snap.js";
const SNAP_RADIUS=4.2,round2=n=>Math.round(n*100)/100;
function oldSnap(roads,x, z, { ignoreRoadId = null, ignoreNodeIndex = -1, gridSnap = 0.5 } = {}) {
    let bestNode = null;
    let bestNodeDist = SNAP_RADIUS;

    // 1. Prefer snapping to existing control points (especially endpoints)
    for (const road of roads) {
      for (let i = 0; i < road.points.length; i++) {
        if (road.id === ignoreRoadId && i === ignoreNodeIndex) continue;
        const [px, pz] = road.points[i];
        const d = Math.hypot(x - px, z - pz);
        if (d < bestNodeDist) {
          bestNodeDist = d;
          bestNode = { x: px, z: pz, kind: "node", roadId: road.id, nodeIndex: i };
        }
      }
    }
    if (bestNode) return bestNode;

    // 2. Snap to nearest point on any other road's sampled curve (clean T-junctions!)
    let bestCurve = null;
    let bestCurveDist = SNAP_RADIUS * 0.9;
    for (const road of roads) {
      if (road.id === ignoreRoadId) continue;
      const samples = sampleRoadCurve(road.points, road.smooth, 4.0);
      for (let i = 0; i < samples.length - 1; i++) {
        const cp = closestPointOnSegment2D(x, z, samples[i][0], samples[i][1], samples[i + 1][0], samples[i + 1][1]);
        if (cp.dist < bestCurveDist) {
          bestCurveDist = cp.dist;
          bestCurve = { x: round2(cp.x), z: round2(cp.z), kind: "road", roadId: road.id };
        }
      }
    }
    if (bestCurve) return bestCurve;

    // 3. Fallback to grid snap
    const sx = gridSnap > 0 ? Math.round(x / gridSnap) * gridSnap : x;
    const sz = gridSnap > 0 ? Math.round(z / gridSnap) * gridSnap : z;
    return { x: round2(sx), z: round2(sz), kind: "grid" };
  }


let seed=43;
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
let checked=0;
for(const file of fs.readdirSync(new URL("../data/island-maps/",import.meta.url)).filter(f=>f.endsWith(".json"))){
 const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL("../data/island-maps/"+file,import.meta.url),"utf8"))),roads=map.roads?.paths??[];
 if(!roads.length)continue;
 const cache=new EditorRoadSnap(),queries=[];
 const all=roads.flatMap(r=>r.points);
 for(let i=0;i<800;i++){
  const p=all[Math.floor(rand()*all.length)],r=roads[i%roads.length];
  const options={ignoreRoadId:i%3===0?r.id:null,ignoreNodeIndex:i%r.points.length,gridSnap:[0,.5,1,2][i%4]};
  queries.push([p[0]+(rand()-.5)*100,p[1]+(rand()-.5)*100,options]);
 }
 for(const [x,z,opts] of queries){assert.deepEqual(cache.snap(roads,x,z,opts),oldSnap(roads,x,z,opts));checked++;}
 const original=[],optimized=[];
 for(let r=0;r<4;r++)for(const fast of r%2?[true,false]:[false,true]){
  const begin=performance.now();
  for(const [x,z,o] of queries)(fast?cache.snap(roads,x,z,o):oldSnap(roads,x,z,o));
  (fast?optimized:original).push(performance.now()-begin);
 }
 // Change a road point in place; change smooth and replace a road instance.
 const road=roads[0];if(road.points.length){
  road.points[0][0]+=1.25;road.smooth=!road.smooth;
  for(const [x,z,o] of queries.slice(0,100)){assert.deepEqual(cache.snap(roads,x,z,o),oldSnap(roads,x,z,o));checked++;}
  roads[0]={...road,points:road.points.map(p=>[...p])};
  for(const [x,z,o] of queries.slice(0,100)){assert.deepEqual(cache.snap(roads,x,z,o),oldSnap(roads,x,z,o));checked++;}
 }
 console.log(JSON.stringify({file,roads:roads.length,queries:queries.length,originalMs:+median(original).toFixed(3),cachedMs:+median(optimized).toFixed(3)}));
}
// Degenerate and crossing ties, signed zero and a point mutation that keeps
// the same road/point array object.
const roads=[{id:"first",points:[[-10,0],[0,0],[10,0]],smooth:false},{id:"second",points:[[0,-10],[0,0],[0,10]],smooth:true},{id:"zero",points:[[0,-0],[0,-0]],smooth:true}];
const cache=new EditorRoadSnap();
for(const x of [-0,0,-4.2,4.2,-3.78,3.78,-.01,.01])for(const z of [-0,0,-4.2,4.2,-3.78,3.78]){
 const opts={ignoreRoadId:"zero",ignoreNodeIndex:0,gridSnap:.5};
 assert.deepEqual(cache.snap(roads,x,z,opts),oldSnap(roads,x,z,opts));checked++;
}
console.log("exact queries",checked);
