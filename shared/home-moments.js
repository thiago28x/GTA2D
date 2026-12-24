import {homeCanStand,homeSharesSight} from "./home-routines.js";
import {interiorRoom,isHomeInterior} from "./interiors.js";
import {NPC_EMOTE_BY_ID} from "./npc-emote-catalog.js";

const scene=(clip,cue,radius)=>Object.freeze({id:"improv",clip,cue,radius,ms:NPC_EMOTE_BY_ID[clip].duration*1000});
const style=(chance,...options)=>Object.freeze({chance,options:Object.freeze(options)});
export const HOME_PLAYFUL_MOMENTS=Object.freeze({
  carnival:style(.37,scene("robot","home_moment_robot",1.06),scene("sass","home_moment_sass",.83)),
  crateDigger:style(.31,scene("guitar","home_moment_guitar",1.00),scene("chuckle","home_moment_rehearsal",.73)),
  competitor:style(.24,scene("flex","home_moment_flex",1.12),scene("clap","home_moment_clap",.92)),
});
const usableRoles=new Set(["living","lanai","porch"]);
const outfitClearance=.72;
const spotCache=new Map(),empty=Object.freeze([]);

export function homeLoungeSpots(type){
  if(!isHomeInterior(type))return empty;
  if(spotCache.has(type))return spotCache.get(type);
  const room=interiorRoom(type),visit={type,obstacles:room.colliders,cast:[]};
  const spots=[];
  for(const floor of room.floors){
    if(!usableRoles.has(floor.room??floor.role))continue;
    const h=floor.heading??0,c=Math.cos(h),s=Math.sin(h);
    for(const dx of [0,-.30,.30,-.16,.16])for(const dz of [0,-.30,.30,-.16,.16]){
      const a=dx*floor.w,b=dz*floor.d;
      const point={x:floor.x+c*a+s*b,z:floor.z-s*a+c*b};
      if(homeCanStand(visit,point,outfitClearance) && !spots.some(other=>gap(other,point)<.39))
        spots.push(Object.freeze(point));
    }
  }
  const result=Object.freeze(spots);
  spotCache.set(type,result);
  return result;
}
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function homeImprovClear(visit,point,radius=outfitClearance){
  const host=visit.position;
  const space=gap(host,point);
  return space>=radius+.42 && space<=3.70 && homeCanStand(visit,point,radius) &&
    homeSharesSight(visit.type,point,host);
}

// Called between actual routines, never as a background frame chore. The
// host can move away during the walk, in which case the bit simply stops.
export function maybeHomeImprov(guest,visit,actor,now,walkTo){
  const scene=HOME_PLAYFUL_MOMENTS[guest.persona];
  if(!Object.hasOwn(HOME_PLAYFUL_MOMENTS,guest.persona) || guest.didImprov || guest.improvProbes>=3 || now<guest.nextImprovAt ||
      guest.state.recent.length<2 || gap(actor,visit.position)>4.8)return null;
  guest.improvProbes++;
  guest.nextImprovAt=now+49_000+guest.random()*8_000;
  if(guest.random()>scene.chance)return null;
  const nearby=homeLoungeSpots(visit.type).filter(point=>gap(point,actor)<4.4 && homeImprovClear(visit,point))
    .sort((a,b)=>gap(a,actor)-gap(b,actor));
  for(const act of scene.options){
    for(const point of nearby.filter(p=>homeImprovClear(visit,p,act.radius)).slice(0,3)){
      const walk=walkTo(point);
      if(walk && walk.ms<5600)return {point,walk,site:{fixtureId:null,triggers:null,target:visit.position,
        approach:[point],action:act}};
    }
  }
  return null;
}

export function homeDecorationCue(site,moment){
  const id=site.action.id;
  if(id==="read" && site.litCorner && moment==="quiet")return "home_notice_lamplight";
  if(id==="relax" && site.fixtureType==="entryBench")return "home_notice_entry";
  if(id==="admire" && site.fixtureType==="boatingBoard")return "home_notice_boats";
  return site.action.cue??null;
}

export function homeSeatNotice(guest,visit,actor,now){
  if(guest.noticedSeat || ["sleep","shower","toilet","washFace"].includes(actor.homeRoutine?.id))return null;
  // Notice a player actually settling on the furniture, not just crossing
  // the sofa marker. This never cancels a book or other ongoing routine.
  const seat=visit.hostSeat;
  if(seat!==guest.seenSeat){guest.seenSeat=seat;guest.nextSeatProbe=now+3300;}
  if(!seat || now<guest.nextSeatProbe || now-guest.state.spokenAt<25_000 ||
    !(guest.phase==="idle" || guest.phase==="using" && Boolean(actor.seat)))return null;
  guest.nextSeatProbe=now+1300;
  const space=gap(seat,actor);
  if(space<.90 || space>3.4 || !homeSharesSight(visit.type,seat,actor))return null;
  guest.noticedSeat=true;
  if(guest.random()>(guest.persona==="quiet" || guest.persona==="daydreamer" ? .63 : .45))return null;
  guest.state.spokenAt=now;
  return {kind:"note",cue:"home_notice_seat"};
}
