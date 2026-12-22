import {canTalk} from "./interior-life.js";
import {INTERIOR_TYPES, interiorRoom} from "./interiors.js";
import {canMoveTo} from "./vehicle-physics.js";
import {evaluateNightWorkerApproach} from "./night-workers.js";
import {encodeMessage, PLAYER_MODE, S2C, VEHICLE_STATE} from "./protocol.js";
import {availableAtNight, companionProfile, COMPANION_EVENT, COMPANION_VENUES, getCompanionSeat} from "./companions.js";
import {pickCompanionLine} from "./companion-copy.js";

const MAX_STOP_SPEED = .6;
const SESSION_MS = 4 * 60_000;
const ARRIVAL_RADIUS = 11;
const COOLDOWN_MS = 25_000;
const flavors = ["day", "joke", "flirt"];
const distance = (a,b) => Math.hypot(a.x-b.x, a.z-b.z);
const actorId = profile => "date/" + profile.id;

function freeInterior(visit, p, radius = .42) {
  const room = interiorRoom(visit.type);
  return Math.abs(p.x) < room.width / 2 - radius && Math.abs(p.z) < room.depth / 2 - radius &&
    !visit.obstacles.some(c => Math.abs(p.x-c.x) < c.halfW+radius && Math.abs(p.z-c.z) < c.halfD+radius) &&
    !visit.cast.some(a => distance(a,p) < .72);
}

