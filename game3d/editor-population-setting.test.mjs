import assert from "node:assert/strict";
import { test } from "node:test";
import { bindPopulationNumber,populationSettingEdit } from "./editor-population-setting.js";
import { trafficSettings } from "../shared/traffic-settings.js";
import { pedestrianSettings } from "../shared/pedestrian-settings.js";
const roads=[{id:"A"},{id:"B"}];
test("three typed digits incur zero expensive preview commits until change/Enter",()=>{
  let commits=0,settings=trafficSettings({},roads),key;
  const input={valueAsNumber:60,addEventListener:(event,fn)=>{if(event==="keydown")key=fn;},blur(){this.onchange();}};
  bindPopulationNumber(input,field=>{
    const result=populationSettingEdit(trafficSettings,settings,roads,"spacing",field.valueAsNumber);
    if(result.changed){settings=result.settings;commits++;}
  });
  for(const value of [1,12,120]){input.valueAsNumber=value;input.oninput?.();}
  assert.equal(commits,0);
  let prevented=false;
  key({key:"Enter",preventDefault(){prevented=true;},stopPropagation(){}});
  assert(prevented);assert.equal(commits,1);assert.equal(settings.spacing,120);
  input.onchange();assert.equal(commits,1);
});
test("both populations clamp invalid or oversized fields and reject stale road IDs",()=>{
  for(const [normalize,limit] of [[trafficSettings,120],[pedestrianSettings,500]]){
    const start=normalize({spacing:42,limit:limit,roads:{A:2}},roads);
    let r=populationSettingEdit(normalize,start,roads,"spacing",NaN);
    assert.equal(r.changed,false);assert.equal(r.value,42);
    r=populationSettingEdit(normalize,start,roads,"limit",limit+100);
    assert.equal(r.changed,false);assert.equal(r.value,limit);
    r=populationSettingEdit(normalize,start,roads,"weight",0,"deleted-road");
    assert.equal(r.changed,false);assert.deepEqual(r.settings.roads,{A:2});
    r=populationSettingEdit(normalize,start,roads,"weight",1,"A");
    assert.equal(r.changed,true);assert.deepEqual(r.settings.roads,{});
    r=populationSettingEdit(normalize,start,roads,"weight",0,"B");
    assert.equal(r.changed,true);assert.deepEqual(r.settings.roads,{A:2,B:0});
    assert.deepEqual(start.roads,{A:2});
  }
});
