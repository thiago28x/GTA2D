import { loadCollection, saveCollection } from "./collection-state.js";
import { recordFind } from "../../shared/collection-state.js";
// Durable golden-flamingo claim. Flag #N, milestone, wallet and receipt are
// committed together; a transaction failure leaves the item claimable.
import { COLLECTIBLE_MILESTONES, COLLECTIBLE_REWARD } from "../../shared/pickups.js";
import { collectingGrantAllowed } from "../../shared/collecting-bag.js";
import { validWalletBalance, validInventoryQuantity } from "../../shared/economy-validation.js";

const prefix = "collectible:";
const valid = key => typeof key === "string" && key.startsWith(prefix) && key.length <= 500;
const keyFor=(playerId,flagKey)=>`collectible:${playerId}:${flagKey}`;
const amountFor=count=>COLLECTIBLE_REWARD+(COLLECTIBLE_MILESTONES[count]||0);
const flamingoItem="goldenFlamingo",reason="collectible_flamingo";
const validDrop=(id,flag)=>typeof id==="string"&&id.startsWith("wildfind:")&&id.length<=100&&valid(flag)&&flag.endsWith(":back");
const replay=(prior,playerId,money,quantity)=>prior.playerId===playerId&&prior.itemId===flamingoItem&&prior.reason===reason ?
  {ok:true,money,itemQuantity:quantity,amount:Number(prior.deltaMoney),rewardFlag:prior.meta?.rewarded?prior.meta.collectibleId:null} :
  {ok:false,error:"IDEMPOTENCY_CONFLICT"};

export const memoryCollectibleMethods = {
  async claimYardFlamingo(playerId,id,flagKey){
    if(!validDrop(id,flagKey))return{ok:false,error:"UNKNOWN_PICKUP"};
    const player=this.players.get(playerId);
    if(!player)return{ok:false,error:"PLAYER_NOT_FOUND"};
    const inv=this.inventory.get(playerId)??new Map(),quantity=inv.get(flamingoItem)??0;
    const prior=this.ledger.get(id);
    if(prior)return {...replay(prior,playerId,player.money,quantity),collection:this.readCollection(playerId)};
    const progress=this.readCollection(playerId);
    if(!collectingGrantAllowed([...inv].map(([itemId,quantity])=>({itemId,quantity})),flamingoItem,1,"pickup_collecting",progress.ranks))return{ok:false,error:"BAG_FULL"};
    const flags=this.flags.get(playerId)??new Set();
    const first=!flags.has(flagKey);
    const collection=recordFind(progress,flamingoItem,Date.now(),{firstFlamingoMilestone:first});
    if(!collection)return{ok:false,error:"WINDOW_LIMIT"};
    const amount=first?amountFor([...flags].filter(key=>key.startsWith(prefix)).length+1):0;
    if(!validWalletBalance(player.money)||!validWalletBalance(player.money+amount)||!validInventoryQuantity(quantity+1))return{ok:false,error:"INVALID_TRANSACTION"};
    if(first){
      flags.add(flagKey);this.flags.set(playerId,flags);
      const stats=player.stats??={};
      stats.cashEarned=(stats.cashEarned||0)+amount;
      stats.biggestPayout=Math.max(stats.biggestPayout||0,amount);
      stats.flamingosCollected=(stats.flamingosCollected||0)+1;
    }
    player.money+=amount;
    player.collection=collection;
    inv.set(flamingoItem,quantity+1);this.inventory.set(playerId,inv);
    this.ledger.set(id,{playerId,idempotencyKey:id,deltaMoney:amount,itemId:flamingoItem,deltaQty:1,
      reason,meta:{collectibleId:flagKey,rewarded:first,milestone:first?amount-COLLECTIBLE_REWARD:0},createdAt:Date.now()});
    return{ok:true,money:player.money,collection,itemQuantity:quantity+1,amount,rewardFlag:first?flagKey:null};
  },
  async claimCollectible(playerId,flagKey) {
    if(!valid(flagKey))return{ok:false,error:"UNKNOWN_PICKUP"};
    const player=this.players.get(playerId);
    if(!player)return{ok:false,error:"PLAYER_NOT_FOUND"};
    const flags=this.flags.get(playerId)??new Set();
    if(flags.has(flagKey))return{ok:true,alreadySet:true,money:player.money};
    // No await between flag/count and economy mutations in the memory backend.
    const count=[...flags].filter(key=>key.startsWith(prefix)).length+1;
    const idempotencyKey=keyFor(playerId,flagKey);
    const prior=this.ledger.get(idempotencyKey);
    if(prior) {
      flags.add(flagKey);
      this.flags.set(playerId,flags);
      return{ok:true,alreadySet:true,money:player.money};
    }
    const amount=amountFor(count);
    const milestone=amount-COLLECTIBLE_REWARD;
    const stats=player.stats??={};
    player.money+=amount;
    stats.cashEarned=(stats.cashEarned||0)+amount;
    stats.biggestPayout=Math.max(stats.biggestPayout||0,amount);
    stats.flamingosCollected=(stats.flamingosCollected||0)+1;
    flags.add(flagKey);
    this.flags.set(playerId,flags);
    this.ledger.set(idempotencyKey,{playerId,idempotencyKey,deltaMoney:amount,itemId:null,deltaQty:0,
      reason:"collectible_flamingo",meta:{collectibleId:flagKey,milestone},createdAt:Date.now()});
    return{ok:true,alreadySet:false,money:player.money,amount};
  },
};

