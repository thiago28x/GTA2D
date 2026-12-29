import * as THREE from "three";
import {dateRoute} from "../shared/date-venues.js";
import {interiorFloorHeight} from "../shared/interior-floor-profile.js";
import {landmarkSpots,landmarkWalkable} from "../shared/landmark-interior-cast.js";
import {activityGap as gap,activityHeading as face,turnToward} from "./furniture-activities.js";
import {NPC_FLOOR_OFFSET} from "./world-npc-look.js";
import {disposeDateProp,makeDateServing} from "./date-scene.js";
import {applyFurnitureSeat,retainFurnitureFeet} from "./furniture-seat-pose.js";
import {animateDateGrip,DATE_HAND_OFFSET} from "./date-grips.js";
import {applyDancePose,dancerTiming} from "./interior-dance.js";
import {applyMareaSaxPose,buildMareaSaxophone} from "./marea-saxophonist.js";

const pi=Math.PI, tau=pi*2, lerp=THREE.MathUtils.lerp;
const ease=(x,a,b)=>THREE.MathUtils.smoothstep(x,a,b);
const wrap=(x,y)=>(x%y+y)%y;
const pace={dance:[19,44],bowl:[14,27],domino:[22,40],watch:[22,50],viewTank:[14,37],pray:[28,53],
  candle:[11,25],kneel:[13,31],sip:[13,29],eat:[17,31],chat:[12,29],clean:[18,33],read:[17,37],
  arcade:[14,33],point:[9,17],queue:[6,16],walk:[2,7],serve:[12,24],pour:[11,24],playMusic:[26,53],playSax:[28,48],dj:[30,68]};
const stages=Object.freeze(["two-step","hands-up","shoulder-roll","shuffle"]);
const slower={velvetHour:1.25,santaPalomaChapel:1.20,clubMarea:1.08,badInfluence:.83};
const lowActivity=new Set(["watch","viewTank","read","pray","kneel"]);
const dtAt=(a,b,c,d)=>ease(a,b,c)*(1-ease(a,c,d));
const inside=(a,b,r)=>b&&gap(a,b)<r;
const statePos=s=>s.entry.actor;

function activeProp(s,kind,color){
  const props=s.props;
  if(!props[kind]){
    const hand=s.entry.built.parts.rightHandMount;
    if(!hand)return null;
    let g=new THREE.Group();
    const piece=(geo,c,x,y,z)=>{
      const o=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({color:c}));
      o.position.set(x,y,z);g.add(o);return o;
    };
    if(["coffee","rum","meal"].includes(kind))g=makeDateServing(kind,true);
    else if(kind==="bowl"){
      piece(new THREE.SphereGeometry(.121,10,8),color,.008,.015,.082);
      for(const [x,y,z] of [[-.036,.056,.192],[.023,.064,.190],[.003,.008,.202]])
        piece(new THREE.SphereGeometry(.012,5,5),"#30273a",x,y,z);
    }else if(kind==="domino"){
      piece(new THREE.BoxGeometry(.082,.023,.154),"#f6e8c8",.012,.012,.078);
      for(const [x,z] of [[-.004,.037],[.020,.064],[-.003,.101],[.026,.123]])
        piece(new THREE.BoxGeometry(.011,.004,.011),"#633c55",x,.026,z);
      piece(new THREE.BoxGeometry(.075,.004,.008),"#a87c69",.011,.025,.081);
    }else if(kind==="read"){
      piece(new THREE.BoxGeometry(.212,.022,.155),"#934a68",.015,.012,.056);
      piece(new THREE.BoxGeometry(.198,.008,.142),"#f5e3be",.015,.027,.056);
      for(const x of [-.039,.059])piece(new THREE.BoxGeometry(.063,.003,.011),"#9e8673",x,.032,.083);
    }else if(kind==="clean"){
      const o=piece(new THREE.BoxGeometry(.139,.023,.106),"#f0d19a",.038,.015,.078);o.rotation.y=.25;
    }else if(kind==="ticket"){
      piece(new THREE.BoxGeometry(.093,.012,.190),"#f9dbab",.03,.011,.065);
      for(const z of [.021,.094])piece(new THREE.BoxGeometry(.054,.004,.010),"#a55c61",.03,.019,z);
    }else if(kind==="candle"){
      piece(new THREE.CylinderGeometry(.022,.018,.17,7),"#fff2d3",0,.09,.07);
      piece(new THREE.IcosahedronGeometry(.023,0),"#ff9c4c",0,.191,.07).scale.y=1.6;
    }
    if(["coffee","rum","meal"].includes(kind))g.position.set(0,DATE_HAND_OFFSET.y,DATE_HAND_OFFSET.z);
    hand.add(g);props[kind]=g;
  }
  props[kind].visible=true;
  return props[kind];
}

