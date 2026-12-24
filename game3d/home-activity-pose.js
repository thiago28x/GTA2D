import * as THREE from "three";
import {HOME_ACTIONS} from "../shared/home-routines.js";
import {orientNpcHand,reachNpcHand} from "../npcs3d/arm-reach.js";
import {applyNpcEmote} from "../npcs3d/emotes.js";
import {NPC_EMOTE_BY_ID} from "../shared/npc-emote-catalog.js";
import { animateDateGrip, DATE_HAND_OFFSET } from "./date-grips.js";
import { applyDateSeat, disposeDateProp, makeDateServing } from "./date-scene.js";

const smooth=THREE.MathUtils.smoothstep;
const envelope=(t,a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d));
const pulse=(t,hz)=>(Math.sin(t*hz*Math.PI*2)+1)/2;
const workRotation=new THREE.Quaternion(),bodyRotation=new THREE.Quaternion();
const workGoal=new THREE.Vector3(),workOffset=new THREE.Vector3(),workTilt=new THREE.Euler();

function reachWorkPoint(entry,t,amount,stirring){
  const {built,actor}=entry,point=actor.homeRoutine.workPoint;
  if(!point || amount<=0)return;
  const p=built.parts,heading=built.group.rotation.y;
  const spin=t*(stirring?4.8:3.6),radius=stirring?.058:.062;
  workGoal.set(point.x+Math.cos(spin)*radius,point.y+.006*Math.sin(spin*2),point.z+Math.sin(spin)*radius);
  // Aim the spoon down into the actual pan instead of stirring in the air.
  // The torso conversion accounts for different rigs and angled approaches.
  p.bodyPivot.worldToLocal(workGoal);
  p.bodyPivot.getWorldQuaternion(bodyRotation).invert();
  workRotation.setFromEuler(workTilt.set(stirring?.49:.57,heading,0,"YXZ"));
  workRotation.premultiply(bodyRotation);
  workGoal.sub(workOffset.set(0,stirring?.013:-.016,stirring?.288:.234).applyQuaternion(workRotation));
  if(reachNpcHand(p.rightArmPivot,p.rightElbow,p.rightHandMount,
      workGoal.x,workGoal.y,workGoal.z,-1,-.65,.06,amount))
    orientNpcHand(p.rightArmPivot,p.rightElbow,p.rightHandMount,workRotation,amount);
}

