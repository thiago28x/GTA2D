// Opt-in interior portal: two batched meshes, room-local proximity, and
// one hinge rotation. The authored opening stays physically unobstructed.
import * as THREE from "three";
import {Batch} from "./home-interior.js";

export function buildInteriorSwingDoor(parent,spec,floorY=0){
  const {x,z,w,h,heading=0,color="#526b60",trim="#555f5c",hinge="left",swing=-1}=spec;
  const dir=hinge==="right"?-1:1;
  const root=new THREE.Group(),pivot=new THREE.Group();
  root.name="Unlocked swing door";
  root.position.set(x,floorY,z);root.rotation.y=heading;
  pivot.position.x=dir*(-w/2+.045);
  root.add(pivot);parent.add(root);

  const frame=new Batch([],[]),f=frame.api({x:0,z:0});
  for(const side of [-1,1])f.box(.056,h,.22,side*(w/2-.028),h/2,0,trim);
  f.box(w,.056,.22,0,h-.028,0,trim);
  frame.addTo(root,"Steel frame");

  const leaf=new Batch([],[]),b=leaf.api({x:0,z:0}),width=w-.098,height=h-.078,center=dir*width/2;
  b.box(width,height,.057,center,height/2+.012,0,color);
  for(const side of [-1,1]){
    b.box(width-.13,.23,.012,center,.151,side*.034,"#858e8a");
    b.box(.089,.285,.019,dir*(width-.17),1.045,side*.038,"#adb4ac");
    b.box(.112,.035,.056,dir*(width-.15),1.067,side*.062,"#596460");
  }
  for(const y of [.37,height-.37])b.cyl(.025,.025,.117,0,y,0,"#818985");
  leaf.addTo(pivot,"Hinged door leaf");

  const c=Math.cos(heading),s=Math.sin(heading),openAngle=-swing*dir*Math.PI*.49;
  let held=false,angle=0;
  return {root,update(dt,player){
    const dx=(player?.x??Infinity)-x,dz=(player?.z??Infinity)-z;
    const near=player&&Math.abs((player.elevY??0)-floorY)<.65&&
      Math.abs(dx*c-dz*s)<w/2+.44&&Math.abs(dx*s+dz*c)<(held?1.31:1.13);
    held=Boolean(near);
    const target=held?openAngle:0;
    if(angle===target)return;
    const diff=target-angle;
    angle=Math.abs(diff)<.008?target:angle+diff*(1-Math.exp(-(held?19:9)*Math.min(dt,.10)));
    pivot.rotation.y=angle;
  }};
}
