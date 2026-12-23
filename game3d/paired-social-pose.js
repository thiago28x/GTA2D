import * as THREE from "./vendor/three.module.min.js";
import {HIGH_FIVE_DURATION,highFiveRange} from "../shared/paired-social.js";
import {reachNpcHand} from "../npcs3d/arm-reach.js";

const aPosition=new THREE.Vector3(),bPosition=new THREE.Vector3(),axis=new THREE.Vector3();
const aShoulder=new THREE.Vector3(),bShoulder=new THREE.Vector3(),meeting=new THREE.Vector3();
const aGoal=new THREE.Vector3(),bGoal=new THREE.Vector3(),localAxis=new THREE.Vector3(),scale=new THREE.Vector3();
const parentTurn=new THREE.Quaternion(),desired=new THREE.Quaternion(),handTurn=new THREE.Quaternion();
const aRest=new THREE.Quaternion(),bRest=new THREE.Quaternion();
const up=new THREE.Vector3(0,1,0);
const ease=THREE.MathUtils.smoothstep;

function face(root,heading,weight) {
  desired.setFromAxisAngle(up,heading);
  if(root.parent){
    root.parent.getWorldQuaternion(parentTurn).invert();
    desired.premultiply(parentTurn);
  }
  root.quaternion.slerp(desired,weight);
}

function palmExtent(hand) {
  const size=hand.geometry.parameters;
  hand.getWorldQuaternion(handTurn).invert();
  hand.getWorldScale(scale);
  localAxis.copy(axis).applyQuaternion(handTurn);
  return (Math.abs(localAxis.x*scale.x)*size.width+Math.abs(localAxis.y*scale.y)*size.height+
    Math.abs(localAxis.z*scale.z)*size.depth)*.5;
}

// One shared hand target, approached using the existing 2-bone rig. Left
// and right opposite each other put the palms on the same side of the pair,
// so neither arm reaches across the other's body. No world positions move.
export function highFiveFrame(a,aRoot,b,bRoot,seconds) {
  if(seconds<0 || seconds>=HIGH_FIVE_DURATION || !aRoot || !bRoot)return false;
  const p=a?.parts,q=b?.parts;
  if(!p?.leftElbow || !q?.rightElbow || !p.leftHand || !q.rightHand)return false;
  aRoot.getWorldPosition(aPosition);
  bRoot.getWorldPosition(bPosition);
  if(Math.abs(aPosition.y-bPosition.y)>.16 || !highFiveRange(aPosition,bPosition))return false;
  axis.subVectors(bPosition,aPosition);axis.y=0;axis.normalize();
  const heading=Math.atan2(axis.x,axis.z);
  const turn=ease(seconds,.03,.39)*(1-ease(seconds,.98,HIGH_FIVE_DURATION));
  const arm=ease(seconds,.25,.73)*(1-ease(seconds,.90,1.48));
  face(aRoot,heading,turn);
  face(bRoot,heading+Math.PI,turn);
  p.bodyPivot.rotation.x+=.24*arm;
  q.bodyPivot.rotation.x+=.24*arm;
  p.headPivot.rotation.y*=1-turn;
  q.headPivot.rotation.y*=1-turn;
  if(arm<=0)return true;
  p.leftArmPivot.getWorldPosition(aShoulder);
  q.rightArmPivot.getWorldPosition(bShoulder);
  meeting.copy(aShoulder).lerp(bShoulder,.5);
  meeting.y=Math.min(aShoulder.y,bShoulder.y)+.15;
  const handA=p.leftHand,handB=q.rightHand;
  aRest.copy(p.leftArmPivot.quaternion);bRest.copy(q.rightArmPivot.quaternion);
  const aElbow=p.leftElbow.rotation.x,bElbow=q.rightElbow.rotation.x;
  let gap=palmExtent(handA)+palmExtent(handB)+.004;
  // Refine the palm spacing after elbows turn. Hands are real rigid boxes
  // with different extents depending on the body, scale and approach angle.
  for(let pass=0;pass<3;pass++){
    p.leftArmPivot.quaternion.copy(aRest);q.rightArmPivot.quaternion.copy(bRest);
    p.leftElbow.rotation.x=aElbow;q.rightElbow.rotation.x=bElbow;
    p.bodyPivot.worldToLocal(aGoal.copy(meeting).addScaledVector(axis,-gap*.5));
    q.bodyPivot.worldToLocal(bGoal.copy(meeting).addScaledVector(axis,gap*.5));
    reachNpcHand(p.leftArmPivot,p.leftElbow,handA,aGoal.x,aGoal.y,aGoal.z,1,-.55,-.35,arm);
    reachNpcHand(q.rightArmPivot,q.rightElbow,handB,bGoal.x,bGoal.y,bGoal.z,-1,-.55,-.35,arm);
    if(pass<2)gap=palmExtent(handA)+palmExtent(handB)+.004;
  }
  return true;
}
