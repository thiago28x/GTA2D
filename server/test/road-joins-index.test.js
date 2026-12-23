import {test,mock} from "bun:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const {joinedRoadSections}=await import("../../game3d/road-joins.js");
const {normalizeIslandMap}=await import("../../shared/island-map-schema.js");
const {getRoadLayout}=await import("../../shared/road-furniture.js");
const {bridgeProfiles}=await import("../../shared/island-math.js");
const {joinDistance}=await import("../../shared/road-network.js");
const compare=(roads,bridges)=>{
  const a=joinedRoadSections(roads,bridges,{indexed:false}),b=joinedRoadSections(roads,bridges);
  assert.deepEqual([...a.keys()],[...b.keys()]);
  let rows=0;
  for(const [road,layout] of a){const other=b.get(road);
    assert.deepEqual(other.rows,layout.rows);
    assert.deepEqual(other.freeEnds,layout.freeEnds);
    assert.deepEqual([...other.neighbors],[...layout.neighbors]);
    rows+=layout.rows.length;
  }
  return {roads:roads.length,rows};
};
test("all authored maps preserve entire original road join rows, neighbors and free-end order exactly",()=>{
  const dir=new URL("../../data/island-maps/",import.meta.url);
  let roads=0,rows=0;
  for(const file of fs.readdirSync(dir).filter(f=>f.endsWith(".json")&&f!=="regions-status.json")){
    const map=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL(file,dir),"utf8")));
    const result=compare(getRoadLayout(map).sampledRoads,bridgeProfiles(map));
    roads+=result.roads;rows+=result.rows;
  }
  console.log({roads,rows});
  assert.ok(roads>100&&rows>5000);
});
test("exact endpoint ties, opposing roads, three-way junctions, degenerate segments, width boundaries and mutable edits",()=>{
  const roads=[];
  const road=(id,width,samples,type="street",smooth=true)=>{
    const entry={road:{id,type,sidewalk:"standard",smooth},width,samples};roads.push(entry);return entry;
  };
  road("left",7,[[-12,0],[-6,0],[0,0]]);
  const threshold=road("right",7,[[.08,0],[6,1],[12,4]]);
  road("above",7,[[-12,100],[0,100]]);
  road("above2",7,[[.080000001,100],[12,100]]);
  road("three-a",7,[[-10,200],[0,200]]);
  road("three-b",7,[[0,200],[10,200]]);
  road("three-c",7,[[0,200],[0,210]]);
  road("loop",14,[[0,300],[1,301],[0,300]]);
  road("zero-segment",7,[[12,300],[12,300],[13,301]]);
  road("split-width-a",1,[[0,400],[-12,400]],"street");
  const limit=joinDistance(1,20);
  const wide=road("split-width-b",20,[[-1,400+limit],[1,400+limit]],"boulevard",false);
  road("cell-boundary",3,[[-16-1e-9,-16],[-16+1e-9,-14]]);
  road("cell-end",3,[[-16+1e-9,-14],[-13,-14]]);
  road("negative-end-a",8,[[-110,-100],[-100.08,-100]]);
  road("negative-end-b",8,[[-100,-100],[-90,-100]]);
  compare(roads,null);
  // Same references/lengths, changed coordinates and widths: no stale index.
  threshold.samples[0][0]=.080000001;
  wide.samples[0][1]+=.001;wide.samples[1][1]+=.001;wide.width=19;
  compare(roads,null);
  road("oversized-span",8,[[-900000,-900000],[900000,900000]]);
  compare(roads,null);
  road("large-fallback",4,[[1000001,0],[1000010,5]]);
  compare(roads,null);
});
