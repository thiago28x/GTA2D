import { PIRATE_CRAFT as MODELS } from "./pirate-combat.js";
import { createBoatClearance, distanceToBoatLegSq, isBoatTrafficObstacle } from "./boat-navigation.js";
import { isOnLandOrBridge } from "./island-math.js";
import { dryPirateChest } from "./pirate-placement.js";
import { isPlayerInWater } from "./player-physics.js";
import { PLAYER_MODE, S2C, encodeMessage } from "./protocol.js";
import { SpatialGrid } from "./spatial-grid.js";
import { applyDirectDamage } from "./vehicle-damage.js";
import { grantWeapon, WEAPONS_BY_ID } from "./weapons.js";
import { EMPTY_PIRATE_MAP, PIRATE_DROP_PREFIX, pirateChestId, pirateGang } from "./pirate-authoring.js";

const STEP=.1, PROBE=.75, WARNING=5.5, PURSUIT=35, RETREAT=5;
const MAX_FIGHTS=2, MAX_ATTACKERS=3, MAX_DROPS=10, DROP_LIFETIME=78;
const SIGHT=115, ENGAGE=62, RESPAWN=48, WRECK_TIME=5.25;
const HEADINGS=[0,.45,-.45,.9,-.9,1.55,-1.55];
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const dist2=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;
const angle=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const linear=(p,h,length)=>({x:p.x+Math.sin(h)*length,z:p.z+Math.cos(h)*length});
const round=n=>Math.round(n*100)/100;
const NO_SHOT = null;
const CHEST_REACH = 2.55;
const available=p=>p&&!p.interior&&!p.departing&&!p.pendingRespawn&&!p.storyFreeze&&p.law?.hp>0;

export class RoomPirates {
  constructor(room,{parkedVehicles=[],rng=Math.random}={}) {
    this.room=room;this.rng=rng;this.parkedVehicles=parkedVehicles;
    const map=room.map, config=map?.pirates??EMPTY_PIRATE_MAP;
    // A separate mission preview must not roll random open-world encounters.
    this.zones=room.docksidePlaytest?.workshop||config.enabled===false?[]:config.zones.filter(z=>z.enabled!==false);
    this.chests=new Map(config.chests.filter(c=>c.enabled!==false&&dryPirateChest(c,map)&&
      room.police.valid(c,.6)).map(c=>[pirateChestId(room.regionId,c.id),c]));
    this.gang=pirateGang(room.regionId,config);
    this.encounters=new Map();
    this.boats=new Map();
    this.grid=new SpatialGrid(32);
    this.slots=[];
    this.drops=new Map();
    this.eligibility=new Map(); // keyed by account; discard on departure
    this.cooldowns=new Map();  // zone cap survives departure or target switches
    this.notices=new Map();
    this.time=0;this.acc=0;this.nextProbe=0;this.seq=0;
    this.nav=room.vehicles.boatTraffic?.navigator??null;
    for (let i=0;i<this.zones.length;i++) {
      const zone=this.zones[i], nodes=this.patrolNodes(zone,i);
      for(let index=0;index<zone.crew;index++){
        const slot={zone,nodes,index,offset:index*7+i*3,readyAt:0,boat:null,
          hull:index===0?(zone.hull??this.gang.hull):(this.gang.hull==="rib"?"skiff":"rib")};
        this.slots.push(slot);
        if(!this.fillSlot(slot,true))slot.readyAt=4;
      }
    }
    if(this.slots.length)room.vehicles.pirateTrafficNear=(x,z,r)=>this.boatsNear(x,z,r);
  }

  *boatsNear(x,z,r){
    for(const id of this.grid.queryRadius(x,z,r))yield this.boats.get(id);
  }

