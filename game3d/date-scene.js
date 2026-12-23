import * as THREE from "./vendor/three.module.min.js";
import {dateIsFood,sampleDateWalk} from "../shared/date-venues.js";
import {applyDancePose,dancerTiming} from "./interior-dance.js";
import {animateDateGrip,animateDateTray,dateSeatRigReady,DATE_HAND_OFFSET} from "./date-grips.js";

const clamp=THREE.MathUtils.clamp;
const loopEase=(n,a,b)=>THREE.MathUtils.smoothstep(n,a,b);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function piece(parent,geometry,color,x,y,z) {
  const mesh=new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({color}));
  mesh.position.set(x,y,z);parent.add(mesh);
  return mesh;
}
const cylinder=(g,r,h,y,c,r2=r,x=0,z=0)=>piece(g,new THREE.CylinderGeometry(r,r2,h,8),c,x,y,z);
const block=(g,w,h,d,x,y,z,c)=>piece(g,new THREE.BoxGeometry(w,h,d),c,x,y,z);
export function makeDateServing(kind,inHand=false) {
  const g=new THREE.Group();
  const dish=new THREE.Group();
  g.add(dish);g.dateFood=dish;
  if(dateIsFood(kind)){
    if(!inHand)cylinder(g,.153,.032,.019,0xf8ede0,.13);
    if(kind==="donut"){
      const ring=piece(dish,new THREE.TorusGeometry(.064,.031,5,9),0xcd8a49,0,.055,0);
      ring.rotation.x=Math.PI/2;
      const icing=piece(dish,new THREE.TorusGeometry(.063,.020,5,9),0xf07dae,0,.078,0);
      icing.rotation.x=Math.PI/2;
    }else if(kind==="fish"){
      const fillet=cylinder(dish,.055,.048,.054,0xe6a16c,.067,-.021,0);
      fillet.scale.x=1.68;fillet.rotation.y=-.31;
      for(const x of [-.065,-.015,.035])
        block(dish,.024,.017,.072,x,.081,.001,0xb6684b).rotation.y=-.31;
      if(!inHand)cylinder(dish,.034,.017,.076,0xf2db61,.036,.069,-.055);
    }else{
      cylinder(dish,.084,.032,.043,0xe4a55a,.080,-.018,0);
      cylinder(dish,.088,.024,.070,0x783a24,.084,-.018,0);
      cylinder(dish,.088,.013,.086,0x65a34a,.086,-.018,0);
      cylinder(dish,.075,.040,.110,0xebaa54,.087,-.018,0);
      if(!inHand)for(const z of [-.043,-.015,.012,.04])
        block(dish,.069,.024,.018,.088,.046,z,0xe9bf57);
    }
  }else if(kind==="coffee"){
    if(!inHand)cylinder(g,.106,.025,.017,0xe6cfad);
    cylinder(dish,.067,.117,.068,0xf5e8d0,.065);
    cylinder(dish,.053,.004,.128,0x573326);
    const handle=piece(dish,new THREE.TorusGeometry(.031,.010,5,8),0xf5e8d0,.069,.073,0);
    handle.rotation.y=0;
  }else{
    const rim={beer:0xffe1a0,rum:0xf9dd7e,shake:0xf2fbdf,cooler:0xe2f0cd}[kind]??0xf4e8d2;
    const color={beer:0xd59531,rum:0xdc6439,shake:0x99c697,cooler:0x83c683}[kind]??0x78b5be;
    cylinder(dish,.067,.162,.087,color,.049);
    cylinder(dish,.070,.019,.174,rim,.065);
    if(kind!=="beer") {
      const straw=cylinder(dish,.009,.144,.220,0xf0a344,.009,.026,-.012);
      straw.rotation.z=-.13;
    }
  }
  return g;
}
export function disposeDateProp(group) {
  if(!group)return;
  group.removeFromParent();
  group.traverse(mesh=>{mesh.geometry?.dispose();mesh.material?.dispose();});
}

