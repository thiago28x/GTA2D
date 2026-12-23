import {canTalk} from "./interior-life.js";
import {INTERIOR_TYPES, interiorRoom} from "./interiors.js";
import {canMoveTo} from "./vehicle-physics.js";
import {encodeMessage, PLAYER_MODE, S2C, VEHICLE_STATE} from "./protocol.js";
import {companionAvailable, companionProfile, COMPANION_EVENT, COMPANION_VENUES, COMPANION_PICKUP, companionCarProblem, companionExitPoints, companionBoardingPath, companionBoardingPoint} from "./companions.js";
import {pickCompanionLine} from "./companion-copy.js";

// Orders always cover the player and their companion. Used by checkout and its admin audit.
export const companionOrderCost = unitPrice => unitPrice * 2;

const MAX_DROP_SPEED = .6;
const RIDE_MOVEMENT_MIN = 1; // exclude stationary boarding, not quick actual rides
const PARTY_IDLE_MS = 12 * 60_000;
const FOLLOW_GAP = 1.65;
const ARRIVAL_RADIUS = 11;
const COOLDOWN_MS = 25_000;
const flavors = ["day", "joke", "flirt"];
const distance = (a,b) => Math.hypot(a.x-b.x, a.z-b.z);
const actorId = profile => "date/" + profile.id;

function freeInterior(visit, p, radius = .42, ignore = null) {
  const room = interiorRoom(visit.type);
  return Math.abs(p.x) < room.width / 2 - radius && Math.abs(p.z) < room.depth / 2 - radius &&
    !visit.obstacles.some(c => Math.abs(p.x-c.x) < c.halfW+radius && Math.abs(p.z-c.z) < c.halfD+radius) &&
    !visit.cast.some(a => a !== ignore && distance(a,p) < .72);
}

