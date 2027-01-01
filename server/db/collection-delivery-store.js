import { COLLECTION_PROGRESS_KEY,collectionProgressState,collectionSnapshot,validCollectionRequest,
  collectionReceiptMatches,planCollectionDelivery,planCharismaXpAward,collectionDeliveryKey,deliveryReason,deliveryResult,isCollectionItem } from "../../shared/collection-delivery.js";

const fail=code=>({ok:false,code,error:code});
async function stateAt(tx,id,now){
  const [row]=await tx`SELECT value FROM player_flags WHERE player_id=${id} AND flag_key=${COLLECTION_PROGRESS_KEY}`;
  return collectionProgressState(row?.value,now);
}
async function writeState(tx,id,state){
  await tx`INSERT INTO player_flags(player_id,flag_key,value) VALUES(${id},${COLLECTION_PROGRESS_KEY},${JSON.stringify(state)}::text::jsonb)
    ON CONFLICT(player_id,flag_key) DO UPDATE SET value=EXCLUDED.value`;
}
async function known(tx,id){
  const rows=await tx`SELECT item_id FROM inventory_items WHERE player_id=${id} AND quantity>0
    UNION SELECT item_id FROM economy_ledger WHERE player_id=${id} AND delta_qty>0 AND item_id IS NOT NULL`;
  return rows.map(row=>row.item_id).filter(isCollectionItem);
}
const clock=async tx=>Number(new Date((await tx`SELECT clock_timestamp() AS now`)[0].now));

export const pgCollectionDeliveryMethods={
  async getCollectionProgress(playerId){
    return this.sql.begin(async tx=>{
      const state=await stateAt(tx,playerId,await clock(tx));
      return collectionSnapshot(state,await known(tx,playerId));
    });
  },
  async recordCollectionDiscovery(playerId,itemId){
    if(!isCollectionItem(itemId))return fail("UNKNOWN_COLLECTION_ITEM");
    return this.sql.begin(async tx=>{
      const [player]=await tx`SELECT id FROM players WHERE id=${playerId} FOR UPDATE`;
      if(!player)return fail("PLAYER_NOT_FOUND");
      const state=await stateAt(tx,playerId,await clock(tx));
      if(!state.discoveries.includes(itemId)){
        state.discoveries.push(itemId);await writeState(tx,playerId,state);
      }
      return {ok:true,collection:collectionSnapshot(state,await known(tx,playerId))};
    });
  },
  async awardCharismaXp(playerId, { npcId, actionValue, amount } = {}) {
    return this.sql.begin(async tx => {
      const [player] = await tx`SELECT id FROM players WHERE id=${playerId} FOR UPDATE`;
      if (!player) return fail("PLAYER_NOT_FOUND");
      const state = await stateAt(tx, playerId, await clock(tx));
      const planned = planCharismaXpAward(state, { npcId, actionValue, amount });
      if (planned.awarded > 0) await writeState(tx, playerId, planned.state);
      return { ok: true, awarded: planned.awarded, collection: collectionSnapshot(planned.state, await known(tx, playerId)) };
    });
  },
  async applyCollectionDelivery(request){
    request={qty:1,...request};
    if(!validCollectionRequest(request))return fail("INVALID_TRANSACTION");
    const {playerId,itemId}=request,key=collectionDeliveryKey(request);
    return this.sql.begin(async tx=>{
      // Same lock order as existing pickup, wallet and home-fridge stores.
      const [player]=await tx`SELECT money FROM players WHERE id=${playerId} FOR UPDATE`;
      if(!player)return fail("PLAYER_NOT_FOUND");
      const state=await stateAt(tx,playerId,await clock(tx));
      const [item]=await tx`SELECT quantity FROM inventory_items WHERE player_id=${playerId} AND item_id=${itemId}`;
      const quantity=Number(item?.quantity??0),money=Number(player.money);
      const [prior]=await tx`SELECT player_id AS "playerId",reason,meta FROM economy_ledger WHERE idempotency_key=${key}`;
      if(prior){
        const receipt=collectionReceiptMatches(prior,request);
        if(!receipt)return fail("IDEMPOTENCY_CONFLICT");
        return deliveryResult(request,{money,itemQuantity:quantity,state,receipt},await known(tx,playerId),true);
      }
      const plan=planCollectionDelivery(request,state,money,quantity);
      if(!plan.ok)return plan;
      await tx`INSERT INTO inventory_items(player_id,item_id,quantity,updated_at) VALUES(${playerId},${itemId},${plan.itemQuantity},NOW())
        ON CONFLICT(player_id,item_id) DO UPDATE SET quantity=EXCLUDED.quantity,updated_at=NOW()`;
      const cash=plan.receipt.cash;
      await tx`UPDATE players SET money=${plan.money},stats=CASE
        WHEN ${cash}>0 THEN stats || jsonb_build_object('cashEarned',COALESCE((stats->>'cashEarned')::bigint,0)+${cash}::bigint,
          'biggestPayout',GREATEST(COALESCE((stats->>'biggestPayout')::bigint,0),${cash}::bigint))
        WHEN ${cash}<0 THEN stats || jsonb_build_object('cashSpent',COALESCE((stats->>'cashSpent')::bigint,0)-${cash}::bigint)
        ELSE stats END,updated_at=NOW() WHERE id=${playerId}`;
      await writeState(tx,playerId,plan.state);
      await tx`INSERT INTO economy_ledger(player_id,idempotency_key,delta_money,item_id,delta_qty,reason,meta)
        VALUES(${playerId},${key},${cash},${itemId},${plan.deltaQty},${deliveryReason(request.action)},${JSON.stringify({receipt:plan.receipt})}::text::jsonb)`;
      return deliveryResult(request,plan,await known(tx,playerId));
    });
  },
};