  patrolNodes(zone,index){
    const nav=this.navigator();
    const nodes=[];
    if(!nav)return nodes;
    // Bounded, zone-local waypoints. Test the legs as they are used; a circle
    // on the editor can span a cay without sending any craft through it.
    for(let r=0;r<3;r++)for(let i=0;i<12;i++){
      const p=linear(zone,(i+r*.47)*Math.PI/6+index*.618,zone.radius*[.42,.66,.22][r]);
      if(nav.clear(p.x,p.z))nodes.push(p);
    }
    if(nav.clear(zone.x,zone.z))nodes.push({x:zone.x,z:zone.z});
    return nodes;
  }

  fillSlot(slot,initial=false){
    const {nodes,offset,zone,index,hull}=slot;
    const nav=this.navigator();
    for(let i=0;i<nodes.length;i++){
      const at=nodes[(i+offset)%nodes.length];
      const distance=initial?9:Math.min(this.room.interestRadius,SIGHT)+9;
      if(this.room.grid.queryRadius(at.x,at.z,distance).some(id=>{
        const p=this.room.players.get(id);return p&&!p.interior&&!p.departing;
      }) || !this.laneClear(at,at))continue;
      // Every home must have a usable leg, not just a single safe point
      // hemmed in by piers, islands or other parked boats.
      let goal=null;
      for(let j=1;j<nodes.length;j++){
        const q=nodes[(i+offset+j)%nodes.length], d=dist2(at,q);
        if(d>=12**2&&d<=Math.max(46,zone.radius*.75)**2&&nav.clearLeg(at,q)){
          goal=q;break;
        }
      }
      if(!goal)continue;
      const id="pirate-"+(++this.seq);
      const yaw=angle(at,goal);
      const boat={...at,id,slot,goal,hull,heading:yaw,index,weapon:index===0?this.gang.weapon:"pistol",
        speed:3.4,steer:0,encounter:null,crewHp:index===0?64:50,hullHp:MODELS[hull].hp,
        shots:0,shot:null,nextShot:Infinity,down:false,blocked:0,replanAt:0,cruise:4.6+(offset%5)*.22};
      slot.boat=boat;
      this.boats.set(id,boat);this.grid.upsert(id,boat.x,boat.z);
      return true;
    }
    return false;
  }

  roam(b){
    this.routePlans--;
    const {nodes,zone}=b.slot, candidates=[];
    const maxLeg=Math.max(29,Math.min(54,zone.radius*.67));
    for(const at of nodes){
      const d=dist2(b,at);
      if(d<10**2||d>maxLeg**2||at===b.goal)continue;
      const yaw=angle(b,at);
      // Prefer a gentle continuation without picking the same route lap.
      const score=1.4*Math.cos(wrap(yaw-b.heading))+this.rng()*.9;
      candidates.push({at,yaw,score});
    }
    candidates.sort((a,b)=>b.score-a.score);
    let best=null, tries=0;
    for(const {at,yaw} of candidates){
      if(b.blocked>1.1&&!this.trafficClear(b,linear(b,yaw,5)))continue;
      if(++tries>3)break;
      if(this.navigator().clearLeg(b,at)){best=at;break;}
    }
    b.goal=best;b.replanAt=this.time+(best?1.1:.8+this.rng()*.85);
    return best;
  }

