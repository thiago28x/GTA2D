import * as THREE from "three";
import { NPC_BODY_TYPES } from "../npcs3d/archetypes.js";
import { reachNpcHand } from "../npcs3d/arm-reach.js";

const point=new THREE.Vector3(), wristQ=new THREE.Quaternion(), rigQ=new THREE.Quaternion();
const u01=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=u01(x);return x*x*(3-2*x);};
const gesture=(t,begin,up,hold,end)=>smooth((t-begin)/(up-begin))*smooth((end-t)/(end-hold));

function box(root,size,color,x,y,z){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),new THREE.MeshStandardMaterial({color,roughness:.84}));
  mesh.position.set(x,y,z);
  root.add(mesh);
  return mesh;
}

export function makeIslandRoutineProp(id,built){
  const prop=new THREE.Group();
  prop.name="AmbientProp:"+id;
  if(id==="sunblock"){
    box(prop,[.111,.179,.073],"#fba44f",0,.083,.026);
    box(prop,[.086,.117,.005],"#ffed9d",0,.093,.064);
    box(prop,[.060,.027,.006],"#e6694d",0,.113,.067);
    box(prop,[.084,.042,.071],"#f6eee1",0,-.023,.026);
  }else if(id==="lunchbox"){
    box(prop,[.358,.134,.261],"#2e6861",0,-.065,.084);
    box(prop,[.367,.036,.267],"#518479",0,-.018,.084);
    box(prop,[.274,.022,.197],"#253d35",0,.003,.084);
    for(const side of [-1,1])box(prop,[.015,.025,.199],"#8ba99b",.158*side,.001,.083);
    // Deliberately underwhelming lunch. Nothing enters the item catalog.
    box(prop,[.105,.031,.036],"#a6a449",.04,.025,.093);
    box(prop,[.088,.011,.022],"#d9bd74",.04,.043,.093);
    const lid=new THREE.Group();
    lid.position.set(0,.013,-.051);
    box(lid,[.371,.031,.271],"#8bba9c",0,0,.133);
    box(lid,[.072,.039,.028],"#deab66",-.102,-.009,.269);
    box(lid,[.102,.023,.045],"#353f38",0,.022,.128);
    const grip=new THREE.Object3D();
    grip.position.set(-.102,.050,.237);
    lid.add(grip);prop.add(lid);prop.userData.lid=lid;prop.userData.grip=grip;
  }else if(id==="swat"){
    const mote=box(prop,[.036,.028,.038],"#674b25",0,0,0);
    box(mote,[.017,.008,.035],"#d7cc83",-.013,.016,.009);
    box(mote,[.017,.008,.035],"#d7cc83",.013,.016,.009);
    built.parts.headPivot.add(prop);
    return prop;
  }else return null;
  built.parts.leftHandMount.add(prop);
  return prop;
}

function alignHandheld(built,prop,pitch=0){
  built.parts.leftHandMount.getWorldQuaternion(wristQ);
  built.parts.bodyPivot.getWorldQuaternion(rigQ);
  prop.quaternion.copy(wristQ.invert().multiply(rigQ));
  prop.rotateX(pitch);
}

export function updateIslandRoutinePose(id,built,prop,t,amount) {
  const parts=built.parts, h=parts.bodyPivot, head=parts.headPivot;
  const l=parts.leftArmPivot,r=parts.rightArmPivot;
  const arch=NPC_BODY_TYPES[built.config.body];
  const arm=(a,x,y=0,z=0)=>a.rotation.set(x*amount,y*amount,z*amount);
  if(id==="swat"){
    const beat=t%7.3;
    const lookup=gesture(beat,.25,1.14,1.61,2.35);
    const swat=gesture(beat,1.68,2.21,2.32,2.93);
    const miss=gesture(beat,2.8,3.42,3.95,4.51);
    const second=gesture(beat,4.28,4.76,4.88,5.50);
    arm(r,-.12-1.78*swat+.10*miss,.55*swat,-.14-.76*swat);
    arm(l,-.13-.64*miss-1.71*second,-.57*second,.14+.68*second);
    head.rotation.set((-.09*lookup+.16*miss)*amount,(-.37*lookup+.29*miss-.37*second)*amount,.16*(swat-second)*amount);
    h.rotation.z=.09*(swat-second)*amount;
    if(prop){
      const pos=beat<2.23 ? -1 : 1;
      prop.position.set(pos*(arch.head.w*.63+.046*Math.sin(beat*11)),.034+.11*Math.sin(beat*6),.23+.055*Math.cos(beat*12));
      prop.visible=amount>.5&&beat>.47&&beat<5.38&&Math.abs(beat-2.28)>.16;
    }
    return;
  }
  const base=l.position.y, front=arch.torso.d*.5;
  const reach=(side,x,y,z,weight,guideZ=.19)=>{
    const left=side==="left", arm=left?l:r;
    return reachNpcHand(arm,left?parts.leftElbow:parts.rightElbow,left?parts.leftHandMount:parts.rightHandMount,
      x,y,z,left?.90:-.90,-.78,guideZ,weight*amount);
  };
  if(id==="sunblock"){
    const beat=t%8.3;
    const shake=gesture(beat,.35,.81,1.76,2.16);
    const dab=gesture(beat,2.13,2.69,3.00,3.47);
    const rub=gesture(beat,3.42,4.03,5.24,6.03);
    const nope=gesture(beat,5.78,6.31,6.82,7.48);
    const bob=.057*Math.sin(beat*35)*shake;
    arm(l,-.39-.72*shake,-.16,.18);
    arm(r,-.30-.52*dab-1.62*rub,.22*rub,-.17-.23*nope);
    head.rotation.set((.22*shake+.18*dab-.05*rub)*amount,(-.17*shake+.19*rub)*amount,.10*rub*amount);
    reach("left",l.position.x*.73,base-.30+.21*shake+bob,front+.17,1);
    if(dab>0)reach("right",.08,base-.24,front+.265,dab);
    if(rub>0){
      // Place the actual right hand beside the cheek even on different
      // head dimensions. Never sink the wrist into the face texture.
      head.localToWorld(point.set(-arch.head.w*.28,-arch.head.h*.19+.038*Math.sin(beat*20),arch.head.d*.5+.047));
      h.worldToLocal(point);
      reach("right",point.x,point.y,point.z,rub,.13);
    }
    if(prop?.visible)alignHandheld(built,prop,(.17*Math.sin(beat*25)*shake+.44*dab)*amount);
    return;
  }
  const beat=t%9;
  const open=gesture(beat,.58,1.78,5.93,7);
  const peer=gesture(beat,1.70,2.79,3.95,4.78);
  const despair=gesture(beat,3.86,4.46,5.39,6.15);
  const grip=gesture(beat,.38,.86,1.68,2.24)+gesture(beat,5.96,6.26,6.90,7.31);
  arm(l,-.61-.35*open,-.08,.13);
  arm(r,-.24-.61*grip-.69*despair,.23,-.18-.49*despair);
  head.rotation.set((.40*peer-.09*despair)*amount,(-.11*peer+.25*despair)*amount,-.12*despair*amount);
  h.rotation.x=(.078*peer-.025*despair)*amount;
  reach("left",l.position.x*.31,base-.17,front+.105,1,.33);
  if(prop?.visible){
    alignHandheld(built,prop);
    prop.userData.lid.rotation.x=-1.19*open*amount;
    prop.userData.grip.getWorldPosition(point);h.worldToLocal(point);
    reach("right",point.x,point.y,point.z,grip,.23);
  }
}
