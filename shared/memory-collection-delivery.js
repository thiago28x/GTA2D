// Both server memory store and browser solo economy use the same atomic
// synchronous state machine. No awaits between wallet, bag and ledger updates.
import { collectionProgressState,collectionSnapshot,validCollectionRequest,collectionReceiptMatches,
  planCollectionDelivery,collectionDeliveryKey,deliveryReason,deliveryResult,isCollectionItem } from "./collection-delivery.js";
import {recordEconomyStats} from "./player-stats.js";

const fail=code=>({ok:false,code,error:code});
function known(store,playerId) {
  const inventory=[...(store.inventory.get(playerId)??new Map())].filter(([,qty])=>qty>0).map(([id])=>id);
  const ledger=[...store.ledger.values()].filter(row=>row.playerId===playerId&&row.deltaQty>0)
    .map(row=>row.itemId);
  return [...inventory,...ledger].filter(isCollectionItem);
}
function readState(store,playerId){return collectionProgressState(store.collectionProgress?.get(playerId));}
function writeState(store,playerId,state){(store.collectionProgress??=new Map()).set(playerId,state);}

export const memoryCollectionDeliveryMethods={
  async getCollectionProgress(playerId="solo"){
    return collectionSnapshot(readState(this,playerId),known(this,playerId));
  },
  async recordCollectionDiscovery(playerId,itemId){
    if(!this.players.has(playerId)||!isCollectionItem(itemId))return fail("UNKNOWN_COLLECTION_ITEM");
    const state=readState(this,playerId);
    if(!state.discoveries.includes(itemId))state.discoveries.push(itemId);
    writeState(this,playerId,state);
    return {ok:true,collection:collectionSnapshot(state,known(this,playerId))};
  },
  async applyCollectionDelivery(request){
    request={qty:1,...request};
    if(!validCollectionRequest(request))return fail("INVALID_TRANSACTION");
    const {playerId,itemId}=request, player=this.players.get(playerId);
    if(!player)return fail("PLAYER_NOT_FOUND");
    const state=readState(this,playerId), inv=this.inventory.get(playerId)??new Map(), quantity=inv.get(itemId)??0;
    const key=collectionDeliveryKey(request), prior=this.ledger.get(key);
    if(prior){
      const receipt=collectionReceiptMatches(prior,request);
      if(!receipt)return fail("IDEMPOTENCY_CONFLICT");
      return deliveryResult(request,{money:player.money,itemQuantity:quantity,state,receipt},known(this,playerId),true);
    }
    const plan=planCollectionDelivery(request,state,player.money,quantity);
    if(!plan.ok)return plan;
    player.money=plan.money;
    if(plan.itemQuantity>0)inv.set(itemId,plan.itemQuantity);else inv.delete(itemId);
    this.inventory.set(playerId,inv);
    writeState(this,playerId,plan.state);
    recordEconomyStats(player,{deltaMoney:plan.receipt.cash});
    this.ledger.set(key,{playerId,itemId,reason:deliveryReason(request.action),idempotencyKey:key,
      deltaMoney:plan.receipt.cash,deltaQty:plan.deltaQty,createdAt:Date.now(),meta:{receipt:plan.receipt}});
    return deliveryResult(request,plan,known(this,playerId));
  },
};
