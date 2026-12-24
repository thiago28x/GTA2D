import {fridgeAt} from "./home-routines.js";
import {validFridgeOperation} from "./home-storage.js";

const deny=code=>({ok:false,code});
const SPACE_WAIT_MS=2200;

function waitForGuestSpace(visit,fixtureId,now) {
  return new Promise(resolve=>{
    const finish=ready=>{clearTimeout(timer);resolve(ready);};
    const timer=setTimeout(()=>finish(false),SPACE_WAIT_MS);
    visit.homeStorageIntent={fixtureId,until:now+SPACE_WAIT_MS,finish};
  });
}

export async function interactHomeFridge(store,player,visit,message,now=Date.now()) {
  if(player.isImpersonation || visit.propertyAccess!=="owner" || visit.property?.access!=="owner" || !visit.property.id)
    return deny("FRIDGE_OWNERS_ONLY");
  if(player.vehicleId!=null || player.pendingRespawn || player.storyFreeze)return deny("FRIDGE_UNAVAILABLE");
  const fixture=fridgeAt(visit.type,visit.position);
  if(!fixture)return deny("FRIDGE_TOO_FAR");
  const request={playerId:player.id,propertyId:visit.property.id,op:message.op,itemId:message.itemId,txId:message.txId};
  if(!validFridgeOperation(request))return deny("INVALID_TRANSACTION");
  if(visit.busy || now-(player.lastTransactAt||0)<260)return deny("RATE_LIMITED");
  if(typeof store?.transactHomeFridge!=="function")return deny("FRIDGE_UNAVAILABLE");
  player.lastTransactAt=now;
  visit.busy=true;
  visit.homeStorageFixture=fixture.fixtureId;
  try{
    if(visit.homeGuestFixture===fixture.fixtureId && !await waitForGuestSpace(visit,fixture.fixtureId,now))
      return deny("FRIDGE_IN_USE");
    if(player.interior!==visit || fridgeAt(visit.type,visit.position)?.fixtureId!==fixture.fixtureId)return deny("FRIDGE_TOO_FAR");
    if(player.departing || player.vehicleId!=null || player.pendingRespawn || player.storyFreeze)return deny("FRIDGE_UNAVAILABLE");
    return {...await store.transactHomeFridge(request),fixtureId:fixture.fixtureId};
  }catch(error){
    console.warn("Home fridge transaction failed",error);
    return deny("TX_FAILED");
  }finally{
    visit.homeStorageIntent=null;
    visit.busy=false;
    if(visit.homeStorageFixture===fixture.fixtureId)visit.homeStorageFixture=null;
  }
}
