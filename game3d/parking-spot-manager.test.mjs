import assert from "node:assert/strict";
import { test } from "node:test";
import { createParkingSpotManager } from "./parking-spot-manager.js";

test("closed parking dialog only updates active target/spot and overlay, opening refreshes real controls",()=>{
  let selected=null,created=0,formRebuilds=0,preview=0,overlay=0,mapReads=0;
  const saved={document:globalThis.document,Option:globalThis.Option};
  class Node{
    constructor(){this.classList={toggle(){}};this.children=[];this.previousElementSibling={};this.style={};this.events={};}
    closest(){return this;}
    replaceChildren(...children){formRebuilds++;this.children=children;}
    addEventListener(type,fn){this.events[type]=fn;}
    append(...items){this.children.push(...items);}
    set innerHTML(value){formRebuilds++;this.children=[];}
  }
  const root=new Node(),nodes=new Map();
  root.tagName="DIALOG";root.open=false;root.querySelectorAll=()=>[];
  root.querySelector=id=>{if(!nodes.has(id))nodes.set(id,new Node());return nodes.get(id);};
  globalThis.document={createElement:()=>{created++;return new Node();}};
  globalThis.Option=function(){created++;return new Node();};
  try{
    const manager=createParkingSpotManager({
      root,canvas:new Node(),selectedParkingTarget:()=>selected,
      getTransform:()=>({pos:[0,0,0],rotY:0,scale:1}),onChange:()=>{},setStatus:()=>{},
      useExistingMarkup:true,getWaterMap:()=>{mapReads++;throw Error("Closed pier must never serialize map");},
      refreshParkingOverlay:()=>overlay++,refreshParkingPreviewState:()=>preview++
    });
    const spot={id:"first",offset:[1,1],allowedCategories:["beat"],allowedModels:[],headingOffset:0};
    const second={...spot,id:"second",offset:[2,2]};
    const pier={id:"pier",name:"Pier",category:"pier",assetType:"pier:small",parkingSpots:[spot,second]};
    selected=pier;manager.refresh();
    assert(manager.selectSpot(pier,"second"));assert.equal(manager.activeIndex,1);
    manager.refresh();assert.equal(manager.activeIndex,1);
    pier.parkingSpots=[spot];manager.refresh();assert.equal(manager.activeIndex,0);
    assert.equal(created,0);assert.equal(formRebuilds,0);assert.equal(mapReads,0);assert.equal(preview,0);assert.equal(overlay,4);
    // Changing owner resets the active index even before the panel is shown.
    selected={id:"building",name:"Test lot",assetType:"house:test",parkingSpots:[spot,second]};
    manager.refresh();assert.equal(manager.activeIndex,0);
    root.open=true;
    manager.refresh();
    assert(created>0);assert(formRebuilds>0);assert.equal(preview,1);
    assert.equal(root.querySelector("#parkingTargetName").textContent,"Test lot");
    assert.equal(root.querySelector("#inSpotX").value,1);
    assert.equal(root.querySelector("#parkingSpotList").children.length,2);
    assert.equal(mapReads,0);assert.equal(overlay,6);
  }finally{globalThis.document=saved.document;globalThis.Option=saved.Option;}
});
