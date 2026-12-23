import * as THREE from "../game3d/vendor/three.module.min.js";

// The same two-bone reach drives preview gestures, holding props and a
// dining animation. Positions and guides are in the body pivot's space.
const target=new THREE.Vector3(),rest=new THREE.Vector3(),bend=new THREE.Vector3();
const upper=new THREE.Vector3(),lower=new THREE.Vector3();
const xAxis=new THREE.Vector3(),yAxis=new THREE.Vector3(),zAxis=new THREE.Vector3();
const basis=new THREE.Matrix4(),parent=new THREE.Quaternion();
const clamp=THREE.MathUtils.clamp;

export function reachNpcHand(arm,elbow,hand,x,y,z,gx,gy,gz,weight=1) {
  if(!arm || !elbow || !hand || !(weight>0))return false;
  const a=-elbow.position.y,b=-hand.position.y;
  if(!(a>.05 && b>.05))return false;
  const shoulder=arm.position;
  // Blend from the existing posed wrist, not the straight neutral arm.
  rest.copy(hand.position).applyQuaternion(elbow.quaternion).add(elbow.position)
    .applyQuaternion(arm.quaternion).add(shoulder);
  target.set(x,y,z).lerp(rest,1-clamp(weight,0,1)).sub(shoulder);
  // Rig hand mounts have a narrow forward spacer. The wrist-chain hinge
  // center is the mount's y-only tip; subtract that spacer before solving.
  target.z-=hand.position.z*.55;
  const raw=target.length();
  if(raw<.0001)return false;
  const length=clamp(raw,Math.abs(a-b)+.0001,a+b-.0001);
  target.multiplyScalar(1/raw);
  bend.set(gx,gy,gz).addScaledVector(target,-(target.x*gx+target.y*gy+target.z*gz));
  if(bend.lengthSq()<.000001) {
    bend.set(Math.abs(target.x)<.85?1:0,Math.abs(target.x)<.85?0:1,0);
    bend.addScaledVector(target,-bend.dot(target));
  }
  bend.normalize();
  const along=(a*a-b*b+length*length)/(2*length);
  upper.copy(target).multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-along*along)));
  lower.copy(target).multiplyScalar(length).sub(upper).normalize();
  upper.normalize();
  xAxis.crossVectors(lower,upper).normalize();
  if(xAxis.lengthSq()<.000001)xAxis.copy(bend);
  yAxis.copy(upper).negate();
  zAxis.crossVectors(xAxis,yAxis).normalize();
  xAxis.crossVectors(yAxis,zAxis).normalize();
  arm.quaternion.setFromRotationMatrix(basis.makeBasis(xAxis,yAxis,zAxis));
  elbow.rotation.x=-Math.acos(clamp(upper.dot(lower),-1,1));
  return true;
}

export function orientNpcHand(arm,elbow,hand,bodySpaceRotation,weight=1) {
  if(!arm || !elbow || !hand)return;
  parent.copy(arm.quaternion).multiply(elbow.quaternion).invert().multiply(bodySpaceRotation);
  hand.quaternion.slerp(parent,clamp(weight,0,1));
}