export function applyDateSeat(parts,weight=1) {
  if(!dateSeatRigReady(parts))return false;
  const p=parts;
  const lr=THREE.MathUtils.lerp;
  p.bodyPivot.position.y=lr(p.bodyPivot.position.y,.083,weight);
  p.leftLegPivot.rotation.x=lr(p.leftLegPivot.rotation.x,-1.325,weight);
  p.rightLegPivot.rotation.x=lr(p.rightLegPivot.rotation.x,-1.245,weight);
  p.leftKnee.rotation.x=lr(p.leftKnee.rotation.x,1.525,weight);
  p.rightKnee.rotation.x=lr(p.rightKnee.rotation.x,1.445,weight);
  p.leftArmPivot.rotation.x=lr(p.leftArmPivot.rotation.x,-.18,weight);
  p.rightArmPivot.rotation.x=lr(p.rightArmPivot.rotation.x,-.18,weight);
  p.leftElbow.rotation.x=lr(p.leftElbow.rotation.x,-.88,weight);
  p.rightElbow.rotation.x=lr(p.rightElbow.rotation.x,-.88,weight);
  return true;
}
function toastAt(age,offset=0) {
  const t=age-offset;
  return loopEase(t,.35,.94)*(1-loopEase(t,2.0,2.65));
}
const TEMPERAMENT_TIMING=Object.freeze({
  quiet:[.19,3.12,1.04],carnival:[-.09,2.62,.79],crateDigger:[.08,2.91,.86],
  foodie:[.31,3.11,1.18],daydreamer:[.38,3.22,1.12],competitor:[-.14,2.61,.86],
});
const PLAYER_SIP_TIMING=[0,2.86,.90];
function sipBeat(t,start,hold) {
  return loopEase(t,start,start+.39)*(1-loopEase(t,start+hold,start+hold+.50));
}
function sipAt(age,timing=PLAYER_SIP_TIMING) {
  const [offset,second,hold]=timing;
  const t=age-offset;
  return Math.max(sipBeat(t,.45,hold),sipBeat(t,second,hold));
}
function faceDatePartner(parts,from,to,amount) {
  const angle=Math.atan2(to.x-from.x,to.z-from.z)-from.heading;
  const yaw=Math.atan2(Math.sin(angle),Math.cos(angle));
  parts.headPivot.rotation.y+=clamp(yaw,-.67,.67)*amount;
}

function servingSlots(table) {
  if(table.props)return table.props;
  return [table.player,table.partner].map(seat=>{
    const length=distance(seat,table.surface)||1;
    return {x:table.surface.x+(seat.x-table.surface.x)*.27/length,
      z:table.surface.z+(seat.z-table.surface.z)*.27/length};
  });
}

// One private room scene. The simulation still uses the real walkable input
// position; chair poses are presentation-only and never lock the controls.
export class DateSceneVisual {
  constructor(parent) {
    this.parent=parent;
    this.scene=null;
    this.tableProps=[];
    this.hands=new Map();
    this.serviceAnchor=null;
    this.activityAnchor=null;
    this.walkSample={x:0,z:0,heading:0,moving:false};
  }

  set(scene,time) {
    if(!scene){this.clear();return;}
    if(scene.id!==this.scene?.id || scene.kind!==this.scene?.kind) this.clear();
    const old=this.scene;
    this.scene=scene;
    if(scene.kind && this.tableProps.length===0){
      this.tableProps=servingSlots(scene.table).map(p=>{
        const mesh=makeDateServing(scene.kind);
        mesh.position.set(p.x,scene.table.surface.y,p.z);
        mesh.visible=false;this.parent.add(mesh);return mesh;
      });
    }
    if(scene.serviceAge!=null)this.serviceAnchor=Math.min(this.serviceAnchor??Infinity,time-scene.serviceAge/1000);
    if(scene.activityAge!=null)this.activityAnchor=Math.min(this.activityAnchor??Infinity,time-scene.activityAge/1000);
    if(scene.dance && !this.pairTiming){
      this.pairTiming=dancerTiming({id:scene.id,dance:scene.dance.style});
      this.playerPairTiming={...this.pairTiming,phase:this.pairTiming.phase+Math.PI*.90};
    }
    if(scene.seated && (!old?.seated || old.stage!==scene.stage && scene.stage==="activity")){
      this.stood=false;this.seatEntered=time;
    }
  }