export const pgCollectibleMethods = {
  async claimYardFlamingo(playerId,id,flagKey){
    if(!validDrop(id,flagKey))return{ok:false,error:"UNKNOWN_PICKUP"};
    return this.sql.begin(async tx=>{
      const [player]=await tx`SELECT money FROM players WHERE id=${playerId} FOR UPDATE`;
      if(!player)return{ok:false,error:"PLAYER_NOT_FOUND"};
      const money=Number(player.money);
      const bagRows=await tx`SELECT item_id AS "itemId",quantity FROM inventory_items WHERE player_id=${playerId} AND quantity>0`;
      const rows=bagRows.map(row=>({itemId:row.itemId,quantity:Number(row.quantity)}));
      const quantity=rows.find(row=>row.itemId===flamingoItem)?.quantity??0;
      const [prior]=await tx`SELECT player_id AS "playerId",item_id AS "itemId",reason,delta_money AS "deltaMoney",meta FROM economy_ledger WHERE idempotency_key=${id}`;
      if(prior)return {...replay(prior,playerId,money,quantity),collection:await loadCollection(tx,playerId,rows)};
      const progress=await loadCollection(tx,playerId,rows);
      if(!collectingGrantAllowed(rows,flamingoItem,1,"pickup_collecting",progress.ranks))return{ok:false,error:"BAG_FULL"};
      const [existing]=await tx`SELECT flag_key FROM player_flags WHERE player_id=${playerId} AND flag_key=${flagKey}`;
      const first=!existing;
      const collection=recordFind(progress,flamingoItem,Date.now(),{firstFlamingoMilestone:first});
      if(!collection)return{ok:false,error:"WINDOW_LIMIT"};
      let amount=0;
      if(first){
        const [{count}]=await tx`SELECT count(*)::int AS count FROM player_flags WHERE player_id=${playerId} AND flag_key LIKE 'collectible:%'`;
        amount=amountFor(count+1);
      }
      if(!validWalletBalance(money)||!validWalletBalance(money+amount)||!validInventoryQuantity(quantity+1))return{ok:false,error:"INVALID_TRANSACTION"};
      if(first){
        await tx`INSERT INTO player_flags(player_id,flag_key) VALUES(${playerId},${flagKey})`;
        await tx`UPDATE players SET money=money+${amount},stats=stats || jsonb_build_object(
          'cashEarned',COALESCE((stats->>'cashEarned')::bigint,0)+${amount}::bigint,
          'biggestPayout',GREATEST(COALESCE((stats->>'biggestPayout')::bigint,0),${amount}::bigint),
          'flamingosCollected',COALESCE((stats->>'flamingosCollected')::bigint,0)+1),
          updated_at=NOW() WHERE id=${playerId}`;
      }
      await saveCollection(tx,playerId,collection);
      await tx`INSERT INTO inventory_items(player_id,item_id,quantity,updated_at)
        VALUES(${playerId},${flamingoItem},${quantity+1},NOW())
        ON CONFLICT(player_id,item_id) DO UPDATE SET quantity=${quantity+1},updated_at=NOW()`;
      await tx`INSERT INTO economy_ledger(player_id,idempotency_key,delta_money,item_id,delta_qty,reason,meta)
        VALUES(${playerId},${id},${amount},${flamingoItem},1,${reason},jsonb_build_object(
          'collectibleId',${flagKey}::text,'rewarded',${first}::boolean,'milestone',${first?amount-COLLECTIBLE_REWARD:0}::int))`;
      return{ok:true,money:money+amount,collection,itemQuantity:quantity+1,amount,rewardFlag:first?flagKey:null};
    });
  },
  async claimCollectible(playerId,flagKey) {
    if(!valid(flagKey))return{ok:false,error:"UNKNOWN_PICKUP"};
    return this.sql.begin(async tx=>{
      const [player]=await tx`SELECT money FROM players WHERE id=${playerId} FOR UPDATE`;
      if(!player)return{ok:false,error:"PLAYER_NOT_FOUND"};
      const [flag]=await tx`INSERT INTO player_flags(player_id,flag_key) VALUES(${playerId},${flagKey})
        ON CONFLICT(player_id,flag_key) DO NOTHING RETURNING flag_key`;
      if(!flag)return{ok:true,alreadySet:true,money:Number(player.money)};
      const idempotencyKey=keyFor(playerId,flagKey);
      const [prior]=await tx`SELECT id FROM economy_ledger WHERE player_id=${playerId} AND idempotency_key=${idempotencyKey}`;
      if(prior)return{ok:true,alreadySet:true,money:Number(player.money)};
      const [{count}]=await tx`SELECT count(*)::int AS count FROM player_flags WHERE player_id=${playerId}
        AND flag_key LIKE 'collectible:%'`;
      const amount=amountFor(count);
      const milestone=amount-COLLECTIBLE_REWARD;
      const [saved]=await tx`UPDATE players SET money=money+${amount},
        stats=stats || jsonb_build_object(
          'cashEarned',COALESCE((stats->>'cashEarned')::bigint,0)+${amount}::bigint,
          'biggestPayout',GREATEST(COALESCE((stats->>'biggestPayout')::bigint,0),${amount}::bigint),
          'flamingosCollected',COALESCE((stats->>'flamingosCollected')::bigint,0)+1),
        updated_at=NOW() WHERE id=${playerId} RETURNING money`;
      await tx`INSERT INTO economy_ledger(player_id,idempotency_key,delta_money,reason,meta)
        VALUES(${playerId},${idempotencyKey},${amount},'collectible_flamingo',
          jsonb_build_object('collectibleId',${flagKey}::text,'milestone',${milestone}::int))`;
      return{ok:true,alreadySet:false,money:Number(saved.money),amount};
    });
  },
};
