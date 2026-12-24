import {fridgeAt} from "./home-routines.js";
import {validFridgeOperation} from "./home-storage.js";

const deny=code=>({ok:false,code});
export async function interactHomeFridge(store,player,visit,message,now=Date.now()) {
  if(player.isImpersonation || visit.propertyAccess!=="owner" || visit.property?.access!=="owner" || !visit.property.id)
    return deny("FRIDGE_OWNERS_ONLY");
  const fixture=fridgeAt(visit.type,visit.position);
  if(!fixture)return deny("FRIDGE_TOO_FAR");
  const request={playerId:player.id,propertyId:visit.property.id,op:message.op,itemId:message.itemId,txId:message.txId};
  if(!validFridgeOperation(request))return deny("INVALID_TRANSACTION");
  if(visit.homeGuestFixture===fixture.fixtureId)return deny("FRIDGE_IN_USE");
  if(visit.busy || now-(player.lastTransactAt||0)<260)return deny("RATE_LIMITED");
  if(typeof store?.transactHomeFridge!=="function")return deny("FRIDGE_UNAVAILABLE");
  player.lastTransactAt=now;
  visit.busy=true;
  visit.homeStorageFixture=fixture.fixtureId;
  try{
    return {...await store.transactHomeFridge(request),fixtureId:fixture.fixtureId};
  }catch(error){
    console.warn("Home fridge transaction failed",error);
    return deny("TX_FAILED");
  }finally{
    visit.busy=false;
    if(visit.homeStorageFixture===fixture.fixtureId)visit.homeStorageFixture=null;
  }
}
