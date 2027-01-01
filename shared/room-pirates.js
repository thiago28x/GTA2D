import { PIRATE_CRAFT as MODELS } from "./pirate-combat.js";
import { createBoatClearance, distanceToBoatLegSq, isBoatTrafficObstacle } from "./boat-navigation.js";
import { isOnLandOrBridge } from "./island-math.js";
import { dryPirateChest } from "./pirate-placement.js";
import { isPlayerInWater } from "./player-physics.js";
import { PLAYER_MODE, S2C, encodeMessage } from "./protocol.js";
import { applyDirectDamage } from "./vehicle-damage.js";
import { grantWeapon, WEAPONS_BY_ID } from "./weapons.js";
import { EMPTY_PIRATE_MAP, PIRATE_DROP_PREFIX, pirateChestId, pirateGang } from "./pirate-authoring.js";

const STEP=.1, PROBE=.75, WARNING=5.5, PURSUIT=35, RETREAT=5;
const MAX_FIGHTS=2, MAX_BOATS=3, MAX_DROPS=10, DROP_LIFETIME=78;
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
    this.zones=room.docksidePlaytest?.workshop||config.enabled===false?[]:config.zones.filter(z=>z.enabled!==false&&z.chance>0);
    this.chests=new Map(config.chests.filter(c=>c.enabled!==false&&dryPirateChest(c,map)&&
      room.police.valid(c,.6)).map(c=>[pirateChestId(room.regionId,c.id),c]));
    this.gang=pirateGang(room.regionId,config);
    this.encounters=new Map();
    this.boats=new Map();
    this.drops=new Map();
    this.eligibility=new Map(); // keyed by account; discard on departure
    this.cooldowns=new Map();  // zone cap survives departure or target switches
    this.notices=new Map();
    this.time=0;this.acc=0;this.nextProbe=0;this.seq=0;
    this.nav=room.vehicles.boatTraffic?.navigator??null;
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
    if(!this.navigator().clearLeg(a,b))return false;
    const d=Math.sqrt(dist2(a,b));
    for(const id of this.room.vehicles.grid.queryRadius(a.x,a.z,d+6)){
      const v=this.room.vehicles.get(id);
      if(!v || v===ignoreTarget || !isBoatTrafficObstacle(v.spec) || (v.altitude||0)>2.5 || v.sinking)continue;
      const r=2+Math.min(4,v.spec.radius??1.8);
      if(dist2(a,v)<r*r&&dist2(b,v)>dist2(a,v))continue;
      if(distanceToBoatLegSq(a,b,v.x,v.z)<r*r)return false;
    }
    for(const p of this.room.players.values()){
      if(p.mode!==PLAYER_MODE.SWIMMING || p===ignoreTarget || !available(p))continue;
      if(dist2(a,p)<13&&dist2(b,p)>dist2(a,p))continue;
      if(distanceToBoatLegSq(a,b,p.x,p.z)<13)return false;
    }
    for(const v of this.boats.values()){
      if(v===a || (v.down && this.time-v.downAt>2))continue;
      if(dist2(a,v)<25&&dist2(b,v)>dist2(a,v))continue;
      if(distanceToBoatLegSq(a,b,v.x,v.z)<25)return false;
    }
    return true;
  }
  spawn(p,target,zone) {
    const nav=this.navigator();
    if(!nav?.clear(target.x,target.z))return false;
    if(this.boats.size>=MAX_BOATS||this.encounters.size>=MAX_FIGHTS)return false;
    // Start out at sea on a visible, connected water leg. Never materialize
    // next to an uninvolved player, onto another hull or on a dock approach.
    // An initial sighting belongs in the traveler's forward quarter,
    // not silently behind a low swimming camera. Both flanks stay available.
    const face=Number.isFinite(p.heading)?p.heading:0;
    const flank=this.rng()<.5?-1:1;
    const angleSeed=face+(this.rng()-.5)*.53,places=[];
    const arcs=[0,.66,-.71,1.12,-1.15,1.66,-1.74,2.25,-2.24,2.65,-2.73,Math.PI];
    const want=Math.min(zone.crew,MAX_BOATS-this.boats.size);
    for(let i=0;i<12&&places.length<want;i++){
      const head=angleSeed+arcs[i]*flank;
      const pos=linear(target,head,34+(i%3)*7);
      if(dist2(pos,zone)>(zone.radius+5)**2||!nav.clear(pos.x,pos.z)||
         places.some(q=>dist2(pos,q)<14**2)||
         [...this.room.players.values()].some(other=>available(other)&&dist2(other,pos)<23**2)||
         !this.laneClear(pos,target,target))continue;
      places.push(pos);
    }
    if(!places.length)return false;
    const encounter={p,zone,started:this.time,phase:"warning",ids:[],boatDamage:0,swimDamage:0,nextHit:this.time+WARNING};
    this.encounters.set(p.id,encounter);
    this.cooldowns.set(zone.id,this.time+zone.cooldown);
    this.eligibility.set(p.id,{zone:zone.id,coolUntil:this.time+zone.cooldown+30});
    const hues=[zone.hull??this.gang.hull,this.gang.hull==="rib"?"skiff":"rib"];
    for(let i=0;i<places.length;i++){
      const at=places[i],hull=hues[i], id="pirate-"+(++this.seq);
      const boat={...at,id,home:at,hull,heading:angle(at,p),index:i,weapon:i===0?this.gang.weapon:"pistol",
        speed:4.3,steer:0,encounter,crewHp:i===0?64:50,hullHp:MODELS[hull].hp,
        shots:0,shot:null,nextShot:this.time+WARNING+i*1.25,down:false,blocked:0};
      this.boats.set(id,boat);
      encounter.ids.push(id);
    }
    return true;
  }
  probe() {
    for(const [id] of this.eligibility)if(!this.room.players.has(id))this.eligibility.delete(id);
    for(const [id,n] of this.notices)if(n.until<=this.time||!this.room.players.has(id))this.notices.delete(id);
    if(this.boats.size>=MAX_BOATS||this.encounters.size>=MAX_FIGHTS)return;
    for(const p of this.room.players.values()){
      if(this.encounters.has(p.id))continue;
      // Cheap zone rejection before shore probes or querying vehicles.
      const zone=this.zoneAt(p);
      if(!zone||!available(p)){
        const prior=this.eligibility.get(p.id);
        if(prior&&!(prior.coolUntil>this.time))this.eligibility.delete(p.id);
        continue;
      }
      const old=this.eligibility.get(p.id);
      if((old?.coolUntil??0)>this.time)continue;
      if(old?.zone===zone.id&&old.attemptAt>this.time)continue;
      const target=this.waterPlayer(p);
      if(!target){this.eligibility.delete(p.id);continue;}
      if(old?.zone!==zone.id||old?.coolUntil){
        this.eligibility.set(p.id,{zone:zone.id,attemptAt:this.time+2.8+this.rng()*2.7});
        continue;
      }
      this.eligibility.set(p.id,{zone:zone.id,attemptAt:this.time+8+this.rng()*7});
      if((this.cooldowns.get(zone.id)??0)>this.time||this.rng()>=zone.chance)continue;
      if(this.spawn(p,target,zone))break;
    }
  }
  retreat(e,result="escaped") {
    if(e.phase==="retreat")return;
    e.phase="retreat";e.retreatAt=this.time;this.notices.set(e.p.id,{result,until:this.time+4});
  }
  move(b,target,e,dt) {
    const withdrawing=e.phase==="retreat";
    const range=target?Math.sqrt(dist2(b,target)):0;
    const bearing=target?angle(b,target):b.heading;
    let goal=withdrawing?angle(b,b.home):bearing;
    let desired=withdrawing?10:MODELS[b.hull].speed;
    if(e.phase==="warning")desired=7.75;
    if(!withdrawing&&range<18){
      // Peel by instead of ramming. Each crew favors a different side.
      goal+=((b.index&1)?-1:1)*(range<10?1.42:.76);
      desired=range<10?3.8:Math.min(9,desired*.7);
    }
    if(!withdrawing&&target&&Math.abs(target.speed||0)<1.5)desired=Math.min(desired,8.5);
    if(withdrawing&&dist2(b,b.home)<5**2){desired=6;goal=b.heading;}
    if(b.blocked>3)goal=b.heading+(b.index&1?-1:1)*1.1;
    const dtTurn=dt*(b.hull==="rib"?1.8:2.2);
    b.speed+=clamp(desired-b.speed,-dt*10,dt*5.2);
    const travel=b.speed*dt;
    let chosen=null;
    for(const offset of [0,.45,-.45,.9,-.9,1.55,-1.55]){
      const h=b.heading+clamp(wrap(goal+offset-b.heading),-dtTurn,dtTurn);
      const next=linear(b,h,travel), look=linear(b,h,travel+2.2);
      if(dist2(next,e.zone)>(e.zone.radius+12)**2)continue;
      if(!withdrawing&&target&&distanceToBoatLegSq(b,next,target.x,target.z)<7.8**2&&dist2(next,target)<=dist2(b,target))continue;
      if(this.laneClear(b,look,target)){chosen={h,next};break;}
    }
    if(chosen){
      b.steer=wrap(chosen.h-b.heading)/dtTurn;b.heading=wrap(chosen.h);
      b.x=chosen.next.x;b.z=chosen.next.z;b.blocked=Math.max(0,b.blocked-dt*2);
    }else{
      b.speed=Math.max(0,b.speed-dt*23);
      b.heading=wrap(b.heading+clamp(wrap(goal-b.heading),-dtTurn,dtTurn)+(b.index&1?-1:1)*dt*.52);
      b.steer=0;b.blocked+=dt;
      if(b.blocked>6&&!withdrawing)this.retreat(e);
    }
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
    if(!this.zones.length&&!this.drops.size)return;
    this.time+=dt;
    if(this.time>=this.nextProbe){this.nextProbe=this.time+PROBE;this.probe();}
    this.acc+=dt;
    if(this.acc<STEP)return;
    const tick=this.acc;this.acc=0;
    for(const [id,d] of this.drops)if(d.expires<=this.time&&!d.pending)this.drops.delete(id);
    for(const [id,e] of this.encounters){
      const p=this.room.players.get(id), target=p===e.p?this.waterPlayer(p):null;
      if(!target||dist2(p,e.zone)>(e.zone.radius+10)**2||
         this.time-e.started>WARNING+PURSUIT)this.retreat(e);
      else if(e.phase==="warning"&&this.time-e.started>=WARNING)e.phase="chase";
      let alive=0,kept=0;
      for(const boatId of e.ids){
        const b=this.boats.get(boatId);
        if(!b)continue;
        if(b.down){
          if(this.time-b.downAt>=5.25)this.boats.delete(boatId);
          else kept++;
          continue;
        }
        if(e.phase==="retreat"&&this.time-e.retreatAt>=RETREAT){this.boats.delete(boatId);continue;}
        if(e.phase==="chase"&&dist2(b,p)>81**2){this.retreat(e);}
        alive++;kept++;
        this.move(b,target,e,tick);
        this.fire(b,e,target);
      }
      if(!kept)this.encounters.delete(id);
      else if(!alive)this.retreat(e,"won");
    }
  }
  applyHit(shooter,b,type,damage) {
    if(!available(shooter)||this.boats.get(b?.id)!==b||b.down||!Number.isFinite(damage)||damage<=0)return;
    // A warning craft is already a fair target. Neither the crew nor its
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
    const range=Math.min(this.room.interestRadius,115);
    const boats=[];
    for(const b of this.boats.values()){
      if(dist2(p,b)>range**2)continue;
      boats.push({id:b.id,x:round(b.x),z:round(b.z),heading:round(b.heading),speed:round(b.speed),
        steer:round(b.steer),hull:b.hull,weapon:b.weapon,shots:b.shots,shot:b.shot??null,
        down:b.down,phase:b.encounter.phase,owner:b.encounter.p.netId,
        aim:b.encounter.phase==="chase"?[round(b.encounter.p.x),round(b.encounter.p.z)]:null});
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