  hand(rig,index,visible) {
    if(!rig?.parts)return;
    const old=this.hands.get(index);
    if(old && old.rig!==rig){disposeDateProp(old.prop);this.hands.delete(index);}
    if(!this.hands.has(index) && visible){
      const prop=makeDateServing(this.scene.kind,true);
      prop.position.set(0,DATE_HAND_OFFSET.y,DATE_HAND_OFFSET.z);
      rig.parts.rightHandMount.add(prop);this.hands.set(index,{rig,prop});
    }
    const entry=this.hands.get(index);
    if(entry)entry.prop.visible=visible;
  }

  partner(entry,time,seatWeight=1) {
    const s=this.scene;
    if(!s || !entry.actor.companion || !entry.actor.seat || !dateSeatRigReady(entry.built.parts))return false;
    const eating=s.stage==="activity" && s.activity!=="dance" && this.activityAnchor!=null;
    const toast=s.activity==="toast";
    const timing=TEMPERAMENT_TIMING[s.temperament]??TEMPERAMENT_TIMING.quiet;
    const beat=eating?(toast?toastAt(time-this.activityAnchor,.13):sipAt(time-this.activityAnchor,timing)):0;
    applyDateSeat(entry.built.parts,seatWeight);
    if(s.seated)faceDatePartner(entry.built.parts,s.table.partner,s.table.player,.65*(1-beat*.68)*seatWeight);
    animateDateGrip(entry.built,s.kind,beat,{toast});
    this.hand(entry.built,1,beat>.16);
    if(this.tableProps[1])this.tableProps[1].dateFood.visible=beat<=.16;
    return true;
  }

  stopActorService(entry) {
    if(!entry.dateServing)return;
    const a=entry.actor,g=entry.built.group;
    g.position.set(a.x,.12,a.z);g.rotation.y=a.heading;
    if(this.tray)this.tray.visible=false;
    if(entry.prop)entry.prop.visible=true;
    entry.dateServing=false;entry.lastServiceElapsed=null;
  }

