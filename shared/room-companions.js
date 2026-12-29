import {canTalk} from "./interior-life.js";
import {INTERIOR_TYPES,isHomeInterior} from "./interiors.js";
import {chooseDatePair,chooseDateDancePair,dateRoute,makeDateWalk,sampleDateWalk,insideWalkable,dateService,dateServingKind,dateIsFood} from "./date-venues.js";
import {canMoveTo} from "./vehicle-physics.js";
import {encodeMessage, PLAYER_MODE, S2C, VEHICLE_STATE} from "./protocol.js";
import {companionAvailable, companionProfile, COMPANION_EVENT, COMPANION_VENUES, COMPANION_PICKUP, companionCarProblem, companionExitPoints, companionBoardingPath, companionBoardingPoint} from "./companions.js";
import {pickCompanionLine} from "./companion-copy.js";
import {DATE_TOPICS,dateTalkOutcome,personalityForCompanion,socialChoices,socialOutcome} from "./date-social.js";
import {companionHistory,DISCOVERY_TOPICS} from "./companion-journal.js";
import {highFiveRange,HIGH_FIVE_MAX} from "./paired-social.js";
import {COMPANION_LOCATE_EVENT,locateCompanion} from "./companion-locator.js";
import {companionOutfit} from "./companion-wardrobe.js";
import {homeCanStand,homeTrustsVisitor} from "./home-routines.js";
import {homeGuestChoices} from "./home-requests.js";
import {createHomeGuest,clearHomeGuest,homeGuestAccess,homeGuestLeave,homeGuestPause,homeGuestRequest,stepHomeGuest} from "./home-guest.js";

// Orders always cover the player and their companion. Used by checkout and its admin audit.
export const companionOrderCost = unitPrice => unitPrice * 2;

const MAX_DROP_SPEED = .6;
const RIDE_MOVEMENT_MIN = 1; // exclude stationary boarding, not quick actual rides
const PARTY_IDLE_MS = 12 * 60_000;
const FOLLOW_GAP = 1.65;
const ARRIVAL_RADIUS = 11;
const COOLDOWN_MS = 25_000;
const socialStages = new Set(["following","waiting","arrived","table","ordered","talked","browse","finish","home_guest"]);
const insideActions=new Set(["order","sit","talk","activity","browse","finish"]);
const dateActions=new Set([...insideActions,"party_end_date"]);
const closingActions=new Set(["party_end_date","party_leave","cancel"]);
function missionOwnsAttention(player) {
  const status=player.missions?.runner?.run?.status;
  return status==="active" || status==="reward_pending" || player.storyFreeze || player.pendingRespawn;
}
const distance = (a,b) => Math.hypot(a.x-b.x, a.z-b.z);
const actorId = profile => "date/" + profile.id;

function freeInterior(visit,p,radius=.42,ignore=null) {
  return insideWalkable(visit,p,radius) &&
    !visit.cast.some(a=>a!==ignore && a.companion && distance(a,p)<.68);
}

const seatSpot = s => s.table && {...s.table.player.approach,radius:1.00};
const atTable = (s,visit) => s.table && distance(s.table.player.approach,visit.position)<=1.09;
const drinkAction = kind => dateIsFood(kind) ? "meal" : kind==="coffee" ? "coffee" : "sip";
function dateActivities(s,visit) {
  const base=drinkAction(s.servingKind);
  // Drinks/food remain a full date path even if the dance floor is occupied.
  return [base,...(s.venue.favorite==="bar" && !dateIsFood(s.servingKind)?["toast"]:[]),
    ...(chooseDateDancePair(visit,s.venue,s.table) ? ["dance"] : [])];
}
function dateMemory(venue) {
  return venue.mode==="browse" ? "shop_date" : venue.favorite==="bar" ? "bar_date" : "diner_date";
}

