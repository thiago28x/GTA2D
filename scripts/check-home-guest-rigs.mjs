import assert from "node:assert/strict";
import {registerHooks} from "node:module";
const threeUrl=new URL("../game3d/vendor/three.module.min.js",import.meta.url).href;
registerHooks({resolve(spec,ctx,next){return spec==="three"?{url:threeUrl,shortCircuit:true}:next(spec,ctx);}});
globalThis.document={createElement(){return {width:1,height:1,getContext:()=>({fillRect(){}})};}};

const [THREE,{buildNpc},{NPC_BODY_TYPES},{applyHomeActivityPose,clearHomeHand},
  {dateMouthTarget,dateHeldServingPoint},{HOME_ACTIONS},{Batch},{buildHingedFridge,buildHomeActivityProp,createHomeFurnitureMotion}]=await Promise.all([
  import(threeUrl),import("../npcs3d/builders.js"),import("../npcs3d/archetypes.js"),
  import("../game3d/home-activity-pose.js"),import("../game3d/date-grips.js"),import("../shared/home-routines.js"),
  import("../game3d/home-interior.js"),import("../game3d/home-furniture-motion.js"),
]);
const vec=()=>new THREE.Vector3();
let frames=0,maxDepth=0,maxSip=0;
for(const [body,arch] of Object.entries(NPC_BODY_TYPES)){
  const built=buildNpc({body},{articulated:true});
  for(const spec of Object.values(HOME_ACTIONS)){
    const entry={built,actor:{seat:spec.seated?.45:0,homeRoutine:spec}};
    for(let i=0;i<=spec.ms/100;i++){
      const t=i*.1;
      built.setPose("idle",t);
      assert.equal(applyHomeActivityPose(entry,t),true);
      const p=built.parts;
      for(const hand of [p.leftHandMount,p.rightHandMount]){
        const face=p.headPivot.worldToLocal(hand.getWorldPosition(vec()));
        assert.ok(face.toArray().every(Number.isFinite));
        const depth=Math.min(arch.head.w*.5-Math.abs(face.x),arch.head.h*.5-Math.abs(face.y),arch.head.d*.5-Math.abs(face.z));
        maxDepth=Math.max(maxDepth,depth);
        assert.ok(depth<.023,JSON.stringify({body,action:spec.id,t,depth,face:face.toArray()}));
      }
      if(spec.id==="fridge" && t>=2.3 && t<=3.1){
        assert.ok(entry.homeHand.visible);
        const actual=p.rightHandMount.localToWorld(dateHeldServingPoint("cooler"));
        const wanted=p.bodyPivot.localToWorld(dateMouthTarget(built));
        maxSip=Math.max(maxSip,actual.distanceTo(wanted));
        assert.ok(actual.distanceTo(wanted)<.045);
      }
      frames++;
    }
    let disposed=0;
    entry.homeHand?.traverse(n=>n.geometry?.addEventListener("dispose",()=>disposed++));
    const hadHand=Boolean(entry.homeHand);
    clearHomeHand(entry);
    assert.equal(entry.homeHand,null);
    if(hadHand)assert.ok(disposed>0);
  }
  built.dispose();
}

// Real mesh and batch, rotated by a non-cardinal authored heading.
const group=new THREE.Group(),makeBatch=()=>new Batch([],[]);
const batch=makeBatch(),heading=.74;
const p={type:"fridge",x:1.5,y:.14,z:-2.3,heading,w:.72,d:.7,h:1.71,palette:{accent:"#ee4477"}};
const fridge=buildHingedFridge({p,api:batch.api(p),makeBatch,group});
const cook=buildHomeActivityProp({p:{...p,type:"kitchenRun",w:2.47},makeBatch,group});
const watch=buildHomeActivityProp({p:{...p,type:"mediaConsole",w:1.47},makeBatch,group});
assert.ok(fridge.node.children[0].isMesh && cook.node.isMesh && watch.node.isMesh);
const motions=createHomeFurnitureMotion(new Map([["fridge",fridge],["cook",cook],["watch",watch]]));
for(let i=0;i<20;i++)motions.tick(.05,{id:"cook",fixtureId:"cook"},"fridge");
assert.ok(fridge.node.rotation.y>heading+1.18);
assert.ok(cook.node.visible);
assert.equal(watch.node.visible,false);
for(let i=0;i<20;i++)motions.tick(.05,{id:"watch",fixtureId:"watch"});
assert.equal(fridge.node.rotation.y,heading);
assert.equal(cook.node.visible,false);
assert.ok(watch.node.visible && watch.node.material.opacity<1);
for(let i=0;i<20;i++)motions.tick(.05);
assert.equal(watch.node.visible,false);
motions.dispose();
console.log(`${frames} real home-action rig frames, max hand penetration ${maxDepth.toFixed(3)}m, max fridge sip error ${maxSip.toFixed(3)}m; motion transitions pass.`);