function makeHand(kind){
  if(kind==="meal" || kind==="cooler") {
    const food=makeDateServing(kind,true);
    food.position.set(0,DATE_HAND_OFFSET.y,DATE_HAND_OFFSET.z);
    return food;
  }
  const group=new THREE.Group();
  const box=(w,h,d,x,y,z,color,parent=group)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshLambertMaterial({color}));
    mesh.position.set(x,y,z); parent.add(mesh);return mesh;
  };
  if(kind==="book"){
    box(.259,.035,.190,0,0,.098,0x348e84);
    box(.112,.034,.163,-.062,.031,.106,0xffe8b9);
    box(.112,.034,.163,.062,.031,.106,0xffedc6);
    box(.013,.041,.188,0,.024,.101,0x245f62);
    for(const side of [-1,1])for(let i=0;i<3;i++)box(.070,.002,.005,side*.064,.049,.071+i*.037,0xa78572);
    const page=new THREE.Group();
    page.position.set(0,.052,.106);
    box(.111,.006,.158,.057,0,0,0xffedc6,page);
    for(let i=0;i<3;i++)box(.067,.001,.005,.062,.004,-.04+i*.036,0xaf927a,page);
    group.add(page);
    group.userData.homePage=page;
  }else if(kind==="spoon"){
    box(.027,.025,.218,0,.018,.151,0xba7444);
    box(.052,.018,.072,0,.013,.288,0xd6a068);
  }else if(kind==="dishBrush"){
    box(.026,.024,.157,0,.018,.104,0x7aa9a1);
    box(.066,.025,.077,0,.012,.234,0x42766e);
    box(.058,.033,.071,0,-.017,.234,0xffdb96);
  }else if(kind==="cloth"){
    box(.158,.025,.133,0,.014,.068,0x8ac2b5);
    box(.031,.003,.125,-.04,.028,.068,0xd3dfac);
  }else if(kind==="remote"){
    box(.08,.033,.154,0,.015,.085,0x424048);
    box(.027,.004,.018,-.017,.034,.127,0xd9796a);
    for(let i=0;i<3;i++)box(.049,.004,.009,0,.034,.064+i*.018,0xd5c9ad);
  }else {
    box(.146,.14,.17,0,.018,.083,0x538883);
    box(.085,.044,.064,0,.085,.075,0x387a76);
    box(.04,.04,.12,0,.062,.216,0x4a8b86);
    box(.025,.096,.024,0,.086,.006,0x315655);
  }
  return group;
}
export function clearHomeHand(entry){
  if(entry.homeHand)disposeDateProp(entry.homeHand);
  entry.homeHand=null;entry.homeHandKind=null;
}
function restoreHomeBag(entry) {
  const saved=entry.homeBag;
  if(!saved)return;
  saved.parent.add(saved.bag);
  saved.bag.position.copy(saved.position);
  saved.bag.quaternion.copy(saved.quaternion);
  saved.bag.scale.copy(saved.scale);
  entry.homeBag=null;
}
export function clearHomeAccessories(entry){
  clearHomeHand(entry);
  restoreHomeBag(entry);
}
function setDownHomeBag(entry,point) {
  if(!point){restoreHomeBag(entry);return;}
  if(entry.homeBagChecked || entry.homeBag)return;
  entry.homeBagChecked=true;
  const root=entry.built.group,bag=entry.built.parts.leftArmPivot.getObjectByName("Handbag");
  if(!bag || !root.parent)return;
  entry.homeBag={bag,parent:bag.parent,position:bag.position.clone(),quaternion:bag.quaternion.clone(),scale:bag.scale.clone()};
  root.parent.add(bag);
  bag.position.set(point.x,.474*root.scale.y+.021,point.z);
  bag.rotation.set(0,point.heading,0);
  bag.scale.multiply(root.scale);
}
function hand(entry,kind,visible=true){
  if(entry.homeHandKind!==kind){
    clearHomeHand(entry);
    if(kind){
      entry.homeHand=makeHand(kind);
      entry.homeHandKind=kind;
      entry.built.parts.rightHandMount.add(entry.homeHand);
    }
  }
  if(entry.homeHand)entry.homeHand.visible=visible;
}

