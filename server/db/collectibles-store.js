// Durable golden-flamingo claim. Flag #N, milestone, wallet and receipt are
// committed together; a transaction failure leaves the item claimable.
import { COLLECTIBLE_MILESTONES, COLLECTIBLE_REWARD } from "../../shared/pickups.js";

const prefix = "collectible:";
const valid = key => typeof key === "string" && key.startsWith(prefix) && key.length <= 500;
const keyFor=(playerId,flagKey)=>`collectible:${playerId}:${flagKey}`;
const amountFor=count=>COLLECTIBLE_REWARD+(COLLECTIBLE_MILESTONES[count]||0);

export const memoryCollectibleMethods = {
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
