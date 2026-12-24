import assert from "node:assert/strict";
import {registerHooks} from "node:module";
const threeUrl=new URL("../game3d/vendor/three.module.min.js",import.meta.url).href;
registerHooks({resolve(spec,ctx,next){return spec==="three"?{url:threeUrl,shortCircuit:true}:next(spec,ctx);}});
globalThis.document={createElement(){return {width:1,height:1,getContext:()=>({fillRect(){}})};}};

const [THREE,{buildNpc},{NPC_BODY_TYPES},{applyHomeActivityPose,clearHomeHand,clearHomeAccessories},
  {dateMouthTarget,dateHeldServingPoint},{HOME_ACTIONS,homeFurnitureSites},{Batch},{buildHingedFridge,buildHomeActivityProp,createHomeFurnitureMotion}]=await Promise.all([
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

// Preserve the authored bag and keep it out of the page-turn silhouette.
const bagRig=buildNpc({body:"glam",handbagColor:"#ed3630"},{articulated:true});
const scene=new THREE.Group();scene.add(bagRig.group);
const bag=bagRig.parts.leftArmPivot.getObjectByName("Handbag");
assert.ok(bag);const parent=bag.parent,original=bag.position.clone();
const entry={built:bagRig,actor:{seat:.46,homeRoutine:{id:"read",bagPoint:{x:1.1,z:-1.8,heading:.9}}}};
bagRig.setPose("idle",0);
applyHomeActivityPose(entry,2.50);
assert.equal(bag.parent,scene);
assert.equal(bag.position.x,1.1);
assert.ok(entry.homeHand.userData.homePage.visible && entry.homeHand.userData.homePage.rotation.z>0);
clearHomeAccessories(entry);
assert.equal(bag.parent,parent);assert.ok(bag.position.equals(original));
scene.remove(bagRig.group);bagRig.dispose();

// A social animation takes the hands briefly; the reading prop returns
// without being recreated or retained after the guest leaves the scene.
const [{InteriorPeople},{NPC_EMOTE_BY_ID}]=await Promise.all([
  import("../game3d/interior-people.js"),import("../shared/npc-emote-catalog.js"),
]);
const people=new InteriorPeople(scene,[{id:"private-guest",companion:true,presetId:"diva_noite",x:0,z:0,heading:.4,
  seat:.46,routine:"home_routine",homeRoutine:{id:"read",bagPoint:{x:.7,z:.7,heading:0}}}],"trailer_gulfstream");
const reading=people.actors[0];
people.tick(10,{x:2,z:0});
const book=reading.homeHand;
assert.ok(book?.visible && reading.homeBag);
const emote=Object.values(NPC_EMOTE_BY_ID).find(clip=>clip.seated);
assert.ok(emote);
people.playCompanionEmote(reading.actor.id,emote.id);
people.tick(10.3,{x:2,z:0});
assert.equal(book.visible,false);
const after=11+emote.duration;
people.tick(after,{x:2,z:0});
assert.equal(reading.homeHand,book);
assert.equal(book.visible,true);
reading.rainFrom=after;reading.rainUntil=after+1;
people.tick(after+.3,{x:2,z:0});
assert.equal(book.visible,false);
people.tick(after+1.1,{x:2,z:0});
assert.equal(reading.homeHand,book);
assert.equal(book.visible,true);
people.removeCompanion(reading.actor.id);
assert.equal(people.actors.length,0);
assert.equal(book.parent,null);
assert.ok(!scene.getObjectByName("Handbag"));
people.dispose();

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
for(let i=0;i<20;i++)motions.tick(.05,{id:"fridge",fixtureId:"fridge",age:.95});
assert.ok(fridge.node.rotation.y>heading+1.18);
for(let i=0;i<20;i++)motions.tick(.05,{id:"fridge",fixtureId:"fridge",age:4.1});
assert.equal(fridge.node.rotation.y,heading);
motions.tick(.15,null,"fridge");
assert.ok(fridge.node.rotation.y>heading);
motions.reset();
assert.equal(fridge.node.rotation.y,heading);
const [snackBowl,faucet]=cook.alternates;
for(let i=0;i<20;i++)motions.tick(.05,{id:"prep",fixtureId:"cook",age:1});
assert.ok(snackBowl.node.visible && !cook.node.visible && !faucet.node.visible);
for(let i=0;i<20;i++)motions.tick(.05,{id:"dishes",fixtureId:"cook",age:2});
assert.ok(faucet.node.visible && !snackBowl.node.visible);
for(let i=0;i<20;i++)motions.tick(.05,{id:"dishes",fixtureId:"cook",age:5.7});
assert.equal(faucet.node.visible,false);
const manualTv=new Map([["watch",true]]);
for(let i=0;i<20;i++)motions.tick(.05,null,null,manualTv);
assert.equal(watch.node.visible,true);
manualTv.set("watch",false);
for(let i=0;i<20;i++)motions.tick(.05,{id:"watch",fixtureId:"watch"},null,manualTv);
assert.equal(watch.node.visible,false);
manualTv.clear();
for(let i=0;i<20;i++)motions.tick(.05,{id:"watch",fixtureId:"watch"},null,manualTv);
assert.equal(watch.node.visible,true);
motions.dispose();
console.log(`${frames} real home-action rig frames, max hand penetration ${maxDepth.toFixed(3)}m, max fridge sip error ${maxSip.toFixed(3)}m; motion transitions pass.`);

// The real UserPlayer uses the same cushion pose in the home and still
// owns its valid walking position. Stand restores the normal motion root.
const [{HomeSeatVisual},{UserPlayer}]=await Promise.all([
  import("../game3d/home-seat-visual.js"),import("../game3d/player.js"),
]);
for(const body of Object.keys(NPC_BODY_TYPES)){
  const player=new UserPlayer({npcConfig:{body}}),visual=new HomeSeatVisual();
  player.interiorMode=true;
  player.setPosition(0,.54,Math.PI*.8);
  const seat={id:"couch",x:0,z:0,seat:.46,heading:0,approach:{x:0,z:.54}};
  visual.set(seat);
  for(let i=0;i<16;i++){
    player.update(.05,{}, {azimuth:0,colliders:[],vehicles:[],enterable:[]});
    visual.tick(.05,player);
  }
  assert.equal(player.x,0);
  assert.equal(player.z,.54);
  assert.equal(player.group.position.z,0);
  assert.equal(player.group.position.y,.46);
  assert.ok(player.npc.parts.leftKnee.rotation.x>1);
  visual.stand();
  for(let i=0;i<10;i++){
    player.update(.05,{}, {azimuth:0,colliders:[],vehicles:[],enterable:[]});
    visual.tick(.05,player);
  }
  assert.equal(visual.seat,null);
  assert.equal(player.group.position.z,player.z);
  assert.ok(player.npc.parts.leftKnee.rotation.x<.3);
  player.npc.dispose();
}
console.log("Home standing clearance: all four real player body rigs returned to their unchanged walking anchors.");

// Work point audit at every enabled approach on the actual house plans.
// Compare the end of the wooden spoon/brush, not the forearm, with its
// countertop mesh contact; verify height separately from the stir arc.
const {INTERIOR_TYPES,isHomeInterior}=await import("../shared/interiors.js");
const bounds={cook:[.108,.060],prep:[.100,.051],dishes:[.161,.061]};
const maxWork={cook:[0,0,0],prep:[0,0,0],dishes:[0,0,0]};
for(const type of Object.keys(INTERIOR_TYPES).filter(isHomeInterior)){
  const sites=homeFurnitureSites(type).filter(s=>s.workPoint);
  for(const body of Object.keys(NPC_BODY_TYPES)){
    const built=buildNpc({body},{articulated:true});
    for(const site of sites)for(const point of site.approach){
      const {id}=site.action,dish=id==="dishes";
      built.group.position.set(point.x,.04,point.z);
      built.group.rotation.y=Math.atan2(site.target.x-point.x,site.target.z-point.z);
      const entry={built,actor:{seat:0,homeRoutine:{id,workPoint:site.workPoint}}};
      for(let frame=10;frame<=51;frame++){
        // Include late work cycles, after the original fixed reach envelope.
        const t=frame>42 ? site.action.ms/1000-1-(51-frame)/10 : frame/10;
        built.setPose("idle",t);
        applyHomeActivityPose(entry,t);
        const tip=built.parts.rightHandMount.localToWorld(vec().set(0,dish?-.016:.013,dish?.234:.288));
        const lateral=Math.hypot(tip.x-site.workPoint.x,tip.z-site.workPoint.z),vertical=Math.abs(tip.y-site.workPoint.y);
        const detail=JSON.stringify({type,id,body,t,point,lateral,vertical});
        assert.ok(lateral<bounds[id][0],detail);
        assert.ok(vertical<bounds[id][1],detail);
        maxWork[id]=[Math.max(maxWork[id][0],lateral),Math.max(maxWork[id][1],vertical),maxWork[id][2]+1];
      }
      clearHomeAccessories(entry);
    }
    built.dispose();
  }
}
console.log("Actual fixture contact: maximum lateral/vertical error and sampled frames",Object.fromEntries(
  Object.entries(maxWork).map(([key,[x,y,n]])=>[key,[+x.toFixed(3),+y.toFixed(3),n]])));

// The Studio builds a separate stage. Check the animated spoon against the
// visible pan mesh, not another application of the same coordinate math.
const {applyStudioHome,clearStudioHome,studioHomeClip}=await import("../npcs3d/studio-home-routines.js");
const cookClip=studioHomeClip("home:cook"),stageWork={lateral:0,vertical:0,frames:0};
for(const body of Object.keys(NPC_BODY_TYPES))for(const heading of [0,.74]){
  const root=new THREE.Group(),npc=buildNpc({body},{articulated:true}),entry={npc};
  root.position.set(6,.3,-4);
  npc.group.position.set(.35,.04,.25);
  npc.group.rotation.y=heading;
  root.add(npc.group);
  const preview=applyStudioHome(entry,cookClip,1,.05);
  const pan=preview.stage.group.getObjectByName("Stovetop pan");
  const tiers=new Map(),vertices=pan.geometry.getAttribute("position");
  for(let i=0;i<vertices.count;i++){
    const y=Math.round(vertices.getY(i)*1e5);
    if(!tiers.has(y))tiers.set(y,[]);
    tiers.get(y).push([vertices.getX(i),vertices.getZ(i)]);
  }
  // The sauce top is the highest round cap, above the black pan walls.
  // Its many cap vertices distinguish it from the rectangular handle.
  const [top,ring]=[...tiers].filter(([,points])=>points.length>32).sort((a,b)=>b[0]-a[0])[0];
  const mid=i=>{const axis=ring.map(p=>p[i]);return (Math.min(...axis)+Math.max(...axis))/2;};
  const center=pan.localToWorld(vec().set(mid(0),top/1e5,mid(1)));
  const {workPoint}=preview.state.actor.homeRoutine;
  assert.ok(workPoint,body+" studio needs the actual pan contact");
  assert.ok(Math.hypot(workPoint.x-center.x,workPoint.z-center.z)<.004);
  assert.ok(Math.abs(workPoint.y-center.y)<.008);
  for(let frame=10;frame<=52;frame++){
    const t=frame/10;
    applyStudioHome(entry,cookClip,t,.05);
    assert.ok(pan.visible&&preview.state.homeHand.visible);
    const tip=npc.parts.rightHandMount.localToWorld(vec().set(0,.013,.288));
    const lateral=Math.hypot(tip.x-center.x,tip.z-center.z),vertical=Math.abs(tip.y-center.y);
    const details=JSON.stringify({body,heading,t,lateral,vertical});
    assert.ok(lateral<.12 && vertical<.073,details);
    stageWork.lateral=Math.max(stageWork.lateral,lateral);
    stageWork.vertical=Math.max(stageWork.vertical,vertical);
    stageWork.frames++;
  }
  clearStudioHome(entry);
  npc.dispose();
}
console.log("Studio spoon contact against its actual rendered pan",stageWork);

// The whole animated silhouette matters, not just the body collision
// capsule. Include carried handbags, hats, heels and all authored presets.
const [{HOME_PLAYFUL_MOMENTS},{NPC_PRESETS}]=await Promise.all([
  import("../shared/home-moments.js"),import("../npcs3d/presets.js"),
]);
const outfits=[...Object.keys(NPC_BODY_TYPES).map(body=>({body,handbagColor:"#bc6673"})),...NPC_PRESETS.map(p=>p.id)];
const playful=Object.values(HOME_PLAYFUL_MOMENTS).flatMap(p=>p.options),extent={},vertex=vec();
for(const outfit of outfits){
  const built=buildNpc(outfit,{articulated:true});
  for(const action of playful){
    const entry={built,actor:{seat:0,homeRoutine:{id:"improv",clip:action.clip}}};
    for(let sample=0;sample<=action.ms/50;sample++){
      const t=sample*.05;
      built.setPose("idle",0);
      applyHomeActivityPose(entry,t);
      built.group.updateMatrixWorld(true);
      built.group.traverse(mesh=>{
        const points=mesh.geometry?.getAttribute("position");
        if(!points)return;
        for(let i=0;i<points.count;i++){
          vertex.fromBufferAttribute(points,i).applyMatrix4(mesh.matrixWorld);
          const radius=Math.hypot(vertex.x,vertex.z);
          extent[action.clip]=Math.max(extent[action.clip]??0,radius);
          if(radius>=action.radius-.025)assert.fail(JSON.stringify({outfit:built.config.id,clip:action.clip,t,radius}));
        }
      });
    }
    clearHomeAccessories(entry);
  }
  built.dispose();
}
console.log(`Silent home moments: ${outfits.length} outfits, six existing emotes, maximum swept radius (metres)`,
  Object.fromEntries(Object.entries(extent).map(([clip,radius])=>[clip,+radius.toFixed(3)])));