function settlePose(s,time,age,speaking,visual){
  const {entry,spot}=s, {built,actor}=entry, p=built.parts;
  if(!spot||!p.bodyPivot)return;
  const q=age+s.phase,t=q*tau;
  const simple=Math.sin(t*.47), sw=Math.sin(t*.76), beat=.5+.5*sw;
  const action=actor.role==="Projectionist"?"arcade":spot.kind;
  const L=p.leftArmPivot.rotation,R=p.rightArmPivot.rotation;
  const l=p.leftElbow.rotation,r=p.rightElbow.rotation;
  const head=p.headPivot.rotation,body=p.bodyPivot;
  const right=p.rightHandMount,left=p.leftHandMount;
  if(right)right.rotation.set(0,0,0);
  if(left)left.rotation.set(0,0,0);
  head.y=(lowActivity.has(action)?.17:.34)*Math.sin(t*.21);
  head.x=.02+.045*simple;
  if(action==="playSax"){
    if(!s.sax){s.sax=buildMareaSaxophone(built.config.skin);s.props.sax=s.sax.group;}
    applyMareaSaxPose(built,s.sax,q,speaking,THREE.MathUtils.clamp(entry.look??0,-.65,.65));
    return;
  }
  if(action==="dance"){
    applyDancePose(p,s.dance,time,s.type==="velvetHour"?.62:s.type==="clubMarea"?.84:1,false);
  }else if(action==="dj"){
    body.rotation.y=.12*sw;body.rotation.x=.091;
    L.x=-1.0-.24*sw;R.x=-1.16-.17*Math.cos(t*.87);
    l.x=-.75+.20*sw;r.x=-.58-.17*Math.cos(t*.87);
    R.y=-.14-.24*beat;L.y=.14+.14*beat;
    head.x=.13+.10*Math.sin(t*1.06);
    if(wrap(q,9.15)>7.7){R.x=-2.46+.27*simple;R.z=-.49;r.x=-.27;}
  }else if(action==="playMusic"){
    body.rotation.y=.12*Math.sin(t*.32);
    L.x=-1.03-.18*Math.sin(t*2.4);R.x=-1.09-.20*Math.cos(t*2.68);
    l.x=-.86+.19*Math.sin(t*2.7);r.x=-.79+.18*Math.cos(t*2.3);
    head.x=.10+.10*Math.sin(t*.67);
    if(spot.fixtureType==="nightDrumKit"){
      L.x=-.92-.44*Math.sin(t*1.61);R.x=-.93-.48*Math.cos(t*1.76);
      l.x=-.63-.21*Math.cos(t*1.61);r.x=-.62-.22*Math.sin(t*1.76);
    }else if(spot.fixtureType==="nightStandingBass"){
      L.x=-1.74+.10*simple;L.y=.29;l.x=-1.04;
      R.x=-.73-.15*Math.sin(t*1.17);r.x=-.83-.19*Math.cos(t*1.17);
      body.rotation.z=-.091;
    }else if(spot.fixtureType==="nightMicStand"){
      L.x=-1.36-.12*beat;L.z=.17;l.x=-1.25;R.x=-.31-.46*beat;r.x=-.57;
      body.rotation.x=.13;head.x=-.046+.039*simple;
    }
  }else if(action==="bowl"){
    const play=wrap(q,9.4),pulse=dtAt(play,0,1.46,2.51);
    const color=["#d8718f","#588bb2","#80aa64","#dda868"][s.i%4];
    if(play<1.74||play>8.82)activeProp(s,"bowl",color);
    const back=dtAt(play,.30,1.14,1.66),swing=dtAt(play,1.15,1.74,2.45);
    R.set(-.39+.97*back-1.85*swing,-.07,-.16);
    r.x=-.24-.49*back;L.x=-.19-.63*swing;L.z=.13+.41*swing;
    body.rotation.x=.31*pulse;body.rotation.z=.08*swing;
    body.position.y-=.091*pulse;
    p.leftLegPivot.rotation.x=-.48*pulse;p.rightLegPivot.rotation.x=.18*pulse;
    p.leftKnee.rotation.x=.57*pulse;p.rightKnee.rotation.x=.24*pulse;
    if(play>=1.74&&play<2.35&&!s.released){s.released=true;visual?.trigger?.("bowl",spot.fixture,time,actor.id,spot);}
    if(play>=2.35||play<.4)s.released=false;
    head.x=-.10*swing;
    const reaction=dtAt(play,3.83,5.03,5.57);
    L.x-=1.12*reaction;R.x-=.53*reaction;
  }else if(action==="domino"){
    const cycle=wrap(q,8.5),set=dtAt(cycle,1.2,2.43,3.18),think=dtAt(cycle,4.7,5.4,6.49);
    if(cycle<2.57||cycle>7.65)activeProp(s,"domino");
    body.rotation.x=.22*set;
    R.x=-.5-1.10*set;r.x=-.69+.46*set;
    L.x=-.23-.62*think;l.x=-.75-.52*think;
    head.x=.27-.17*think;head.y=.48*Math.sin(t*.16);
  }else if(action==="sip"||action==="eat"){
    const kind=action==="eat"?"meal":s.type==="clubMarea"?"coffee":"rum";
    const cycle=wrap(q,8.0+s.i%5*.53),grab=dtAt(cycle,.85,2.02,3.33);
    activeProp(s,kind);
    if(!animateDateGrip(built,kind,grab)){R.x=-.41-.57*grab;r.x=-.93-.97*grab;}
    head.x-=.13*grab;
  }else if(action==="serve"||action==="pour"){
    const b=dtAt(wrap(q,6.43),.48,2.13,3.18);
    activeProp(s,s.type==="clubMarea"?"coffee":actor.role==="Bartender"?"rum":"ticket");
    R.x=-.53-1.11*b;r.x=-1.18+.51*b;
    L.x=-.42-.72*b;l.x=-.68;
    body.rotation.y=.23*simple;head.x=.11+.16*b;
  }else if(action==="viewTank"||action==="point"||action==="watch"){
    const point=dtAt(wrap(q,action==="point"?7.2:15.8),1.08,2.20,3.09);
    head.x=-.10-.19*Math.sin(t*.10);
    head.y=.57*Math.sin(t*.13);
    if(!spot.seat||action==="point"){
      R.x=-.20-1.29*point;r.x=-.24*point;R.y=.18+.12*point;
      body.rotation.y=.14*point;
    }else{
      L.x-=.23*point;R.x-=.24*point;
      body.rotation.x=.082*Math.sin(t*.14);
    }
  }else if(action==="pray"||action==="kneel"||action==="candle"||action==="read"){
    const bow=dtAt(wrap(q,action==="candle"?9:13.5),.89,2.81,5.17);
    if(action==="candle")activeProp(s,"candle");
    if(action==="read")activeProp(s,"read");
    const held=action==="read"?1:action==="candle"?bow:.72+.18*bow;
    L.set(-.43-.44*held,.22*held,-.04);R.set(-.46-.61*held,-.24*held,.045);
    l.x=-.59-.53*held;r.x=-.62-.56*held;
    head.x=.09+.32*bow;
    if(action==="kneel"&&!spot.seat){
      body.position.y-=.34*(.62+.38*bow);
      body.rotation.x=.115;
      p.leftLegPivot.rotation.x=-.63;p.rightLegPivot.rotation.x=-.76;
      p.leftKnee.rotation.x=1.45;p.rightKnee.rotation.x=1.35;
    }
  }else if(action==="arcade"||action==="clean"){
    const push=.53+.44*Math.sin(t*(action==="arcade"?2.35:.8));
    if(action==="clean")activeProp(s,"clean");
    R.x=-1.23-.27*push;r.x=-.54+.22*sw;L.x=-1.35-.11*sw;l.x=-.64;
    body.rotation.x=action==="clean"?.29:.11;
    body.rotation.y=(action==="clean"?.18:.065)*simple;
    head.x=.20+.08*push;
  }else if(action==="chat"||action==="queue"){
    const say=dtAt(wrap(q,6.1),.87,2.35,3.93)*(action==="queue"?.35:1);
    head.y=.38*simple;head.x=.06+.09*sw;
    R.x=-.21-.75*say;r.x=-.32-.72*say;
    R.z=-.08-.27*say;L.x=-.31-.26*(1-beat);
    body.rotation.y=.13*simple;
  }else{
    body.rotation.y=.105*simple;
    head.y=.55*Math.sin(t*.19);
    if(wrap(q,7.6)>5.6){L.x=-.52;l.x=-1.1;}
  }
  if(speaking){
    head.y=entry.look??0;head.x=.10*sw;
    L.x=-.45-.23*beat;l.x=-.61;
  }
}