  waterPlayer(p) {
    if(!available(p) || this.room.interactions?.duelOpponent(p))return null;
    const map=this.room.map;
    if(p.mode===PLAYER_MODE.SWIMMING && !isOnLandOrBridge(p.x,p.z,0,map) && isPlayerInWater(p.x,p.z,.45,map))return p;
    const v=p.vehicleId!=null?this.room.vehicles.get(p.vehicleId):null;
    return v?.spec?.category==="watercraft" && !v.sinking && !v.damage?.exploded &&
      !isOnLandOrBridge(v.x,v.z,0,map) ? v : null;
  }
  navigator() {
    return this.nav ??=createBoatClearance(this.room.map,this.parkedVehicles,this.room.colliderGrid.all);
  }
  zoneAt(p) {
    let zone=null,nearest=Infinity;
    for(const z of this.zones) {
      const d=dist2(z,p);
      if(d<nearest&&d<=z.radius**2){zone=z;nearest=d;}
    }
    return zone;
  }
  laneClear(a,b,ignoreTarget=null) {
    return this.navigator().clearLeg(a,b)&&this.trafficClear(a,b,ignoreTarget);
  }
  trafficClear(a,b,ignoreTarget=null) {
    const d=Math.sqrt(dist2(a,b));
    for(const id of this.room.vehicles.grid.queryRadius(a.x,a.z,d+6)){
      const v=this.room.vehicles.get(id);
      if(!v || v===ignoreTarget || !isBoatTrafficObstacle(v.spec) || (v.altitude||0)>2.5 || v.sinking)continue;
      const r=2+Math.min(4,v.spec.radius??1.8);
      if(dist2(a,v)<r*r&&(a.x-v.x)*(b.x-a.x)+(a.z-v.z)*(b.z-a.z)>0)continue;
      if(distanceToBoatLegSq(a,b,v.x,v.z)<r*r)return false;
    }
    for(const id of this.room.grid.queryRadius(a.x,a.z,d+4)){
      const p=this.room.players.get(id);
      if(p?.mode!==PLAYER_MODE.SWIMMING || p===ignoreTarget || !available(p))continue;
      if(dist2(a,p)<13&&(a.x-p.x)*(b.x-a.x)+(a.z-p.z)*(b.z-a.z)>0)continue;
      if(distanceToBoatLegSq(a,b,p.x,p.z)<13)return false;
    }
    for(const v of this.boatsNear(a.x,a.z,d+5)){
      if(v===a || (v.down && this.time-v.downAt>2))continue;
      if(dist2(a,v)<25&&(a.x-v.x)*(b.x-a.x)+(a.z-v.z)*(b.z-a.z)>0)continue;
      if(distanceToBoatLegSq(a,b,v.x,v.z)<25)return false;
    }
    return true;
  }
  attackCapacity() {
    if(this.encounters.size>=MAX_FIGHTS)return 0;
    let engaged=0;
    for(const e of this.encounters.values())engaged+=e.ids.length;
    return Math.max(0,MAX_ATTACKERS-engaged);
  }

  startPursuit(p,zone,boats){
    const encounter={p,zone,started:this.time,phase:"warning",ids:[],boatDamage:0,swimDamage:0,nextHit:this.time+WARNING};
    this.encounters.set(p.id,encounter);
    this.cooldowns.set(zone.id,this.time+zone.cooldown);
    this.eligibility.set(p.id,{coolUntil:this.time+zone.cooldown+30});
    for(const b of boats){
      b.encounter=encounter;b.blocked=0;b.nextShot=this.time+WARNING+encounter.ids.length*1.25;
      encounter.ids.push(b.id);
    }
  }

