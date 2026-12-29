import * as THREE from "three";
import {disposeDateProp,makeDateServing} from "./date-scene.js";
import {applyFurnitureSeat,retainFurnitureFeet} from "./furniture-seat-pose.js";
import {fixtureSeat} from "../shared/furniture-seating.js";
import {animateDateGrip,DATE_HAND_OFFSET} from "./date-grips.js";
import {reachNpcHand} from "../npcs3d/arm-reach.js";
import {activityGap as gap,activityHeading as facing,furnitureActivities,turnToward} from "./furniture-activities.js";
import {NPC_FLOOR_OFFSET} from "./world-npc-look.js";
import {companionEmote,activeCompanionEmote} from "./companion-emotes.js";
import {slotReducedMotion,slotResultLife} from "./casino-slot-show.js";

const PI=Math.PI, mix=(a,b,w)=>a+(b-a)*w, ease=(n)=>{n=Math.max(0,Math.min(1,n));return n*n*(3-2*n);};
const focus=new THREE.Vector3();
const playing=new Set(["casinoPokerTable","casinoBlackjackTable","casinoBaccaratTable"]);
const sameFloor=(a,b)=>Math.abs((a.elevY??0)-(b.elevY??0))<.43;
const near=(a,b,r)=>b&&sameFloor(a,b)&&gap(a,b)<r;
const tableHeight=p=>p.h-(p.type==="casinoCrapsTable"?.125:0);
const mark=(approach,focus,activities,seat=null,fit=null,heading=facing(approach,focus))=>({approach,focus,activities,seat,seatY:fit?.height??0,fit,heading});
const sideMark=(p,P,activities,x,side,goalX=x,goalZ=p.d*.40*side,y=tableHeight(p))=>
  mark(P(x,(p.d/2+.28)*side),{...P(goalX,goalZ),y},activities);
function lounge(p,P){
  const a=p.heading??0;
  const spread=p.type==="sofa"?[-p.w*.205,p.w*.205]:[0];
  return spread.map(x=>mark(P(x,p.d/2+.24),{...P(x,1.15),y:.84},
    ["drink","chat"],P(x,p.d*.055),fixtureSeat(p,x,p.d*.055),a));
}
const dealer=(p,P)=>sideMark(p,P,["dealer"],p.w*.07,-1,0,-p.d*.23);
const cards=(p,P)=>[...[-1,1].map(s=>sideMark(p,P,["cards"],s*p.w*.20,s)),dealer(p,P)];
const watch=(p,P)=>[...[-1,1].flatMap(s=>[-.27,.27].map(x=>sideMark(p,P,["watch"],p.w*x,s,
  p.type==="casinoRouletteTable"?-p.w*.305:p.w*x*.5,0))),dealer(p,P)];
const rules={
  casinoSlot:(p,P)=>[{...mark(P(0,p.d/2+.24),{...P(0,p.d*.31),y:p.h*.746},["slots"]),
    lever:{...P(p.w*.465,p.d*.16),y:p.h*.696}}],
  casinoRouletteTable:watch,casinoCrapsTable:watch,
  casinoPokerTable:cards,casinoBlackjackTable:cards,casinoBaccaratTable:cards,
  casinoCashier:(p,P)=>[sideMark(p,P,["cashier"],0,-1,0,-p.d*.26,p.h+.03)],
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
      ["cards"],P(0,0),fixtureSeat(p,0,0),Math.atan2(dx,dz))];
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
function serviceTray(){
  const g=new THREE.Group();
  const plate=new THREE.Mesh(new THREE.CylinderGeometry(.21,.18,.034,10),new THREE.MeshLambertMaterial({color:"#c59c68"}));
  plate.position.set(.015,.03,.075);g.add(plate);
  for(const x of [-.082,.079]){
    const glass=makeDateServing("rum",true);glass.scale.setScalar(.69);
    glass.position.set(x,.056,.07);g.add(glass);
  }
  return g;
}
function prop(state,kind){
  if(state.props[kind])return state.props[kind];
  const g=kind==="drink"?makeDateServing("rum",true):kind==="tray"?serviceTray():cardsProp();
  if(kind==="drink")g.position.set(0,DATE_HAND_OFFSET.y,DATE_HAND_OFFSET.z);
  state.entry.built.parts.rightHandMount.add(g);
  return state.props[kind]=g;
}