  actorService(entry,time) {
    const scene=this.scene;
    const service=scene?.service;
    const active=service && this.serviceAnchor!=null && service.hostId===entry.actor.id;
    const elapsed=active?(time-this.serviceAnchor)*1000:Infinity;
    const returnAt=(service?.outward?.ms??0)+1050;
    const total=returnAt+(service?.returning?.ms??520);
    if(!active || elapsed<0 || elapsed>total){
      this.stopActorService(entry);
      return false;
    }
    entry.dateServing=true;
    const sample=this.walkSample;
    const pos=(elapsed>=returnAt?sampleDateWalk(service.returning,elapsed-returnAt,sample):null)
      ??sampleDateWalk(service.outward,elapsed,sample);
    const rig=entry.built,g=rig.group,original=entry.actor;
    const blend=clamp(elapsed/320,0,1)*clamp((total-elapsed)/300,0,1);
    if(pos){
      g.position.x=THREE.MathUtils.lerp(original.x,pos.x,blend);
      g.position.z=THREE.MathUtils.lerp(original.z,pos.z,blend);
      const heading=pos.moving?pos.heading:service.heading;
      const dt=clamp((elapsed-(entry.lastServiceElapsed??elapsed-40))/1000,0,.18);
      g.rotation.y+=Math.atan2(Math.sin(heading-g.rotation.y),Math.cos(heading-g.rotation.y))*(1-Math.exp(-12*dt));
    }
    entry.lastServiceElapsed=elapsed;
    rig.setPose(pos?.moving?"walk":"idle",time*6.9);
    const p=rig.parts;
    const laying=loopEase(elapsed,service.placeAt-440,service.placeAt-75)*
      (1-loopEase(elapsed,service.placeAt+100,service.placeAt+420));
    const carrying=1-loopEase(elapsed,service.placeAt+90,service.placeAt+455);
    p.bodyPivot.rotation.x=.12*laying;
    p.headPivot.rotation.x=.18*laying;
    animateDateTray(rig,laying,carrying,scene.table.surface.y);
    if(entry.prop)entry.prop.visible=false;
    if(!this.tray){
      this.tray=new THREE.Group();
      block(this.tray,.38,.034,.25,0,.022,.05,0x774b3a);
      for(const x of scene.singleServe?[0]:[-.105,.105]) {
        const cup=makeDateServing(scene.kind);
        cup.position.set(x,.043,.08);cup.scale.setScalar(.78);this.tray.add(cup);
      }
      p.rightHandMount.add(this.tray);
    }
    this.tray.visible=elapsed<service.placeAt;
    return true;
  }
  pairDanceTime(time) {
    const dance=this.scene?.dance;
    return dance && this.activityAnchor!=null &&
      this.scene.stage==="activity" ? time-this.activityAnchor-dance.startsAfter/1000 : -1;
  }
  partnerDance(entry,time) {
    const t=this.pairDanceTime(time);
    if(t<0 || !this.pairTiming || !entry.actor.companion || entry.actor.routine!=="dance")return false;
    applyDancePose(entry.built.parts,this.pairTiming,t,loopEase(t,0,.28));
    return true;
  }
  onTable(time) {
    return this.scene?.kind && this.serviceAnchor!=null &&
      (time-this.serviceAnchor)*1000>=this.scene.service.placeAt;
  }
  tick(time,player) {
    if(!this.scene)return;
    const scene=this.scene;
    const show=this.onTable(time);
    for(const p of this.tableProps){p.visible=show;p.dateFood.visible=true;}
    if(!player?.npc || !player.interiorMode || !dateSeatRigReady(player.npc.parts))return;
    const danceTime=this.pairDanceTime(time);
    if(this.pairTiming && danceTime>=0 && !player.isJumping && player.speed<.35 &&
      distance(player,scene.dance.player)<=.91) {
      const ease=loopEase(danceTime,0,.32);
      const angle=scene.dance.player.heading-player.group.rotation.y;
      player.group.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*ease;
      applyDancePose(player.npc.parts,this.playerPairTiming,danceTime,ease);
      this.hand(player.npc,0,false);return;
    }
    if(player.isJumping || player.speed>.35 && time>(this.seatEntered??0)+.20)this.stood=true;
    const seated=scene.seated && !this.stood && distance(player,scene.table.player.approach)<1.12;
    if(!seated){this.hand(player.npc,0,false);return;}
    const seat=scene.table.player;
    const toast=scene.activity==="toast";
    const beat=scene.stage==="activity" && scene.activity!=="dance" && this.activityAnchor!=null
      ? (toast?toastAt(time-this.activityAnchor):sipAt(time-this.activityAnchor)) : 0;
    const ease=loopEase(time-(this.seatEntered??time),0,.43),lr=THREE.MathUtils.lerp;
    const p=player.group.position,r=player.group.rotation;
    p.set(lr(p.x,seat.x,ease),lr(p.y,seat.seat,ease),lr(p.z,seat.z,ease));
    r.y+=Math.atan2(Math.sin(seat.heading-r.y),Math.cos(seat.heading-r.y))*ease;
    applyDateSeat(player.npc.parts,ease);
    faceDatePartner(player.npc.parts,seat,scene.table.partner,.57*(1-beat*.68)*ease);
    animateDateGrip(player.npc,scene.kind,beat,{toast});
    this.hand(player.npc,0,beat>.16);
    if(this.tableProps[0])this.tableProps[0].dateFood.visible=beat<=.16;
  }

  clear() {
    for(const p of this.tableProps)disposeDateProp(p);
    this.tableProps.length=0;
    for(const {prop} of this.hands.values())disposeDateProp(prop);
    this.hands.clear();
    disposeDateProp(this.tray);this.tray=null;
    this.scene=null;this.stood=false;this.seatEntered=null;
    this.serviceAnchor=null;this.activityAnchor=null;this.pairTiming=null;this.playerPairTiming=null;
  }
}
