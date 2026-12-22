import { memoryVehicleMethods } from "../shared/memory-vehicles.js";
import { sessionHousing } from "../shared/session-housing.js";
// Each offline session or building preview owns its own wallet and ledger.
export function soloEconomy(startingMoney = 500) {
  let money = startingMoney;
  const ledger = new Set(), inventory = new Map();
  const store={
    ...memoryVehicleMethods,
    housingPlaytest:true,
    players:new Map([["solo",{get money(){return money;},set money(value){money=value;}}]]),
    ledger:new Map(),
    async getResprayReceipt(_playerId,key){return this.ledger.get(key)?.meta??null;},
    sessionHousing:sessionHousing({getMoney:()=>money,
      debit:(_id,amount)=>{if(money<amount)return false;money-=amount;return true;},
      used:(_id,garageId)=>[...store.ownedVehicles.values()].filter(v=>v.garageId===garageId).length,
      onDeed:(id,deed)=>{if(!store.playerGarages.has(id))store.playerGarages.set(id,new Set());store.playerGarages.get(id).add(deed.garageId);},
    }),
    loadOrCreatePlayer: async ({id,username,spawn}) => ({id,username,...spawn,money}),
    getInventory: async () => [...inventory].map(([itemId,quantity]) => ({itemId,quantity})),
    async applyEconomyTx({idempotencyKey,deltaMoney=0,itemId,deltaQty=0,maxQty=Infinity}) {
      if (ledger.has(idempotencyKey)) return {ok:true,idempotentReplay:true,money};
      if (money+deltaMoney<0) return {ok:false,error:"INSUFFICIENT_FUNDS"};
      const quantity = (inventory.get(itemId) || 0) + deltaQty;
      if (quantity>maxQty) return {ok:false,error:"ALREADY_OWNED"};
      if (quantity<0) return {ok:false,error:"INSUFFICIENT_ITEMS"};
      if (itemId) inventory.set(itemId,quantity);
      if (idempotencyKey) ledger.add(idempotencyKey);
      money += deltaMoney;
      return {ok:true,idempotentReplay:false,money};
    },
  };
  store._initVehicles();
  return store;
}
