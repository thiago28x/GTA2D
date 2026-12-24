import {homePropSpec,isHomeTelevision} from "./home-prop-catalog.js";
import {homeApproachNear,homeCanStand,homeFixtureId} from "./home-routines.js";
import {interiorRoom,isHomeInterior} from "./interiors.js";

export const HOME_TV_ACTION="home_tv";
const roomTelevisions=new Map(),empty=Object.freeze([]);
const deny=code=>({ok:false,code});

export function homeTelevisions(type){
  if(!isHomeInterior(type))return empty;
  if(roomTelevisions.has(type))return roomTelevisions.get(type);
  const room=interiorRoom(type),visit={type,obstacles:room.colliders,cast:[]},result=[];
  for(const [i,placement] of room.props.entries()){
    if(!isHomeTelevision(placement.type))continue;
    const p=homePropSpec(placement),h=p.heading??0,c=Math.cos(h),s=Math.sin(h),points=[];
    // Stand by the real controls or a clear front corner, not through the
    // back of the cabinet or on the other side of a partition.
    const mount=(x,z)=>{
      const point={x:p.x+c*x+s*z,z:p.z-s*x+c*z};
      if(homeCanStand(visit,point,.32) && !points.some(a=>Math.hypot(a.x-point.x,a.z-point.z)<.11))
        points.push(Object.freeze(point));
    };
    for(const x of [0,-.28,.28,-.46,.46])mount(x,p.d*.5+.37);
    if(!points.length)for(const side of [-1,1])mount(side*(p.w*.5+.34),p.d*.40);
    if(points.length)result.push(Object.freeze({fixtureId:homeFixtureId(i),placement,approach:Object.freeze(points)}));
  }
  const all=Object.freeze(result);
  roomTelevisions.set(type,all);
  return all;
}

export function homeTelevisionAt(type,position){
  let best=null,dist=Infinity;
  for(const tv of homeTelevisions(type))for(const point of tv.approach){
    if(!homeApproachNear(type,position,point,.54))continue;
    const d=Math.hypot(position.x-point.x,position.z-point.z);
    if(d<dist){best=tv;dist=d;}
  }
  return best;
}

// Atmosphere, not a save or an economy mutation. Repeating an explicit set
// is harmless if the client misses the original acknowledgement.
export function setHomeTelevision(player,visit,{enabled,fixtureId,txId}){
  if(player.isImpersonation || visit.propertyAccess!=="owner" || visit.property?.access!=="owner")
    return deny("HOME_TV_OWNERS_ONLY");
  const mission=player.missions?.runner?.run?.status;
  if(visit.busy || player.vehicleId!=null || player.pendingRespawn || player.storyFreeze ||
      mission==="active" || mission==="reward_pending")return deny("HOME_TV_UNAVAILABLE");
  if(typeof enabled!=="boolean" || typeof txId!=="string" || !/^[\w-]{8,64}$/.test(txId))
    return deny("INVALID_TRANSACTION");
  const actual=homeTelevisionAt(visit.type,visit.position);
  if(!actual || fixtureId!==actual.fixtureId)return deny("HOME_TV_TOO_FAR");
  (visit.homeTvSettings??=new Map()).set(fixtureId,enabled);
  return {ok:true,fixtureId,enabled};
}
