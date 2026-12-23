import test from "node:test";
import assert from "node:assert/strict";
import {sparseTerrainSupportBounds,landHeight} from "./island-math.js";
import {registerStaticCoastline} from "./coastline-index.js";
test("sparse support bounds contain every bilinear edit, old fixed decimal aliases, and ignore editable/base terrain",()=>{
  const t={polygon:[[-100,-100],[100,-100],[100,100],[-100,100]],heightEdits:{"-4,-9":-3,"-3,-8":4,"10,6":8}};
  assert.equal(sparseTerrainSupportBounds(t),null);
  registerStaticCoastline(t);
  const b=sparseTerrainSupportBounds(t);
  assert.deepEqual(b,[-10.01,-20.01,22.01,14.01]);
  let points=0;
  for(let x=-30;x<=40;x+=.25)for(let z=-40;z<=30;z+=.25){
    if(x<b[0]||x>b[2]||z<b[1]||z>b[3]){
      assert.equal(landHeight(x,z,{terrain:t}),+0);points++;
    }
  }
  for(const [x,z] of [[b[0]-.000001,0],[b[2]+.000001,0],[0,b[1]-.000001],[0,b[3]+.000001]]){
    assert.equal(landHeight(x,z,{terrain:t}),+0);
    assert.equal(landHeight(+x.toFixed(5),+z.toFixed(5),{terrain:t}),+0);
  }
  t.elevationZones=[{}];assert.equal(sparseTerrainSupportBounds(t),null);
  t.elevationZones=[];t.flattenZones=[{}];assert.equal(sparseTerrainSupportBounds(t),null);
  t.flattenZones=[];t.heightEdits={};assert.equal(sparseTerrainSupportBounds(t),null);
  t.heightEdits={"a,b":1};assert.equal(sparseTerrainSupportBounds(t),null);
  console.log({points});
});