export function createRoomCompanions(room) {
  const sessions = new Map();
  const venue = key => {
    const def = Object.hasOwn(COMPANION_VENUES,key) ? COMPANION_VENUES[key] : null;
    const door = def && room.doorsById.get(def.doorId);
    return door && door.type === def.type ? {...def, door} : null;
  };
  const vehicle = player => {
    const car = room.vehicles.get(player.vehicleId);
    return car?.driverId === player.id && player.mode === PLAYER_MODE.IN_VEHICLE &&
      car.state === VEHICLE_STATE.DRIVEN && !car.sinking && !car.damage?.exploded &&
      !["burning","smoking"].includes(car.damage?.stage) && getCompanionSeat(car.modelId) ? car : null;
  };
  const safe = p => p && canMoveTo(p.x,p.z,room.colliderGrid.query(p.x,p.z,4),.40,.52,room.map);
  const safeExit = car => {
    // Try the passenger side, then just behind the car. Do not place across the roadway.
    const rightX = -Math.cos(car.heading), rightZ = Math.sin(car.heading);
    const forwardX = Math.sin(car.heading), forwardZ = Math.cos(car.heading);
    for (const [side, along] of [[1.34,.22],[1.67,-.50],[1.26,-1.8]]) {
      const p = {x:car.x+rightX*side+forwardX*along,z:car.z+rightZ*side+forwardZ*along};
      if (!safe(p)) continue;
      const blocked = room.vehicles.grid.queryRadius(p.x,p.z,3).some(id => {
        const other = room.vehicles.get(id);
        return other && other !== car && distance(other,p) < (other.spec?.radius ?? 1.45)+.4;
      });
      if (!blocked) return p;
    }
    return null;
  };

  function emit(player, profile, payload = {}, cue = null) {
    const lineId = cue && pickCompanionLine(profile.id,cue,player.companionLineBags ??= new Map());
    const message = {type:S2C.PLAYER_EVENT,event:COMPANION_EVENT,
      money:player.money, contact:profile.id, name:profile.name, presetId:profile.presetId,
      ...(lineId ? {lineId, messageId:crypto.randomUUID(), cue} : {}), ...payload};
    try { player.sendFn(encodeMessage(message)); } catch {}
    return message;
  }
  const getRelationship = (player, profile) => room.npcs?.stateFor(player,profile.id);
  const trusts = state => state?.flags?.companionRide === true && state.trust >= 8;
  const doorLabel = def => ({x:def.door.x,z:def.door.z,name:def.name});
  function options(player, npc, profile) {
    const rel = getRelationship(player, profile);
    const actions = [{action:"ride"}];
    if (trusts(rel)) {
      for (const key of Object.keys(COMPANION_VENUES)) {
        if (venue(key)) actions.push({action:"date",value:key},{action:"meet",value:key});
      }
    }
    player.companionOffer = {npcId:npc.id, expires:Date.now()+20_000};
    return emit(player,profile,{stage:"offer",actions,npcId:npc.id,affection:rel?.affection ?? 0,
      trust:rel?.trust ?? 0},rel?.flags?.companionMemory ?? "invite");
  }
  function present(player,s,cue = null,problem = null) {
    let actions = [];
    let spot;
    let target;
    let itemOptions;
    if (s.stage === "riding") {
      actions = [{action:"drop"}];
      target = s.venue ? doorLabel(s.venue) : s.dropAt;
    } else if (s.stage === "meetup") {
      target = doorLabel(s.venue);
    } else if (s.stage === "arrived") {
      const vendor = player.interior.cast.find(a=>a.vendor);
      if (vendor) spot = INTERIOR_TYPES[player.interior.type].counter;
      itemOptions = s.venue.items.map(id=>({id,price:INTERIOR_TYPES[s.venue.type].transactions[id]?.price*2}))
        .filter(({price})=>Number.isSafeInteger(price) && price>0);
      actions = itemOptions.map(({id})=>({action:"order",value:id}));
    } else if (s.stage === "ordered") {
      spot = s.actor;
      actions = flavors.map(value=>({action:"talk",value}));
    } else if (s.stage === "talked") {
      spot = s.actor;
      const dance = s.venue.dance && freeInterior(player.interior,s.venue.dance);
      actions = [{action:"activity",value:s.venue.key === "bar" ? (dance ? "dance" : "chat")
        : (s.item === "coffee" ? "coffee" : "meal")}];
    } else if (s.stage === "activity") {
      if (s.activity === "dance") spot = s.actor;
    } else if (s.stage === "finish") {
      spot = s.actor;
      actions = [{action:"finish"}];
    }
    return emit(player,s.profile,{id:s.id,stage:s.stage,npcId:s.npc.id,venue:s.venue?.key,actions,
      target,spot:spot && {x:spot.x,z:spot.z,radius:spot.radius ?? 1.62},itemOptions,problem,
      actor:s.dirtyActor ? s.actor : undefined},cue);
  }
  function clearSeats(s) {
    if (s.car?.companionSeat === s.id) s.car.companionSeat = null;
    s.car = null;
    s.npc.inVehicle = false;
    s.npc.vehicleId = null;
    s.npc.companionVehicleId = null;
  }
  function release(player,s,{position,reason,cue="cancel",award=false,quiet=false}={}) {
    if (sessions.get(player.id) !== s) return;
    sessions.delete(player.id);
    clearSeats(s);
    const n = s.npc;
    n.companionClaim = null;
    n.companionHidden = false;
    if (!n.dead) {
      const home = {x:n.routineState.homeX,z:n.routineState.homeZ};
      const p = safe(position) ? position : home;
      n.x = p.x;
      n.z = p.z;
      n.heading = n.routineState.homeHeading;
      n.pose = "idle";
      n.routineState.reactionTargetId = null;
      n.routineState.reactionVerdict = null;
      n.routineState.phase = "idle";
      n.routineState.phaseTimer = 2;
      if (!availableAtNight(room) || !safe(p)) {
        const people = room.police.people;
        const idx = people.npcs.indexOf(n);
        if (idx !== -1) people.npcs.splice(idx,1);
        people.npcById.delete(n.id);
      }
    }
    let removedActor;
    if (s.actor && player.interior?.cast.includes(s.actor)) {
      removedActor = s.actor.id;
      player.interior.cast = player.interior.cast.filter(a=>a!==s.actor);
    }
    const delta = award ? room.npcs?.recordCompanion(player,s.profile,s.id,
      s.venue?.key === "bar" ? "bar_date" : s.venue ? "diner_date" : "first_ride",
      s.venue ? 3 + Number(s.warm)*2 + Number(s.venue.key===s.profile.favorite) : 3,
      s.venue ? 4 : 8) : null;
    if (!quiet) emit(player,s.profile,{id:s.id,stage:"closed",npcId:s.npc.id,removedActor,reason,delta},cue);
  }
  function attemptDrop(player,s,cancel=false) {
    const car = vehicle(player);
    if (!car || car !== s.car || Math.abs(car.speed) > MAX_STOP_SPEED) return present(player,s,"unsafe","unsafe");
    const p = safeExit(car);
    if (!p) return present(player,s,"unsafe","unsafe");
    if (s.venue && !cancel) {
      if (distance(s.venue.door,car) > ARRIVAL_RADIUS) return present(player,s,"unsafe","near_venue");
      clearSeats(s);
      s.npc.companionHidden = true;
      s.stage = "meetup";
      s.meetupArrived = true;
      return present(player,s,"meetup");
    }
    const completed = !cancel && s.distance >= 8 && Date.now()-s.ridingAt >= 2900;
    clearSeats(s);
    s.stage="alighting";
    s.alight={from:{x:car.x+(p.x-car.x)*.78,z:car.z+(p.z-car.z)*.78},to:p,
      at:Date.now(),completed,cancel};
    s.npc.heading=Math.atan2(p.x-car.x,p.z-car.z);
    s.npc.pose="walk";
    return present(player,s);
  }
  function reject(player,npc,profile,reason="unavailable") {
    return emit(player,profile,{stage:"closed",npcId:npc?.id,problem:reason},
      reason === "unsafe" ? "unsafe" : "decline");
  }
  function lookup(player,msg) {
    const n = typeof msg.npcId==="string" && room.police.people.npcById.get(msg.npcId);
    const profile = companionProfile(n?.companionId);
    if (!profile || n.dead || n.leavingForDawn || n.companionClaim || player.interior ||
      player.pendingRespawn || player.storyFreeze || !availableAtNight(room)) return null;
    return {n,profile};
  }
  function begin(player, msg) {
    const hit = lookup(player,msg);
    if (!hit) return;
    const {n,profile} = hit;
    if (!player.npcs?.ready) return reject(player,n,profile);
    const car = vehicle(player);
    if (!car || Math.abs(car.speed) > MAX_STOP_SPEED || distance(car,n) > 7.5 ||
      n.pose !== "beckon" || n.routineState.reactionTargetId !== player.id ||
      evaluateNightWorkerApproach({mode:player.mode,vehicle:car}).verdict !== "accept")
      return reject(player,n,profile,"ride_unavailable");
    // Only a nearby, fitted and open passenger door is a boarding target.
    const door = safeExit(car);
    if (!door || distance(n,door)>4.75 || car.companionSeat)
      return reject(player,n,profile,"unsafe");
    if (msg.sub === "options") return options(player,n,profile);
    if (player.companionOffer?.npcId !== n.id || player.companionOffer.expires<Date.now()) return;
    if (!["ride","meet","date"].includes(msg.sub)) return;
    const def = msg.sub === "ride" ? null : venue(msg.value);
    const rel = getRelationship(player,profile);
    if (msg.sub !== "ride" && (!def || !trusts(rel))) return reject(player,n,profile,"not_ready");
    if ((rel?.flags?.companionLastAt ?? 0) + COOLDOWN_MS > Date.now()) return reject(player,n,profile,"cooldown");
    const s = {id:crypto.randomUUID(),profile,npc:n,stage:msg.sub==="meet"?"meetup":"boarding",
      venue:def,expires:Date.now()+SESSION_MS,boardAt:Date.now(),start:{x:n.x,z:n.z},door,distance:0,
      last:{x:car.x,z:car.z}};
    n.companionClaim = s.id;
    player.companionOffer = null;
    sessions.set(player.id,s);
    if (s.stage === "meetup") {
      n.companionHidden=true;
      return present(player,s,"meetup");
    }
    s.car=car;
    car.companionSeat=s.id;
    n.heading=Math.atan2(door.x-n.x,door.z-n.z);
    n.pose="walk";
    return present(player,s,"board");
  }

  function enter(player, visit) {
    const s = sessions.get(player.id);
    if (!s) return;
    if (s.stage !== "meetup" || s.venue?.doorId !== visit.doorId) {
      release(player,s,{reason:"left"});
      return;
    }
    const def = s.venue;
    const p = freeInterior(visit,def.social,def.social.seat ? .27 : .32) ? def.social : freeInterior(visit,def.fallback,.32) ? def.fallback : null;
    if (!p) { release(player,s,{reason:"venue_unavailable"}); return; }
    s.actor = {id:actorId(s.profile),npcId:s.profile.id,presetId:s.profile.presetId,
      name:s.profile.name,companion:true,routine:p.seat?"wait":"idle",...p};
    visit.cast.push(s.actor);
    s.stage="arrived";
    s.visitId=visit.visitId;
  }
  function entered(player) {
    const s = sessions.get(player.id);
    if(s?.stage==="arrived") present(player,s,s.venue.key==="diner"?"diner":"bar");
  }
  function exit(player) {
    const s = sessions.get(player.id);
    if(s?.visitId===player.interior?.visitId && s?.actor) release(player,s,{reason:"left",quiet:true});
  }
  function driverExit(player,car) {
    const s = sessions.get(player.id);
    if (!s || s.car !== car) return;
    if (s.venue && s.stage==="riding" && Math.abs(car.speed)<=MAX_STOP_SPEED && safeExit(car) &&
      distance(car,s.venue.door)<=ARRIVAL_RADIUS) {
      clearSeats(s);
      s.npc.companionHidden=true;
      s.stage="meetup";
      present(player,s,"meetup");
    } else {
      release(player,s,{position:safeExit(car),reason:"left"});
    }
  }

  async function order(player,s,visit,itemId) {
    if (visit.busy) return present(player,s,null,"busy");
    const vendor=visit.cast.find(a=>a.vendor);
    const def=INTERIOR_TYPES[visit.type].transactions[itemId];
    if (!vendor || !s.venue.items.includes(itemId) || !def || !canTalk(visit.type,vendor,visit.position))
      return present(player,s,null,"counter_far");
    const price=def.price*2;
    if (!Number.isSafeInteger(price)||price<=0) return present(player,s,null,"venue_unavailable");
    if (player.money<price) return present(player,s,"broke","broke");
    visit.busy=true;
    try {
      const result=await room.store.applyEconomyTx({playerId:player.id, idempotencyKey:"companion:"+player.id+":"+s.id,
        reason:"companion_order_for_two",deltaMoney:-price,
        meta:{doorId:visit.doorId, itemId, qty:2, companionId:s.profile.id}});
      if (result.ok && Number.isFinite(result.money)) player.money=result.money;
      if (sessions.get(player.id)!==s || player.interior!==visit) return;
      if (!result.ok) return present(player,s,"broke", result.error==="INSUFFICIENT_FUNDS" ? "broke" : "checkout");
      s.item=itemId;
      s.stage="ordered";
      return present(player,s,"ordered");
    } catch { if (sessions.get(player.id)===s) return present(player,s,null,"checkout"); }
    finally {visit.busy=false;}
  }
  function handle(player,msg) {
    if(typeof msg.sub!=="string") return;
    const s=sessions.get(player.id);
    const now=Date.now();
    if (s?.stage==="alighting") return;
    if (msg.sub===player.companionLastAction && now-(player.companionActionAt??0)<180) return;
    player.companionLastAction=msg.sub;
    player.companionActionAt=now;
    if(!s) return begin(player,msg);
    if(msg.sessionId!==s.id) return;
    if(msg.sub==="cancel"){
      if(player.interior?.busy) return present(player,s,null,"busy");
      if(s.stage==="riding") return attemptDrop(player,s,true);
      return release(player,s,{reason:"cancelled"});
    }
    if(msg.sub==="drop" && s.stage==="riding") return attemptDrop(player,s);
    const visit=player.interior;
    if (!visit || msg.visitId!==visit.visitId || visit.visitId!==s.visitId || !s.actor) return;
    if(msg.sub==="order" && s.stage==="arrived" && typeof msg.value==="string")
      return order(player,s,visit,msg.value);
    if(distance(s.actor,visit.position)>1.68) return present(player,s,null,"too_far");
    if(msg.sub==="talk" && s.stage==="ordered" && flavors.includes(msg.value)){
      s.warm=msg.value===s.profile.preferred || (msg.value==="flirt" && getRelationship(player,s.profile)?.affection>=12);
      s.stage="talked";
      return present(player,s,s.warm?"warm":msg.value==="flirt"?"awkward":"neutral");
    }
    if(msg.sub==="activity" && s.stage==="talked"){
      const dance=s.venue.dance && freeInterior(visit,s.venue.dance);
      s.activity=s.venue.key==="bar" ? (dance ? "dance" : "chat") : (s.item==="coffee"?"coffee":"meal");
      if(msg.value!==s.activity) return present(player,s);
      s.stage="activity";
      s.activityUntil=now+(s.activity==="dance"?8000:3700);
      if (dance && s.activity==="dance") Object.assign(s.actor,s.venue.dance,{routine:"dance",seat:0,dance:"two-step"});
      else if(s.venue.key==="diner") s.actor.routine=s.item==="coffee"?"sip":"eat";
      else s.actor.routine="sip";
      s.dirtyActor=true;
      return present(player,s,s.venue.key==="diner"?"meal":s.activity==="dance"?"dance":"chat");
    }
    if(msg.sub==="finish" && s.stage==="finish") return release(player,s,{award:true,reason:"completed",cue:s.venue.key==="diner"?"finish_diner":"finish_bar"});
  }
  function step(dt, now=Date.now()) {
    for(const [id,s] of sessions) {
      const p=room.players.get(id);
      if (!p) {sessions.delete(id);clearSeats(s);s.npc.companionClaim=null;s.npc.companionHidden=false;continue;}
      if(s.npc.dead || p.pendingRespawn || p.storyFreeze || now>=s.expires){
        release(p,s,{reason:"interrupted",quiet:Boolean(p.pendingRespawn)});continue;
      }
      if(s.stage==="alighting") {
        const {from,to,at,completed,cancel}=s.alight;
        const t=Math.min(1,(now-at)/410);
        s.npc.x=from.x+(to.x-from.x)*t;
        s.npc.z=from.z+(to.z-from.z)*t;
        s.npc.animPhase+=dt*6;
        if(t===1) release(p,s,{position:to,award:completed,cue:cancel?"cancel":"goodbye",reason:cancel?"cancelled":undefined});
        continue;
      }
      if(s.stage==="activity" && now>=s.activityUntil){
        s.stage="finish"; s.actor.routine="wait"; s.dirtyActor=true;
        present(p,s,"after_activity");continue;
      }
      if(!s.car) continue;
      const car=vehicle(p);
      if(car!==s.car || room.vehicles.get(s.car.netId)!==s.car){
        release(p,s,{reason:"interrupted"});continue;
      }
      const n=s.npc;
      if(s.stage==="boarding") {
        const door=safeExit(car);
        if(Math.abs(car.speed)>MAX_STOP_SPEED || !door || distance(door,s.door)>.9){
          release(p,s,{position:s.start,reason:"unsafe",cue:"unsafe"});continue;
        }
        const t=Math.min(1,(now-s.boardAt)/680);
        n.x=s.start.x+(s.door.x-s.start.x)*t;
        n.z=s.start.z+(s.door.z-s.start.z)*t;
        n.animPhase+=dt*7;
        if(t===1){
          s.stage="riding";s.ridingAt=now;
          s.hp=car.damage?.hp; s.nextReaction=now+3200;
          n.companionVehicleId=car.netId;n.inVehicle=true;n.vehicleId=car.netId;
          present(p,s,"riding");
        }
        continue;
      }
      n.x=car.x;n.z=car.z;n.heading=car.heading;n.pose="sit_speedboat_idle";
      s.distance+=Math.min(distance(s.last,car),1.5);
      s.last={x:car.x,z:car.z};
      if(!availableAtNight(room)){
        s.dawnUntil??=now+18_000;
        if(now>=s.dawnUntil){release(p,s,{reason:"interrupted"});continue;}
      }
      if(!s.venue && !s.dropAt && s.distance>=10) {
        const choices=Object.keys(COMPANION_VENUES).map(venue).filter(Boolean)
          .map(def=>({def,dist:distance(car,def.door)})).filter(({dist})=>dist<145)
          .sort((a,b)=>a.dist-b.dist);
        s.dropAt=choices.length ? doorLabel(choices[0].def) : null;
        if(!s.requested){s.requested=true;s.nextReaction=now+3500;present(p,s,"drop_request");}
      }
      if(now>=s.nextReaction){
        const hp=car.damage?.hp;
        const bump=Number.isFinite(hp) && Number.isFinite(s.hp) && s.hp-hp>=5;
        if(bump || Math.abs(car.speed)>3){
          s.hp=hp;s.nextReaction=now+7200;
          present(p,s,bump?"bump":"smooth");
        }
      }
    }
  }

  return {handle,step,enter,entered,exit,driverExit,
    detach(player) {const s=sessions.get(player.id); if(s) release(player,s,{quiet:true});},
  };
}