export function createRoomCompanions(room) {
  const sessions = new Map();
  const venue = key => {
    const def = Object.hasOwn(COMPANION_VENUES,key) ? COMPANION_VENUES[key] : null;
    const door = def && room.doorsById.get(def.doorId);
    return door && door.type === def.type ? {...def, door} : null;
  };
  const drivenCar = player => {
    const car = room.vehicles.get(player.vehicleId);
    return car?.driverId === player.id && player.mode === PLAYER_MODE.IN_VEHICLE ? car : null;
  };
  const vehicle = player => {
    const car = drivenCar(player);
    return car?.state === VEHICLE_STATE.DRIVEN && !companionCarProblem(car,room.map) ? car : null;
  };
  const safe = p => p && canMoveTo(p.x,p.z,room.colliderGrid.query(p.x,p.z,4),.40,.52,room.map);
  const safeExit = car => {
    for (const p of companionExitPoints(car)) {
      if (!safe(p)) continue;
      const blocked = room.vehicles.grid.queryRadius(p.x,p.z,3).some(id => {
        const other = room.vehicles.get(id);
        return other && other !== car && distance(other,p) < (other.spec?.radius ?? 1.45)+.4;
      });
      if (!blocked) return p;
    }
    return null;
  };

  function partyFor(s) {
    const riding = s.stage === "riding";
    const quiet = s.stage === "waiting" || s.stage === "meetup";
    const activities = Object.keys(COMPANION_VENUES).filter(key=>venue(key));
    const actions = [{id:"party_talk"}];
    if (activities.length && ["following","waiting","riding","meetup"].includes(s.stage))
      actions.push({id:"party_activity", choices:activities});
    const bodyInteraction=!["riding","boarding","alighting"].includes(s.stage) &&
      !s.npc.dead && (!s.npc.companionHidden || Boolean(s.actor));
    if (bodyInteraction)
      actions.push({id:"party_joke"},{id:"party_flirt"});
    if (s.stage === "following" || s.stage === "waiting") {
      actions.push({id:quiet ? "party_follow" : "party_wait"});
    }
    if (riding && !s.venue) actions.push({id:"drop"});
    actions.push({id:"party_leave"});
    return [{ id:s.profile.id, memberType:"npc", name:s.profile.name, presetId:s.profile.presetId,
      npcId:s.npc.id, status:riding ? "riding" : quiet ? "waiting" : "following", bodyInteraction, actions }];
  }
  function emit(player, profile, payload = {}, cue = null) {
    const lineId = cue && pickCompanionLine(profile.id,cue,player.companionLineBags ??= new Map());
    const message = {type:S2C.PLAYER_EVENT,event:COMPANION_EVENT,
      money:player.money, contact:profile.id, name:profile.name, presetId:profile.presetId,
      ...(sessions.has(player.id) ? {party:partyFor(sessions.get(player.id))} : payload.stage === "closed" ? {party:[]} : {}),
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
  function present(player,s,cue = null,problem = null,result = {}) {
    let actions = [];
    let spot;
    let target;
    let itemOptions;
    if (s.stage === "riding") {
      target = s.venue ? doorLabel(s.venue) : s.dropAt;
    } else if (s.venue && ["meetup","following","waiting"].includes(s.stage)) {
      target = doorLabel(s.venue);
    } else if (s.stage === "arrived") {
      const vendor = player.interior.cast.find(a=>a.vendor);
      if (vendor) spot = INTERIOR_TYPES[player.interior.type].counter;
      itemOptions = s.venue.items.map(id=>({id,price:companionOrderCost(INTERIOR_TYPES[s.venue.type].transactions[id]?.price)}))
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
    const actor=s.dirtyActor ? s.actor : undefined;
    s.dirtyActor=false;
    return emit(player,s.profile,{id:s.id,stage:s.stage,npcId:s.npc.id,venue:s.venue?.key,actions,
      target,spot:spot && {x:spot.x,z:spot.z,radius:spot.radius ?? 1.62},itemOptions,problem,actor,...result},cue);
  }
  function clearSeats(s) {
    if (s.car?.companionSeat === s.id) s.car.companionSeat = null;
    s.car = null;
    s.npc.inVehicle = false;
    s.npc.vehicleId = null;
    s.npc.companionVehicleId = null;
    s.npc.companionBoarding = null;
    s.board = null;
  }
  // Only place someone at an actual walkable point; reposition near the
  // leader when crossing a doorway, not back at that NPC's street spawn.
  function streetPoint(origin, heading=0) {
    if (!origin) return null;
    for (const d of [1.6,2.4,3.2]) {
      for (const off of [Math.PI,2.1,-2.1,1.6,-1.6,0]) {
        const p={x:origin.x+Math.sin(heading+off)*d,z:origin.z+Math.cos(heading+off)*d};
        if (safe(p)) return p;
      }
    }
    return safe(origin) ? {x:origin.x,z:origin.z} : null;
  }
  function release(player,s,{position,reason,cue="cancel",quiet=false,delta}={}) {
    if (sessions.get(player.id) !== s) return;
    const exit=s.car && safeExit(s.car);
    const streetNpc=!s.car && !s.npc.companionHidden ? s.npc : null;
    sessions.delete(player.id);
    player.companionQuietUntil=Date.now()+6500;
    clearSeats(s);
    const n = s.npc;
    n.companionClaim = null;
    n.companionHidden = false;
    if (!n.dead) {
      const home = {x:n.routineState.homeX,z:n.routineState.homeZ};
      // A beach routine assumes its member remains on the same short shore route.
      // Restore where she paused, not a cross-island straight line back to it.
      const p = (s.profile.civilian ? [s.origin,n.companionHome] : [position,exit,streetNpc,home]).find(safe);
      if (p) {
        n.x = p.x;
        n.z = p.z;
        n.heading = p.heading ?? n.routineState.homeHeading ?? n.heading;
      }
      n.pose = "idle";
      if (s.profile.civilian) {
        n.socialApproach = null;
      } else {
        n.routineState.reactionTargetId = null;
        n.routineState.reactionVerdict = null;
        n.routineState.phase = "idle";
        n.routineState.phaseTimer = 2;
      }
      if (!companionAvailable(room,s.profile) || !p) {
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
    if (!quiet) emit(player,s.profile,{id:s.id,stage:"closed",npcId:s.npc.id,removedActor,reason,delta},cue);
  }

  function recordRide(player,s) {
    if(s.rideRecorded || s.distance<RIDE_MOVEMENT_MIN) return null;
    s.rideRecorded=true;
    return room.npcs?.recordCompanion(player,s.profile,s.id+":ride","first_ride",3,8);
  }

  function beginBoard(player,s,car,now=Date.now(),cue=null) {
    s.stage="boarding";
    s.autoWait=false;
    s.car=car;
    s.board={...companionBoardingPath(s.npc,car),at:now,start:{x:s.npc.x,z:s.npc.z}};
    s.npc.companionHidden=false;
    car.companionSeat=s.id;
    s.npc.pose="walk";
    return present(player,s,cue);
  }

  function settleOutside(player,s,p,stage="following",cue=null,delta=null,notify=true) {
    clearSeats(s);
    s.stage=stage;
    s.autoWait=false;
    s.npc.companionHidden=false;
    if (p) Object.assign(s.npc,p);
    s.npc.pose="idle";
    s.idleSince=Date.now();
    if (notify) return present(player,s,cue,null,{delta});
  }

  function attemptDrop(player,s,leave=false) {
    const car = vehicle(player);
    if (!car || car !== s.car || Math.abs(car.speed) > MAX_DROP_SPEED) return present(player,s,"unsafe","unsafe");
    const p = safeExit(car);
    if (!p) return present(player,s,"unsafe","unsafe");
    const delta=recordRide(player,s);
    clearSeats(s);
    s.stage="alighting";
    s.alight={from:{x:car.x+(p.x-car.x)*.78,z:car.z+(p.z-car.z)*.78},to:p,at:Date.now(),leave};
    s.npc.heading=Math.atan2(p.x-car.x,p.z-car.z);
    s.npc.pose="walk";
    return present(player,s,null,null,{delta});
  }

  function reject(player,npc,profile,reason="unavailable",carRefusal=false) {
    return emit(player,profile,{stage:"closed",npcId:npc?.id,problem:reason,...(carRefusal ? {carRefusal:true} : {})},
      carRefusal ? null : reason === "unsafe" ? "unsafe" : "decline");
  }
  function lookup(player,msg) {
    const n = typeof msg.npcId==="string" && room.police.people.npcById.get(msg.npcId);
    const profile = companionProfile(n?.companionId);
    if (!profile || n.dead || n.leavingForDawn || n.companionClaim || n._dayPresetId || n.inVehicle || n.reaction || n.ejection ||
      player.interior || player.pendingRespawn || player.storyFreeze || !companionAvailable(room,profile)) return null;
    return {n,profile};
  }
  function begin(player, msg) {
    const hit = lookup(player,msg);
    if (!hit) return;
    const {n,profile} = hit;
    if (!player.npcs?.ready) return emit(player,profile,{stage:"closed",npcId:n.id,problem:"busy"});
    const car = drivenCar(player);
    if (!car || distance(car,n) > COMPANION_PICKUP.radius)
      return reject(player,n,profile,"ride_unavailable",true);
    const problem = companionCarProblem(car,room.map);
    if (problem || car.state !== VEHICLE_STATE.DRIVEN)
      return reject(player,n,profile,problem ?? "reject_unusable",true);
    if (Math.abs(car.speed) > COMPANION_PICKUP.maxPickupSpeed)
      return reject(player,n,profile,"pull_over",true);
    if (car.companionSeat) return reject(player,n,profile,"unavailable",true);
    if (msg.sub === "options") return options(player,n,profile);
    // A ride is a single interaction. The same eligibility checks above still apply.
    if (msg.sub !== "ride" && (player.companionOffer?.npcId !== n.id || player.companionOffer.expires<Date.now())) return;
    if (!["ride","meet","date"].includes(msg.sub)) return;
    const def = msg.sub === "ride" ? null : venue(msg.value);
    const rel = getRelationship(player,profile);
    if (msg.sub !== "ride" && (!def || !trusts(rel))) return reject(player,n,profile,"not_ready");
    if ((rel?.flags?.companionLastAt ?? 0) + COOLDOWN_MS > Date.now()) return reject(player,n,profile,"cooldown");
    const now=Date.now();
    const s = {id:crypto.randomUUID(),profile,npc:n,stage:msg.sub==="meet"?"meetup":"following",
      venue:def,dateId:def && crypto.randomUUID(),idleSince:now,distance:0,lastActive:{x:player.x,z:player.z},
      origin:{x:n.x,z:n.z,heading:n.heading}};
    n.companionClaim = s.id;
    player.companionOffer = null;
    sessions.set(player.id,s);
    if (s.stage === "meetup") {
      n.companionHidden=true;
      return present(player,s,"meetup");
    }
    return beginBoard(player,s,car,now,"board");
  }

  function insideSpot(visit) {
    const point=visit.position;
    for (const d of [1.2,1.8,2.4]) {
      for (const off of [1.57,-1.57,2.35,-2.35,0,Math.PI]) {
        const h=point.heading+off;
        const p={x:point.x+Math.sin(h)*d,z:point.z+Math.cos(h)*d,heading:point.heading};
        if(freeInterior(visit,p,.25)) return p;
      }
    }
    return null;
  }
  function setActor(visit,s,p,routine) {
    const actor={id:actorId(s.profile),npcId:s.profile.id,presetId:s.profile.presetId,name:s.profile.name,
      companion:true,routine, ...p};
    const i=visit.cast.findIndex(a=>a.id===actor.id);
    if(i<0)visit.cast.push(actor);
    else visit.cast[i]=actor;
    s.actor=actor;
    s.visitId=visit.visitId;
    s.npc.companionHidden=true;
    s.dirtyActor=true;
  }
  function startDateInside(player,s,visit) {
    const def=s.venue;
    if (!def || def.doorId!==visit.doorId) return false;
    const p=freeInterior(visit,def.social,def.social.seat ? .27 : .32,s.actor) ? def.social
      : freeInterior(visit,def.fallback,.32,s.actor) ? def.fallback : null;
    if(!p) return false;
    setActor(visit,s,p,p.seat?"wait":"idle");
    s.stage="arrived";
    return true;
  }
  function enter(player,visit) {
    const s=sessions.get(player.id);
    if(!s || (s.stage==="waiting" && !s.autoWait) || s.stage==="alighting") return;
    if(s.autoWait){s.autoWait=false;s.stage="following";}
    if(s.stage==="meetup" && s.venue?.doorId!==visit.doorId) return;
    if(startDateInside(player,s,visit)) return;
    if(s.stage==="meetup") s.stage="following";
    const p=insideSpot(visit);
    if(p) setActor(visit,s,p,"party_follow");
  }
  function entered(player) {
    const s=sessions.get(player.id);
    if(s) present(player,s,s.stage==="arrived"?s.venue.key:null);
  }
  function completedDate(player,s) {
    if(s.stage!=="finish" || !s.venue || !s.dateId)return null;
    const key=s.venue.key;
    const delta=room.npcs?.recordCompanion(player,s.profile,s.dateId,key+"_date",
      3+Number(s.warm)*2+Number(key===s.profile.favorite),4);
    return {cue:key==="diner"?"finish_diner":"finish_bar",delta};
  }
  function exit(player) {
    const s=sessions.get(player.id);
    const visit=player.interior;
    if(!s || s.visitId!==visit?.visitId || !s.actor)return;
    s.exitDate=completedDate(player,s);
    const wasDate=!["following","waiting"].includes(s.stage);
    s.actor=null; s.visitId=null; s.dirtyActor=false;
    if(wasDate){s.venue=null; s.dateId=null;}
    const point=streetPoint(visit.returnAnchor,visit.returnAnchor.heading) ?? (safe(s.npc)?{x:s.npc.x,z:s.npc.z}:null);
    s.npc.companionHidden=false;
    if(point) Object.assign(s.npc,point);
    s.stage=s.stage==="waiting"?"waiting":"following";
    s.npc.pose="idle";
  }
  function exited(player) {
    const s=sessions.get(player.id);
    if(!s)return;
    const saved=s.exitDate;
    s.exitDate=null;
    if(saved)present(player,s,saved.cue,null,{reason:"completed",delta:saved.delta});
    else present(player,s);
  }
  function driverExit(player,car) {
    const s=sessions.get(player.id);
    if(!s || s.car!==car)return;
    const p=safeExit(car) ?? streetPoint(player,player.heading);
    if(!p) return release(player,s,{reason:"interrupted"});
    return settleOutside(player,s,p,"following",null,recordRide(player,s));
  }

  async function order(player,s,visit,itemId) {
    if (visit.busy) return present(player,s,null,"busy");
    const vendor=visit.cast.find(a=>a.vendor);
    const def=INTERIOR_TYPES[visit.type].transactions[itemId];
    if (!vendor || !s.venue.items.includes(itemId) || !def || !canTalk(visit.type,vendor,visit.position))
      return present(player,s,null,"counter_far");
    const price=companionOrderCost(def.price);
    if (!Number.isSafeInteger(price)||price<=0) return present(player,s,null,"venue_unavailable");
    // The durable receipt is checked before affordability. An order whose
    // response was lost must still be recoverable from its original payment,
    // even if the wallet is now too low for a newly selected dish.
    visit.busy=true;
    try {
      const result=await room.store.applyEconomyTx({playerId:player.id, idempotencyKey:"companion:"+player.id+":"+s.dateId,
        reason:"companion_order_for_two",deltaMoney:-price,includeReceipt:true,
        meta:{doorId:visit.doorId, itemId, qty:2, companionId:s.profile.id}});
      if (result.ok && Number.isFinite(result.money)) player.money=result.money;
      if (sessions.get(player.id)!==s || player.interior!==visit) return;
      if (!result.ok) return present(player,s,"broke", result.error==="INSUFFICIENT_FUNDS" ? "broke" : "checkout");
      const paid=result.details;
      const saved=paid?.meta;
      // Retrying with a different menu button cannot claim that item or its
      // preference bonus using the already committed cheaper order.
      if(result.idempotentReplay && (!saved || saved.doorId!==visit.doorId ||
          saved.companionId!==s.profile.id || saved.qty!==2 ||
          !s.venue.items.includes(saved.itemId) || !Number.isSafeInteger(paid.deltaMoney) || paid.deltaMoney>=0))
        return present(player,s,null,"checkout");
      s.item=result.idempotentReplay?saved.itemId:itemId;
      const paidPrice=paid ? -paid.deltaMoney : price;
      s.stage="ordered";
      return present(player,s,"ordered",null,{paidItemId:s.item,paidPrice});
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
    s.idleSince=now;
    if(msg.sub==="party_leave" || msg.sub==="cancel"){
      if(player.interior?.busy) return present(player,s,null,"busy");
      if(s.stage==="riding") return attemptDrop(player,s,true);
      const saved=completedDate(player,s);
      return release(player,s,saved?{...saved,reason:"completed"}:{reason:"left"});
    }
    if(msg.sub==="party_talk" || msg.sub==="party_joke" || msg.sub==="party_flirt"){
      if(now<(s.talkAt??0)) return;
      const flavor=msg.sub!=="party_talk";
      if(flavor && (s.car || s.npc.dead || player.pendingRespawn || player.storyFreeze ||
        player.mode!==PLAYER_MODE.ON_FOOT || player.missions?.runner?.run?.status==="active")) return;
      const near=player.interior ? s.actor && s.visitId===player.interior.visitId &&
        (!flavor || msg.visitId===s.visitId) && distance(s.actor,player.interior.position)<=4
        : (flavor ? !s.npc.companionHidden && distance(player,s.npc)<=4
          : s.car || !s.npc.companionHidden && distance(player,s.npc)<=6);
      if(!near)return present(player,s,null,"too_far");
      s.talkAt=now+(flavor?2200:1400);
      const cue=msg.sub==="party_joke"?"party_joke":msg.sub==="party_flirt"
        ? ((getRelationship(player,s.profile)?.affection??0)>=12?"party_flirt":"party_flirt_shy") : "party_chat";
      // Authored banter only: no relationship writes, items, or romance state.
      return present(player,s,cue);
    }
    if((msg.sub==="party_wait" || msg.sub==="party_follow") && ["following","waiting"].includes(s.stage)){
      const following=msg.sub==="party_follow";
      s.stage=following?"following":"waiting";
      s.autoWait=false;
      s.npc.pose="idle";
      if(player.interior && following && !s.actor){
        const spot=insideSpot(player.interior);
        // If she waited outside, she can rejoin at the door where you left her.
        if(spot && distance(s.npc,player.interior.returnAnchor)<=10) setActor(player.interior,s,spot,"party_follow");
      }
      if(player.interior && s.actor){s.actor.routine=following?"party_follow":"idle";s.dirtyActor=true;}
      return present(player,s,following?"party_follow":"party_wait");
    }
    if(msg.sub==="party_date"){
      if(!["following","waiting","riding","meetup"].includes(s.stage))return present(player,s,null,"busy");
      const delta=recordRide(player,s);
      if(!trusts(getRelationship(player,s.profile)))return present(player,s,null,"not_ready");
      const def=venue(msg.value);
      if(!def)return present(player,s,null,"venue_unavailable");
      s.venue=def;s.dateId=crypto.randomUUID();
      s.warm=false;s.item=null;s.activity=null;s.dropAt=null;
      if(player.interior?.doorId===def.doorId){
        if(startDateInside(player,s,player.interior))return present(player,s,def.key,null,{delta});
        s.venue=null;s.dateId=null;
        return present(player,s,null,"venue_unavailable",{delta});
      }
      if(s.stage==="waiting")s.stage="following";
      return present(player,s,"party_activity",null,{delta});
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
    if(msg.sub==="finish" && s.stage==="finish") {
      const saved=completedDate(player,s);
      if(!saved)return;
      s.venue=null;s.dateId=null;s.item=null;s.activity=null;s.stage="following";
      const p=insideSpot(player.interior);
      if(p)setActor(player.interior,s,p,"party_follow");
      else {Object.assign(s.actor,{routine:"party_follow",seat:0,dance:null});s.dirtyActor=true;}
      return present(player,s,saved.cue,null,{reason:"completed",delta:saved.delta});
    }
  }
  // Cheap local steering around a blocked straight path. Failed moves never
  // enter a collider; after a big catch-up, use a nearby verified safe point.
  function followPoint(actor,target,dt,canStand,catchUp=null) {
    const dx=target.x-actor.x,dz=target.z-actor.z,d=Math.hypot(dx,dz);
    if(d<=FOLLOW_GAP)return false;
    if(d>12 && catchUp){Object.assign(actor,catchUp);return true;}
    const h=Math.atan2(dx,dz), stride=Math.min(d-FOLLOW_GAP,dt*(d>5?5.1:2.9));
    for(const off of [0,.48,-.48,.95,-.95,1.5,-1.5]){
      const heading=h+off;
      const next={x:actor.x+Math.sin(heading)*stride,z:actor.z+Math.cos(heading)*stride};
      if(canStand(next)){Object.assign(actor,next,{heading});return true;}
    }
    return false;
  }

  function step(dt, now=Date.now()) {
    for(const [id,s] of sessions) {
      const p=room.players.get(id);
      if(!p){release({id},s,{quiet:true});continue;}
      const current=p.interior?.position ?? p;
      if(s.lastVisit!==p.interior?.visitId || distance(current,s.lastActive)>.75){
        s.lastVisit=p.interior?.visitId;s.lastActive={x:current.x,z:current.z};s.idleSince=now;
      }
      if(s.npc.dead || p.pendingRespawn || p.storyFreeze || p.mode===PLAYER_MODE.SWIMMING){
        release(p,s,{reason:"interrupted",quiet:false});continue;
      }
      if(now-s.idleSince>=PARTY_IDLE_MS){
        // Her decision, with a voiced goodbye; ordinary parking/doors never dismiss her.
        release(p,s,{reason:"left",cue:"goodbye"});continue;
      }
      if(s.stage==="alighting") {
        const {from,to,at,leave}=s.alight;
        const t=Math.min(1,(now-at)/410);
        s.npc.x=from.x+(to.x-from.x)*t;
        s.npc.z=from.z+(to.z-from.z)*t;
        s.npc.animPhase+=dt*6;
        if(t===1){
          if(leave)release(p,s,{position:to,reason:"left",cue:"goodbye"});
          else settleOutside(p,s,to,"waiting","party_wait");
        }
        continue;
      }
      if(s.stage==="activity" && now>=s.activityUntil && s.actor){
        s.stage="finish";s.actor.routine="wait";s.dirtyActor=true;
        present(p,s,"after_activity");continue;
      }
      if(!s.car){
        if(s.stage!=="following" && !s.autoWait)continue;
        if(p.interior){
          if(s.actor && s.visitId===p.interior.visitId){
            const a=s.actor;
            const moving=followPoint(a,current,dt,q=>freeInterior(p.interior,q,.25,a),distance(a,current)>12?insideSpot(p.interior):null);
            if((moving || s.interiorMoving) && now>=(s.nextPose??0)){
              s.interiorMoving=moving;s.nextPose=now+170;
              try {p.sendFn(encodeMessage({type:S2C.PLAYER_EVENT,event:COMPANION_EVENT,
                partyPose:{id:a.id,visitId:s.visitId,x:a.x,z:a.z,heading:a.heading,moving}}));}catch{}
            }
          }
          continue;
        }
        const car=vehicle(p);
        if(car && !car.companionSeat && distance(car,s.npc)<=COMPANION_PICKUP.radius &&
          Math.abs(car.speed)<=COMPANION_PICKUP.maxPickupSpeed){
          beginBoard(p,s,car,now);continue;
        }
        if(p.mode===PLAYER_MODE.IN_VEHICLE){
          if(s.stage!=="waiting"){s.stage="waiting";s.autoWait=true;s.npc.pose="idle";present(p,s);}
          continue;
        }
        if(p.mode===PLAYER_MODE.ON_FOOT){
          if(s.autoWait){s.autoWait=false;s.stage="following";present(p,s);}
          const n=s.npc;
          const catchUp=distance(n,p)>12?streetPoint(p,p.heading):null;
          const moving=followPoint(n,p,dt,safe,catchUp);
          n.pose=moving?"walk":"idle";
          n.animPhase+=dt*(moving?6:2);
        }
        continue;
      }
      const car=vehicle(p);
      if(car!==s.car || room.vehicles.get(s.car.netId)!==s.car){
        release(p,s,{reason:"interrupted"});continue;
      }
      const n=s.npc;
      if(s.stage==="boarding") {
        const b=s.board;
        const elapsed=now-b.at;
        if(elapsed<b.walkMs){
          // Follow a short car-relative route; no navmesh, curb or traffic gate.
          // The endpoints track the car as the player creeps or turns.
          const progress=Math.max(0,elapsed/b.walkMs)*b.length;
          let i=b.segments.findIndex(seg=>seg.span>0 && progress<seg.start+seg.span);
          if(i<0)i=b.segments.length-1;
          const leg=b.segments[i];
          const from=i===0?b.start:companionBoardingPoint(car,b.segments[i-1].to);
          const to=companionBoardingPoint(car,leg.to);
          const t=leg.span>0?Math.min(1,(progress-leg.start)/leg.span):1;
          const x=from.x+(to.x-from.x)*t,z=from.z+(to.z-from.z)*t;
          n.animPhase+=Math.min(5*dt,distance(n,{x,z}))*5.3;
          n.x=x;n.z=z;
          if(leg.span>0)n.heading=Math.atan2(to.x-from.x,to.z-from.z);
          n.pose="walk";
          continue;
        }
        const door=companionBoardingPoint(car,b.door);
        n.x=door.x;n.z=door.z;
        n.heading=car.heading+Math.PI/2;
        n.pose="idle";
        const t=(elapsed-b.walkMs)/COMPANION_PICKUP.seatMs;
        if(t<1){
          n.companionBoarding={vehicleId:car.netId,t};
          continue;
        }
        // Boarding is a bounded reservation, even if traffic drove past or
        // the car moved a few metres. The vehicle validity check still applies.
        s.board=null;
        s.stage="riding";
        s.last={x:car.x,z:car.z};
        s.hp=car.damage?.hp;s.nextReaction=now+3200;
        n.x=car.x;n.z=car.z;n.heading=car.heading;
        n.companionBoarding=null;
        n.companionVehicleId=car.netId;n.inVehicle=true;n.vehicleId=car.netId;
        present(p,s,"riding");
        continue;
      }
      n.x=car.x;n.z=car.z;n.heading=car.heading;n.pose="sit_speedboat_idle";
      s.distance+=Math.min(distance(s.last,car),1.5);
      s.last={x:car.x,z:car.z};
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

  return {handle,step,enter,entered,exit,exited,driverExit,
    suppressStreetTalk(player) {return sessions.has(player.id) || Date.now()<(player.companionQuietUntil??0);},
    detach(player) {const s=sessions.get(player.id); if(s) release(player,s,{quiet:true});},
  };
}
