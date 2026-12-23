// Draw-free regression on the existing Three camera/projector and speech engine.
import {registerHooks} from "node:module";
import assert from "node:assert/strict";
const threeUrl=new URL("../game3d/vendor/three.module.min.js",import.meta.url).href;
registerHooks({resolve(spec,ctx,next){
  return spec==="three"?{url:threeUrl,shortCircuit:true}:next(spec,ctx);
}});
const [THREE,{createWorldSpeech}]=await Promise.all([
  import(threeUrl),import("../game3d/world-speech.js"),
]);

function element(){
  return {hidden:false,textContent:"",children:[],style:{},setAttribute(){},
    appendChild(child){this.children.push(child);child.parent=this;},
    remove(){if(this.parent)this.parent.children=this.parent.children.filter(child=>child!==this);},
  };
}

{
  const oldDocument=globalThis.document,oldWindow=globalThis.window;
  const body=element(),primary=[],voiced=[];
  globalThis.document={body,createElement:element};
  globalThis.window={innerWidth:1000,innerHeight:600};
  try {
    const scene=new THREE.Scene();
    const companion=new THREE.Group();
    const otherPlayer=new THREE.Group();
    otherPlayer.position.x=-1.3;
    scene.add(companion,otherPlayer);
    const camera=new THREE.PerspectiveCamera(55,1000/600,.1,150);
    camera.position.set(0,3,6);camera.lookAt(0,1,0);camera.updateMatrixWorld();
    const npcChat={focused:false,ambientVisible:false,
      showLine(speaker,text){primary.push({speaker,text});this.ambientVisible=true;return true;},
      hideAmbient(){this.ambientVisible=false;},
    };
    const world=createWorldSpeech({npcChat,resolveSpeaker(kind,msg) {
      if(kind==="companion" && msg.actorId==="date_actor" && msg.visitId==="visit_a")
        return {root:companion,height:1.72};
      if(kind==="player" && msg.speakerNetId==="active_other")
        return {root:otherPlayer,height:1.9};
      return null;
    },translate:text=>text,onNpcVoice:message=>voiced.push(message.voice)});
    const player={x:0,z:1}, options={enabled:true,allowNpc:false,allowCompanion:true,blockPrimary:false,blockAmbient:false};
    const update=(overrides={})=>world.update(camera,player,{...options,...overrides});
    const line=(id,text)=>({id,name:"Isla",presetId:"bikini_coral",text,actorId:"date_actor",visitId:"visit_a",voice:"companionWarm"});
    const publicBubble=text=>body.children[0]?.children.some(node=>node.textContent===text && !node.hidden);
    world.companion(line("serve","Coffee's here."));
    update();
    assert.equal(publicBubble("Coffee's here."),true);
    assert.equal(primary.length,0);
    assert.equal(voiced.length,0);
    assert.equal(world.talking,false);

    world.companion(line("talk","Found a good table this time."),{primary:true});
    update();update();
    assert.equal(primary.at(-1).speaker.name,"Isla");
    assert.equal(primary.at(-1).speaker.id,"date_actor");
    assert.equal(primary.at(-1).text,"Found a good table this time.");
    assert.equal(world.companionTalking,true);
    assert.equal(world.hasNext,false);
    assert.deepEqual(voiced,["companionWarm"]);
    assert.equal(world.companion(line("serve-late","The waiter left.")),false);
    player.z=4;
    update();
    assert.equal(npcChat.ambientVisible,false);
    assert.equal(world.talking,false);
    assert.equal(publicBubble("Found a good table this time."),true);
    player.z=1;
    update();
    assert.equal(npcChat.ambientVisible,false);
    assert.equal(voiced.length,1);
    world.companion(line("another","Ready whenever you are."),{primary:true});
    update();assert.equal(world.advance(),true);
    assert.equal(world.talking,false);
    assert.equal(npcChat.ambientVisible,false);

    world.companion(line("toast","Cheers."));
    world.player({speakerNetId:"active_other",text:"other player <3"});
    update({allowCompanion:false,blockPrimary:true});
    assert.equal(publicBubble("Cheers."),false);
    assert.equal(publicBubble("other player <3"),true);
    world.clear();
    assert.equal(body.children[0].children.length,0);
  } finally {
    if(oldDocument===undefined)delete globalThis.document;
    else globalThis.document=oldDocument;
    if(oldWindow===undefined)delete globalThis.window;
    else globalThis.window=oldWindow;
  }
}
console.log("Date service chatter stays quiet; explicit speech voices once, dismisses, and demotes with distance; MMO text stays verbatim.");
