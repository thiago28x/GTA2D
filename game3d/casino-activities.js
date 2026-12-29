import * as THREE from "three";
import {applyDateSeat,disposeDateProp,makeDateServing} from "./date-scene.js";
import {animateDateGrip,DATE_HAND_OFFSET} from "./date-grips.js";
import {reachNpcHand} from "../npcs3d/arm-reach.js";
import {activityGap as gap,activityHeading as facing,furnitureActivities,turnToward} from "./furniture-activities.js";
import {NPC_FLOOR_OFFSET} from "./world-npc-look.js";

const PI=Math.PI, mix=(a,b,w)=>a+(b-a)*w, ease=(n)=>{n=Math.max(0,Math.min(1,n));return n*n*(3-2*n);};
const focus=new THREE.Vector3();
const playing=new Set(["casinoPokerTable","casinoBlackjackTable","casinoBaccaratTable"]);
const sameFloor=(a,b)=>Math.abs((a.elevY??0)-(b.elevY??0))<.43;
const near=(a,b,r)=>b&&sameFloor(a,b)&&gap(a,b)<r;
const tableHeight=p=>p.h-(p.type==="casinoCrapsTable"?.125:0);
const mark=(approach,focus,activities,seat=null,seatY=0,heading=facing(approach,focus))=>({approach,focus,activities,seat,seatY,heading});
const sideMark=(p,P,activities,x,side,goalX=x,goalZ=p.d*.40*side,y=tableHeight(p))=>
  mark(P(x,(p.d/2+.28)*side),{...P(goalX,goalZ),y},activities);
function lounge(p,P){
  const a=p.heading??0;
  const spread=p.type==="sofa"?[-p.w*.205,p.w*.205]:[0];
  return spread.map(x=>mark(P(x,p.d/2+.24),{...P(x,1.15),y:.84},
    ["drink","chat"],P(x,p.d*.055),p.h*.54,a));
}
const cards=(p,P)=>[-1,1].map(s=>sideMark(p,P,["cards","watch"],s*p.w*.20,s));
const watch=(p,P)=>[-1,1].map(s=>sideMark(p,P,["watch"],p.type==="casinoRouletteTable"?-p.w*.27:p.w*.15,s,
  p.type==="casinoRouletteTable"?-p.w*.305:0,0));
const rules={
  casinoSlot:(p,P)=>[mark(P(0,p.d/2+.24),{...P(p.w*.115,p.d*.412),y:p.h*.623},["slots"])],
  casinoRouletteTable:watch,casinoCrapsTable:watch,
  casinoPokerTable:cards,casinoBlackjackTable:cards,casinoBaccaratTable:cards,
  sofa:lounge,loungeChair:lounge,
  coffeeTable:(p,P)=>[mark(P(p.w*.18,p.d/2+.31),{...P(0,-.48),y:.91},["chat","drink"])],
  casinoStool:(p,P,others)=>{
    const table=others.filter(q=>playing.has(q.type)&&gap(p,q)<1.74)
      .sort((a,b)=>gap(p,a)-gap(p,b))[0];
    if(!table)return [];
    const d=gap(p,table)||1, dx=(table.x-p.x)/d,dz=(table.z-p.z)/d;
    // Stand a half step behind the stool, then sit facing the actual table.
    const a=table.heading??0,c=Math.cos(a),s=Math.sin(a),x=dx*c-dz*s,z=dx*s+dz*c;
    const back=Math.min(table.w/2/Math.max(.001,Math.abs(x)),table.d/2/Math.max(.001,Math.abs(z)))-.10;
    return [mark({x:p.x-dx*.49,z:p.z-dz*.49},
      {x:table.x-dx*back,z:table.z-dz*back,y:tableHeight(table)},
      ["cards"],P(0,0),p.h*.97,Math.atan2(dx,dz))];
  },
};
const frame=(t,period,start,hold,fade=.36)=>{
  const p=t%period;
  return ease((p-start)/fade)*(1-ease((p-start-hold)/fade));
};
function cardsProp(){
  const g=new THREE.Group(),mat=new THREE.MeshLambertMaterial({color:"#f6deb3"}),ink=new THREE.MeshLambertMaterial({color:"#cf536d"});
  for(let i=0;i<2;i++){
    const card=new THREE.Group();
    const face=new THREE.Mesh(new THREE.BoxGeometry(.064,.089,.008),mat);
    const pip=new THREE.Mesh(new THREE.BoxGeometry(.020,.022,.006),ink);
    pip.position.set(-.012,.020,.006);card.add(face,pip);
    card.position.set((i-.5)*.038,.033,.07-i*.025);card.rotation.z=.22-i*.43;g.add(card);
  }
  return g;
}
function handTo(rig,spot,targetY,amount){
  if(amount<=0)return;
  const p=rig.parts;
  focus.set(spot.focus.x,spot.elevY+targetY,spot.focus.z);
  p.bodyPivot.worldToLocal(focus);
  reachNpcHand(p.rightArmPivot,p.rightElbow,p.rightHandMount,focus.x,focus.y,focus.z,-1,-.4,.2,amount);
}
function prop(state,kind){
  if(state.props[kind])return state.props[kind];
  const g=kind==="drink"?makeDateServing("rum",true):cardsProp();
  if(kind==="drink")g.position.set(0,DATE_HAND_OFFSET.y,DATE_HAND_OFFSET.z);
  state.entry.built.parts.rightHandMount.add(g);
  return state.props[kind]=g;
}

