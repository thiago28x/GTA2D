import {HOME_PAIRED_SEAT_GAP} from "./home-seats.js";
import {HOME_REQUESTS} from "./home-requests.js";
import { interiorRoom } from "./interiors.js";
import { makeDateWalk, sampleDateWalk } from "./date-venues.js";
import {homeDecorationCue,homeImprovClear,homeSeatNotice,maybeHomeImprov} from "./home-moments.js";
import {
  HOME_GUEST_RADIUS,HOME_VISIT_ARRIVAL_MS, HOME_VISIT_DURATION_MS, createHomeRoutineState,
  homeApproachNear,homeCanStand, homeFurnitureSites, homeRoute, homeSiteWeight, homeRoutineDone,homeFollowup,homeMoment,
} from "./home-routines.js";

const gap = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const free = (visit,p,margin=.67) => gap(visit.position,p)>margin &&
  !visit.cast.some(a=>!a.companion && gap(a,p)<margin);
const MAX_ROUTE = 11_000;
const STEP_AWAY_MS=520;
const REQUEST_COOLDOWN_MS=11_000;

export function homeGuestAccess(visit,doorId,propertyId) {
  return Boolean(visit && typeof propertyId==="string" && propertyId && visit.doorId===doorId && visit.propertyAccess==="owner" &&
    visit.property?.id===propertyId && visit.property?.access==="owner");
}
export function createHomeGuest(visit,profile,now,random=Math.random,{present=false,getWorldTime=null}={}) {
  return {visitId:visit.visitId,doorId:visit.doorId,propertyId:visit.property.id,
    persona:profile.personality,arriveAt:now+(present?0:HOME_VISIT_ARRIVAL_MS),
    leaveAt:now+HOME_VISIT_DURATION_MS,phase:present?"idle":"arriving",
    options:homeFurnitureSites(visit.type), state:createHomeRoutineState(now,random),
    getWorldTime,random,site:null,point:null,walk:null,blockedSince:null,queued:null,followup:null,
    linked:false,nextExitProbe:0,lastRequestAt:-Infinity,lastTick:now,
    didImprov:false,improvProbes:0,nextImprovAt:now+51_000,noticedSeat:false,seenSeat:null,nextSeatProbe:0};
}
function doorSpots(visit) {
  const {spawn}=interiorRoom(visit.type);
  const heading=spawn.heading??0;
  const c=Math.cos(heading),s=Math.sin(heading);
  return [[0,0],[-.49,0],[.49,0],[0,.62],[-.38,.70],[.38,.70]]
    .map(([x,z])=>({x:spawn.x+c*x+s*z,z:spawn.z-s*x+c*z,heading}));
}

function nearExit(visit,actor) {
  const {spawn,exit}=interiorRoom(visit.type);
  const h=Math.atan2(spawn.x-exit.x,spawn.z-exit.z);
  const c=Math.cos(h),s=Math.sin(h);
  const points=[];
  // The interaction marker can be closer to a solid wall than a capsule.
  // Aim at the walkable side of the real exit, not always the center spawn.
  for(const ahead of [.34,.48,.65,.82]){
    for(const side of [0,-.33,.33,-.59,.59]){
      points.push({x:exit.x+c*side+s*ahead,z:exit.z-s*side+c*ahead});
    }
  }
  return [...points,...doorSpots(visit)]
    .filter(p=>free(visit,p,.67) && homeCanStand(visit,p,HOME_GUEST_RADIUS+.015))
    .sort((a,b)=>.7*(gap(a,exit)-gap(b,exit))+.3*(gap(a,actor)-gap(b,actor)));
}

const HOST_PASS_CLEARANCE=.64;

function outwardStarts(visit,from){
  const host=visit.position,startGap=gap(host,from);
  if(startGap>=HOST_PASS_CLEARANCE)return [from];
  const forward=Math.atan2(from.x-host.x,from.z-host.z),out=[];
  // If the host walked inside the guest's space, find a short continuous
  // outward leg first. A smaller radius for an entire A* path can otherwise
  // create a perpetually retried shortcut back into the host's shoulder.
  for(const side of [0,.38,-.38,.76,-.76,1.11,-1.11,1.41,-1.41]){
    const h=forward+side;
    for(const distance of [.07,.103,.134,.16,.25,.38,.51,.64]){
      const p={x:from.x+Math.sin(h)*distance,z:from.z+Math.cos(h)*distance};
      if(gap(host,p)<HOST_PASS_CLEARANCE+.015)continue;
      const steps=Math.ceil(distance/.038);
      let clear=true,lastGap=startGap;
      for(let i=1;i<=steps;i++){
        const point={x:from.x+(p.x-from.x)*i/steps,z:from.z+(p.z-from.z)*i/steps},near=gap(host,point);
        if(near<lastGap-.001 || !homeCanStand(visit,point,HOME_GUEST_RADIUS+.015)){clear=false;break;}
        lastGap=near;
      }
      if(clear){out.push(p);break;}
    }
    if(out.length===3)break;
  }
  return out;
}

