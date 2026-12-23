import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {hasTerrainGrade,landHeight,surfaceHeight} from "./island-math.js";
import {registerStaticCoastline} from "./coastline-index.js";
import {normalizeIslandMap} from "./island-map-schema.js";
test("grade presence is memoized only for registered immutable terrain, with reference replacement and re-registration",()=>{
  const a={polygon:[[0,0],[30,0],[30,30],[0,30]],heightEdits:{}};
  assert.equal(hasTerrainGrade(a),false);
  a.heightEdits["1,1"]=1;assert.equal(hasTerrainGrade(a),true);
  delete a.heightEdits["1,1"];assert.equal(hasTerrainGrade(a),false);
  registerStaticCoastline(a);
  assert.equal(hasTerrainGrade(a),false);assert.equal(hasTerrainGrade({terrain:a}),false);
  a.heightEdits={"1,1":0};assert.equal(hasTerrainGrade(a),true);
  registerStaticCoastline(a,{preserveExisting:true});
  assert.equal(hasTerrainGrade(a),true);
  a.heightEdits={};assert.equal(hasTerrainGrade(a),false);
  a.heightEdits["2,3"]=-1;registerStaticCoastline(a);assert.equal(hasTerrainGrade(a),true);
  delete a.heightEdits["2,3"];registerStaticCoastline(a);assert.equal(hasTerrainGrade(a),false);
  a.elevationZones=[{}];assert.equal(hasTerrainGrade(a),true);
  a.elevationZones=[];a.flattenZones=[{}];assert.equal(hasTerrainGrade(a),true);
  a.flattenZones=[];assert.equal(hasTerrainGrade(a),false);
  a.heightEdits=Object.create({"1,1":0});assert.equal(hasTerrainGrade(a),true);
  a.heightEdits=null;assert.equal(hasTerrainGrade(a),false);
});
test("actual maps retain exact grade flags and heights across random points and dense authored edit cells",()=>{
  const dir=new URL("../data/island-maps/",import.meta.url);
  let seed=503249,points=0;
  const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(const file of fs.readdirSync(dir).filter(f=>f.endsWith(".json")&&f!=="regions-status.json")){
    const a=normalizeIslandMap(JSON.parse(fs.readFileSync(new URL(file,dir),"utf8"))),b=structuredClone(a);
    registerStaticCoastline(a.terrain,{cacheGradePresence:false});registerStaticCoastline(b.terrain);
    assert.equal(hasTerrainGrade(a),hasTerrainGrade(b));
    const q=Array.from({length:500},()=>[rng()*1000-500,rng()*700-350]);
    for(const key of Object.keys(a.terrain.heightEdits??{})){
      const [ix,iz]=key.split(",").map(Number);
      for(const dx of [-2,-1,0,1,2])for(const dz of [-2,-1,0,1,2])q.push([ix*2+dx,iz*2+dz]);
    }
    for(const [x,z] of q){assert.equal(landHeight(x,z,a),landHeight(x,z,b));assert.equal(surfaceHeight(x,z,a),surfaceHeight(x,z,b));points++;}
  }
  console.log({points});
});
