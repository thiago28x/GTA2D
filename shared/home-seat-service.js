import {homeSeatAt} from "./home-seats.js";
import {homeRoute} from "./home-routines.js";

const fail=code=>({ok:false,code});
export function interactHomeSeat(player,visit,message) {
  if(player.isImpersonation || visit.propertyAccess!=="owner" || visit.property?.access!=="owner")
    return fail("HOME_SEAT_OWNERS_ONLY");
  const {op,txId}=message;
  if((op!=="sit" && op!=="stand") || typeof txId!=="string" || !/^[\w-]{8,64}$/.test(txId))
    return fail("INVALID_TRANSACTION");
  if(op==="stand"){visit.hostSeat=null;return {ok:true,seat:null};}
  const missionStatus=player.missions?.runner?.run?.status;
  if(missionStatus==="active" || missionStatus==="reward_pending" || visit.busy || player.pendingRespawn || player.storyFreeze || player.vehicleId!=null)
    return fail("HOME_SEAT_UNAVAILABLE");
  const seat=homeSeatAt(visit.type,visit.position,{guestFixture:visit.homeGuestFixture,cast:visit.cast});
  if(!seat)return fail("HOME_SEAT_UNAVAILABLE");
  const path=homeRoute(visit,visit.position,seat.approach);
  if(!path)return fail("HOME_SEAT_UNAVAILABLE");
  let current=visit.position,length=0;
  for(const point of path){length+=Math.hypot(point.x-current.x,point.z-current.z);current=point;}
  if(length>1.05)return fail("HOME_SEAT_UNAVAILABLE");
  visit.hostSeat=seat;
  return {ok:true,seat};
}
