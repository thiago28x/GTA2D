import { expect, mock, test } from "bun:test";
import * as THREE from "./vendor/three.module.min.js";

mock.module("three",()=>THREE);
const {createWorldSpeech}=await import("./world-speech.js");

test("scenery jokes yield to direct talk, mission focus, route prompts, and companions without replaying",()=>{
  const before={document:globalThis.document,window:globalThis.window};
  const el=()=>({
    children:[],style:{},hidden:false,textContent:"",
    setAttribute(){},
    appendChild(child){this.children.push(child);child.parent=this;},
    remove(){this.parent.children=this.parent.children.filter(c=>c!==this);},
  });
  globalThis.document={createElement:el,body:el()};
  globalThis.window={innerWidth:800,innerHeight:600};
  try{
    const cam=new THREE.PerspectiveCamera(48,4/3,.1,50);
    cam.position.set(0,1.2,6);cam.lookAt(0,1.2,0);cam.updateMatrixWorld();
    const root=new THREE.Group(), focus=[];
    const npcChat={focused:false,ambientVisible:false,hideAmbient(){this.ambientVisible=false;},
      showLine(_actor,text){focus.push(text);this.ambientVisible=true;return true;}};
    const speech=createWorldSpeech({npcChat,translate:x=>x,resolveSpeaker:()=>({root,height:1.4})});
    const draw=patch=>speech.update(cam,{x:0,z:0},{enabled:true,allowNpc:true,blockPrimary:false,blockAmbient:false,...patch});
    const routine=()=>speech.npc({npcId:83,kind:"ambient_life",text:"Window joke"},8,{overheadOnly:true});
    const ambientChildren=()=>document.body.children.flatMap(e=>e.children).map(e=>e.textContent);
    routine();draw();
    expect(ambientChildren()).toEqual(["Window joke"]);
    expect(focus).toEqual([]);
    speech.talk({id:"named-npc",name:"Local"},"Pick up at noon");
    draw();
    expect(focus).toEqual(["Pick up at noon"]);
    expect(ambientChildren()).toEqual([]);
    routine();speech.dismiss();draw();
    expect(ambientChildren()).toEqual([]);
    for(const policy of [{blockAmbient:true},{blockPrimary:true},{allowNpc:false}]){
      routine();draw(policy);draw();
      expect(ambientChildren()).toEqual([]);
    }
    npcChat.focused=true;
    routine();
    npcChat.focused=false;draw();
    expect(ambientChildren()).toEqual([]);
    routine();draw();
    expect(ambientChildren()).toEqual(["Window joke"]);
    speech.clear();
    speech.npc({npcId:84,kind:"greet",text:"Quiet mobile chatter"},8);
    draw({primaryAmbient:false,touchObstacles:()=>[]});
    expect(ambientChildren()).toEqual(["Quiet mobile chatter"]);
    expect(focus).toEqual(["Pick up at noon"]);
    speech.talk({id:"named-npc",name:"Local"},"Player-started conversation");
    draw({primaryAmbient:false,touchObstacles:()=>[]});
    expect(focus.at(-1)).toBe("Player-started conversation");
    speech.clear();
  }finally{
    for(const [key,value] of Object.entries(before)){
      if(value===undefined) delete globalThis[key];
      else globalThis[key]=value;
    }
  }
});
