import { memoryVehicleMethods } from "../shared/memory-vehicles.js";
import { recordEconomyStats } from "../shared/player-stats.js";
import { sessionHousing } from "../shared/session-housing.js";
import { COLLECTIBLE_MILESTONES, COLLECTIBLE_REWARD } from "../shared/pickups.js";
// Each offline session or building preview owns its own wallet and ledger.
export function soloEconomy(startingMoney = 500) {
  let money = startingMoney;
  const ledger = new Set(), inventory = new Map(), flags=new Set();
  const store={
    ...memoryVehicleMethods,
    housingPlaytest:true,
    players:new Map([["solo",{stats:{},get money(){return money;},set money(value){money=value;}}]]),
    ledger:new Map(),
    async getResprayReceipt(_playerId,key){return this.ledger.get(key)?.meta??null;},
    sessionHousing:sessionHousing({getMoney:()=>money,
      debit:(_id,amount)=>{if(money<amount)return false;money-=amount;return true;},
      used:(_id,garageId)=>[...store.ownedVehicles.values()].filter(v=>v.garageId===garageId).length,
      onDeed:(id,deed)=>{if(!store.playerGarages.has(id))store.playerGarages.set(id,new Set());store.playerGarages.get(id).add(deed.garageId);},
    }),
    loadOrCreatePlayer: async ({id,username,spawn}) => ({id,username,...spawn,money}),
    getInventory: async () => [...inventory].map(([itemId,quantity]) => ({itemId,quantity})),
    getPlayerFlags:async(_id,prefix="")=>[...flags].filter(key=>key.startsWith(prefix)),
    async setPlayerFlag(_id,key) {const alreadySet=flags.has(key);flags.add(key);return{ok:true,alreadySet};},
    async claimCollectible(playerId,key) {
      if(typeof key!=="string"||!key.startsWith("collectible:"))return{ok:false,error:"UNKNOWN_PICKUP"};
      if(flags.has(key))return{ok:true,alreadySet:true,money};
      const receipt=`collectible:${playerId}:${key}`;
      if(ledger.has(receipt)){flags.add(key);return{ok:true,alreadySet:true,money};}
      const count=[...flags].filter(flag=>flag.startsWith("collectible:")).length+1;
      const amount=COLLECTIBLE_REWARD+(COLLECTIBLE_MILESTONES[count]||0);
      flags.add(key);ledger.add(receipt);money+=amount;
      return{ok:true,alreadySet:false,money,amount};
    },
    async applyEconomyTx({idempotencyKey,deltaMoney=0,itemId,deltaQty=0,maxQty=Infinity,reason="tx"}) {
      if (ledger.has(idempotencyKey)) return {ok:true,idempotentReplay:true,money};
      if (money+deltaMoney<0) return {ok:false,error:"INSUFFICIENT_FUNDS"};
      const quantity = (inventory.get(itemId) || 0) + deltaQty;
      if (quantity>maxQty) return {ok:false,error:"ALREADY_OWNED"};
      if (quantity<0) return {ok:false,error:"INSUFFICIENT_ITEMS"};
      if (itemId) inventory.set(itemId,quantity);
      if (idempotencyKey) ledger.add(idempotencyKey);
      money += deltaMoney;
      recordEconomyStats(this.players.get("solo"),{deltaMoney,resprays:reason==="pay_n_spray"?1:0});
      return {ok:true,idempotentReplay:false,money,...(reason==="pay_n_spray"?{statsCommitted:true}:{})};
    },
  };
  store._initVehicles();
  return store;
}
