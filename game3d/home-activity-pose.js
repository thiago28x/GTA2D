import * as THREE from "three";
import { animateDateGrip, DATE_HAND_OFFSET } from "./date-grips.js";
import { applyDateSeat, disposeDateProp, makeDateServing } from "./date-scene.js";

const handFor=Object.freeze({fridge:"cooler",snack:"meal",read:"book",water:"water"});
const smooth=THREE.MathUtils.smoothstep;
const envelope=(t,a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d));
const pulse=(t,hz)=>(Math.sin(t*hz*Math.PI*2)+1)/2;

function makeHand(kind){
  if(kind==="meal" || kind==="cooler") {
    const food=makeDateServing(kind,true);
    food.position.set(0,DATE_HAND_OFFSET.y,DATE_HAND_OFFSET.z);
    return food;
  }
  const group=new THREE.Group();
  const box=(w,h,d,x,y,z,color)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshLambertMaterial({color}));
    mesh.position.set(x,y,z);group.add(mesh);
  };
  if(kind==="book"){
    box(.21,.025,.163,0,0,.085,0x813848);
    box(.183,.024,.143,0,.018,.087,0xf0dbb6);
    box(.013,.035,.165,0,.021,.086,0x663741);
    for(const side of [-1,1])for(let i=0;i<3;i++)box(.059,.002,.003,side*.045,.032,.059+i*.031,0xae8f77);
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
  if(!id){clearHomeHand(entry);return false;}
  const {built,actor}=entry,p=built.parts;
  if(actor.seat)applyDateSeat(p,seatWeight);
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
  hand(entry,handFor[id],id!=="fridge" || t>1.27);
  if(id==="fridge"){
    const pull=envelope(t,0,.58,1.19,1.56);
    const sip=envelope(t,1.76,2.3,3.16,3.77);
    reach(-.25-1.01*pull,.2*pull,-.52-.30*pull);
    left(-.36-.72*envelope(t,.75,1.15,1.43,1.79));
    p.bodyPivot.rotation.x=.11*envelope(t,.43,.92,1.48,1.95);
    p.headPivot.rotation.x=.15*pull;
    animateDateGrip(built,"cooler",sip);
  } else if(id==="cook") {
    // One hand steadies the pan while the other makes a small stirring oval.
    reach(-.77-.07*beat,.14+.27*Math.cos(t*4.8)*ease,-.78+.19*beat);
    left(-.78,-.08,-.92);
    p.bodyPivot.rotation.x=.14+.018*beat;p.bodyPivot.rotation.z=.018*beat;
    p.headPivot.rotation.x=.24;
    if(t>5.9 && t<7.1)p.headPivot.rotation.y+=.47*envelope(t,5.9,6.12,6.8,7.1);
  } else if(id==="dishes" || id==="wipe"){
    reach(-.84,.31*beat,-.54-.22*beat);
    left(-.69,-.13,-.68);
    p.bodyPivot.rotation.x=.23+.035*beat;
    p.headPivot.rotation.x=.23;
  } else if(id==="read"){
    reach(-.48,.30,-1.12-.07*beat);left(-.40,-.32,-1.17+.08*beat);
    p.rightHandMount.rotation.x=1.12;
    p.headPivot.rotation.x=.31-.13*envelope(t,4,4.4,5.3,5.7);
    p.headPivot.rotation.y=.17*Math.sin(t*.92);
  } else if(id==="snack"){
    animateDateGrip(built,"meal",pulse(Math.max(0,t-.4),.39)**2,{clearance:.049});
  } else if(id==="watch"){
    p.headPivot.rotation.x=-.055+.08*Math.sin(t*1.6);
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