export function createRoomCompanions(room) {
  const sessions = new Map();
  const venue = (key,hereId=null) => {
    const def=Object.hasOwn(COMPANION_VENUES,key)?COMPANION_VENUES[key]:null;
    if(!def)return null;
    const here=hereId && room.doorsById.get(hereId);
    const door=here?.type===def.type?here:room.doorsById.get(def.doorId);
    return door && door.type===def.type ? {...def,doorId:door.doorId,door} : null;
  };
  function venueHere(player) {
    const visit=player.interior;
    if(!visit || !room.doorsById.has(visit.doorId))return null;
    const supported=Object.values(COMPANION_VENUES).find(v=>v.type===visit.type);
    return supported ? venue(supported.key,visit.doorId) : null;
  }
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

  function availableSocial(player,s){
    if(!socialStages.has(s.stage) || s.car || s.npc.dead || missionOwnsAttention(player) ||
        player.mode!==PLAYER_MODE.ON_FOOT)return [];
    return socialChoices({seated:Boolean(s.actor?.seat),
      closeQuarters:Boolean(player.interior) || distance(player,s.npc)<1.28,
      affection:getRelationship(player,s.profile)?.affection??0,profile:s.profile});
  }
  function highFiveProblem(player,s) {
    const visit=player.interior, a=visit?.position??player, b=visit?s.actor:s.npc;
    if(s.actor?.seat || s.seated)return "high_five_seated";
    if(!b || s.danceWalk || s.escort)return "high_five_space";
    if(!highFiveRange(a,b))return distance(a,b)>HIGH_FIVE_MAX ? "high_five_near" : "high_five_space";
    const span=distance(a,b), mid={x:(a.x+b.x)*.5,z:(a.z+b.z)*.5};
    const elbow={x:mid.x+(b.z-a.z)*.30/span,z:mid.z-(b.x-a.x)*.30/span};
    const obstructs=n=>n!==b && !n.dead && !n.inVehicle && !n.companionHidden &&
      (distance(n,mid)<.43 || distance(n,elbow)<.34);
    if(visit){
      return insideWalkable(visit,mid,.16,b) && insideWalkable(visit,elbow,.19,b) &&
        !visit.cast.some(obstructs) ? null : "high_five_space";
    }
    if(!safe(mid) || !safe(elbow) || room.police.people.npcs.some(obstructs))return "high_five_space";
    const blocked=room.vehicles.grid.queryRadius(mid.x,mid.z,3.5).some(id=>{
      const car=room.vehicles.get(id);
      return car && distance(car,mid)<(car.spec?.radius??1.42)+.21;
    });
    return blocked?"high_five_space":null;
  }
  function partyFor(s,player) {
    const riding = s.stage === "riding";
    const quiet = s.stage === "waiting" || s.stage === "meetup";
    const preferred=personalityForCompanion(s.profile).venue;
    const activities=Object.keys(COMPANION_VENUES).filter(key=>venue(key))
      .sort((a,b)=>Number(b===preferred)-Number(a===preferred));
    const actions = s.home && !s.actor ? [] : [{id:"party_talk"}];
    if(["following","waiting","riding","meetup"].includes(s.stage)){
      if(venueHere(player) && trusts(getRelationship(player,s.profile)))actions.push({id:"party_activity_here"});
      if(activities.length)actions.push({id:"party_activity",choices:activities});
    }
    const bodyInteraction=!["riding","boarding","alighting","home_arrival","home_leaving"].includes(s.stage) &&
      !s.npc.dead && (!s.npc.companionHidden || Boolean(s.actor));
    if(bodyInteraction){
      const homeChoices=homeGuestChoices(s.home);
      if(homeChoices.length)actions.push({id:"party_home",choices:homeChoices});
      const choices=availableSocial(player,s);
      if(choices.length){
        if(getRelationship(player,s.profile)?.flags?.companionRide===true)
          actions.push({id:"party_discover",choices:[...DISCOVERY_TOPICS]});
        actions.push({id:"party_social",choices});
      }
    }
    if (s.stage === "following" || s.stage === "waiting") {
      actions.push({id:quiet ? "party_follow" : "party_wait"});
    }
    if (riding && !s.venue) actions.push({id:"drop"});
    if (s.venue) actions.push({id:"party_end_date"});
    actions.push(s.invited?{id:"party_leave",homeGuest:true}:{id:"party_leave"});
    const atTable=Boolean(s.actor?.seat && s.table);
    const status=riding ? "riding" : s.home ? s.stage :
      atTable ? "at_table" :
      s.venue && s.visitId ? "on_date" : quiet ? "waiting" : "following";
    return [{ id:s.profile.id,memberType:"npc",name:s.profile.name,presetId:s.profile.presetId,
      npcId:s.npc.id,status,bodyInteraction,actions,...(s.npc.outfitId?{outfitId:s.npc.outfitId}:{}) }];
  }
  function emit(player, profile, payload = {}, cue = null, context) {
    const lineId = cue && pickCompanionLine(profile.id,cue,player.companionLineBags ??= new Map(),Math.random,profile.personality,context);
    const message = {type:S2C.PLAYER_EVENT,event:COMPANION_EVENT,
      money:player.money, contact:profile.id, name:profile.name, presetId:profile.presetId,
      ...(sessions.has(player.id) ? {party:partyFor(sessions.get(player.id),player)} : payload.stage === "closed" ? {party:[]} : {}),
      ...(lineId ? {lineId, messageId:crypto.randomUUID(), cue} : {}), ...payload};
    try { player.sendFn(encodeMessage(message)); } catch {}
    return message;
  }
  const getRelationship = (player, profile) => room.npcs?.stateFor(player,profile.id);
  const trusts = state => state?.flags?.companionRide === true && state.trust >= 8;
  // A later ride can overwrite the legacy label without erasing the last date.
  const reunionFor=rel=>companionHistory(rel?.flags)[0]?.activity ??
    (rel?.flags?.companionRide===true?"ride":null);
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
      trust:rel?.trust ?? 0},"invite",{reunion:reunionFor(rel)});
  }
  function present(player,s,cue = null,problem = null,result = {},context) {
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
      itemOptions = s.venue.items.map(id=>{
        const item=INTERIOR_TYPES[s.venue.type].transactions[id];
        return {id,label:item?.label,price:companionOrderCost(item?.price),
          preferred:dateServingKind(s.venue.key,id)===personalityForCompanion(s.profile).favorite};
      }).filter(({price})=>Number.isSafeInteger(price) && price>0);
      actions = itemOptions.map(({id})=>({action:"order",value:id}));
    } else if (s.stage==="walking" || s.stage==="browse") {
      spot=seatSpot(s);
      if(s.stage==="browse")actions=s.venue.items.map(value=>({action:"browse",value}));
    } else if (["seating","table","serving","ordered","talked"].includes(s.stage)) {
      spot=seatSpot(s);
      if(s.stage==="table") actions=[{action:"sit"}];
      if(s.stage==="ordered"){
        const topics=new Set(["day","joke",s.profile.preferred,s.venue.favorite==="bar"?"music":"food","flirt"]);
        actions=[...topics].filter(value=>DATE_TOPICS.includes(value)).map(value=>({action:"talk",value}));
      }
      if(s.stage==="talked") actions=dateActivities(s,player.interior).map(value=>({action:"activity",value}));
      if(["ordered","talked"].includes(s.stage) && !s.seated) actions.push({action:"sit"});
    } else if (s.stage==="activity" && s.dance) {
      spot={...s.dance.player,radius:.95};
    } else if (s.stage === "finish") {
      actions = [{action:"finish"}];
    }
    const actor=s.dirtyActor ? s.actor : undefined;
    s.dirtyActor=false;
    const now=Date.now();
    const scene=s.table && s.visitId===player.interior?.visitId ? {
      id:s.dateId,visitId:s.visitId,table:s.table,kind:s.servingKind ?? null,
      stage:s.stage,seated:s.seated===true,temperament:s.profile.personality,service:s.service ?? null,
      serviceAge:s.serviceAt==null ? null : Math.max(0,now-s.serviceAt),
      activity:s.activity ?? null,
      dance:s.dance ? {player:s.dance.player,partner:s.dance.partner,style:s.dance.style,
        startsAfter:s.dance.walk.ms} : null,
      activityAge:s.activityStarts==null ? null : Math.max(0,now-s.activityStarts),
      activityMs:s.activityStarts==null ? null : s.activityUntil-s.activityStarts,
    } : null;
    return emit(player,s.profile,{id:s.id,dateId:s.dateId,stage:s.stage,npcId:s.npc.id,visitId:s.visitId,venue:s.venue?.key,actions,
      target,spot:spot && {x:spot.x,z:spot.z,radius:spot.radius ?? 1.62},itemOptions,problem,actor,scene,...result},cue,context);
  }
  function clearSeats(s) {
    if (s.car?.companionSeat === s.id) s.car.companionSeat = null;
    s.car = null;
    if(s.npc.companionClaim===s.id){
      s.npc.inVehicle=false;
      s.npc.vehicleId=null;
      s.npc.companionVehicleId=null;
      s.npc.companionBoarding=null;
    }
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
    clearHomeGuest(s.home,player.interior,{detached:true});
    const n = s.npc;
    const ownsNpc=n.companionClaim===s.id;
    if(ownsNpc){
      n.companionClaim=null;
      delete n.outfitId;
      n.companionHidden=false;
    }
    if (ownsNpc && !n.dead && !s.privateGuest) {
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
    if (!quiet) emit(player,s.profile,{id:s.id,stage:"closed",npcId:s.npc.id,visitId:s.visitId,removedActor,reason,delta,scene:null},cue);
  }

  function recordRide(player,s) {
    if(s.rideRecorded || s.distance<RIDE_MOVEMENT_MIN) return null;
    s.rideRecorded=true;
    return room.npcs?.recordCompanion(player,s.profile,s.id+":ride","first_ride",3,8);
  }

  function beginBoard(player,s,car,now=Date.now(),cue=null,reunion=null) {
    s.stage="boarding";
    s.autoWait=false;
    s.car=car;
    s.board={...companionBoardingPath(s.npc,car),at:now,start:{x:s.npc.x,z:s.npc.z}};
    s.npc.companionHidden=false;
    car.companionSeat=s.id;
    s.npc.pose="walk";
    s.greetedAtBoard=Boolean(cue && reunion);
    return present(player,s,cue,null,{},reunion?{reunion}:undefined);
  }

  function settleOutside(player,s,p,stage="following",cue=null,delta=null,notify=true) {
    clearSeats(s);
    s.stage=stage;
    s.autoWait=false;
    s.npc.companionHidden=!p;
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
      player.interior || missionOwnsAttention(player) || !companionAvailable(room,profile)) return null;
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
    n.outfitId=companionOutfit(player,profile.id);
    player.companionOffer = null;
    sessions.set(player.id,s);
    if (s.stage === "meetup") {
      n.companionHidden=true;
      return present(player,s,"meetup");
    }
    return beginBoard(player,s,car,now,"board",reunionFor(rel));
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
    const actor={id:s.privateGuest?s.npc.id:actorId(s.profile),npcId:s.profile.id,presetId:s.profile.presetId,name:s.profile.name,
      companion:true,routine,...(s.npc.outfitId?{outfitId:s.npc.outfitId}:{}), ...p};
    const i=visit.cast.findIndex(a=>a.id===actor.id);
    if(i<0)visit.cast.push(actor);
    else visit.cast[i]=actor;
    s.actor=actor;
    s.visitId=visit.visitId;
    s.npc.companionHidden=true;
    s.dirtyActor=true;
  }
  function resetDate(s) {
    s.venue=null;s.dateId=null;s.table=null;s.item=null;s.activity=null;
    s.servingKind=null;s.seated=false;s.service=null;s.serviceAt=null;
    s.activityStarts=null;s.activityUntil=null;s.escort=null;s.warm=false;
    s.danceWalk=null;s.dance=null;s.joinedDance=false;s.dateCompletion=null;
    s.favoriteOrder=false;s.matchedTopic=false;s.satAt=null;
  }
  function startDateInside(player,s,visit) {
    const def=s.venue;
    if (!def || def.doorId!==visit.doorId) return false;
    const table=chooseDatePair(visit,def);
    const p=s.actor && s.visitId===visit.visitId && insideWalkable(visit,s.actor,.25)
      ? s.actor : insideSpot(visit);
    if(!p || !table)return false;
    const browsing=def.mode==="browse";
    const route=browsing?dateRoute(visit,p,table.partner.approach):null;
    if(browsing && !route)return false;
    s.table=table;
    setActor(visit,s,{x:p.x,z:p.z,heading:p.heading,seat:0},"party_follow");
    s.stage=browsing?"walking":"arrived";
    if(route)s.escort={walk:makeDateWalk(p,route,3.2),at:Date.now()};
    return true;
  }
  function sendActorMotion(player,s,moving,now) {
    const a=s.actor;
    if(now<(s.nextPose??0))return;
    s.nextPose=now+130;
    try { player.sendFn(encodeMessage({type:S2C.PLAYER_EVENT,event:COMPANION_EVENT,
      partyPose:{id:a.id,visitId:s.visitId,x:a.x,z:a.z,heading:a.heading,moving}})); } catch {}
  }
  function seatPartner(s) {
    const {x,z,seat,fit,heading}=s.table.partner;
    const browse=s.venue?.mode==="browse";
    Object.assign(s.actor,{x,z,seat,fit,heading,routine:browse?"browse":"wait",dance:null});
    s.dirtyActor=true;s.escort=null;s.stage=browse?"browse":"table";
  }
  function enter(player,visit) {
    const s=sessions.get(player.id);
    if(!s || (s.stage==="waiting" && !s.autoWait) || s.stage==="alighting") return;
    if(s.autoWait){s.autoWait=false;s.stage="following";}
    if(s.stage==="meetup" && s.venue?.doorId!==visit.doorId) return;
    if(startDateInside(player,s,visit)) return;
    if(s.venue?.doorId===visit.doorId){
      // No improvised single-seat date and no charge if the pair is blocked.
      resetDate(s);s.dateIssue="date_no_table";
    }
    if(s.stage==="meetup") s.stage="following";
    const p=insideSpot(visit);
    if(p) setActor(visit,s,p,"party_follow");
    resumeHome(player,visit);
  }
  // Solo resolves the deed on entry. Online, ownership is verified later.
  function resumeHome(player,visit) {
    const s=sessions.get(player.id);
    if(!s?.invited || s.home || s.venue || s.stage!=="following" || player.interior!==visit ||
       !canHost(player,visit) || !canInvite(player,s.profile) || missionOwnsAttention(player))return false;
    if(s.actor && !homeCanStand(visit,s.actor)){
      visit.cast=visit.cast.filter(a=>a!==s.actor);
      s.actor=null;
    }
    startHomeVisit(s,visit,Date.now());
    return true;
  }
  function entered(player) {
    const s=sessions.get(player.id);
    if(s) {
      present(player,s,s.stage==="arrived"?s.venue.favorite:s.stage==="walking"?"date_browse":null,s.dateIssue??null);
      s.dateIssue=null;
    }
  }
  function completedDate(player,s,now=Date.now()) {
    if(s.dateCompletion)return s.dateCompletion;
    if(s.stage==="activity" && s.activityUntil<=now)s.stage="finish";
    if(s.stage!=="finish" || !s.venue || !s.dateId)return null;
    const key=s.venue.favorite;
    const browsing=s.venue.mode==="browse";
    const taste=personalityForCompanion(s.profile);
    const discovered=[];
    if(s.favoriteOrder)discovered.push("food");
    if(s.matchedTopic)discovered.push("pastime");
    if(s.venue.key===taste.venue)discovered.push("spot");
    const delta=room.npcs?.recordCompanion(player,s.profile,s.dateId,dateMemory(s.venue),
      browsing ? 1+Number(s.warm) :
        3+Number(s.warm)*2+Number(key===s.profile.favorite || s.favoriteOrder)+Number(s.joinedDance),
      browsing ? 2 : 4,{venue:s.venue.key,activity:s.activity,warm:s.warm,discovered});
    s.dateCompletion={cue:browsing?"finish_browse":key==="diner"?"finish_diner":"finish_bar",delta};
    return s.dateCompletion;
  }
  function closeDateInPlace(player,s,problem=null) {
    const saved=completedDate(player,s);
    const visit=player.interior;
    const partnerAccess=s.table?.partner.approach;
    resetDate(s);
    if(!s.car && s.stage!=="alighting") {
      s.stage="following";
      if(s.actor && visit?.visitId===s.visitId) {
        const p=insideWalkable(visit,s.actor,.25) ? s.actor :
          partnerAccess && insideWalkable(visit,partnerAccess,.25) ? partnerAccess : insideSpot(visit);
        Object.assign(s.actor,{x:p?.x??s.actor.x,z:p?.z??s.actor.z,seat:0,dance:null,routine:"party_follow"});
        s.dirtyActor=true;
      } else if(s.npc.companionHidden) {
        const p=streetPoint(player,player.heading);
        if(p){Object.assign(s.npc,p);s.npc.companionHidden=false;}
      }
    }
    return present(player,s,saved?.cue??null,problem,saved ? {reason:"completed",delta:saved.delta} : {reason:"cancelled"});
  }
  function exit(player) {
    const s=sessions.get(player.id);
    const visit=player.interior;
    if(s?.home){
      if(s.home.leaving)return release(player,s,{reason:"left",cue:null});
      // A doorway ends the fixture reservation, not the invitation. This also
      // handles walking out while the phone guest is still on her way.
      clearHomeGuest(s.home,visit,{detached:true});
      visit.cast=visit.cast.filter(a=>a!==s.actor);
      s.home=null;
      s.actor=null;s.visitId=null;s.dirtyActor=false;
      const anchor=visit.returnAnchor;
      return settleOutside(player,s,streetPoint(anchor,anchor.heading),"following",null,null,false);
    }
    if(!s || s.visitId!==visit?.visitId || !s.actor)return;
    s.exitDate=completedDate(player,s);
    const wasDate=!["following","waiting"].includes(s.stage);
    s.actor=null; s.visitId=null; s.dirtyActor=false;
    if(wasDate)resetDate(s);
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
    if(!p && !s.invited) return release(player,s,{reason:"interrupted"});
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
    // Check the durable receipt before affordability; an earlier paid
    // order can be recovered even with a stale/current smaller balance.
    const table=s.table;
    const route=table && dateRoute(visit,s.actor,table.partner.approach);
    if(!route)return present(player,s,null,"date_no_table");
    const service=dateService(visit,s.venue,table);
    if(!service)return present(player,s,null,"date_no_table");
    visit.busy=true;
    try {
      const result=await room.store.applyEconomyTx({playerId:player.id, idempotencyKey:"companion:"+player.id+":"+s.dateId,
        reason:"companion_order_for_two",deltaMoney:-price,includeReceipt:true,
        meta:{doorId:visit.doorId, itemId, qty:2, companionId:s.profile.id}});
      if (result.ok && Number.isFinite(result.money)) player.money=result.money;
      if (sessions.get(player.id)!==s || player.interior!==visit) return;
      if (!result.ok) return present(player,s,"broke", result.error==="INSUFFICIENT_FUNDS" ? "broke" : "checkout");
      const paid=result.details,saved=paid?.meta;
      if(result.idempotentReplay && (!saved || saved.doorId!==visit.doorId ||
          saved.companionId!==s.profile.id || saved.qty!==2 ||
          !s.venue.items.includes(saved.itemId) || !Number.isSafeInteger(paid.deltaMoney) || paid.deltaMoney>=0))
        return present(player,s,null,"checkout");
      s.item=result.idempotentReplay?saved.itemId:itemId;
      const paidPrice=paid ? -paid.deltaMoney : price;
      s.servingKind=dateServingKind(s.venue.key,s.item);
      s.favoriteOrder=s.servingKind===personalityForCompanion(s.profile).favorite;
      s.service=service;
      s.escort={walk:makeDateWalk(s.actor,route,3.25),at:Date.now()};
      s.stage="seating";
      return present(player,s,s.favoriteOrder?"ordered_favorite":"ordered",null,
        {paidItemId:s.item,paidPrice},{servingKind:s.servingKind});
    } catch { if (sessions.get(player.id)===s && player.interior===visit) return present(player,s,null,"checkout"); }
    finally {visit.busy=false;}
  }
  function homeInvitationResult(player,requestId,problem=null,visitId=null,alreadyInside=false){
    try{player.sendFn(encodeMessage({type:S2C.PLAYER_EVENT,event:"home_invitation",requestId,problem,visitId,
      ...(alreadyInside?{alreadyInside:true}:{})}));}catch{}
    return !problem;
  }
  function canHost(player,visit) {
    return (!player.isImpersonation || room.store?.housingPlaytest===true) &&
      isHomeInterior(visit?.type) && homeGuestAccess(visit,visit.doorId,visit.property?.id);
  }
  function canInvite(player,profile) {
    return profile && player.npcs?.ready && player.npcs.durableContacts?.has(profile.id) &&
      homeTrustsVisitor(getRelationship(player,profile));
  }
  function startHomeVisit(s,visit,now) {
    s.invited=true;
    s.visitId=visit.visitId;
    s.npc.companionHidden=true;
    s.stage=s.actor?"home_guest":"home_arrival";
    s.home=createHomeGuest(visit,s.profile,now,Math.random,{present:Boolean(s.actor),getWorldTime:at=>room.getWorldTime?.(at)});
  }
  function inviteHome(player,msg,s,now) {
    if(typeof msg.npcId!=="string" || msg.npcId.length>240 ||
        typeof msg.requestId!=="string" || !msg.requestId.length || msg.requestId.length>64)return false;
    const finish=(problem,alreadyInside=false)=>homeInvitationResult(player,msg.requestId,problem,msg.visitId,alreadyInside);
    if(now-(player.homeInviteAttemptAt??-Infinity)<600)return finish("home_busy");
    player.homeInviteAttemptAt=now;
    const visit=player.interior;
    // Play As participates in normal housing playtests; never allow it in a
    // release, and still require the exact current server-verified deed.
    if(!visit || msg.visitId!==visit.visitId || !canHost(player,visit))return finish("home_not_owner");
    if(visit.busy || missionOwnsAttention(player) || player.mode!==PLAYER_MODE.ON_FOOT || player.vehicleId!=null)
      return finish("home_busy");
    const profile = companionProfile(msg.npcId);
    if(!canInvite(player,profile))return finish("home_trust");
    if(s?.home || s && (s.profile.id!==profile.id || !s.actor || s.visitId!==visit.visitId ||
      s.stage!=="following" || s.venue || s.npc.dead || s.npc.companionClaim!==s.id))return finish("home_party");
    if(now<(player.homeInviteAgainAt??0))return finish("home_cooldown");
    // The private companion belongs to this session, outside the public population.
    // A companion who already followed the player home reuses her alive session.
    if(!s){
      const id=crypto.randomUUID();
      const privateNpc={id:"home/"+id,companionClaim:id,companionHidden:true,companionId:profile.id,
        presetId:profile.presetId,displayName:profile.name,pose:"idle",animPhase:0,
        x:player.x,z:player.z,heading:player.heading??0};
      s={id,npc:privateNpc,privateGuest:true,profile,rideRecorded:true,idleSince:now,distance:0,lastActive:visit.position};
      sessions.set(player.id,s);
    }
    s.npc.outfitId=companionOutfit(player,profile.id);
    startHomeVisit(s,visit,now);
    player.homeInviteAgainAt=now+30_000;
    finish(null,Boolean(s.actor));
    return present(player,s);
  }
  function handle(player,msg) {
    if(typeof msg.sub!=="string" || msg.sub.length>48 ||
      typeof msg.value==="string" && msg.value.length>64)return;
    const s=sessions.get(player.id);
    const now=Date.now();
    if(msg.sub==="invite_home")return inviteHome(player,msg,s,now);
    if (s?.stage==="alighting" || s && (msg.sessionId!==s.id || s.npc.companionClaim!==s.id))return;
    if(missionOwnsAttention(player) && !closingActions.has(msg.sub))return;
    if(s && dateActions.has(msg.sub) && msg.dateId!=null && msg.dateId!==s.dateId)return;
    if(s && insideActions.has(msg.sub) &&
      (player.mode!==PLAYER_MODE.ON_FOOT || player.vehicleId!=null ||
        !player.interior || msg.visitId!==player.interior.visitId || msg.visitId!==s.visitId))return;
    const requestKey=msg.sub+"|"+(typeof msg.npcId==="string"?msg.npcId:"")+"|"+
      (typeof msg.value==="string"?msg.value:"")+"|"+(msg.visitId??"")+"|"+(msg.dateId??"");
    if (requestKey===player.companionLastAction && now-(player.companionActionAt??0)<180) return;
    player.companionLastAction=requestKey;
    player.companionActionAt=now;
    if(!s) return begin(player,msg);
    s.idleSince=now;
    if(msg.sub==="party_end_date" && s.venue){
      if(player.interior?.busy)return present(player,s,null,"busy");
      return closeDateInPlace(player,s);
    }
    if(msg.sub==="party_leave" || msg.sub==="cancel"){
      if(player.interior?.busy) return present(player,s,null,"busy");
      if(s.home){
        if(!s.actor)return release(player,s,{reason:"left",cue:null});
        homeGuestLeave(s.home,now);s.stage="home_leaving";
        return present(player,s);
      }
      if(s.stage==="riding") return attemptDrop(player,s,true);
      const saved=completedDate(player,s);
      return release(player,s,saved?{...saved,reason:"completed"}:{reason:"left"});
    }
    if(msg.sub==="party_home"){
      const visit=player.interior;
      if(!s.home || !s.actor || s.stage!=="home_guest" || !visit ||
        msg.visitId!==visit.visitId || msg.visitId!==s.visitId ||
        player.mode!==PLAYER_MODE.ON_FOOT || player.vehicleId!=null)return undefined;
      if(now-(s.homeRequestAt??-Infinity)<850)return undefined;
      s.homeRequestAt=now;
      if(distance(s.actor,visit.position)>4)return present(player,s,null,"too_far");
      const result=homeGuestRequest(s.home,visit,s.actor,msg.value,now);
      if(result.changed)s.dirtyActor=true;
      return present(player,s,result.cue,result.problem??null);
    }
    if(["party_talk","party_discover","party_social","party_joke","party_flirt"].includes(msg.sub)){
      if(now<(s.talkAt??0)) return;
      const flavor=msg.sub!=="party_talk";
      const id=msg.sub==="party_joke"?"joke":msg.sub==="party_flirt"?"compliment":msg.value;
      const discovery=msg.sub==="party_discover";
      const contextual=availableSocial(player,s);
      if(discovery ? !contextual.length || !DISCOVERY_TOPICS.includes(id)
        : flavor && !contextual.includes(id))
        return flavor && contextual.length ? present(player,s,null,"social_more_space") : undefined;
      const near=player.interior ? s.actor && s.visitId===player.interior.visitId &&
        (!flavor || msg.visitId===s.visitId) && distance(s.actor,player.interior.position)<=4
        : (flavor ? !s.npc.companionHidden && distance(player,s.npc)<=4
          : s.car || !s.npc.companionHidden && distance(player,s.npc)<=6);
      if(!near)return present(player,s,null,"too_far");
      if(s.home && msg.sub==="party_talk" && homeGuestPause(s.home,player.interior,s.actor,now)){
        s.dirtyActor=true;
      }
      s.talkAt=now+(flavor?3700:1450);
      if(!flavor)return present(player,s,"party_chat");
      if(discovery){
        const learned=room.npcs?.discoverCompanion(player,s.profile,id);
        if(learned==null)return;
        return present(player,s,"discover_"+id,null,learned?{reason:"new_note"}:{});
      }
      const outcome=socialOutcome(id,s.profile,getRelationship(player,s.profile)?.affection??0);
      // Banter is not farmable affinity. Only finishing a real date writes.
      if(outcome.pair){
        const fallback=highFiveProblem(player,s);
        if(fallback){s.talkAt=now+750;return present(player,s,fallback);}
      }
      return present(player,s,outcome.cue,null,{emote:{id:crypto.randomUUID(),player:outcome.player,pair:outcome.pair,
        partner:outcome.reaction,npcId:s.npc.id,actorId:s.actor?.id,visitId:s.visitId}},{gesture:id});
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
    if(msg.sub==="party_date" || msg.sub==="party_activity_here"){
      if(!["following","waiting","riding","meetup"].includes(s.stage))return present(player,s,null,"busy");
      const delta=recordRide(player,s);
      if(!trusts(getRelationship(player,s.profile)))return present(player,s,null,"not_ready");
      const def=msg.sub==="party_activity_here"?venueHere(player):venue(msg.value,player.interior?.doorId);
      if(!def)return present(player,s,null,"venue_unavailable");
      resetDate(s);
      s.venue=def;s.dateId=crypto.randomUUID();s.dropAt=null;
      if(player.interior?.doorId===def.doorId){
        if(startDateInside(player,s,player.interior))return present(player,s,def.mode==="browse"?"date_browse":def.favorite,null,{delta});
        resetDate(s);
        return present(player,s,null,"date_no_table",{delta});
      }
      if(s.stage==="waiting")s.stage="following";
      return present(player,s,"party_activity",null,{delta});
    }
    if(msg.sub==="drop" && s.stage==="riding") return attemptDrop(player,s);
    const visit=player.interior;
    if (!visit || msg.visitId!==visit.visitId || visit.visitId!==s.visitId || !s.actor) return;
    if(msg.sub==="order" && s.stage==="arrived" && typeof msg.value==="string")
      return order(player,s,visit,msg.value);
    if(msg.sub==="sit" && ["table","ordered","talked"].includes(s.stage)) {
      if(!atTable(s,visit))return present(player,s,null,"too_far");
      s.seated=true;s.satAt=now;
      if(s.stage==="table"){s.stage="serving";s.serviceAt=now;}
      return present(player,s);
    }
    if(["talk","activity","browse"].includes(msg.sub) && !atTable(s,visit)) return present(player,s,null,"too_far");
    if(msg.sub==="browse" && s.stage==="browse" && s.venue.mode==="browse" && s.venue.items.includes(msg.value)){
      const topic=["snack","picnic"].includes(msg.value)?"food":"plans";
      const outcome=dateTalkOutcome(s.profile,topic,getRelationship(player,s.profile)?.affection??0);
      s.warm=outcome.warm;s.matchedTopic=outcome.warm;s.stage="activity";s.activity="browse";
      s.activityStarts=now;s.activityUntil=now+3500;
      s.actor.routine="browse";s.dirtyActor=true;
      return present(player,s,"date_browse",null,{},{browse:msg.value});
    }
    if(msg.sub==="talk" && s.stage==="ordered" && DATE_TOPICS.includes(msg.value)){
      const outcome=dateTalkOutcome(s.profile,msg.value,getRelationship(player,s.profile)?.affection??0);
      s.warm=outcome.warm;s.matchedTopic=outcome.warm && msg.value!=="flirt";
      s.stage="talked";
      return present(player,s,outcome.cue,null,{emote:{id:crypto.randomUUID(),partner:outcome.reaction,
        npcId:s.npc.id,actorId:s.actor.id,visitId:s.visitId}});
    }
    if(msg.sub==="activity" && s.stage==="talked"){
      const dance=msg.value==="dance"?chooseDateDancePair(visit,s.venue,s.table):null;
      if(msg.value==="dance" ? !dance : !dateActivities(s,visit).includes(msg.value))return present(player,s,null,"unavailable");
      s.activity=msg.value;s.stage="activity";s.activityStarts=now;
      s.activityUntil=now+(dance?dance.walk.ms+6600:5700);
      s.seated=!dance;s.satAt=now;
      if(dance) {
        s.dance={...dance,style:personalityForCompanion(s.profile).dance};
        s.danceWalk=dance.walk;
        Object.assign(s.actor,s.table.partner.approach,{seat:0,routine:"party_follow"});
      } else s.actor.routine=dateIsFood(s.servingKind)?"eat":"sip";
      s.dirtyActor=true;
      const cue=s.activity==="dance"?"dance":s.activity==="toast"?"date_toast":s.activity==="coffee"?"date_coffee":s.activity==="sip"?"chat":"meal";
      return present(player,s,cue,null,{},{servingKind:s.servingKind});
    }
    if(msg.sub==="finish" && s.stage==="finish")return closeDateInPlace(player,s);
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
      if(s.npc.companionClaim!==s.id){release(p,s,{reason:"interrupted"});continue;}
      if(s.venue && s.visitId==null){
        const liveDoor=room.doorsById.get(s.venue.doorId);
        if(!liveDoor || liveDoor.type!==s.venue.type){
          closeDateInPlace(p,s,"venue_unavailable");continue;
        }
        if(liveDoor!==s.venue.door){
          const moved=distance(liveDoor,s.venue.door)>.15;
          s.venue.door=liveDoor;
          if(moved)present(p,s);
        }
      }
      if(s.npc.dead || p.pendingRespawn || p.storyFreeze || (!s.invited && p.mode===PLAYER_MODE.SWIMMING)){
        release(p,s,{reason:"interrupted",quiet:false});continue;
      }
      if(s.home){
        if(missionOwnsAttention(p)){release(p,s,{reason:"interrupted",cue:null});continue;}
        const result=stepHomeGuest(s.home,p.interior,s.actor,now);
        if(result?.kind==="done"){
          release(p,s,{reason:"left",cue:null});
          if(result.problem==="home_door_blocked"){
            // They never got a visit. Once the doorway is clear, don't
            // make the player wait out the rest of the usual repeat delay.
            p.homeInviteAgainAt=Math.min(p.homeInviteAgainAt??Infinity,now+1800);
          }
          if(result.problem)homeInvitationResult(p,null,result.problem,s.home.visitId);
        }else if(result?.kind==="arrive"){
          setActor(p.interior,s,{...result.point,seat:0},"party_follow");
          s.stage="home_guest";present(p,s,result.cue);
        }else if(result?.kind==="actor"){
          if(s.home.leaving)s.stage="home_leaving";
          s.dirtyActor=true;present(p,s,result.cue,result.problem);
        }else if(result?.kind==="note"){
          if(s.home.leaving)s.stage="home_leaving";
          present(p,s,result.cue);
        }else if(result?.kind==="pose")sendActorMotion(p,s,result.moving,now);
        continue;
      }
      if(!s.invited && now-s.idleSince>=PARTY_IDLE_MS){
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
      if(s.table && s.actor && s.visitId===p.interior?.visitId) {
        if(s.seated && (distance(s.table.player.approach,current)>1.14 ||
          (p.interior.lastWalkInput??0)>(s.satAt??0))){
          s.seated=false;present(p,s);
        }
        if(s.stage==="seating" || s.stage==="walking") {
          const elapsed=now-s.escort.at;
          const next=sampleDateWalk(s.escort.walk,elapsed);
          if(next && next.moving){
            Object.assign(s.actor,{x:next.x,z:next.z,heading:next.heading});
            sendActorMotion(p,s,true,now);
          }else{seatPartner(s);present(p,s);}
          continue;
        }
        if(s.stage==="serving" && now-s.serviceAt>=s.service.duration){
          s.stage="ordered";present(p,s);continue;
        }
        if(s.stage==="activity"){
          if(s.danceWalk) {
            const next=sampleDateWalk(s.danceWalk,now-s.activityStarts);
            if(next?.moving){
              Object.assign(s.actor,{x:next.x,z:next.z,heading:next.heading});
              sendActorMotion(p,s,true,now);
            }else{
              s.danceWalk=null;
              Object.assign(s.actor,s.dance.partner,{routine:"dance",seat:0,dance:s.dance.style});
              s.dirtyActor=true;present(p,s);
            }
          }
          if(s.dance && !s.danceWalk && distance(s.dance.player,current)<=.98)s.joinedDance=true;
          if(now>=s.activityUntil){
            s.stage="finish";completedDate(p,s,now);
            s.actor.routine=s.activity==="dance"?"idle":"wait";
            s.dirtyActor=true;present(p,s,"after_activity");
          }
          continue;
        }
      }
      if(!s.car){
        if(!["following","arrived"].includes(s.stage) && !s.autoWait)continue;
        if(p.interior){
          if(p.interior.busy)continue;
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
        // Recover after a garage exit, swim, or unsupported vehicle. Wait for
        // dry ground or a stopped, compatible cabin before rejoining.
        if(s.invited && (s.npc.companionHidden || car && distance(s.npc,car)>COMPANION_PICKUP.radius)){
          const point=car && !car.companionSeat && Math.abs(car.speed)<=MAX_DROP_SPEED
            ? safeExit(car) : p.mode===PLAYER_MODE.ON_FOOT ? streetPoint(p,p.heading) : null;
          if(point){Object.assign(s.npc,point);s.npc.companionHidden=false;}
          else if(s.npc.companionHidden)continue;
        }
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
        if(s.invited)settleOutside(p,s,p.mode===PLAYER_MODE.ON_FOOT?streetPoint(p,p.heading):null);
        else release(p,s,{reason:"interrupted"});
        continue;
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
        present(p,s,s.greetedAtBoard?null:"riding");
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

  function find(player,{npcId,requestId}){
    if(typeof requestId!=="string" || requestId.length>40 || typeof npcId!=="string" || npcId.length>240)
      return false;
    const now=Date.now();
    const result=missionOwnsAttention(player)?{reason:"mission"}:
      now-(player.companionFindAt??0)<450?{reason:"retry"}:
        locateCompanion(room,player,npcId,sessions.get(player.id)?.profile.id);
    if(result.reason!=="retry")player.companionFindAt=now;
    try {
      player.sendFn(encodeMessage({type:S2C.PLAYER_EVENT,event:COMPANION_LOCATE_EVENT,
        requestId,contactId:npcId,...result}));
    }catch{}
    return true;
  }

  return {handle,find,step,enter,entered,exit,exited,driverExit,resumeHome,
    refreshOutfit(player) {
      const s=sessions.get(player.id);
      if(!s || s.npc.companionClaim!==s.id)return;
      const outfitId=companionOutfit(player,s.profile.id);
      if((s.npc.outfitId??null)===outfitId)return;
      s.npc.outfitId=outfitId;
      if(s.actor){s.actor.outfitId=outfitId;s.dirtyActor=true;}
      present(player,s);
    },
    privateFollower(player) {
      const s=sessions.get(player.id);
      return s?.privateGuest && !player.interior && !s.npc.companionHidden ? s.npc : null;
    },
    suppressStreetTalk(player) {return sessions.has(player.id) || Date.now()<(player.companionQuietUntil??0);},
    detach(player) {
      const s=sessions.get(player.id);
      if(s) {completedDate(player,s);release(player,s,{quiet:true});}
    },
  };
}
