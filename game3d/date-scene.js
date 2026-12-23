import * as THREE from "./vendor/three.module.min.js";
import {dateIsFood,sampleDateWalk} from "../shared/date-venues.js";
import {applyDancePose,dancerTiming} from "./interior-dance.js";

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

export function applyDateSeat(parts,beat=0,food=false,weight=1) {
  const p=parts;
  const lr=THREE.MathUtils.lerp;
  p.bodyPivot.position.y=lr(p.bodyPivot.position.y,.083,weight);
  for(const side of ["left","right"]){
    p[side+"LegPivot"].rotation.x=lr(p[side+"LegPivot"].rotation.x,-1.49,weight);
    p[side+"Knee"].rotation.x=lr(p[side+"Knee"].rotation.x,1.53,weight);
    p[side+"ArmPivot"].rotation.x=lr(p[side+"ArmPivot"].rotation.x,-.18,weight);
    p[side+"Elbow"].rotation.x=lr(p[side+"Elbow"].rotation.x,-.88,weight);
  }
  if(beat>0) {
    p.rightArmPivot.rotation.set(-.29-.59*beat,.18+.31*beat,0);
    p.rightElbow.rotation.x=-1.04-1.06*beat;
    p.rightHandMount.rotation.x=-p.rightArmPivot.rotation.x-p.rightElbow.rotation.x-(food?.37:.58)*beat;
    p.headPivot.rotation.x-=.14*beat;
  }
}
function toastAt(age,offset=0) {
  const t=age-offset;
  return loopEase(t,.35,.94)*(1-loopEase(t,2.0,2.65));
}
function applyToast(parts,beat) {
  if(beat<=0)return;
  parts.rightArmPivot.rotation.set(-.26-1.14*beat,.19+.12*beat,0);
  parts.rightElbow.rotation.x=-.82-.41*beat;
  parts.rightHandMount.rotation.x=-parts.rightArmPivot.rotation.x-parts.rightElbow.rotation.x;
  parts.headPivot.rotation.x-=.26*beat;
}
function sipAt(age,offset=0) {
  const t=age-offset;
  const moment=(start)=>loopEase(t,start,start+.39)*(1-loopEase(t,start+.90,start+1.40));
  return Math.max(moment(.45),moment(2.86));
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
    if(scene.dance && !this.pairTiming)this.pairTiming=dancerTiming({id:scene.id,dance:scene.dance.style});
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
      prop.position.set(0,-.006,.080);
      rig.parts.rightHandMount.add(prop);this.hands.set(index,{rig,prop});
    }
    const entry=this.hands.get(index);
    if(entry)entry.prop.visible=visible;
  }

  partner(entry,time,seatWeight=1) {
    const s=this.scene;
    if(!s || !entry.actor.companion || !entry.actor.seat)return false;
    const eating=s.stage==="activity" && s.activity!=="dance" && this.activityAnchor!=null;
    const toast=s.activity==="toast";
    const beat=eating?(toast?toastAt(time-this.activityAnchor,.13):sipAt(time-this.activityAnchor,.57)):0;
    applyDateSeat(entry.built.parts,toast?0:beat,dateIsFood(s.kind),seatWeight);
    if(toast)applyToast(entry.built.parts,beat);
    this.hand(entry.built,1,beat>.16);
    if(this.tableProps[1])this.tableProps[1].dateFood.visible=beat<=.16;
    return true;
  }

  actorService(entry,time) {
    const scene=this.scene;
    const service=scene?.service;
    const active=service && this.serviceAnchor!=null && service.hostId===entry.actor.id;
    const elapsed=active?(time-this.serviceAnchor)*1000:Infinity;
    const returnAt=(service?.outward?.ms??0)+1050;
    const total=returnAt+(service?.returning?.ms??520);
    if(!active || elapsed<0 || elapsed>total){
      if(entry.dateServing){
        const a=entry.actor,g=entry.built.group;
        g.position.set(a.x,.12,a.z);g.rotation.y=a.heading;
      }
      entry.dateServing=false;
      if(this.tray && service?.hostId===entry.actor.id)this.tray.visible=false;
      if(entry.prop)entry.prop.visible=true;
      return false;
    }
    entry.dateServing=true;
    const outer=sampleDateWalk(service.outward,elapsed);
    const home=elapsed>=returnAt?sampleDateWalk(service.returning,elapsed-returnAt):null;
    const pos=home??outer;
    const rig=entry.built,g=rig.group,original=entry.actor;
    const blend=clamp(elapsed/320,0,1)*clamp((total-elapsed)/300,0,1);
    if(pos){
      g.position.x=THREE.MathUtils.lerp(original.x,pos.x,blend);
      g.position.z=THREE.MathUtils.lerp(original.z,pos.z,blend);
      g.rotation.y=pos.moving?pos.heading:service.heading;
    }
    rig.setPose(pos?.moving?"walk":"idle",time*6.9);
    const p=rig.parts;
    const laying=loopEase(elapsed,service.placeAt-440,service.placeAt-75)*
      (1-loopEase(elapsed,service.placeAt+100,service.placeAt+420));
    p.bodyPivot.rotation.x=.15*laying;
    p.rightArmPivot.rotation.x=-1.03-.49*laying;
    p.leftArmPivot.rotation.x=-.91-.50*laying;
    p.rightElbow.rotation.x=p.leftElbow.rotation.x=-.68+.41*laying;
    p.rightHandMount.rotation.x=-p.rightArmPivot.rotation.x-p.rightElbow.rotation.x;
    p.headPivot.rotation.x=.20*laying;
    if(entry.prop)entry.prop.visible=false;
    if(!this.tray){
      this.tray=new THREE.Group();
      block(this.tray,.38,.034,.25,0,.022,.05,0x774b3a);
      for(const x of [-.105,.105]) {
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
    if(!player?.npc || !player.interiorMode)return;
    const danceTime=this.pairDanceTime(time);
    if(this.pairTiming && danceTime>=0 && !player.isJumping && player.speed<.35 &&
      distance(player,scene.dance.player)<=.91) {
      const timing={...this.pairTiming,phase:this.pairTiming.phase+Math.PI*.90};
      const ease=loopEase(danceTime,0,.32);
      const angle=scene.dance.player.heading-player.group.rotation.y;
      player.group.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*ease;
      applyDancePose(player.npc.parts,timing,danceTime,ease);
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
    applyDateSeat(player.npc.parts,toast?0:beat,dateIsFood(scene.kind),ease);
    if(toast)applyToast(player.npc.parts,beat);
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
    this.serviceAnchor=null;this.activityAnchor=null;this.pairTiming=null;
  }
}