function routeFrom(visit,from,point,escapeStarts=null) {
  if(!free(visit,point))return null;
  if(!escapeStarts){
    const path=homeRoute(visit,from,point);
    if(!path)return null;
    const walk=makeDateWalk(from,path,1.78);
    return walk.ms<=MAX_ROUTE ? walk : null;
  }
  for(const start of escapeStarts){
    const path=homeRoute(visit,start,point,p=>gap(visit.position,p)>=HOST_PASS_CLEARANCE);
    if(!path)continue;
    const walk=makeDateWalk(from,start===from?path:[start,...path],1.78);
    if(walk.ms<=MAX_ROUTE)return walk;
  }
  return null;
}
function resumeExitFromWalk(visit,actor,interruptedWalk,exits){
  if(!exits.length || !interruptedWalk?.track.length || gap(visit.position,actor)<HOST_PASS_CLEARANCE)return null;
  // A mid-stride point in a narrow, diagonal gap may have no adjacent
  // A* lattice node. Rejoin a real endpoint of the already-approved walk
  // before attempting the usual doorway route. Recheck the entire leg
  // against the host's CURRENT position; this is not a warp or new radius.
  const hostFree=p=>gap(visit.position,p)>=HOST_PASS_CLEARANCE;
  const nearby=[];
  for(const leg of interruptedWalk.track)for(const point of [leg.from,leg.to]){
    const distance=gap(actor,point);
    if(distance>.012 && distance<=1.55 && hostFree(point) && !nearby.some(a=>gap(a.point,point)<.03))
      nearby.push({point,distance});
  }
  nearby.sort((a,b)=>a.distance-b.distance);
  for(const {point} of nearby.slice(0,3)){
    const leg=homeRoute(visit,actor,point,hostFree);
    if(leg?.length!==1)continue;
    for(const exit of exits.slice(0,3)){
      const route=homeRoute(visit,point,exit,hostFree);
      if(!route)continue;
      const walk=makeDateWalk(actor,[point,...route],1.78);
      if(walk.ms<=MAX_ROUTE)return walk;
    }
  }
  return null;
}
const weight = (random,list) => {
  const total=list.reduce((n,row)=>n+row.weight,0);
  if(total<=0)return -1;
  let pick=random()*total;
  return list.findIndex(row=>(pick-=row.weight)<=0);
};
function guestSeatFree(visit,site){
  return free(visit,site.seat,.82) &&
    (!visit.hostSeat || visit.hostSeat.fixtureId!==site.fixtureId && gap(visit.hostSeat,site.seat)>=HOME_PAIRED_SEAT_GAP);
}
const tvOff=(visit,site)=>site?.action.id==="watch" && visit.homeTvSettings?.get(site.triggers)===false;
function pickRoutine(guest,visit,actor,request=null,avoidHost=false) {
  const moment=homeMoment(guest.getWorldTime?.(guest.lastTick));
  const starts=avoidHost?outwardStarts(visit,actor):null;
  if(starts && !starts.length)return null;
  // Draw a few plausible destinations, not a route to every fixture.
  const list=guest.options.map(site=>({
    site,weight:(request ? Math.max(.45,homeSiteWeight(guest.state,site,guest.persona,actor,moment)) :
      homeSiteWeight(guest.state,site,guest.persona,actor,moment)) *
      (site.action.id==="watch" && visit.homeTvSettings?.get(site.triggers)===true?1.63:1),
  })).filter(row=>row.weight>0 && visit.homeStorageFixture!==row.site.fixtureId && !tvOff(visit,row.site) &&
    (!request || request.acts.includes(row.site.action.id)));
  for(let tries=0;tries<6 && list.length;tries++){
    const index=weight(guest.random,list);
    if(index<0)return null;
    const {site}=list.splice(index,1)[0];
    if(site.seat && !guestSeatFree(visit,site))continue;
    for(const point of [...site.approach].sort((a,b)=>gap(a,actor)-gap(b,actor)).slice(0,3)){
      const walk=routeFrom(visit,actor,point,starts);
      if(walk)return {site,point,walk,directed:avoidHost};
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
function homeBagPoint(visit,focus){
  const c=Math.cos(focus.heading),s=Math.sin(focus.heading);
  for(const [x,z] of [[.54,.24],[-.54,.24],[.44,.51],[-.44,.51],[.58,.06],[-.58,.06]]){
    const point={x:focus.x+c*x+s*z,z:focus.z-s*x+c*z,heading:focus.heading+.24};
    if(free(visit,point,.44) && homeCanStand(visit,point,.17))return point;
  }
  return null;
}
function useFixture(guest,visit,actor,now) {
  const {site,point}=guest;
  guest.phase="using";
  guest.walk=null;
  guest.blockedSince=null;
  guest.until=now+site.action.ms;
  const cue=homeDecorationCue(site,homeMoment(guest.getWorldTime?.(now)));
  const play=site.action.id==="improv";
  const quiet=guest.persona==="quiet" || guest.persona==="daydreamer";
  if(play)guest.didImprov=true;
  const speak=cue && now-guest.state.spokenAt>=(quiet?35_000:24_000) && guest.random()<(play?.60:quiet?.25:.43);
  if(speak)guest.state.spokenAt=now;
  const focus=site.seat??{...point,heading:Math.atan2(site.target.x-point.x,site.target.z-point.z),seat:0};
  const handsBusy=play || site.seat || ["cook","prep","dishes","wipe","water","laundry","tinkering"].includes(site.action.id);
  const bagPoint=handsBusy?homeBagPoint(visit,focus):null;
  const homeRoutine={id:site.action.id,fixtureId:site.triggers,seatFixtureId:site.seat?site.fixtureId:null,ms:site.action.ms,
    ...(site.workPoint?{workPoint:site.workPoint}:{}),...(bagPoint?{bagPoint}:{}),
    ...(play?{clip:site.action.clip}:{}),
    ...(site.action.id==="watch" && visit.homeTvSettings?.get(site.triggers)===true?{screenAlreadyOn:true}:{})};
  return {...actorPatch(actor,{...focus,routine:"home_routine",homeRoutine}),cue:speak?cue:null};
}

export function clearHomeGuest(guest,visit,{detached=false}={}) {
  const fixtureId=guest?.site?.fixtureId;
  if(!fixtureId || visit?.homeGuestFixture!==fixtureId)return;
  visit.homeGuestFixture=null;
  if(detached && visit.homeStorageIntent?.fixtureId===fixtureId){
    const intent=visit.homeStorageIntent;
    visit.homeStorageIntent=null;
    intent.finish(false);
  }
}
function clearSite(guest,visit) {
  clearHomeGuest(guest,visit);
  guest.site=null;guest.point=null;guest.directed=false;guest.directedRetry=false;
}
function guestStandPoint(visit,guest,actor){
  if(!actor.seat)return guest.point;
  if(!guest.site)return null;
  return [guest.point,...guest.site.approach].find(point=>point && free(visit,point,.55))??null;
}
function stopUsing(guest,visit,actor,now,complete=true,point=guestStandPoint(visit,guest,actor)) {
  if(!point) {
    // Never stand up inside a player who walked onto the approach while she
    // was seated. She may talk in place until an alternate step is clear.
    guest.until=now+450;
    guest.seatBlockedSince??=now;
    if(!guest.seatBlockedWarned && now-guest.seatBlockedSince>=2250){
      guest.seatBlockedWarned=true;
      if(guest.leaving)guest.notedExitWait=true;
      guest.state.spokenAt=now;
      return {kind:"note",cue:"home_notice_seat_space"};
    }
    return null;
  }
  guest.seatBlockedSince=null;
  if(complete && guest.site.action.id==="improv"){
    guest.followup=null;
    guest.state.nextAt=now+4500;
  }else if(complete){
    const action=guest.site.action;
    homeRoutineDone(guest.state,action,now,guest.random());
    // A short sequel gives occasional kitchen/sitting sequences a beginning
    // and an end. No need can chain forever or block the player's requests.
    guest.followup=guest.linked?null:homeFollowup(guest.state,action.id,guest.persona,guest.random(),guest.options);
    if(guest.followup)guest.state.nextAt=now+2750+900*guest.random();
  }else{
    guest.followup=null;
    guest.state.nextAt=now+11_000;
  }
  guest.linked=false;
  guest.phase="standing";
  guest.until=now+STEP_AWAY_MS;
  clearSite(guest,visit);
  return standing(actor,point);
}
function walkToFixture(guest,visit,actor,found,now) {
  Object.assign(guest,found,{phase:"walking",walkAt:now,blockedSince:null,directed:found.directed===true,directedRetry:false});
  visit.homeGuestFixture=found.site.fixtureId;
  if(!found.walk.track.length)return useFixture(guest,visit,actor,now);
  return standing(actor,actor);
}
function screenWentDark(guest,visit,actor,now){
  if(guest.phase==="walking"){
    clearSite(guest,visit);guest.phase="idle";guest.walk=null;guest.linked=false;guest.state.nextAt=now+3800;
    return standing(actor,actor);
  }
  // Don't get up and sit down again in order to switch activities.
  const preferred=guest.persona==="quiet" || guest.persona==="daydreamer"?"read":"relax";
  const next=[preferred,"relax"].map(id=>guest.options.find(s=>s.fixtureId===guest.site.fixtureId && s.action.id===id)).find(Boolean);
  if(!next)return stopUsing(guest,visit,actor,now,false);
  guest.site=next;
  guest.until=now+Math.min(next.action.ms,9200);
  const cue=now-guest.state.spokenAt>=16_000?"home_tv_off":null;
  if(cue)guest.state.spokenAt=now;
  const bagPoint=actor.homeRoutine?.bagPoint;
  return {...actorPatch(actor,{homeRoutine:{id:next.action.id,fixtureId:next.triggers,seatFixtureId:next.fixtureId,
    ms:guest.until-now,...(bagPoint?{bagPoint}:{})}}),cue};
}
export function homeGuestRequest(guest,visit,actor,key,now){
  if(!Object.hasOwn(HOME_REQUESTS,key) || !guest || !actor || guest.leaving ||
     guest.visitId!==visit?.visitId || !homeGuestAccess(visit,guest.doorId,guest.propertyId))
    return {problem:"home_request_unavailable"};
  if(visit.busy || guest.phase==="yielding" || guest.queued || now-guest.lastRequestAt<REQUEST_COOLDOWN_MS)
    return {problem:"home_request_wait"};
  if(key==="watch"){
    const screens=guest.options.filter(s=>s.action.id==="watch");
    if(screens.length && screens.every(s=>tvOff(visit,s)))return {problem:"home_request_tv_off"};
  }
  const request=HOME_REQUESTS[key];
  const current=guest.site?.action.id;
  if(current && request.acts.includes(current) && ["walking","using"].includes(guest.phase))
    return {problem:"home_request_already"};
  const from=guest.phase==="using" && actor.seat ? guestStandPoint(visit,guest,actor) : actor;
  if(!from)return {problem:"home_request_make_room"};
  const found=pickRoutine(guest,visit,from,request,true);
  if(!found)return {problem:"home_request_make_room"};
  guest.lastRequestAt=now;
  guest.followup=null;
  guest.linked=false;
  let update;
  if(guest.phase==="using" || guest.phase==="standing"){
    update=guest.phase==="using"?stopUsing(guest,visit,actor,now,false,from):null;
    guest.queued=found;
  }else{
    clearSite(guest,visit);
    update=walkToFixture(guest,visit,actor,found,now);
  }
  guest.state.spokenAt=now;
  const cue=key==="cook" && found.site.action.id==="prep"?"home_request_prep":request.cue;
  return {changed:update?.kind==="actor",cue};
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
    guest.phase="idle";guest.walk=null;guest.linked=false;guest.state.nextAt=now+7_500;
    return standing(actor,actor);
  }
  guest.state.nextAt=Math.max(guest.state.nextAt,now+3700);
  return null;
}
export function homeGuestLeave(guest,now) {
  if(!guest.leaving){
    guest.leaving=true;
    guest.leavingAt=now;
    guest.queued=null;
    guest.followup=null;
    guest.leaveDeadline=now+13_000;
  }
}

function exitWaitCue(guest,now){
  if(!guest.leaving || guest.notedExitWait || now-guest.leavingAt<2000)return null;
  guest.notedExitWait=true;
  return "home_exit_wait";
}

function finishYield(guest,visit,actor,now,ready) {
  const intent=visit.homeStorageIntent;
  guest.walk=null;
  guest.linked=false;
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
  if(guest.phase==="door_pause" && now>=guest.until)return {kind:"done",doorway:true};
  if(guest.leaving && (!actor || now>=guest.leaveDeadline))return actor?{kind:"done",timedOut:true}:{kind:"done"};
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
  if(guest.phase==="door_pause")return null;
  if(guest.leaving && guest.phase!=="departing"){
    if(guest.phase==="using"){
      if(now<guest.nextExitProbe)return null;
      guest.nextExitProbe=now+450;
      return stopUsing(guest,visit,actor,now,false);
    }
    if(guest.phase==="standing" && now<guest.until)return null;
    if(now<guest.nextExitProbe)return null;
    guest.nextExitProbe=now+620;
    clearSite(guest,visit);
    let walk=null;
    const starts=outwardStarts(visit,actor),exits=nearExit(visit,actor).slice(0,5);
    for(const point of exits){
      walk=routeFrom(visit,actor,point,starts);
      if(walk)break;
    }
    walk??=resumeExitFromWalk(visit,actor,guest.walk,exits);
    if(!walk){
      // A guest already standing over the doorway may use it as-is instead
      // of walking back through the host to reach another approach marker.
      const exit=interiorRoom(visit.type).exit;
      if(homeApproachNear(visit.type,actor,exit,Math.min(.62,exit.radius)) && homeCanStand(visit,actor)){
        guest.phase="door_pause";guest.until=now+460;
        return {...standing(actor,actor),cue:"home_goodbye"};
      }
      // Give one quiet clue when the player genuinely blocks every exit.
      const cue=exitWaitCue(guest,now);
      return cue?{kind:"actor",cue}:null;
    }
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
      if(!tvOff(visit,next.site) && free(visit,next.point) && (!next.site.seat || guestSeatFree(visit,next.site))){
        const walk=routeFrom(visit,actor,next.point,outwardStarts(visit,actor));
        if(walk)return walkToFixture(guest,visit,actor,{...next,walk},now);
      }
      return {...standing(actor,actor),problem:"home_request_make_room"};
    }
  }
  if(tvOff(visit,guest.site) && (guest.phase==="using" || guest.phase==="walking"))
    return screenWentDark(guest,visit,actor,now);
  const note=homeSeatNotice(guest,visit,actor,now);
  if(note)return note;
  if(guest.phase==="using"){
    const interrupted=guest.site.action.id==="improv" &&
      (gap(visit.position,actor)<guest.site.action.radius+.33 || gap(visit.position,actor)>4.15);
    return interrupted || now>=guest.until?stopUsing(guest,visit,actor,now,!interrupted):null;
  }
  if(guest.phase==="walking" || guest.phase==="departing"){
    const next=sampleDateWalk(guest.walk,now-guest.walkAt);
    const hostDistance=gap(visit.position,actor);
    const blocked=next && !free(visit,next,.60) &&
      (hostDistance>=.60 || gap(visit.position,next)<hostDistance-.005);
    if(blocked){
      guest.walkAt+=Math.min(160,elapsed);
      guest.blockedSince??=now;
      const stuck=now-guest.blockedSince;
      if(guest.directed && !guest.directedRetry && stuck>=650){
        guest.directedRetry=true;
        const walk=routeFrom(visit,actor,guest.point,outwardStarts(visit,actor));
        if(walk){guest.walk=walk;guest.walkAt=now;guest.blockedSince=null;return {kind:"pose",moving:false};}
      }
      if(stuck>(guest.phase==="departing"?720:1850)){
        const problem=guest.directed?"home_request_make_room":null;
        guest.phase="idle";guest.walk=null;guest.blockedSince=null;guest.linked=false;
        clearSite(guest,visit);guest.state.nextAt=now+3800;
        return {...standing(actor,actor),cue:exitWaitCue(guest,now),...(problem?{problem}:{})};
      }
      return {kind:"pose",moving:false};
    }
    guest.blockedSince=null;
    if(next?.moving){
      Object.assign(actor,{x:next.x,z:next.z,heading:next.heading});
      return {kind:"pose",moving:true};
    }
    if(guest.phase==="departing")return {kind:"done",doorway:true};
    if(!free(visit,guest.point,.63) || guest.site.seat && !guestSeatFree(visit,guest.site) ||
      guest.site.action.id==="improv" && !homeImprovClear(visit,guest.point,guest.site.action.radius)){
      const problem=guest.directed?"home_request_make_room":null;
      clearSite(guest,visit);guest.phase="idle";guest.state.nextAt=now+3800;
      return {...standing(actor,actor),...(problem?{problem}:{})};
    }
    return useFixture(guest,visit,actor,now);
  }
  if(now<guest.state.nextAt)return null;
  const follow=guest.followup;
  guest.followup=null;
  const linked=follow?pickRoutine(guest,visit,actor,{acts:[follow]}):null;
  guest.linked=Boolean(linked);
  const found=linked??maybeHomeImprov(guest,visit,actor,now,point=>routeFrom(visit,actor,point))??pickRoutine(guest,visit,actor);
  if(!found){guest.state.nextAt=now+5000+guest.random()*3200;return null;}
  return walkToFixture(guest,visit,actor,found,now);
}
