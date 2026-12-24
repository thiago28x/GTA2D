import {HOME_REQUESTS} from "./home-requests.js";
import { interiorRoom } from "./interiors.js";
import { makeDateWalk, sampleDateWalk } from "./date-venues.js";
import {
  HOME_VISIT_ARRIVAL_MS, HOME_VISIT_DURATION_MS, createHomeRoutineState,
  homeCanStand, homeFurnitureSites, homeRoute, homeSiteWeight, homeRoutineDone,
} from "./home-routines.js";

const gap = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const free = (visit,p,margin=.67) => gap(visit.position,p)>margin &&
  !visit.cast.some(a=>!a.companion && gap(a,p)<margin);
const MAX_ROUTE = 11_000;
const STEP_AWAY_MS=520;
const REQUEST_COOLDOWN_MS=11_000;

export function homeGuestAccess(visit,doorId,propertyId) {
  return Boolean(visit && visit.doorId===doorId && visit.propertyAccess==="owner" &&
    visit.property?.id===propertyId && visit.property?.access==="owner");
}
export function createHomeGuest(visit,profile,now,random=Math.random,{present=false}={}) {
  return {visitId:visit.visitId,doorId:visit.doorId,propertyId:visit.property.id,
    persona:profile.personality,arriveAt:now+(present?0:HOME_VISIT_ARRIVAL_MS),
    leaveAt:now+HOME_VISIT_DURATION_MS,phase:present?"idle":"arriving",
    options:homeFurnitureSites(visit.type), state:createHomeRoutineState(now,random),
    random,site:null,point:null,walk:null,blockedSince:null,queued:null,lastRequestAt:-Infinity,lastTick:now};
}
function doorSpots(visit) {
  const {spawn}=interiorRoom(visit.type);
  const heading=spawn.heading??0;
  const c=Math.cos(heading),s=Math.sin(heading);
  return [[0,0],[-.49,0],[.49,0],[0,.62],[-.38,.70],[.38,.70]]
    .map(([x,z])=>({x:spawn.x+c*x+s*z,z:spawn.z-s*x+c*z,heading}));
}

function routeFrom(visit,from,point) {
  if(!free(visit,point))return null;
  const path=homeRoute(visit,from,point);
  if(!path)return null;
  const walk=makeDateWalk(from,path,1.78);
  return walk.ms<=MAX_ROUTE ? walk : null;
}
const weight = (random,list) => {
  const total=list.reduce((n,row)=>n+row.weight,0);
  if(total<=0)return -1;
  let pick=random()*total;
  return list.findIndex(row=>(pick-=row.weight)<=0);
};
function pickRoutine(guest,visit,actor,request=null) {
  // Draw a few plausible destinations, not a route to every fixture.
  const list=guest.options.map(site=>({
    site,weight:request ? Math.max(.45,homeSiteWeight(guest.state,site,guest.persona,actor)) : homeSiteWeight(guest.state,site,guest.persona,actor),
  })).filter(row=>row.weight>0 && visit.homeStorageFixture!==row.site.fixtureId &&
    (!request || request.acts.includes(row.site.action.id)));
  for(let tries=0;tries<6 && list.length;tries++){
    const index=weight(guest.random,list);
    if(index<0)return null;
    const {site}=list.splice(index,1)[0];
    if(site.seat && !free(visit,site.seat,.82))continue;
    for(const point of [...site.approach].sort((a,b)=>gap(a,actor)-gap(b,actor)).slice(0,3)){
      const walk=routeFrom(visit,actor,point);
      if(walk)return {site,point,walk};
    }
  }
  return null;
}
function actorPatch(actor,fields) {
  Object.assign(actor,fields);
  return {kind:"actor"};
}
function standing(actor,point) {
  return actorPatch(actor,{...point,seat:0,routine:"party_follow",homeRoutine:null});
}
function useFixture(guest,actor,now) {
  const {site,point}=guest;
  guest.phase="using";
  guest.until=now+site.action.ms;
  const speak=site.action.cue && now-guest.state.spokenAt>=24_000 && guest.random()<.43;
  if(speak)guest.state.spokenAt=now;
  const focus=site.seat??{...point,heading:Math.atan2(site.target.x-point.x,site.target.z-point.z),seat:0};
  const homeRoutine={id:site.action.id,fixtureId:site.triggers,ms:site.action.ms};
  return {...actorPatch(actor,{...focus,routine:"home_routine",homeRoutine}),cue:speak?site.action.cue:null};
}

