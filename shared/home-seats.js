import {interiorRoom,isHomeInterior} from "./interiors.js";
import {homePropSpec} from "./home-prop-catalog.js";
import {homeCanStand,homeFurnitureSites,homeApproachNear} from "./home-routines.js";

export const HOME_SEAT_ACTION="home_seat";
export const HOME_PAIRED_SEAT_GAP=.82;
const cache=new Map();
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export function homePlayerSeats(type) {
  if(!isHomeInterior(type))return [];
  if(cache.has(type))return cache.get(type);
  const room=interiorRoom(type),view={type,obstacles:room.colliders,cast:[]};
  const result=[];
  for(const site of homeFurnitureSites(type)){
    if(site.action.id!=="relax" || !site.seat)continue;
    // Use the same audited approach and cushion as the NPC rig. A separate
    // authored chair or bench can host a second actor; narrow sofas are
    // intentionally not split into clashing two-player seats.
    const placement=room.props[Number(site.fixtureId.split(":")[1])];
    const prop=homePropSpec(placement);
    if(!prop)continue;
    const approach=site.approach.filter(point=>homeCanStand(view,point,.32));
    if(!approach.length)continue;
    result.push(Object.freeze({id:site.fixtureId+":seat",fixtureId:site.fixtureId,
      ...site.seat,approach:Object.freeze(approach)}));
  }
  const slots=Object.freeze(result);
  cache.set(type,slots);
  return slots;
}

export function homeSeatAt(type,position,{guestFixture=null,cast=[]}={}){
  let best=null,score=Infinity;
  for(const slot of homePlayerSeats(type)){
    if(guestFixture===slot.fixtureId)continue;
    if(cast.some(actor=>actor.seat && distance(actor,slot)<HOME_PAIRED_SEAT_GAP-.012))continue;
    for(const point of slot.approach){
      if(!homeApproachNear(type,position,point,.60))continue;
      const rank=distance(position,point);
      if(rank<score){score=rank;best={id:slot.id,fixtureId:slot.fixtureId,
        x:slot.x,z:slot.z,seat:slot.seat,fit:slot.fit,heading:slot.heading,approach:point};}
    }
  }
  return best;
}