// Small groups form facing inward at open patches, not in the center aisle.
function socialSpots(work,plan){
  const upper=plan.mezzanine?.y??0;
  return [[-10.6,6.05,0],[4.72,7.6,0],[11.18,6.6,0],[11.2,9.12,0],[-10.8,2.78,0],[-7.33,-2.0,upper],[7.88,-2.55,upper],[3.8,-5.24,upper]]
    .flatMap(([x,z,y],i)=>[0,1,2].map(j=>{
      const angle=j*Math.PI*2/3+i*.52, approach={x:x+Math.sin(angle)*.82,z:z+Math.cos(angle)*.82};
      const focus={x,z,y:.94}, activities=["chat","drink","roam","service"];
      return {...mark(approach,focus,activities),id:"lounge:"+i+":"+j,fixture:"group:"+i,elevY:y};
    }).filter(p=>work.floor(y).stand(p.approach)));
}
const gameKinds=new Set(["watch","cards","slots"]);
function fitsRole(actor,p){
  const choices=p.activities;
  if(actor.crowdRole==="dealer"||actor.crowdRole==="cashier")return choices.includes(actor.crowdRole);
  if(actor.crowdRole==="waiter")return choices.includes("service");
  if(actor.crowdRole==="circulate")return choices.includes("roam");
  if(actor.crowdRole==="social")return choices.includes("chat")||choices.includes("drink");
  return choices.some(a=>gameKinds.has(a));
}
function linger(s,initial=false){
  switch(s.entry.actor.crowdRole){
    case "dealer":case "cashier":return Infinity;
    case "waiter":return 2.2+s.i%3;
    case "circulate":return initial?1+s.i%5:2+Math.random()*4;
    case "social":return initial?4+s.i*7%11:9+Math.random()*10;
    default:return initial?4+s.i*7%13:8+Math.random()*12;
  }
}
function canSeeWinner(a,r,walls){
  const vx=r.x-a.x,vz=r.z-a.z;
  return !walls.some(w=>{
    if((w.level==="mezzanine")!==(r.elevY>1))return false;
    const wx=w.x2-w.x1,wz=w.z2-w.z1,det=vx*wz-vz*wx;
    if(Math.abs(det)<1e-6)return false;
    const dx=w.x1-a.x,dz=w.z1-a.z,u=(dx*wz-dz*wx)/det,v=(dx*vz-dz*vx)/det;
    return u>.04&&u<.98&&v>=0&&v<=1;
  });
}
export class CasinoActivities {
  constructor(plan,entries,visuals){
    this.work=furnitureActivities(plan,rules);this.work.spots.push(...socialSpots(this.work,plan));
    this.visuals=visuals;this.claims=new Set();this.nextPlan=0;this.playerFixture=null;this.time=0;
    this.partitions=plan.walls.filter(w=>w.side==="partition");
    this.nextAudience=0;
    this.visuals?.setSlotResult(r=>this.slotResult(r));
    this.states=entries.filter(e=>e.actor.casinoGuest).map((entry,i)=>({
      entry,i,spot:null,next:null,activity:null,stage:"linger",until:2+i*.53,age:0,
      seat:0,path:[],phase:i*.73,blocked:0,props:{},slotAt:.55+i*.71%3.4,
      slotPasses:0,slotRound:null,slotReaction:null,applause:null,
    }));
    // Stock a few nearby objects on arrival, not a line of idle actors.
    for(const s of this.states){
      const a=s.entry.actor, spot=this.options(s,a.preferred)[0];
      if(!spot)continue;
      s.spot=spot;s.activity=this.activity(s,spot,a.preferred);
      s.seat=spot.seat?1:0;s.until=linger(s,true);
      this.claims.add(spot.id);
      Object.assign(a,spot.seat??spot.approach,{heading:spot.heading});
    }
  }
  slotResult(result){
    const {tier,id,guest}=result;
    const winner=this.states.find(s=>s.entry.actor.id===guest&&s.spot?.fixture===id&&s.stage==="linger");
    if(winner){
      winner.slotRound=null;
      const won=tier==="win"||tier==="big"||tier==="jackpot",large=tier==="jackpot"||tier==="big";
      const clip=large?"cheer":won?(winner.i%2?"cheer":"clap"):tier==="lose"?(winner.i%2?"shrug":"facepalm"):"shrug";
      winner.slotReaction=companionEmote(clip,this.time,.09);
      const end=this.time+Math.max(slotResultLife(tier)/1000,winner.slotReaction?.clip.duration??0);
      const retry=winner.slotPasses<3&&(tier==="lose"?Math.random()<.52:tier==="push"?Math.random()<.8:Math.random()<.72);
      winner.slotAt=retry?end+.32+Math.random()*.9:Infinity;
      winner.until=retry?winner.slotAt+3.6:end+.22+Math.random()*.65;
    }
    if(this.time<this.nextAudience||(tier!=="jackpot"&&tier!=="big"))return;
    const audience=this.states.filter(s=>s!==winner&&!s.entry.actor.casinoStaff&&s.stage==="linger"&&
      !s.slotRound&&!s.slotReaction&&near(s.entry.actor,result,tier==="jackpot"?5.2:3.5)&&
      canSeeWinner(s.entry.actor,result,this.partitions))
      .sort((a,b)=>gap(a.entry.actor,result)-gap(b.entry.actor,result)).slice(0,tier==="jackpot"?4:2);
    if(!audience.length)return;
    this.nextAudience=this.time+(tier==="jackpot"?6:4);
    for(const [i,s] of audience.entries()){
      const emote=companionEmote(tier==="jackpot"&&i===1&&!s.seat?"cheer":"clap",this.time,.22+i*.18);
      s.applause={emote,target:result,until:emote.start+emote.clip.duration+.12};
      s.until=Math.max(s.until,s.applause.until);
    }
  }
  activity(s,spot,preferred){
    const role=s.entry.actor.crowdRole;
    const roles={dealer:["dealer"],cashier:["cashier"],waiter:["service"],circulate:["roam"],social:["chat","drink"]};
    const active=spot.activities.filter(k=>(roles[role]??[...gameKinds]).includes(k));
    if(active.includes(preferred))return preferred;
    const kinds=active.filter(k=>k!==s.activity);
    const pool=kinds.length?kinds:active.length?active:spot.activities;
    return pool[Math.floor(Math.random()*pool.length)];
  }
  options(s,preferred=null,player=null){
    const a=s.entry.actor, from=s.spot?.approach??a;
    return this.work.spots
      .filter(p=>p.elevY===a.elevY&&p.fixture!==this.playerFixture&&!this.claims.has(p.id)&&fitsRole(a,p)&&gap(from,p.approach)<15&&
        !near({...p.approach,elevY:p.elevY},player,.9)&&
        !this.states.some(o=>{
          if(o===s||o.entry.actor.elevY!==a.elevY)return false;
          const q=o.next?.approach??o.spot?.approach??o.entry.actor;
          return gap(q,p.approach)<.67;
        }))
      .map(p=>({p,score:gap(from,p.approach)
        +(preferred?(p.activities.includes(preferred)?-6:3):Math.random()*5+(p.fixture===s.spot?.fixture?8:0)
          +(a.crowdRole==="circulate"&&gap(from,p.approach)<3?6:0))}))
      .sort((a,b)=>a.score-b.score).map(({p})=>p);
  }
  // Players always get the cabinet. An arriving guest releases their claim;
  // a guest already there immediately tries another reachable game spot.
  playerUsesSlot(id,player){
    this.playerFixture=id;
    if(id==null)return;
    for(const s of this.states){
      if(s.next?.fixture===id){
        this.claims.delete(s.next.id);s.next=null;s.path=[];s.stage="linger";s.until=this.time+.25;
      }
      if(s.spot?.fixture===id){
        s.until=this.time;this.plan(s,this.time,player);
      }
    }
  }
  plan(s,time,player){
    const a=s.entry.actor, from=s.spot?.approach??a;
    for(const next of this.options(s,null,player).slice(0,3)){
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
    s.spot=null;s.seat=0;s.stage="walk";s.slotRound=null;s.slotReaction=null;s.applause=null;
  }
  arriving(s,time){
    s.spot=s.next;s.next=null;s.activity=this.activity(s,s.spot);
    s.stage=s.spot.seat?"sit":"linger";s.age=0;s.lastCycle=null;s.until=time+linger(s);
    s.slotPasses=0;s.slotAt=time+.65+s.i*.29%1.36;
  }
  yield(s,next,player){
    const a=s.entry.actor;
    const closer=(q,r)=>near({...next,elevY:a.elevY},q,r)&&gap(next,q)<gap(a,q);
    return closer(player,.62)||this.states.some(o=>o!==s&&closer(o.entry.actor,.47));
  }
  tick(time,dt,player,hideUpper,speakerId){
    this.time=time;
    if(this.nextPlan<=time){
      const s=this.states.find(o=>o.stage==="linger"&&time>o.until&&
        o.entry.actor.id!==speakerId&&(o.spot?.fixture===this.playerFixture||!near(o.entry.actor,player,1.07)));
      if(s){this.nextPlan=time+.32;this.plan(s,time,player);}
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
      if(s.applause&&time>=s.applause.until)s.applause=null;
      if(s.spot){
        const heading=s.applause&&!s.seat&&!conversing?facing(a,s.applause.target):s.spot.heading;
        a.heading=turnToward(a.heading,heading,Math.min(1,dt*(s.applause?4.5:7)));
      }
      const w=ease(s.seat), seatY=s.spot?.seatY??0;
      group.visible=!(hideUpper&&a.elevY>0);
      group.position.set(a.x,a.elevY+mix(NPC_FLOOR_OFFSET,seatY,w),a.z);
      group.rotation.y=a.heading;
      if(group.visible){this.pose(s,time,moving,w,conversing,player);retainFurnitureFeet(s.entry.built.parts);}
    }
  }
  pose(s,time,moving,seat,conversing,player){
    const {entry,spot}=s,a=entry.actor,b=entry.built,p=b.parts;
    b.setPose(moving?"walk":"idle",moving?s.phase:time+s.i*.33);
    if(seat>0)applyFurnitureSeat(p,spot?.fit,seat);
    for(const g of Object.values(s.props))g.visible=false;
    if(moving){
      if(a.casinoStaff==="waiter"){
        prop(s,"tray").visible=true;p.rightArmPivot.rotation.x=-.32;p.rightElbow.rotation.x=-.96;
      }
      return;
    }
    if(conversing&&player){
      p.headPivot.rotation.y=Math.max(-.9,Math.min(.9,turnToward(0,facing(a,player)-a.heading,1)));
      p.leftArmPivot.rotation.x-=.19+.12*Math.sin(time*5);
      return;
    }
    if(!spot||s.stage!=="linger"||spot.fixture===this.playerFixture)return;
    if(s.applause){
      const {emote,target}=s.applause;
      if(!slotReducedMotion())activeCompanionEmote(emote,time,b,{seated:seat>.9});
      p.headPivot.rotation.y=Math.max(-.72,Math.min(.72,turnToward(0,facing(a,target)-a.heading,1)));
      return;
    }
    const t=s.age+(s.i%3)*.54;
    const toward=(q)=>{p.headPivot.rotation.y=Math.max(-.65,Math.min(.65,turnToward(0,facing(a,q)-a.heading,1)));};
    const cycle=(duration,start)=>{
      const i=Math.floor((t-start)/duration);
      if(i<0||s.lastCycle===i)return;
      s.lastCycle=i;
      const roll=this.visuals?.ambient(spot.fixture),r=roll?.reels;
      s.gamingWin=r?((r[0]===r[1]&&r[1]===r[2])||r[0]==="cherry"&&r[1]==="cherry"):
        roll?.dice?roll.dice[0]+roll.dice[1]>=9:(s.i+i*3)%4===0;
    };
    switch(s.activity){
      case "dealer":{
        const k=frame(t,6.2,.65,.58,.40), hand=frame(t,6.2,2.58,.73,.33);
        const g=prop(s,"cards");g.visible=hand>.16;
        handTo(b,spot,spot.focus.y+.03,k);
        p.rightArmPivot.rotation.x-=hand*.52;p.rightElbow.rotation.x-=hand*.86;
        p.leftArmPivot.rotation.x-=.23+Math.sin(t*2)*.10;
        p.headPivot.rotation.y=.42*Math.sin(t*1.35);
        p.headPivot.rotation.x=.14*k-.10*hand;
        cycle(6.2,.87);break;
      }
      case "cashier":{
        const count=frame(t,6.3,1.2,1.25,.38);
        p.headPivot.rotation.x=count*.20;p.headPivot.rotation.y=.30*Math.sin(t*1.06);
        handTo(b,spot,spot.focus.y+.04,count*(.74+.26*Math.sin(t*9)));
        p.leftElbow.rotation.x-=count*.65;break;
      }
      case "roam":{
        p.headPivot.rotation.y=.56*Math.sin(t*2.4);
        p.bodyPivot.rotation.z=.035*Math.sin(t*2);break;
      }
      case "service":{
        const g=prop(s,"tray");g.visible=true;
        p.rightArmPivot.rotation.x-=.31;p.rightElbow.rotation.x-=.98;
        p.headPivot.rotation.y=.43*Math.sin(t*1.5);
        p.leftArmPivot.rotation.x-=frame(t,4.4,.7,1)*.46;break;
      }
      case "slots":{
        if(s.slotReaction){
          if(time<s.slotReaction.start+s.slotReaction.clip.duration){
            if(!slotReducedMotion())activeCompanionEmote(s.slotReaction,time,b);
            else p.headPivot.rotation.x=s.slotReaction.clip.id==="facepalm"?.15:-.14;
            break;
          }
          s.slotReaction=null;
        }
        if(s.slotRound?.cancelled){s.slotRound=null;s.slotAt=time+.65;}
        if(!s.slotRound&&time>=s.slotAt){
          s.slotRound=this.visuals?.ambient(spot.fixture,a.id)??null;
          if(s.slotRound){s.slotPasses++;s.until=Math.max(s.until,time+s.slotRound.ms/1000+.8);}
          else s.slotAt=time+.64+Math.random()*.38;
        }
        const elapsed=s.slotRound?(performance.now()-s.slotRound.start)/1000:-1;
        const reach=s.slotRound?1-ease((elapsed-.18)/.54):ease(1-(s.slotAt-time)/.44);
        handTo(b,{...spot,focus:spot.lever},spot.lever.y-.09*ease(elapsed/.28),reach);
        toward(elapsed>=0&&elapsed<.4?spot.lever:spot.focus);
        p.headPivot.rotation.x=.024+.038*Math.sin(t*1.7);
        if(elapsed>1.5){
          p.bodyPivot.rotation.x=.07*ease((elapsed-1.5)/.76);
          p.headPivot.rotation.y+=.13*Math.sin(elapsed*6);
        }else if(!s.slotRound&&reach<.05)p.headPivot.rotation.y+=.22*Math.sin(t*1.8);
        break;
      }
      case "cards":{
        toward(spot.focus);p.headPivot.rotation.x=.04;
        cycle(7.1,2.9);
        const read=frame(t,7.1,.43,1.34,.43);
        const set=frame(t,7.1,2.84,.54,.34);
        const g=prop(s,"cards");g.visible=read>.22;
        p.rightArmPivot.rotation.x-=read*.64;p.rightElbow.rotation.x-=read*1.09;
        handTo(b,spot,spot.focus.y+.036,set);
        p.headPivot.rotation.x+=read*.15+set*.10;
        p.headPivot.rotation.y+=frame(t,7.1,4.7,.62)*.32;
        break;
      }
      case "watch":{
        toward(spot.focus);
        const react=frame(t,6.8,2.1,.57,.44);
        const play=frame(t,6.8,.55,.45,.35);
        const glance=frame(t,6.8,3.21,1.62,.43);
        p.headPivot.rotation.x=.11*play-react*.25;
        p.headPivot.rotation.y+=glance*(s.i%2?.52:-.52);
        p.bodyPivot.rotation.x=.035*play;
        p.rightElbow.rotation.x-=react*(s.gamingWin?1.00:.37);
        p.leftArmPivot.rotation.z+=react*(s.gamingWin?.39:.08);
        p.headPivot.rotation.z+=react*(s.gamingWin?.06:-.10);
        handTo(b,spot,spot.focus.y+.026,play);
        cycle(6.8,1.03);
        break;
      }
      case "chat":{
        const other=this.states.find(o=>{
          const q=o.entry.actor;
          return q!==a&&sameFloor(q,a)&&gap(a,q)<2.3&&Math.abs(turnToward(0,facing(a,q)-a.heading,1))<1.45;
        });
        toward(other?.entry.actor??spot.focus);
        const beat=frame(t,5.7,.28,1.05,.48);
        p.rightArmPivot.rotation.x-=beat*.37;
        p.rightElbow.rotation.x-=beat*(.58+.18*Math.sin(t*8));
        p.leftArmPivot.rotation.x-=frame(t,5.7,2.02,.62)*.40;
        p.headPivot.rotation.x=-.045-.08*beat*Math.sin(t*7);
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
  dispose(){this.visuals?.setSlotResult(null);for(const s of this.states)for(const g of Object.values(s.props))disposeDateProp(g);}
}