export function clearHomeGuest(guest,visit) {
  if(guest && visit?.homeGuestFixture===guest.site?.fixtureId)visit.homeGuestFixture=null;
}
function clearSite(guest,visit) {
  clearHomeGuest(guest,visit);
  guest.site=null;guest.point=null;
}
function stopUsing(guest,visit,actor,now,complete=true) {
  if(complete)homeRoutineDone(guest.state,guest.site.action,now);
  else guest.state.nextAt=now+11_000;
  const point=guest.point;
  guest.phase="standing";
  guest.until=now+STEP_AWAY_MS;
  clearSite(guest,visit);
  return standing(actor,point);
}
function walkToFixture(guest,visit,actor,found,now) {
  Object.assign(guest,found,{phase:"walking",walkAt:now,blockedSince:null});
  visit.homeGuestFixture=found.site.fixtureId;
  if(!found.walk.track.length)return useFixture(guest,actor,now);
  return standing(actor,actor);
}
export function homeGuestRequest(guest,visit,actor,key,now){
  if(!Object.hasOwn(HOME_REQUESTS,key) || !guest || !actor || guest.leaving ||
     guest.visitId!==visit?.visitId || !homeGuestAccess(visit,guest.doorId,guest.propertyId))
    return {problem:"home_request_unavailable"};
  if(visit.busy || guest.phase==="yielding" || guest.queued || now-guest.lastRequestAt<REQUEST_COOLDOWN_MS)
    return {problem:"home_request_wait"};
  const request=HOME_REQUESTS[key];
  const current=guest.site?.action.id;
  if(current && request.acts.includes(current) && ["walking","using"].includes(guest.phase))
    return {problem:"home_request_already"};
  const from=guest.phase==="using" && actor.seat ? guest.point : actor;
  if(!from || (actor.seat && !free(visit,from,.52)))return {problem:"home_request_make_room"};
  const found=pickRoutine(guest,visit,from,request);
  if(!found)return {problem:"home_request_make_room"};
  guest.lastRequestAt=now;
  let update;
  if(guest.phase==="using" || guest.phase==="standing"){
    update=guest.phase==="using"?stopUsing(guest,visit,actor,now,false):null;
    guest.queued=found;
  }else{
    clearSite(guest,visit);
    update=walkToFixture(guest,visit,actor,found,now);
  }
  guest.state.spokenAt=now;
  return {changed:update?.kind==="actor",cue:request.cue};
}
export function homeGuestPause(guest,visit,actor,now) {
  if(!guest || !actor || guest.leaving || guest.queued)return null;
  if(guest.phase==="using"){
    // Seated talks answer in place; do not stand up halfway through a joke.
    if(actor.seat)return null;
    return stopUsing(guest,visit,actor,now,false);
  }
  if(guest.phase==="walking"){
    clearSite(guest,visit);
    guest.phase="idle";guest.walk=null;guest.state.nextAt=now+7_500;
    return standing(actor,actor);
  }
  guest.state.nextAt=Math.max(guest.state.nextAt,now+3700);
  return null;
}
export function homeGuestLeave(guest,now) {
  if(!guest.leaving){
    guest.leaving=true;
    guest.queued=null;
    guest.leaveDeadline=now+13_000;
  }
}

function finishYield(guest,visit,actor,now,ready) {
  const intent=visit.homeStorageIntent;
  guest.walk=null;
  guest.phase="idle";
  guest.blockedSince=null;
  guest.state.nextAt=now+7200;
  clearSite(guest,visit);
  if(intent){
    // Release the occupancy before the waiting economy task can resume.
    visit.homeStorageIntent=null;
    intent.finish(ready);
  }
  return standing(actor,actor);
}
function guestMakesRoom(guest,visit,actor,now,elapsed) {
  const intent=visit.homeStorageIntent,site=guest.site;
  if(!intent || !site || intent.fixtureId!==site.fixtureId)return null;
  if(guest.phase==="walking" && site.approach.every(point=>gap(actor,point)>.61))
    return finishYield(guest,visit,actor,now,true);
  if(guest.phase!=="yielding") {
    const forward=Math.atan2(actor.x-site.target.x,actor.z-site.target.z);
    let walk=null;
    for(const offset of [.68,-.68,1.25,-1.25,0,1.81,-1.81]){
      const h=forward+offset,r=.96;
      const point={x:actor.x+Math.sin(h)*r,z:actor.z+Math.cos(h)*r};
      if(gap(point,site.target)<gap(actor,site.target)+.29 || !free(visit,point,.70))continue;
      walk=routeFrom(visit,actor,point);
      if(walk && walk.ms<=1350)break;
      walk=null;
    }
    if(!walk)return finishYield(guest,visit,actor,now,false);
    guest.phase="yielding";
    guest.walk=walk;guest.walkAt=now;
    return standing(actor,actor);
  }
  const next=sampleDateWalk(guest.walk,now-guest.walkAt);
  if(!next?.moving)return finishYield(guest,visit,actor,now,true);
  if(!free(visit,next,.57) && gap(visit.position,next)<gap(visit.position,actor)+.01){
    guest.walkAt+=Math.min(elapsed,160);
    return {kind:"pose",moving:false};
  }
  Object.assign(actor,{x:next.x,z:next.z,heading:next.heading});
  return {kind:"pose",moving:true};
}

