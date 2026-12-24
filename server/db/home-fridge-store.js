import {
  validFridgeOperation,fridgeReceiptKey,fridgeReason,fridgeReceiptMatches,homeFridgeSnapshot,planFridgeTransfer,
} from "../../shared/home-storage.js";

const deny=code=>({ok:false,code});
export const pgFridgeMethods={
  async transactHomeFridge(request) {
    if(!validFridgeOperation(request))return deny("INVALID_TRANSACTION");
    const {playerId,propertyId,op,itemId}=request;
    return this.sql.begin(async tx=>{
      // The normal wallet/bag store takes this same row lock first. Pickups,
      // sales and fridge moves cannot overwrite each other's quantities.
      const [owner]=await tx`SELECT id FROM players WHERE id=${playerId} FOR UPDATE`;
      if(!owner)return deny("FRIDGE_OWNERS_ONLY");
      const [deed]=await tx`SELECT id FROM owned_properties
        WHERE owner_player_id=${playerId} AND property_definition_id=${propertyId}
          AND housing_source IS NOT NULL FOR UPDATE`;
      if(!deed)return deny("FRIDGE_OWNERS_ONLY");

      const bag=await tx`SELECT item_id AS "itemId",quantity FROM inventory_items WHERE player_id=${playerId} AND quantity>0`;
      const stored=await tx`SELECT item_id AS "itemId",quantity FROM home_fridge_items WHERE deed_id=${deed.id}`;
      if(op==="list")return homeFridgeSnapshot(bag,stored);
      const key=fridgeReceiptKey(request);
      const [saved]=await tx`SELECT player_id AS "playerId",item_id AS "itemId",reason,meta FROM economy_ledger WHERE idempotency_key=${key}`;
      if(saved)return fridgeReceiptMatches(saved,request,deed.id) ? homeFridgeSnapshot(bag,stored,itemId,true) : deny("IDEMPOTENCY_CONFLICT");
      const plan=planFridgeTransfer(bag,stored,request);
      if(!plan.ok)return plan;
      await tx`INSERT INTO inventory_items (player_id,item_id,quantity,updated_at)
        VALUES (${playerId},${itemId},${plan.bagQty},NOW()) ON CONFLICT(player_id,item_id)
        DO UPDATE SET quantity=EXCLUDED.quantity,updated_at=NOW()`;
      if(plan.storedQty===0)await tx`DELETE FROM home_fridge_items WHERE deed_id=${deed.id} AND item_id=${itemId}`;
      else await tx`INSERT INTO home_fridge_items (deed_id,item_id,quantity)
        VALUES (${deed.id},${itemId},${plan.storedQty}) ON CONFLICT(deed_id,item_id)
        DO UPDATE SET quantity=EXCLUDED.quantity,updated_at=NOW()`;
      const meta=JSON.stringify({deedId:deed.id,propertyId});
      await tx`INSERT INTO economy_ledger (player_id,idempotency_key,delta_money,item_id,delta_qty,reason,meta)
        VALUES (${playerId},${key},0,${itemId},${plan.deltaQty},${fridgeReason(op)},${meta}::text::jsonb)`;
      return homeFridgeSnapshot(plan.nextBag,plan.nextStored,itemId);
    });
  },
};