export class CasinoActivities {
  constructor(plan,entries){
    this.work=furnitureActivities(plan,rules);this.claims=new Set();this.nextPlan=0;
    this.states=entries.filter(e=>e.actor.casinoGuest).map((entry,i)=>({
      entry,i,spot:null,next:null,activity:null,stage:"linger",until:2+i*.53,age:0,
      seat:0,path:[],phase:i*.73,blocked:0,props:{},
    }));
    // Stock a few nearby objects on arrival, not a line of idle actors.
    for(const s of this.states){
      const a=s.entry.actor, spot=this.options(s,a.preferred)[0];
      if(!spot)continue;
      s.spot=spot;s.activity=this.activity(s,spot,a.preferred);
      s.seat=spot.seat?1:0;s.until=7+s.i*1.28;
      this.claims.add(spot.id);
      Object.assign(a,spot.seat??spot.approach,{heading:spot.heading});
    }
  }
  activity(s,spot,preferred){
    if(spot.activities.includes(preferred))return preferred;
    const kinds=spot.activities.filter(k=>k!==s.activity);
    const pool=kinds.length?kinds:spot.activities;
    return pool[Math.floor(Math.random()*pool.length)];
  }
  options(s,preferred=null,player=null){
    const a=s.entry.actor, from=s.spot?.approach??a;
    return this.work.spots
      .filter(p=>p.elevY===a.elevY&&!this.claims.has(p.id)&&gap(from,p.approach)<11&&
        !near({...p.approach,elevY:p.elevY},player,.9)&&
        !this.states.some(o=>{
          if(o===s||o.entry.actor.elevY!==a.elevY)return false;
          const q=o.next?.approach??o.spot?.approach??o.entry.actor;
          return gap(q,p.approach)<.67;
        }))
      .map(p=>({p,score:gap(from,p.approach)
        +(preferred?(p.activities.includes(preferred)?-6:3):Math.random()*3+(p.activities.includes(s.activity)?1.3:0))}))
      .sort((a,b)=>a.score-b.score).map(({p})=>p);
  }
  plan(s,time,player){
    const a=s.entry.actor, from=s.spot?.approach??a;
    for(const next of this.options(s,null,player).slice(0,2)){
      const path=this.work.floor(a.elevY).route(from,next.approach);
      if(!path?.length)continue;
      this.claims.add(next.id);s.next=next;s.path=path;s.blocked=0;
      s.stage=s.seat>0?"rise":"walk";
      if(s.stage==="walk")this.leaveSpot(s);
      return;
    }
    s.until=time+2.5+Math.random()*2;
  }
  leaveSpot(s){
    if(s.spot)this.claims.delete(s.spot.id);
    s.spot=null;s.seat=0;s.stage="walk";
  }
  arriving(s,time){
    s.spot=s.next;s.next=null;s.activity=this.activity(s,s.spot);
    s.stage=s.spot.seat?"sit":"linger";s.age=0;s.until=time+15+Math.random()*16;
  }
  yield(s,next,player){
    const a=s.entry.actor;
    const closer=(q,r)=>near({...next,elevY:a.elevY},q,r)&&gap(next,q)<gap(a,q);
    return closer(player,.62)||this.states.some(o=>o!==s&&closer(o.entry.actor,.47));
  }
  tick(time,dt,player,hideUpper,speakerId){
    if(this.nextPlan<=time){
      const s=this.states.find(o=>o.stage==="linger"&&time>o.until&&
        o.entry.actor.id!==speakerId&&!near(o.entry.actor,player,1.07));
      if(s){this.nextPlan=time+.7;this.plan(s,time,player);}
    }
    for(const s of this.states){
      const {entry}=s,a=entry.actor, {group}=entry.built;
      const conversing=a.id===speakerId||entry.speakingUntil>time;
      let moving=false;
      if(!conversing){
        if(s.stage==="walk"){
          const to=s.path[0], d=gap(a,to), length=Math.min(d,dt*(1.05+(s.i%3)*.09));
          const next={x:d?a.x+(to.x-a.x)*length/d:to.x,z:d?a.z+(to.z-a.z)*length/d:to.z};
          if(this.yield(s,next,player)){
            s.blocked+=dt;
            // Don't hog a fixture if a blocked walker can't get there.
            if(s.blocked>2.4){
              this.claims.delete(s.next.id);s.next=null;s.stage="linger";s.until=time+2.4+Math.random()*2;
            }
          }else{
            s.blocked=0;moving=length>.001;s.phase+=length*5.3;
            if(d>.02)a.heading=turnToward(a.heading,facing(a,to),Math.min(1,dt*10));
            Object.assign(a,next);
            if(length>=d-.001){s.path.shift();if(!s.path.length)this.arriving(s,time);}
          }
        }else if(s.stage==="rise"||s.stage==="sit"){
          const rising=s.stage==="rise", target=rising?s.spot.approach:s.spot.seat;
          if(!near({...target,elevY:a.elevY},player,.51)){
            s.seat=Math.max(0,Math.min(1,s.seat+(rising?-1:1)*dt*1.65));
            const w=ease(s.seat),{approach,seat}=s.spot;
            a.x=mix(approach.x,seat.x,w);a.z=mix(approach.z,seat.z,w);
            if(rising&&s.seat===0)this.leaveSpot(s);
            else if(!rising&&s.seat===1)s.stage="linger";
          }
        }else s.age+=dt;
      }
      if(s.spot)a.heading=turnToward(a.heading,s.spot.heading,Math.min(1,dt*7));
      const w=ease(s.seat), seatY=s.spot?.seatY??0;
      group.visible=!(hideUpper&&a.elevY>0);
      group.position.set(a.x,a.elevY+mix(NPC_FLOOR_OFFSET,seatY,w),a.z);
      group.rotation.y=a.heading;
      if(group.visible)this.pose(s,time,moving,w,conversing,player);
    }
  }
  pose(s,time,moving,seat,conversing,player){
    const {entry,spot}=s,a=entry.actor,b=entry.built,p=b.parts;
    b.setPose(moving?"walk":"idle",moving?s.phase:time+s.i*.33);
    if(seat>0)applyDateSeat(p,seat);
    for(const g of Object.values(s.props))g.visible=false;
    if(moving)return;
    if(conversing&&player){
      p.headPivot.rotation.y=Math.max(-.9,Math.min(.9,turnToward(0,facing(a,player)-a.heading,1)));
      p.leftArmPivot.rotation.x-=.19+.12*Math.sin(time*5);
      return;
    }
    if(!spot||s.stage!=="linger")return;
    const t=s.age+(s.i%3)*.54;
    const toward=(q)=>{p.headPivot.rotation.y=Math.max(-.65,Math.min(.65,turnToward(0,facing(a,q)-a.heading,1)));};
    switch(s.activity){
      case "slots":{
        toward(spot.focus);p.headPivot.rotation.x=.16+.06*Math.sin(t*2.4);
        const tap=Math.max(frame(t,5.8,.62,.33,.23),frame(t,5.8,1.54,.17,.19));
        handTo(b,spot,spot.focus.y,tap);
        const react=frame(t,5.8,3.23,.43,.36);
        p.headPivot.rotation.x-=react*.31;p.bodyPivot.rotation.z-=react*.09;
        break;
      }
      case "cards":{
        toward(spot.focus);p.headPivot.rotation.x=.21;
        const read=frame(t,7.1,.43,1.34,.43);
        const set=frame(t,7.1,2.84,.54,.34);
        const g=prop(s,"cards");g.visible=read>.22;
        p.rightArmPivot.rotation.x-=read*.64;p.rightElbow.rotation.x-=read*1.09;
        handTo(b,spot,spot.focus.y+.036,set);
        p.headPivot.rotation.y+=frame(t,7.1,4.7,.62)*.32;
        break;
      }
      case "watch":{
        toward(spot.focus);
        const react=frame(t,6.8,2.1,.57,.44);
        p.headPivot.rotation.x=.25-react*.37;
        p.bodyPivot.rotation.x=.046+react*.13;
        p.rightElbow.rotation.x-=react*.51;
        break;
      }
      case "chat":{
        const other=this.states.map(o=>o.entry.actor)
          .find(q=>q!==a&&sameFloor(q,a)&&gap(a,q)<2.3&&Math.abs(turnToward(0,facing(a,q)-a.heading,1))<1.45);
        toward(other??spot.focus);
        const beat=frame(t,5.7,.28,1.05,.48);
        p.rightArmPivot.rotation.x-=beat*.37;
        p.rightElbow.rotation.x-=beat*(.58+.18*Math.sin(t*8));
        p.headPivot.rotation.z=.062*Math.sin(t*2.8);
        break;
      }
      case "drink":{
        const g=prop(s,"drink");g.visible=true;
        const sip=frame(t,7.3,1.61,1.35,.48);
        p.rightArmPivot.rotation.x-=.12;p.rightElbow.rotation.x-=.42;
        animateDateGrip(b,"rum",sip);
        break;
      }
    }
  }
  dispose(){for(const s of this.states)for(const g of Object.values(s.props))disposeDateProp(g);}
}
