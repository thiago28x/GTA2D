import {isCompanionDress,wardrobeContact} from "../../shared/companion-wardrobe.js";

const fail=code=>({ok:false,code});
export const pgCompanionWardrobeMethods={
  async getCompanionOutfits(playerId){
    return this.sql`SELECT w.contact_id AS "contactId",w.outfit_id AS "outfitId"
      FROM companion_wardrobe_preferences w JOIN player_entitlements e
        ON (e.player_id,e.item_id)=(w.player_id,w.outfit_id)
      WHERE w.player_id=${playerId}`;
  },

  async transactCompanionWardrobe({playerId,propertyId,op,contactId,outfitId,revision,txId}){
    return this.sql.begin(async tx=>{
      // Serialize concurrent edits across homes and recheck the actual deed.
      const [player]=await tx`SELECT id FROM players WHERE id=${playerId} FOR UPDATE`;
      if(!player)return fail("PROPERTY_TOUR_READ_ONLY");
      const [deed]=await tx`SELECT id FROM owned_properties WHERE owner_player_id=${playerId}
        AND property_definition_id=${propertyId} AND housing_source IS NOT NULL FOR SHARE`;
      if(!deed)return fail("PROPERTY_TOUR_READ_ONLY");
      const grants=await tx`SELECT item_id FROM player_entitlements WHERE player_id=${playerId} FOR SHARE`;
      const owned=grants.map(row=>row.item_id).filter(isCompanionDress);
      let idempotentReplay=false;
      if(op==="equip"){
        if(outfitId!==null && !owned.includes(outfitId))return fail("WARDROBE_LOCKED");
        const [contact]=await tx`SELECT npc_relationship_state_object(state) AS state FROM npc_relationships
          WHERE player_id=${playerId} AND npc_id=${contactId} FOR SHARE`;
        if(!wardrobeContact(contactId,contact?.state))return fail("WARDROBE_CONTACT");
        const [previous]=await tx`SELECT outfit_id,revision,last_request FROM companion_wardrobe_preferences
          WHERE player_id=${playerId} AND contact_id=${contactId} FOR UPDATE`;
        if(previous?.last_request===txId){
          if(previous.outfit_id!==outfitId || previous.revision!==revision+1)return fail("IDEMPOTENCY_CONFLICT");
          idempotentReplay=true;
        }else{
          if((previous?.revision??0)!==revision)return fail("WARDROBE_STALE");
          await tx`INSERT INTO companion_wardrobe_preferences (player_id,contact_id,outfit_id,revision,last_request)
            VALUES (${playerId},${contactId},${outfitId},${revision+1},${txId})
            ON CONFLICT(player_id,contact_id) DO UPDATE SET outfit_id=excluded.outfit_id,
              revision=excluded.revision,last_request=excluded.last_request,updated_at=now()`;
        }
      }else if(op!=="list")return fail("INVALID_TRANSACTION");
      const preferences=await tx`SELECT contact_id AS "contactId",outfit_id AS "outfitId",revision
        FROM companion_wardrobe_preferences WHERE player_id=${playerId}`;
      return {ok:true,owned,preferences,idempotentReplay};
    });
  },
};