function policy(s){
  return (s.type==="santaPalomaChapel"?1.20:s.type==="velvetHour"?1.09:1);
}
const sleep=(s,p,seed=false)=>{
  const [lo,hi]=pace[p?.kind]??[10,22],rand=s.i*1771%98/98;
  return (seed?Math.max(3,lo*.25+rand*hi*.7):lo+Math.random()*(hi-lo))*policy(s);
};

export class LandmarkActivities {
  constructor(type,plan,entries,visual){
    this.plan=plan;this.spots=landmarkSpots(plan);this.claimed=new Set();this.visual=visual;this.nextPlan=.35;
    const byId=new Map(this.spots.map(p=>[p.id,p]));
    this.routeCache=new Map();this.gridCache=new Map();
    this.states=entries.filter(e=>e.actor.landmarkGuest).map((entry,i)=>{
      const spot=byId.get(entry.actor.landmarkSpot)??null;
      const s={type,entry,i,spot,phase:(i*.653)%4.2,props:{},path:null,next:null,
        move:0,blocked:0,settledAt:0,stage:"linger",
        dance:dancerTiming({...entry.actor,dance:stages[(i+(type==="velvetHour"?2:0))%stages.length]})};
      s.until=sleep(s,spot,true);
      if(spot)this.claimed.add(spot.id);
      return s;
    });
  }
  canStand(p){
    // Date-route points are repeatedly on a shared lattice; cap the cache
    // and retain exact subcell queries for corner clearance.
    const ix=Math.round(p.x/.38),iz=Math.round(p.z/.38);
    if(Math.abs(p.x-ix*.38)>1e-7||Math.abs(p.z-iz*.38)>1e-7)return landmarkWalkable(this.plan,p);
    const k=ix+":"+iz;
    if(!this.gridCache.has(k)){
      if(this.gridCache.size>12000)this.gridCache.clear();
      this.gridCache.set(k,landmarkWalkable(this.plan,p));
    }
    return this.gridCache.get(k);
  }
  route(from,s,next){
    const key=(s.spot?.id??"-")+">"+next.id,stable=s.spot&&gap(from,s.spot.approach)<.03;
    if(stable&&this.routeCache.has(key))return this.routeCache.get(key);
    const path=dateRoute(null,from,next.approach,.243,p=>this.canStand(p));
    if(stable){
      if(this.routeCache.size>272)this.routeCache.clear();
      this.routeCache.set(key,path);
    }
    return path;
  }
  choose(s,t,player){
    const from=s.spot?.approach??statePos(s);
    const viable=this.spots.filter(p=>!p.role&&!this.claimed.has(p.id)&&
      gap(from,p.approach)<19&&gap(from,p.approach)>.78&&!inside(p.approach,player,.86)&&
      !this.states.some(other=>other!==s&&gap(other.next?.position??statePos(other),p.position)<.55));
    viable.sort((a,b)=>this.score(s,from,a)-this.score(s,from,b));
    for(const next of viable.slice(0,2)){
      const path=this.route(from,s,next);
      if(!path?.length)continue;
      this.claimed.add(next.id);s.next=next;s.path=path.map(p=>({...p}));
      s.blocked=0;s.move=0;s.released=false;
      s.stage=s.spot?.seat?"rise":"walk";s.transitionAt=t;
      if(s.stage==="walk")this.release(s);
      return;
    }
    s.until=t+1.35+(s.i%4)*.42;
  }
  score(s,from,p){
    // Unique spacing, no destination just because it's nearest, bias the
    // actor towards its genre without trapping everyone at one fixture.
    const rank=(s.randoms.get(p.id)??0)*5.5;
    return gap(from,p.approach)*.28+(p.kind===s.spot?.kind?3.1:0)+
      (p.kind==="walk"?2.3:0)+(p.kind===s.entry.actor.preferred?-2.6:0)+rank;
  }
  release(s){
    if(s.spot)this.claimed.delete(s.spot.id);
    s.spot=null;
  }
  finish(s,t){
    s.spot=s.next;s.next=null;s.path=null;
    s.released=false;s.transitionAt=t;s.settledAt=t;
    s.stage=s.spot.seat?"sit":"linger";s.until=t+sleep(s,s.spot);
    s.entry.actor.routine=s.spot.kind;
  }
  tick(t,dt,player,hideUpper,speaker){
    if(t>=this.nextPlan&&dt>0){
      this.nextPlan=t+.27;
      const pick=this.states.find(s=>!s.entry.actor.landmarkStaff&&s.stage==="linger"&&t>=s.until);
      if(pick){
        pick.randoms=new Map(this.spots.map(p=>[p.id,Math.random()]));
        this.choose(pick,t,player);
      }
    }
    for(const s of this.states)this.updateState(s,t,dt,player,speaker);
  }
  updateState(s,t,dt,player,speaker){
    const {entry}=s,{actor,built}=entry,g=built.group;
    for(const obj of Object.values(s.props))obj.visible=false;
    const mark=s.spot;
    let y=NPC_FLOOR_OFFSET+(mark?.rise??0),seatWeight=mark?.seat?1:0,walking=false;
    if(s.stage==="rise"&&mark){
      const q=ease(t-s.transitionAt,0,.47);
      actor.x=lerp(mark.position.x,mark.approach.x,q);actor.z=lerp(mark.position.z,mark.approach.z,q);
      y=lerp(mark.seat+mark.rise,y,q);seatWeight=1-q;
      if(q>=1){this.release(s);s.stage="walk";}
    }else if(s.stage==="walk"&&s.path?.length){
      const p=s.path[0],distance=gap(actor,p),speed=(1.23+(s.i%6)*.088)/(slower[s.type]??1);
      if(distance<.070){actor.x=p.x;actor.z=p.z;s.path.shift();}
      else if(dt>0){
        const a=Math.min(1,speed*dt/distance),p1={x:lerp(actor.x,p.x,a),z:lerp(actor.z,p.z,a)};
        const blocks=(o,r)=>o&&gap(o,p1)<r&&gap(o,p1)<gap(o,actor);
        if(blocks(player,.61)||this.states.some(o=>o!==s&&o.stage!=="sit"&&blocks(statePos(o),.46))){
          s.blocked+=dt;
          if(s.blocked>2.1){
            this.claimed.delete(s.next.id);s.next=null;s.path=null;s.stage="linger";s.until=t+.4;s.blocked=0;
          }
        }else{
          actor.heading=turnToward(actor.heading,face(actor,p),Math.min(1,dt*8.8));
          actor.x=p1.x;actor.z=p1.z;s.move+=dt*speed*4.75;walking=true;s.blocked=0;
        }
      }
      if(s.path?.length===0)this.finish(s,t);
    }else if(s.stage==="sit"&&mark){
      seatWeight=ease(t-s.transitionAt,0,.46);
      actor.x=lerp(mark.approach.x,mark.position.x,seatWeight);
      actor.z=lerp(mark.approach.z,mark.position.z,seatWeight);
      y=lerp(y,mark.seat+mark.rise,seatWeight);
      actor.heading=turnToward(actor.heading,mark.heading,Math.min(1,dt*11));
      if(seatWeight>=1)s.stage="linger";
    }else if(mark){
      actor.heading=turnToward(actor.heading,mark.heading,Math.min(1,dt*6));
      y=mark.rise+(mark.seat||NPC_FLOOR_OFFSET);
    }
    if(this.plan.floorProfile){
      const ground=interiorFloorHeight(this.plan.floorProfile,actor.x,actor.z);
      actor.elevY=seatWeight>0&&mark?lerp(ground,mark.rise,seatWeight):ground;
      y=seatWeight>0&&mark?lerp(ground+NPC_FLOOR_OFFSET,mark.rise+mark.seat,seatWeight)
        :ground+NPC_FLOOR_OFFSET;
    }
    g.position.set(actor.x,y,actor.z);g.rotation.y=actor.heading;
    built.setPose(walking?"walk":"idle",walking?s.move:t+s.phase);
    const parts=built.parts;
    if(!parts.bodyPivot)return;
    if(seatWeight>0)applyFurnitureSeat(parts,mark.fit,seatWeight);
    const speaking=Boolean(speaker===actor.id||t<(entry.speakingUntil??0));
    if(s.stage==="linger"&&mark)settlePose(s,t,Math.max(0,t-s.settledAt),speaking,this.visual);
    else if(!walking)parts.headPivot.rotation.y=.20*Math.sin(t*.93+s.phase);
    retainFurnitureFeet(parts);
  }
  dispose(){
    this.routeCache.clear();this.gridCache.clear();this.claimed.clear();
    for(const state of this.states)Object.values(state.props).forEach(disposeDateProp);
  }
}
