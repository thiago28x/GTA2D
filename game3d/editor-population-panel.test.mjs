import assert from "node:assert/strict";
import { test } from "node:test";
import { createPopulationFields,populationPanelText } from "./editor-population-panel.js";
import { trafficSettings } from "../shared/traffic-settings.js";
import { pedestrianSettings } from "../shared/pedestrian-settings.js";
test("paused population authoring fields initialize without a simulation and retain current road/focused input",()=>{
  const saved=globalThis.Option;
  globalThis.Option=function(label,value){this.label=label;this.value=value;};
  try{
    for(const [prefix,field,normalize] of [["traffic","traffic",trafficSettings],["ped","pedestrians",pedestrianSettings]]){
      let rebuilds=0;const nodes=new Map(),doc={activeElement:null,getElementById(id){
        if(!nodes.has(id)){
          let value="";
          nodes.set(id,{options:[],get value(){return value;},set value(v){value=String(v);},
            replaceChildren(...options){this.options=options;value=options[0]?.value??"";rebuilds++;},
            add(option){this.options.push(option);}});
        }
        return nodes.get(id);
      }};
      const $=id=>doc.getElementById(prefix+id),panel=createPopulationFields(prefix,normalize,{doc});
      const map={roads:{paths:[{id:"A",name:"Main St"},{id:"B",name:"Coast"}]},[field]:{spacing:71,limit:19,roads:{B:2}}};
      let state=panel.sync(map);
      panel.authoringHint(state,true);
      assert.equal($("Spacing").value,"71");assert.equal($("Limit").value,"19");
      assert.equal($("Road").options.length,3);assert.equal($("Weight").disabled,true);
      assert($("Stats").textContent.length>0);assert.equal(rebuilds,1);
      $("Road").value="B";state=panel.sync(map);panel.authoringHint(state,true);
      assert.equal($("Road").value,"B");assert.equal($("Weight").value,"2");assert.equal($("Weight").disabled,false);assert.equal(rebuilds,1);
      doc.activeElement=$("Spacing");$("Spacing").value="7";
      map[field].limit=20;state=panel.sync(map);assert.equal($("Spacing").value,"7");assert.equal($("Limit").value,"20");
      map[field].roads.B=0;state=panel.sync(map);panel.authoringHint(state,true);
      assert.equal($("Road").value,"B");assert.equal($("Weight").value,"0");assert.equal(rebuilds,2);
      map.roads.paths.pop();state=panel.sync(map);panel.authoringHint(state,true);
      assert.equal($("Road").value,"");assert.equal($("Weight").disabled,true);assert.equal(rebuilds,3);
    }
  }finally{globalThis.Option=saved;}
});
test("all newly added paused/preparing strings are translated to PT-BR, Spanish and Italian",()=>{
  for(const source of ["Density is saved to the map. Lane availability updates when the preview resumes.","Select a road to adjust its density.","Preview paused · density edits still save","Preparing population preview…"]){
    assert.equal(populationPanelText(source,"en"),source);
    for(const locale of ["pt","es","it"]){const value=populationPanelText(source,locale);assert(value&&value!==source);}
  }
});
