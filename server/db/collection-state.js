import { initialCollection, spendCollection, collectionReplay, sanitizeCollection } from "../../shared/collection-state.js";
import { bagStackSize } from "../../shared/collecting-bag.js";

function response(state, inventory, ok) {
  const rows = Object.entries(inventory).filter(([id,n])=>bagStackSize(id) && n>0)
    .map(([itemId,quantity])=>({itemId,quantity}));
  return { ok, collection:state, bagInventory:rows };
}

export const memoryProgress = {
  readCollection(id) {
    const player = this.players.get(id);
    return player.collection ??= initialCollection(Object.fromEntries(this.inventory.get(id) ?? []),
      [...(this.flags.get(id) ?? [])].some(k=>k.startsWith("collectible:")));
  },
  async collectionAction(id, request) {
    if (!this.players.has(id)) return {ok:false};
    const state = this.readCollection(id);
    const inventory = Object.fromEntries(this.inventory.get(id) ?? []);
    const change = spendCollection(state, inventory, request);
    if (!change) return response(state,inventory,collectionReplay(state,request));
    this.players.get(id).collection = change.state;
    this.inventory.set(id,new Map(Object.entries(change.inventory).filter(([,n])=>n>0)));
    return response(change.state, change.inventory,true);
  },
};

export async function saveCollection(tx,id,state) {
  await tx`INSERT INTO player_flags(player_id,flag_key,value) VALUES(${id},'collection:v1',${JSON.stringify(state)}::text::jsonb)
    ON CONFLICT(player_id,flag_key) DO UPDATE SET value=EXCLUDED.value`;
}

// Caller holds the player row lock, also used by pickup and shop grants.
export async function loadCollection(tx,id,rows) {
  const [saved] = await tx`SELECT value FROM player_flags WHERE player_id=${id} AND flag_key='collection:v1'`;
  const parsed=sanitizeCollection(saved?.value);
  if (parsed) return parsed;
  const [flag] = await tx`SELECT 1 FROM player_flags WHERE player_id=${id} AND flag_key LIKE 'collectible:%' LIMIT 1`;
  const initial=initialCollection(Object.fromEntries(rows.map(r=>[r.itemId,Number(r.quantity)])),Boolean(flag));
  await saveCollection(tx,id,initial);
  return initial;
}

export const pgProgress = {
  async readCollection(id) {
    return (await this.collectionAction(id, null)).collection;
  },
  async collectionAction(id,request) {
    return this.sql.begin(async tx=>{
      const [player] = await tx`SELECT id FROM players WHERE id=${id} FOR UPDATE`;
      if (!player) return {ok:false};
      const rows = await tx`SELECT item_id AS "itemId",quantity FROM inventory_items WHERE player_id=${id} AND quantity>0`;
      const state = await loadCollection(tx,id,rows);
      const inventory = Object.fromEntries(rows.map(r=>[r.itemId,Number(r.quantity)]));
      const change = spendCollection(state,inventory,request);
      if (!change) return response(state,inventory,collectionReplay(state,request));
      for (const [key,n] of Object.entries(change.inventory)) {
        if (inventory[key] !== n) await tx`UPDATE inventory_items SET quantity=${n},updated_at=NOW()
          WHERE player_id=${id} AND item_id=${key}`;
      }
      await saveCollection(tx,id,change.state);
      return response(change.state,change.inventory,true);
    });
  },
};
