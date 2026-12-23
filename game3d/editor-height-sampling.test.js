import test from "node:test";
import assert from "node:assert/strict";
import { EditorHeightSampling } from "./editor-height-sampling.js";
import { bridgeProfiles, bridgeHeight } from "../shared/island-math.js";
import { isRoadPavement } from "../shared/road-furniture.js";

test("camera and placement frames reuse one road profile/pavement sampler until a shape edit", () => {
  const sampler = new EditorHeightSampling();
  const terrain = { polygon:[[-50,-40],[50,-40],[50,40],[-50,40]] };
  const road = {id:"r",type:"street",points:[[-60,0],[60,0]],smooth:false,bridgeHeight:.85};
  const roads = { paths:[road] };
  const a = sampler.get(terrain,roads,"map");
  const profiles = bridgeProfiles(a);
  const pavement = sampler.pavementTest(terrain,roads,"map");
  for (let i=0;i<50;i++) {
    assert.equal(sampler.get(terrain,roads,"map"),a);
    assert.equal(bridgeProfiles(sampler.get(terrain,roads,"map")),profiles);
    assert.equal(sampler.pavementTest(terrain,roads,"map"),pavement);
    assert.equal(pavement(0,i-20),isRoadPavement(0,i-20,a));
  }
  const oldHeight=bridgeHeight(-55,0,a);
  road.bridgeHeight=3;
  sampler.invalidate();
  const b=sampler.get(terrain,roads,"map");
  assert.notEqual(a,b);
  assert.notEqual(bridgeProfiles(b),profiles);
  assert.notEqual(sampler.pavementTest(terrain,roads,"map"),pavement);
  assert.ok(bridgeHeight(-55,0,b)>oldHeight);
  terrain.polygon=[[-75,-40],[75,-40],[75,40],[-75,40]];
  sampler.invalidate();
  const c=sampler.get(terrain,roads,"map");
  assert.equal(bridgeHeight(-55,0,c),0);
  assert.notEqual(sampler.get(terrain,roads,"other"),c);
  assert.notEqual(sampler.get({...terrain},roads,"other").terrain,terrain);
});