// Bounded private interior simulation. The caller handles claim/lease and
// messages; this state machine never mutates accounts, deeds or inventory.
export function stepHomeGuest(guest,visit,actor,now) {
  if(!homeGuestAccess(visit,guest.doorId,guest.propertyId) || visit.visitId!==guest.visitId)return {kind:"done"};
  const elapsed=Math.max(0,now-guest.lastTick);guest.lastTick=now;
  // Advance on a small, wall-clock independent stride after a delayed tick,
  // rather than jumping through an occupied doorway after a background pause.
  if(guest.walk && elapsed>160)guest.walkAt+=elapsed-160;
  if(now>=guest.leaveAt)homeGuestLeave(guest,now);
  if(guest.leaving && (!actor || now>=guest.leaveDeadline))return {kind:"done"};
  if(guest.phase==="arriving"){
    if(now<guest.arriveAt)return null;
    const point=doorSpots(visit).find(p=>homeCanStand(visit,p) && free(visit,p));
    if(!point)return now>guest.arriveAt+12500?{kind:"done",problem:"home_door_blocked"}:null;
    guest.phase="idle";guest.state.nextAt=now+3_600+guest.random()*2_400;guest.state.spokenAt=now;
    return {kind:"arrive",point,cue:"home_arrive"};
  }
  if(!actor)return {kind:"done"};
  if(guest.phase==="yielding" && (!visit.homeStorageIntent || now>=visit.homeStorageIntent.until))
    return finishYield(guest,visit,actor,now,false);
  const yieldSpace=guestMakesRoom(guest,visit,actor,now,elapsed);
  if(yieldSpace)return yieldSpace;
  if(guest.leaving && guest.phase!=="departing"){
    if(guest.phase==="using")return stopUsing(guest,visit,actor,now,false);
    if(guest.phase==="standing" && now<guest.until)return null;
    clearSite(guest,visit);
    const walks=doorSpots(visit).map(p=>routeFrom(visit,actor,p)).filter(Boolean);
    const walk=walks.sort((a,b)=>a.ms-b.ms)[0];
    if(!walk)return null; // Host can clear the door before the timeout.
    guest.phase="departing";guest.walk=walk;guest.walkAt=now;guest.blockedSince=null;
    return {...standing(actor,actor),cue:"home_goodbye"};
  }
  if(visit.busy || (visit.homeStorageFixture && guest.site?.fixtureId===visit.homeStorageFixture)){
    if(guest.phase==="walking" || guest.phase==="departing")guest.walkAt+=Math.min(160,elapsed);
    return null;
  }
  if(guest.phase==="standing"){
    if(now<guest.until)return null;
    guest.phase="idle";
    if(guest.queued){
      const next=guest.queued;
      guest.queued=null;
      if(free(visit,next.point) && (!next.site.seat || free(visit,next.site.seat,.82)))
        return walkToFixture(guest,visit,actor,next,now);
      return {...standing(actor,actor),cue:"home_request_cancel"};
    }
  }
  if(guest.phase==="using")return now>=guest.until?stopUsing(guest,visit,actor,now):null;
  if(guest.phase==="walking" || guest.phase==="departing"){
    const next=sampleDateWalk(guest.walk,now-guest.walkAt);
    const blocked=next && !free(visit,next,.60) && gap(visit.position,next)<gap(visit.position,actor)+.015;
    if(blocked){
      guest.walkAt+=Math.min(160,elapsed);
      guest.blockedSince??=now;
      if(now-guest.blockedSince>1850){
        guest.phase="idle";guest.walk=null;guest.blockedSince=null;
        clearSite(guest,visit);guest.state.nextAt=now+3800;
        return standing(actor,actor);
      }
      return {kind:"pose",moving:false};
    }
    guest.blockedSince=null;
    if(next?.moving){
      Object.assign(actor,{x:next.x,z:next.z,heading:next.heading});
      return {kind:"pose",moving:true};
    }
    if(guest.phase==="departing")return {kind:"done"};
    if(!free(visit,guest.point,.63)){
      clearSite(guest,visit);guest.phase="idle";guest.state.nextAt=now+3800;
      return standing(actor,actor);
    }
    return useFixture(guest,actor,now);
  }
  if(now<guest.state.nextAt)return null;
  const found=pickRoutine(guest,visit,actor);
  if(!found){guest.state.nextAt=now+5000+guest.random()*3200;return null;}
  return walkToFixture(guest,visit,actor,found,now);
}