// Overlay authored actions onto the same articulated rig as dates. No pose
// messages per frame; the authoritative actor only sends the current act.
export function applyHomeActivityPose(entry,t,seatWeight=1,responding=false) {
  const id=entry.actor.homeRoutine?.id;
  if(!id){clearHomeAccessories(entry);entry.homeBagChecked=false;return false;}
  const {built,actor}=entry,p=built.parts;
  if(id==="improv"){
    clearHomeHand(entry);
    setDownHomeBag(entry,actor.homeRoutine.bagPoint);
    const clip=actor.homeRoutine.clip;
    if(Object.hasOwn(NPC_EMOTE_BY_ID,clip))applyNpcEmote(built,NPC_EMOTE_BY_ID[clip],t);
    return true;
  }
  if(actor.seat)applyDateSeat(p,seatWeight);
  if(seatWeight>.94)setDownHomeBag(entry,actor.homeRoutine.bagPoint);
  p.headPivot.rotation.y += .09*Math.sin(t*1.36);
  const reach=(x,y=0,elbow=-.45)=>{
    p.rightArmPivot.rotation.set(x,y,-.075);
    p.rightElbow.rotation.x=elbow;
  };
  const left=(x,y=0,elbow=-.45)=>{
    p.leftArmPivot.rotation.set(x,y,.08);
    p.leftElbow.rotation.x=elbow;
  };
  const ease=smooth(t,0,.55);
  const beat=Math.sin(t*4.6)*ease;
  const remoteNeeded=id!=="watch" || !actor.homeRoutine.screenAlreadyOn;
  hand(entry,Object.hasOwn(HOME_ACTIONS,id) && remoteNeeded?HOME_ACTIONS[id].hand:null,
    (id!=="fridge" || t>1.27) && (id!=="watch" || t<3.29));
  if(id==="fridge"){
    const pull=envelope(t,0,.58,1.19,1.56);
    const sip=envelope(t,1.76,2.3,3.16,3.77);
    reach(-.25-1.01*pull,.2*pull,-.52-.30*pull);
    left(-.36-.72*envelope(t,.75,1.15,1.43,1.79));
    p.bodyPivot.rotation.x=.11*envelope(t,.43,.92,1.48,1.95);
    p.headPivot.rotation.x=.15*pull;
    animateDateGrip(built,"cooler",sip);
  } else if(id==="cook" || id==="prep") {
    // One hand steadies the pan while the other makes a small stirring oval.
    reach(-.77-.07*beat,.14+.27*Math.cos(t*4.8)*ease,-.78+.19*beat);
    left(-.78,-.08,-.92);
    p.rightHandMount.rotation.x=1.36+.18*beat;
    p.bodyPivot.rotation.x=.27+.018*beat;p.bodyPivot.rotation.z=.018*beat;
    p.headPivot.rotation.x=.24;
    reachWorkPoint(entry,id==="prep"?t*.82:t,envelope(t,.20,.76,id==="prep"?7.2:8.2,id==="prep"?7.82:8.82),true);
    if(id==="prep")p.headPivot.rotation.y+=.23*envelope(t,4.45,4.81,5.35,5.58);
    if(t>5.9 && t<7.1)p.headPivot.rotation.y+=.47*envelope(t,5.9,6.12,6.8,7.1);
  } else if(id==="dishes" || id==="wipe"){
    reach(-.84,.31*beat,-.54-.22*beat);
    left(-.69,-.13,-.68);
    if(id==="wipe")p.rightHandMount.rotation.x=1.23;
    p.bodyPivot.rotation.x=.23+.035*beat;
    p.headPivot.rotation.x=.23;
    if(id==="dishes")reachWorkPoint(entry,t,envelope(t,.20,.67,5.24,5.88),false);
  } else if(id==="read"){
    const turn=envelope(t,2.0,2.33,2.83,3.12);
    reach(-.49,.32,-1.19-.07*beat);left(-.46-.15*turn,-.25-.27*turn,-1.09-.13*turn);
    p.rightHandMount.rotation.x=1.10;
    const page=entry.homeHand?.userData.homePage;
    if(page){
      page.visible=t>2.12 && t<2.91;
      page.rotation.z=2.9*smooth(t,2.12,2.91);
    }
    p.headPivot.rotation.x=.31-.13*envelope(t,4,4.4,5.3,5.7);
    p.headPivot.rotation.y=.17*Math.sin(t*.92);
  } else if(id==="snack"){
    animateDateGrip(built,"meal",pulse(Math.max(0,t-.4),.39)**2,{clearance:.049});
  } else if(id==="watch"){
    p.headPivot.rotation.x=-.055+.08*Math.sin(t*1.6);
    if(remoteNeeded && t<3.29){
      const a=envelope(t,.36,.71,1.44,2.8);
      reach(-.44-.69*a,.09,-.91+.41*a);
      p.rightHandMount.rotation.x=1.38;
    }
    if(t>5.5 && t<6.9){const a=envelope(t,5.5,5.8,6.55,6.9);reach(-.48-.51*a,.14,-1.03+.37*a);}
  } else if(id==="water"){
    reach(-.62,.18,-.83);
    p.rightHandMount.rotation.x=.94*envelope(t,.81,1.5,4.14,5.1);
    p.headPivot.rotation.x=.25;
  } else if(id==="browse" || id==="laundry" || id==="freshen" || id==="tinkering"){
    const amount=envelope(t,.18,1.18,3.85,5.6);
    const lift=id==="freshen"?-1.6:-1.0;
    reach(-.28+lift*amount,.13*Math.sin(t*2.8),-.36-.63*amount);
    left(-.43-.39*amount,-.08,-.66);
    p.headPivot.rotation.x=(id==="freshen"?-.06:.18)*amount;
    if(id==="tinkering")p.rightHandMount.rotation.z=.20*beat;
  } else if(id==="admire"){
    p.headPivot.rotation.x=-.125;
    if(t>2 && t<3.8)reach(-.35-.7*envelope(t,2,2.6,3,3.8),.18,-.55);
  } else if(id==="relax"){
    p.headPivot.rotation.x=-.035+.04*Math.sin(t*1.7);
    const flex=envelope(t,4,4.5,5.4,5.9);
    if(flex>.01)left(-.2-.9*flex,-.08,-1.0+.24*flex);
  }
  if(responding)left(-.65-.13*Math.sin(t*6),-.1,-.65);
  return true;
}
