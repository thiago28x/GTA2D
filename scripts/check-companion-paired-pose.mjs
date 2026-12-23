// Actual block meshes and joints, no WebGL context or browser.
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
const threeUrl=new URL("../game3d/vendor/three.module.min.js",import.meta.url).href;
registerHooks({resolve(spec,ctx,next){
  return spec==="three"?{url:threeUrl,shortCircuit:true}:next(spec,ctx);
}});
globalThis.document={createElement(){return {width:1,height:1,getContext:()=>({fillRect(){}})};}};
const [THREE,{buildNpc},{NPC_BODY_TYPES},{highFiveFrame}]=await Promise.all([
  import(threeUrl),import("../npcs3d/builders.js"),import("../npcs3d/archetypes.js"),
  import("../game3d/paired-social-pose.js"),
]);
const vec=()=>new THREE.Vector3();
const names=Object.keys(NPC_BODY_TYPES);
const world=new THREE.Group();world.rotation.y=.82;world.position.set(8,.12,3);
const delta=vec(),aHand=vec(),bHand=vec(),aBase=vec(),bBase=vec(),axis=vec();
let maxGap=0,minProjectedGap=Infinity,maxProjectedGap=0,poses=0,minSurface=Infinity,maxSurface=-Infinity;
const worldTurn=new THREE.Quaternion(),localAxis=vec(),scale=vec();
function palmExtent(hand){
  const half=hand.geometry.parameters;
  hand.getWorldQuaternion(worldTurn).invert();
  hand.getWorldScale(scale);
  localAxis.copy(axis).applyQuaternion(worldTurn);
  return (Math.abs(localAxis.x*scale.x)*half.width+Math.abs(localAxis.y*scale.y)*half.height+
    Math.abs(localAxis.z*scale.z)*half.depth)*.5;
}
for(const left of names)for(const right of names){
  const a=buildNpc({body:left},{articulated:true}),b=buildNpc({body:right},{articulated:true});
  const playerShell=new THREE.Group();
  world.add(playerShell,b.group);playerShell.add(a.group);
  for(const span of [.66,.83,.97])for(const floor of [-.09,0,.09]){
    playerShell.position.set(0,0,0);playerShell.rotation.y=-.16;
    b.group.position.set(.08,floor,Math.sqrt(span**2-.08**2));b.group.rotation.y=.43;
    a.setPose("idle",.1);b.setPose("idle",.3);
    const a0=playerShell.position.clone(),b0=b.group.position.clone();
    assert.ok(highFiveFrame(a,playerShell,b,b.group,.79),[left,right,span,floor].join(" "));
    assert.ok(playerShell.position.equals(a0));assert.ok(b.group.position.equals(b0));
    a.parts.leftHand.getWorldPosition(aHand);
    b.parts.rightHand.getWorldPosition(bHand);
    playerShell.getWorldPosition(aBase);b.group.getWorldPosition(bBase);
    axis.subVectors(bBase,aBase);axis.y=0;axis.normalize();
    delta.subVectors(bHand,aHand);
    const projected=delta.dot(axis);
    const surface=projected-palmExtent(a.parts.leftHand)-palmExtent(b.parts.rightHand);
    minSurface=Math.min(minSurface,surface);maxSurface=Math.max(maxSurface,surface);
    maxGap=Math.max(delta.length(),maxGap);
    minProjectedGap=Math.min(projected,minProjectedGap);
    maxProjectedGap=Math.max(projected,maxProjectedGap);
    assert.ok(projected>.025,[left,right,span,floor,projected].join(" "));
    assert.ok(surface>-.016 && surface<.03,[left,right,span,floor,surface].join(" "));
    poses++;
  }
  // Check anticipation, contact, and recovery against the actual heads, not
  // just the end pose. Restart from the fresh base pose as the game does.
  for(let frame=0;frame<=24;frame++){
    const age=frame*.065;
    playerShell.rotation.y=.5;b.group.rotation.y=1.1;
    b.group.position.set(0,0,.86);
    a.setPose("idle",0);b.setPose("idle",0);
    assert.ok(highFiveFrame(a,playerShell,b,b.group,age));
    a.parts.leftHand.getWorldPosition(aHand);b.parts.rightHand.getWorldPosition(bHand);
    for(const item of [a,b]){
      const head=new THREE.Box3().setFromObject(item.parts.headPivot);
      assert.equal(head.containsPoint(aHand),false,[left,right,age,"first hand hits head"].join(" "));
      assert.equal(head.containsPoint(bHand),false,[left,right,age,"second hand hits head"].join(" "));
    }
  }
  a.setPose("idle",0);b.setPose("idle",0);
  playerShell.rotation.y=0;b.group.rotation.y=0;
  const resting=a.parts.leftArmPivot.quaternion.clone();
  b.group.position.z=3;
  assert.equal(highFiveFrame(a,playerShell,b,b.group,.79),false);
  b.group.position.set(0,.35,.8);
  assert.equal(highFiveFrame(a,playerShell,b,b.group,.79),false);
  assert.equal(highFiveFrame(a,playerShell,b,b.group,1.80),false);
  assert.ok(a.parts.leftArmPivot.quaternion.equals(resting));
  playerShell.removeFromParent();b.group.removeFromParent();a.dispose();b.dispose();
}
console.log(`High-five: ${poses} real rig pair poses. Palm-center gap at contact ≤${(maxGap*100).toFixed(1)} cm; projected separation ${(minProjectedGap*100).toFixed(1)}–${(maxProjectedGap*100).toFixed(1)} cm. Surface gap ${(minSurface*100).toFixed(1)} to ${(maxSurface*100).toFixed(1)} cm.`);