  probe() {
    for(const [id] of this.eligibility)if(!this.room.players.has(id))this.eligibility.delete(id);
    for(const [id,n] of this.notices)if(n.until<=this.time||!this.room.players.has(id))this.notices.delete(id);
    let capacity=this.attackCapacity();
    if(!capacity||!this.grid.size)return;
    for(const p of this.room.players.values()){
      const prior=this.eligibility.get(p.id);
      if(this.encounters.has(p.id)||(prior?.coolUntil??0)>this.time||(prior?.nextRoll??0)>this.time)continue;
      // Query by existing boats, not by all authored zones. Nobody is created
      // here. From shore, or with no visible water approach, crews just cruise.
      if(!available(p))continue;
      const target=this.waterPlayer(p);
      if(!target)continue;
      const nearby=[];
      for(const b of this.boatsNear(target.x,target.z,ENGAGE)){
        const z=b.slot.zone;
        if(b.down||b.encounter||z.chance<=0||(this.cooldowns.get(z.id)??0)>this.time||
           dist2(target,z)>z.radius**2||dist2(b,target)<15**2)continue;
        nearby.push(b);
      }
      if(!nearby.length)continue;
      nearby.sort((a,b)=>dist2(a,target)-dist2(b,target));
      const lead=nearby.find(b=>this.navigator().clearLeg(b,target));
      if(!lead)continue;
      const {zone}=lead.slot;
      this.eligibility.set(p.id,{nextRoll:this.time+8+this.rng()*7});
      if(this.rng()>=zone.chance)continue;
      const crew=[lead];
      if(capacity>1){
        const escort=nearby.find(b=>b!==lead&&b.slot.zone===zone&&this.navigator().clearLeg(b,target));
        if(escort)crew.push(escort);
      }
      this.startPursuit(p,zone,crew);
      capacity=this.attackCapacity();
      if(!capacity)break;
    }
  }
  retreat(e,result="escaped") {
    if(e.phase==="retreat")return;
    e.phase="retreat";e.retreatAt=this.time;this.notices.set(e.p.id,{result,until:this.time+4});
    for(const id of e.ids){
      const b=this.boats.get(id);
      if(b){b.goal=null;b.replanAt=0;}
    }
  }
  movePatrol(b,dt) {
    let point=b.goal;
    if(this.routePlans>0&&(!point||dist2(b,point)<5**2||b.blocked>1.2)&&b.replanAt<=this.time)point=this.roam(b);
    if(!point){b.speed=0;b.steer=0;return;}
    const heading=angle(b,point), remaining=Math.sqrt(dist2(b,point));
    const delta=wrap(heading-b.heading), angular=dt*1.85;
    const turn=clamp(delta,-angular,angular);
    b.heading=wrap(b.heading+turn);b.steer=turn/angular;
    const desired=Math.abs(delta-turn)<.30 ? Math.min(b.encounter?7:b.cruise,Math.sqrt(10*remaining)):0;
    b.speed+=clamp(desired-b.speed,-dt*10,dt*4);
    const advance=Math.min(remaining,b.speed*dt);
    if(!advance)return;
    // Follow a checked straight leg and recheck the exact step in case it
    // grazes a clearance boundary between the longer leg's samples.
    const ahead=linear(b,heading,Math.min(remaining,advance+2.2));
    if(!this.trafficClear(b,ahead)){
      b.speed=0;b.blocked+=dt;return;
    }
    const next=linear(b,heading,advance);
    if(!this.navigator().clear(next.x,next.z)){
      b.speed=0;b.goal=null;b.blocked+=dt;b.replanAt=0;return;
    }
    b.blocked=Math.max(0,b.blocked-dt*2);
    b.x=next.x;b.z=next.z;this.grid.upsert(b.id,b.x,b.z);
  }
  move(b,target,dt) {
    const e=b.encounter;
    if(!e||e.phase==="retreat"||!target)return this.movePatrol(b,dt);
    const zone=b.slot.zone, range=Math.sqrt(dist2(b,target));
    let goal=angle(b,target), desired=e.phase==="warning"?7.75:MODELS[b.hull].speed;
    if(range<18){
      // Separate the crews without ramming the target.
      goal+=((b.index&1)?-1:1)*(range<10?1.42:.76);
      desired=range<10?3.8:Math.min(9,desired*.7);
    }
    if(Math.abs(target.speed||0)<1.5)desired=Math.min(desired,8.5);
    if(b.blocked>3)goal=b.heading+(b.index&1?-1:1)*1.1;
    const dtTurn=dt*(b.hull==="rib"?1.8:2.2);
    b.speed+=clamp(desired-b.speed,-dt*10,dt*5.2);
    const travel=b.speed*dt;
    const limit=(zone.radius+10)**2;
    const allowed=Math.max(limit,dist2(b,zone));
    let lowTurn=false,highTurn=false;
    for(const offset of HEADINGS){
      const turn=clamp(wrap(goal+offset-b.heading),-dtTurn,dtTurn);
      if(turn===-dtTurn){if(lowTurn)continue;lowTurn=true;}
      if(turn===dtTurn){if(highTurn)continue;highTurn=true;}
      const h=b.heading+turn;
      const look=linear(b,h,travel+2.2);
      if(dist2(look,zone)>allowed || !this.laneClear(b,look,target))continue;
      const next=linear(b,h,travel);
      if(!this.navigator().clear(next.x,next.z))continue;
      if(distanceToBoatLegSq(b,next,target.x,target.z)<7.8**2&&dist2(next,target)<=dist2(b,target))continue;
      b.steer=turn/dtTurn;b.heading=wrap(h);
      b.x=next.x;b.z=next.z;b.blocked=Math.max(0,b.blocked-dt*2);
      this.grid.upsert(b.id,b.x,b.z);
      return;
    }
    b.speed=Math.max(0,b.speed-dt*23);
    const turn=clamp(wrap(goal-b.heading),-dtTurn,dtTurn);
    const away=(b.index&1?-1:1)*dt*.52;
    b.heading=wrap(b.heading+(Math.abs(turn)<.08?away:turn));
    b.steer=0;b.blocked+=dt;
    if(b.blocked>6)this.retreat(e);
  }
  fire(b,e,target) {
    const p=e.p;
    if(e.phase!=="chase"||!target||b.nextShot>this.time)return;
    const d=dist2(b,target);
    if(d<9**2||d>38**2||!this.navigator().clearLeg(b,target))return;
    b.nextShot=this.time+1.6+this.rng()*1.25;
    const swimmer=target===p;
    const hit=e.nextHit<=this.time && this.rng()<(swimmer ? .24 : .46);
    let hurt=false;
    if(hit){
      const hp=target.damage?.hp, max=target.damage?.maxHp;
      // One shared cap per encounter, rather than per gunner or hull. Leave a
      // healthy escape window, including for swimmers and badly damaged boats.
      if(swimmer&&e.swimDamage<12&&p.law.hp>23){
        let harm=Math.min(6,12-e.swimDamage,p.law.hp-23);
        e.swimDamage+=harm;
        const absorb=Math.min(p.armor??0,harm);p.armor=(p.armor??0)-absorb;harm-=absorb;
        p.law.hp-=harm;hurt=true;
      } else if(!swimmer && Number.isFinite(hp) && max>0) {
        const harm=Math.floor(Math.min(max*.041,max*.26-e.boatDamage,hp-max*.24));
        if(harm>0){applyDirectDamage(target,harm);target.dirtyTick=this.room.tickCount;e.boatDamage+=harm;hurt=true;}
      }
      if(hurt)e.nextHit=this.time+2.1;
    }
    const miss=linear(target,angle(b,target)+(this.rng()>.5?1:-1)*Math.PI/2,2+this.rng()*2.4);
    b.shot=[round(hurt?target.x:miss.x), round(hurt?target.z:miss.z), Number(hurt),Number(swimmer)];
    b.shots++;
  }
  step(dt) {
    if(!this.slots.length&&!this.drops.size)return;
    this.time+=dt;
    if(this.time>=this.nextProbe){
      this.nextProbe=this.time+PROBE;
      for(const slot of this.slots){
        if(!slot.boat&&slot.readyAt<=this.time&&!this.fillSlot(slot))slot.readyAt=this.time+3.2;
      }
      this.probe();
    }
    this.acc+=dt;
    if(this.acc<STEP)return;
    const tick=this.acc;this.acc=0;
    for(const [id,d] of this.drops)if(d.expires<=this.time&&!d.pending)this.drops.delete(id);
    for(const [id,e] of this.encounters){
      const p=this.room.players.get(id), target=p===e.p?this.waterPlayer(p):null;
      let alive=0,close=0;
      for(const boatId of e.ids){
        const b=this.boats.get(boatId);
        if(!b||b.down)continue;
        alive++;
        if(target&&dist2(b,target)<=81**2)close++;
      }
      if(!alive){this.retreat(e,"won");this.encounters.delete(id);continue;}
      if(e.phase!=="retreat"){
        if(!target||!close||dist2(target,e.zone)>(e.zone.radius+10)**2||this.time-e.started>WARNING+PURSUIT){
          this.retreat(e);
        }else if(e.phase==="warning"&&this.time-e.started>=WARNING)e.phase="chase";
      }
      if(e.phase==="retreat"&&this.time-e.retreatAt>=RETREAT){
        for(const boatId of e.ids){const b=this.boats.get(boatId);if(b)b.encounter=null;}
        this.encounters.delete(id);continue;
      }
      e.target=target;
    }
    // Limit expensive leg searches per step, without limiting authored zones.
    this.routePlans=2;
    for(const [id,b] of this.boats){
      if(b.down){
        if(this.time-b.downAt>=WRECK_TIME){
          this.boats.delete(id);this.grid.remove(id);b.slot.boat=null;
          b.slot.offset+=11;b.slot.readyAt=b.downAt+RESPAWN+this.rng()*12;
        }
        continue;
      }
      this.move(b,b.encounter?.target,tick);
      if(b.encounter)this.fire(b,b.encounter,b.encounter.target);
    }
  }
  applyHit(shooter,b,type,damage) {
    if(!available(shooter)||this.boats.get(b?.id)!==b||b.down||!Number.isFinite(damage)||damage<=0)return;
    // Patrolling crews are already fair targets. Neither the crew nor its
    // hull belongs to police/civilian crime scoring.
    if(type==="pirateCrew")b.crewHp=Math.max(0,b.crewHp-damage);
    else b.hullHp=Math.max(0,b.hullHp-damage);
    if(b.crewHp&&b.hullHp)return;
    b.down=true;b.downAt=this.time;b.speed=0;b.shot=NO_SHOT;
    shooter.kills=(shooter.kills??0)+1;
    const n=crypto.randomUUID();
    const at=linear(b,b.heading,-.75);
    this.addDrop({id:PIRATE_DROP_PREFIX+n,...at,owner:shooter.id,weaponId:b.weapon,
      amount:b.weapon==="smg"?14:b.weapon==="revolver"?5:9});
    if(this.rng()<.36)this.addDrop({id:PIRATE_DROP_PREFIX+n+":cache",...linear(b,b.heading,2.1),
      owner:shooter.id,itemId:this.rng()<.34?"rarePearl":"brassCompass"});
  }
  addDrop(drop) {
    if(this.drops.size>=MAX_DROPS){
      const victim=[...this.drops.values()].find(d=>!d.pending&&!d.weaponId)??[...this.drops.values()].find(d=>!d.pending);
      if(victim)this.drops.delete(victim.id);else return;
    }
    this.drops.set(drop.id,{...drop,expires:this.time+DROP_LIFETIME});
  }
  snapshot(p) {
    if(!available(p)||(!this.boats.size&&!this.drops.size&&!this.chests.size&&!this.notices.size))return;
    const range=Math.min(this.room.interestRadius,SIGHT);
    const boats=[];
    for(const b of this.boatsNear(p.x,p.z,range)){
      const e=b.encounter;
      boats.push({id:b.id,x:round(b.x),z:round(b.z),heading:round(b.heading),speed:round(b.speed),
        steer:round(b.steer),hull:b.hull,weapon:b.weapon,shots:b.shots,shot:b.shot??null,
        down:b.down,phase:e?.phase??"patrol",owner:e?.p.netId??null,
        aim:e?.phase==="chase"?[round(e.p.x),round(e.p.z)]:null});
    }
    const drops=[];
    for(const d of this.drops.values())if(d.owner===p.id&&dist2(p,d)<56**2)
      drops.push([d.id,round(d.x),round(d.z),d.weaponId??null]);
    const chests=[];
    for(const [id,c] of this.chests)if(dist2(p,c)<46**2)
      chests.push([id,c.x,c.z,c.yaw,Number(p.pirateOpened?.has(id))]);
    const e=this.encounters.get(p.id);
    const notice=this.notices.get(p.id)?.result;
    const phase=e&&e.phase!=="retreat"?e.phase:notice;
    return boats.length||drops.length||chests.length||phase?{boats,drops,chests,phase}:undefined;
  }
  async claim(p,id) {
    const chest=this.chests.get(id),d=this.drops.get(id);
    const reply=(result)=> {
      try{p?.sendFn(encodeMessage({type:S2C.PICKUP_RESULT,pickupId:id,
        pickupType:d?.weaponId?"pirate_weapon":"pirate_treasure",...result}));}catch{}
      return result;
    };
    if(!available(p)||(p.pickupPending||p.pirateClaiming))return reply({ok:false,code:"UNAVAILABLE"});
    if(chest){
      if(p.mode!==PLAYER_MODE.ON_FOOT||p.vehicleId!=null||dist2(chest,p)>CHEST_REACH**2)
        return reply({ok:false,code:"TOO_FAR"});
      if(p.pirateOpened?.has(id))return reply({ok:false,code:"ALREADY_COLLECTED"});
    }else{
      const platform=this.waterPlayer(p);
      if(!d||d.owner!==p.id||d.expires<=this.time||d.pending||!platform||
        (platform!==p&&Math.abs(platform.speed??0)>3.3)||dist2(p,d)>4.1**2)
        return reply({ok:false,code:"UNAVAILABLE"});
      d.pending=true;
    }
    const requestAt=Date.now();
    if(requestAt-(p.lastPirateClaimAt??0)<250){
      if(d)d.pending=false;
      return reply({ok:false,code:"RATE_LIMITED"});
    }
    p.lastPirateClaimAt=requestAt;p.pirateClaiming=true;
    const work=(async()=>{
      try {
        if(d?.weaponId){
          const weaponId=d.weaponId,weapon=WEAPONS_BY_ID[weaponId],current=p.loadout.weapons[weaponId];
          if(current){
            const amount=Math.min(d.amount,weapon.reserveMax-current.reserve);
            if(amount<=0)return reply({ok:false,code:"FULL_AMMO"});
            current.reserve+=amount;
            this.drops.delete(id);
            return reply({ok:true,weaponId,amount,reserve:current.reserve,grantedWeapon:false});
          }
          const receipt=await this.room.store.applyEconomyTx({playerId:p.id,
            idempotencyKey:id,itemId:"weapon:"+weaponId,deltaQty:1,maxQty:1,reason:"pickup_pirate_weapon"});
          if(!receipt.ok&&receipt.error!=="ALREADY_OWNED")return reply({ok:false,code:receipt.error??"TX_FAILED"});
          grantWeapon(p.loadout,weaponId);
          const state=p.loadout.weapons[weaponId];
          state.mag=Math.min(d.amount,weapon.magSize);state.reserve=Math.max(0,d.amount-state.mag);
          this.drops.delete(id);
          return reply({ok:true,weaponId,amount:d.amount,mag:state.mag,reserve:state.reserve,grantedWeapon:true});
        }
        const itemId=chest?.itemId??d.itemId;
        const receipt=await this.room.store.applyEconomyTx({playerId:p.id,
          idempotencyKey:chest?id+":"+p.id:id,itemId,deltaQty:1,reason:"pickup_pirate_treasure"});
        if(!receipt.ok)return reply({ok:false,code:receipt.error??"TX_FAILED"});
        if(chest){
          p.pirateOpened??=new Set();p.pirateOpened.add(id);
          try{await this.room.store.setPlayerFlag?.(p.id,id);}catch{} // Ledger prevents re-award if the visual flag is missing.
        }else this.drops.delete(id);
        let collection;
        try{await this.room.store.recordCollectionDiscovery?.(p.id,itemId);
          collection=await this.room.store.getCollectionProgress?.(p.id);}catch{}
        return reply({ok:true,itemId,quantity:receipt.itemQuantity,collection,
          ...((chest?receipt.idempotentReplay:false)?{alreadyOpened:true}:{})});
      } catch (error) {
        console.warn("[pirates] Loot grant failed",error?.message);
        return reply({ok:false,code:"TX_FAILED"});
      } finally{p.pirateClaiming=false;if(d)d.pending=false;}
    })();
    return work;
  }
}
