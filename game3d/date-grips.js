import * as THREE from "./vendor/three.module.min.js";
import {NPC_BODY_TYPES} from "../npcs3d/archetypes.js";
import {orientNpcHand,reachNpcHand} from "../npcs3d/arm-reach.js";
import {dateIsFood} from "../shared/date-venues.js";

const mouth=new THREE.Vector3(),goal=new THREE.Vector3(),offset=new THREE.Vector3(),support=new THREE.Vector3();
const cup=new THREE.Quaternion(),level=new THREE.Quaternion(),tilt=new THREE.Euler();
const clamp=THREE.MathUtils.clamp;
export const DATE_HAND_OFFSET=Object.freeze({y:-.006,z:.080});
const hasStraw=kind=>kind==="rum" || kind==="cooler" || kind==="shake";

export function dateSeatRigReady(parts) {
  return Boolean(parts?.leftKnee && parts?.rightKnee && parts?.leftElbow && parts?.rightElbow);
}
export function dateMouthTarget(rig,result=new THREE.Vector3()) {
  const arch=NPC_BODY_TYPES[rig.config?.body]??NPC_BODY_TYPES.regular;
  const head=rig.parts.headPivot;
  return result.set(0,-.28*arch.head.h,arch.head.d*.5+.015).applyQuaternion(head.quaternion).add(head.position);
}
export function dateHeldServingPoint(kind,result=new THREE.Vector3()) {
  // Near rim of the cup/bite closest to the mouth. Do not shove the center
  // of the cup (or a glass straw) through the square nose on a sip.
  if(kind==="coffee")return result.set(0,.126+DATE_HAND_OFFSET.y,DATE_HAND_OFFSET.z-.053);
  if(hasStraw(kind))return result.set(.035,.289+DATE_HAND_OFFSET.y,DATE_HAND_OFFSET.z-.012);
  if(dateIsFood(kind))return result.set(-.01,.077+DATE_HAND_OFFSET.y,DATE_HAND_OFFSET.z-.041);
  return result.set(-.015,.178+DATE_HAND_OFFSET.y,DATE_HAND_OFFSET.z-.056);
}
export function animateDateGrip(rig,kind,lift,{toast=false,clearance=0}={}) {
  const p=rig?.parts;
  if(!dateSeatRigReady(p) || !kind || !Number.isFinite(lift))return false;
  const amount=clamp(lift,0,1);
  if(amount<.015)return false;
  const food=dateIsFood(kind);
  if(toast){
    // Raise the drink high enough to read; no glass clips another actor.
    goal.set(p.rightArmPivot.position.x*.62,p.rightArmPivot.position.y+.03,.40);
  }else{
    p.headPivot.rotation.x+=.12*amount;
    dateMouthTarget(rig,mouth);
    goal.copy(mouth);
    goal.z+=clearance;
  }
  const liftAngle=toast || hasStraw(kind) ? 0 : food ? .14 : -.31*amount;
  cup.setFromEuler(tilt.set(liftAngle,0,food?-.08:.065*amount));
  if(!toast)goal.sub(dateHeldServingPoint(kind,offset).applyQuaternion(cup));
  const reach=reachNpcHand(p.rightArmPivot,p.rightElbow,p.rightHandMount,
    goal.x,goal.y,goal.z,-1,-.70,.24,amount);
  if(reach)orientNpcHand(p.rightArmPivot,p.rightElbow,p.rightHandMount,cup,Math.min(1,amount*1.7));
  return reach;
}
export function animateDateTray(rig,laying,carrying,worldTableY) {
  const p=rig.parts;
  if(!dateSeatRigReady(p)||carrying<=0)return;
  const bodyScale=rig.group.scale.y||1;
  const yOnSet=clamp((worldTableY-rig.group.position.y)/bodyScale-p.bodyPivot.position.y+.015,-.12,.46);
  const y=THREE.MathUtils.lerp(.215,yOnSet,laying);
  const z=.34+.18*laying;
  // Apply the opposite torso lean to both hand goals and tray orientation so
  // lowering it to the counter cannot sink through a high/low tabletop.
  level.copy(p.bodyPivot.quaternion).invert();
  goal.set(-.08,y,z).applyQuaternion(level);
  support.set(.16,y-.025,z-.045).applyQuaternion(level);
  reachNpcHand(p.rightArmPivot,p.rightElbow,p.rightHandMount,goal.x,goal.y,goal.z,-1,-1,.05,carrying);
  reachNpcHand(p.leftArmPivot,p.leftElbow,p.leftHandMount,support.x,support.y,support.z,1,-1,.05,carrying);
  orientNpcHand(p.rightArmPivot,p.rightElbow,p.rightHandMount,level,carrying);
}
