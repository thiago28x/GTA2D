import { PLAYER_MODE,S2C,encodeMessage } from "./protocol.js";
import { collectionIndoorAt,collectionOutdoorAt } from "./collection-interaction.js";
import { storageFindsForVisit,storageFindInRange,storageFindWindow } from "./collection-storage-finds.js";


export function collectionResult(player,result,message){
  const packet={...result,type:S2C.PLAYER_EVENT,event:"collection_result",op:message.op,nonce:message.nonce,
    money:player.money,hp:player.law?.hp};
  try{player.sendFn(encodeMessage(packet));}catch{}
  return result;
}
export function collectionVisitDrops(player,visit,now=Date.now()){
  return storageFindsForVisit(visit,now,player.collectionStorageClaims??new Set());
}
export async function collectionProgress(store,player){
  return await store.getCollectionProgress?.(player.id)??null;
}
export async function handleCollectionAction(room,player,message){
  const fail=code=>({ok:false,code});
  if(!player||player.departing||player.pendingRespawn||player.storyFreeze||player.mode!==PLAYER_MODE.ON_FOOT||player.vehicleId!=null)return fail("UNAVAILABLE");
  if(typeof message.nonce!=="string"||!message.nonce||message.nonce.length>64)return fail("INVALID_TRANSACTION");
  const visit=player.interior;
  if(visit&&message.visitId!==visit.visitId)return fail("STALE_VISIT");
  if(visit?.propertyAccess==="tour")return fail("PROPERTY_TOUR_READ_ONLY");
  if(message.op==="list")return {ok:true,collection:await collectionProgress(room.store,player)};
  if(message.op==="storage"){
    if(!visit)return fail("NOT_INSIDE");
    const drop=(visit.collectionDrops??[]).find(d=>d.id===message.dropId);
    if(!drop)return fail("UNAVAILABLE");
    if(drop.window!==storageFindWindow(Date.now()))return fail("UNAVAILABLE");
    if(!storageFindInRange(drop,visit.position,visit.obstacles))return fail("TOO_FAR");
    const flag=`collection-storage:${drop.id}`;
    if(player.collectionStorageClaims?.has(flag))return fail("UNAVAILABLE");
    const tx=await room.store.applyEconomyTx({playerId:player.id,idempotencyKey:`storage-pickup:${player.id}:${drop.id}`,itemId:drop.itemId,deltaQty:1,reason:"pickup_storage"});
    if(!tx.ok)return fail(tx.error||"TX_FAILED");
    player.collectionStorageClaims??=new Set();player.collectionStorageClaims.add(flag);
    await room.store.setPlayerFlag?.(player.id,flag);
    await room.store.recordCollectionDiscovery?.(player.id,drop.itemId);
    visit.collectionDrops=visit.collectionDrops.filter(d=>d.id!==drop.id);
    return {ok:true,itemId:drop.itemId,itemQuantity:tx.itemQuantity,dropId:drop.id,collection:await collectionProgress(room.store,player),idempotentReplay:tx.idempotentReplay};
  }
  if(message.op==="photo"||message.op==="fishStart"||message.op==="fishFinish"){
    if(visit||!room.collectionWildlife)return fail("UNAVAILABLE");
    if(message.op==="fishStart"){const now=Date.now();return {...room.collectionWildlife.startFishing(player,message.siteId,now),serverNow:now};}
    const photo=message.op==="photo";
    const target=photo?room.collectionWildlife.photoTarget(message.targetId,player,room.getWorldTime(),Date.now(),room.combat.time):room.collectionWildlife.finishFishing(player,message.token,Date.now());
    if(!target||(target.ok===false))return fail(target?.code??"UNAVAILABLE");
    const tx=await room.store.applyEconomyTx({playerId:player.id,idempotencyKey:photo?`wildlife-photo:${player.id}:${target.itemId}`:`fishing:${target.nonce}`,itemId:target.itemId,deltaQty:1,maxQty:photo?1:Infinity,reason:photo?"pickup_wildlife_photo":"pickup_fishing"});
    if(!tx.ok)return fail(tx.error||"TX_FAILED");
    await room.store.recordCollectionDiscovery?.(player.id,target.itemId);
    return {ok:true,itemId:target.itemId,itemQuantity:tx.itemQuantity,collection:await collectionProgress(room.store,player),idempotentReplay:tx.idempotentReplay};
  }
  if(message.op!=="deliver")return fail("UNKNOWN_TRANSACTION");
  const site=visit?collectionIndoorAt(visit.type,visit.position,message.sinkId):collectionOutdoorAt(room.collectionCollectors,player);
  if(!site||site.sinkId!==message.sinkId||(!visit&&site.id!==message.siteId))return fail("TOO_FAR");
  if(typeof room.store.applyCollectionDelivery!=="function")return fail("UNAVAILABLE");
  const result=await room.store.applyCollectionDelivery({playerId:player.id,nonce:message.nonce,sinkId:message.sinkId,itemId:message.itemId,qty:message.qty,action:message.action});
  if(result.ok){
    if(Number.isFinite(result.money))player.money=result.money;
    if(result.receipt?.heal&&!result.idempotentReplay)player.law.hp=Math.min(100,player.law.hp+result.receipt.heal);
  }
  return result;
}
