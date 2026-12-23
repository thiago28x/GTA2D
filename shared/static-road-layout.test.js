import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {normalizeIslandMap} from "./island-map-schema.js";
import {getRoadLayout,registerStaticRoadLayout,getLampSpots,roadFurnitureColliders} from "./road-furniture.js";
import {buildMissionRoadGraph} from "../game3d/mission-road-route.js";
import {createRoadPath} from "./road-network.js";
const dir=new URL("../data/island-maps/",import.meta.url);

test("registered startup layout exactly matches fresh layout on all maps and remains read-only during client consumers",()=>{
  for(const file of fs.readdirSync(dir).filter(f=>f.endsWith(".json")&&f!=="regions-status.json")){
    const linear=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL(file,dir),"utf8")));
    const map=structuredClone(linear);
    const fresh=getRoadLayout(linear);
    assert.notEqual(getRoadLayout(linear),fresh);
    registerStaticRoadLayout(map);
    const cached=getRoadLayout(map);
    assert.deepEqual(cached,fresh);
    assert.equal(getRoadLayout(map),cached);
    registerStaticRoadLayout(map,{preserveExisting:true});
    assert.equal(getRoadLayout(map),cached);
    assert.deepEqual(getLampSpots(map),getLampSpots(linear));
    assert.deepEqual(roadFurnitureColliders(map),roadFurnitureColliders(linear));
    // The mission graph consumes stored sampled roads; it must not mutate
    // them (other startup consumers share the same registered layout).
    if(file==="vice-key-1.json"||file==="rust-harbor-3.json"){
      buildMissionRoadGraph(cached.sampledRoads);
      assert.deepEqual(cached,fresh);
    }
  }
});

test("editor mutations stay fresh; registered maps invalidate on source replacement, length or explicit re-registration",()=>{
  const path=createRoadPath({id:"r",type:"suburb",poles:false,points:[[-10,0],[10,0]]});
  const map={regionId:"vice-key-1",terrain:{halfLen:60},roads:{paths:[path]},objects:[],
    furniture:{addedPoles:[],hiddenPoles:[],movedPoles:{}}};
  const first=getRoadLayout(map);
  map.furniture.addedPoles.push({id:"p",x:1,z:2});
  const second=getRoadLayout(map);
  assert.notEqual(first,second);
  assert.equal(second.poles.length,first.poles.length+1);
  registerStaticRoadLayout(map);
  const cached=getRoadLayout(map);
  assert.equal(getRoadLayout(map),cached);
  map.furniture.addedPoles.push({id:"p2",x:3,z:4});
  const afterLength=getRoadLayout(map);
  assert.notEqual(afterLength,cached);
  assert.deepEqual(afterLength,getRoadLayout(structuredClone(map)));
  map.furniture.addedPoles[0].x=12;
  registerStaticRoadLayout(map);
  const afterMove=getRoadLayout(map);
  assert.notEqual(afterMove,afterLength);
  assert.deepEqual(afterMove,getRoadLayout(structuredClone(map)));
  map.roads={paths:[createRoadPath({id:"r2",points:[[0,-10],[0,10]],poles:false})]};
  const afterRoad=getRoadLayout(map);
  assert.notEqual(afterRoad,afterMove);
  assert.deepEqual(afterRoad,getRoadLayout(structuredClone(map)));
  assert.deepEqual(getRoadLayout(null),getRoadLayout(null)); // Legacy fallback unchanged.
});
