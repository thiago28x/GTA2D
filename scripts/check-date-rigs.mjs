// Node 24+, no browser/GPU. Draw-free Canvas stubs let the real NPC rig
// and held-object geometry run without initializing the renderer.
import {registerHooks} from "node:module";
import assert from "node:assert/strict";
const threeUrl=new URL("../game3d/vendor/three.module.min.js",import.meta.url).href;
registerHooks({resolve(spec,ctx,next){
  return spec==="three"?{url:threeUrl,shortCircuit:true}:next(spec,ctx);
}});
globalThis.document={createElement(){return {width:1,height:1,getContext:()=>({fillRect(){}})};}};
const [THREE,{buildNpc},{NPC_BODY_TYPES},{applyNpcEmote,NPC_EMOTES},{UserPlayer},
  {applyDateSeat,DateSceneVisual},{animateDateGrip,animateDateTray,dateMouthTarget,dateHeldServingPoint,dateSeatRigReady},
  {chooseDatePair,dateService,COMPANION_VENUES},{createVisit}]=await Promise.all([
  import(threeUrl),import("../npcs3d/builders.js"),import("../npcs3d/archetypes.js"),
  import("../npcs3d/emotes.js"),import("../game3d/player.js"),import("../game3d/date-scene.js"),
  import("../game3d/date-grips.js"),import("../shared/date-venues.js"),import("../shared/interior-service.js"),
]);
const vec=()=>new THREE.Vector3();
let mouthMax=0,poseFrames=0,drinkPoses=0;
// The actual player rig failed in the initial audit. Exercise the public
// constructor and real scene, not a hand-written mock joint hierarchy.
const player=new UserPlayer({npcConfig:{body:"glam"}});
assert.ok(dateSeatRigReady(player.npc.parts));
player.interiorMode=true;
player.setHolstered(true);
const d=COMPANION_VENUES.diner,visit=createVisit(d.type,d.doorId);
const table=chooseDatePair(visit,d),service=dateService(visit,d,table);
player.setPosition(table.player.approach.x,table.player.approach.z,table.player.heading);
const scene=new DateSceneVisual(new THREE.Group());
scene.set({id:"actual-local-player",visitId:visit.visitId,table,kind:"coffee",service,serviceAge:0,seated:true,stage:"serving"},0);
scene.tick(.65,player);
assert.equal(player.group.position.x,table.player.x);
assert.equal(player.group.position.y,table.player.seat);
assert.equal(player.x,table.player.approach.x);
scene.set(null,1);
player.update(.016,{}, {azimuth:0,colliders:[],vehicles:[],enterable:[]});
assert.equal(player.group.position.x,player.x);
assert.equal(player.npc.parts.rightHandMount.rotation.x,Math.PI/2);
player.npc.dispose();

for(const [body,arch] of Object.entries(NPC_BODY_TYPES)){
  const rig=buildNpc({body},{articulated:true});
  const p=rig.parts;
  const oldWalking=buildNpc({body});
  for(const locomotion of ["idle","walk","run"]){
    for(const phase of [0,1.2,3.6]){
      rig.setPose(locomotion,phase);oldWalking.setPose(locomotion,phase);
      const oldHand=oldWalking.parts.rightHandMount.getWorldPosition(vec());
      assert.ok(p.rightHandMount.getWorldPosition(vec()).distanceTo(oldHand)<1e-7,
        [body,locomotion,phase,"neutral arm geometry changed"].join(" "));
    }
  }
  oldWalking.dispose();
  assert.ok(dateSeatRigReady(p),body);
  rig.group.position.y=.50;
  for(const kind of ["coffee","beer","rum","shake","cooler","donut","meal","fish"]){
    rig.setPose("idle",0);
    assert.ok(applyDateSeat(p));
    assert.ok(animateDateGrip(rig,kind,1));
    const lips=p.bodyPivot.localToWorld(dateMouthTarget(rig));
    const rim=p.rightHandMount.localToWorld(dateHeldServingPoint(kind));
    const error=rim.distanceTo(lips);
    mouthMax=Math.max(mouthMax,error);
    assert.ok(error<.045,[body,kind,error].join(" "));
    drinkPoses++;
  }
  const pre=p.rightHandMount.quaternion.clone();
  rig.setPose("idle",0);
  assert.ok(pre.angleTo(p.rightHandMount.quaternion)>.1);
  rig.group.position.y=.12;
  rig.setPose("idle",0);
  animateDateTray(rig,1,1,.84);
  const trayNormal=vec().set(0,1,0).applyQuaternion(p.rightHandMount.getWorldQuaternion(new THREE.Quaternion()));
  assert.ok(trayNormal.dot(vec().set(0,1,0))>.999,body+" tray should stay level");
  for(const clip of NPC_EMOTES){
    for(let i=1;i<25;i++){
      applyNpcEmote(rig,clip,i/25*clip.duration);
      for(const hand of [p.rightHandMount,p.leftHandMount]){
        const face=p.headPivot.worldToLocal(hand.getWorldPosition(vec()));
        assert.ok(face.toArray().every(Number.isFinite),[body,clip.id,i].join(" "));
        const depth=Math.min(arch.head.w*.5-Math.abs(face.x),
          arch.head.h*.5-Math.abs(face.y),arch.head.d*.5-Math.abs(face.z));
        assert.ok(depth<.015,[body,clip.id,"hand inside head",depth].join(" "));
      }
      poseFrames++;
    }
    applyNpcEmote(rig,clip,clip.duration);
    assert.equal(p.bodyPivot.position.y,p.hipY,[body,clip.id,"idle recovery"].join(" "));
    if(clip.seated) {
      applyNpcEmote(rig,clip,clip.duration*.48,{seated:true});
      assert.ok(p.leftKnee.rotation.x>1 && p.rightKnee.rotation.x>1);
    }
  }
  rig.dispose();
}
// An unhinged legacy rig must remain upright rather than crashing display.
const oldRig=buildNpc({body:"regular"});
assert.equal(applyDateSeat(oldRig.parts),false);
applyNpcEmote(oldRig,NPC_EMOTES[0],.4);
oldRig.dispose();
console.log("Actual UserPlayer sit/stand, "+drinkPoses+" fitted eating/drinking peaks, "+poseFrames+
  " emote frames across all four body rigs. Maximum rim miss: "+(mouthMax*100).toFixed(1)+" cm.");
