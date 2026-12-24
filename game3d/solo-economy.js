import { initialCollection, recordFind, spendCollection, planCollectionGrant, collectionReplay } from "../shared/collection-state.js";
import { collectingGrantAllowed } from "../shared/collecting-bag.js";
import { validEconomyRequest, validWalletBalance, validInventoryQuantity, prepareEconomyMeta } from "../shared/economy-validation.js";
import { commitSessionCrimeStats } from "../shared/crime-reward-receipts.js";
import { economyReceiptDetails } from "../shared/economy-receipt-details.js";
import { memoryVehicleMethods } from "../shared/memory-vehicles.js";
import { recordEconomyStats } from "../shared/player-stats.js";
import { sessionHousing } from "../shared/session-housing.js";
import { COLLECTIBLE_MILESTONES, COLLECTIBLE_REWARD } from "../shared/pickups.js";
// Each offline session or building preview owns its own wallet and ledger.
export function soloEconomy(startingMoney = 500, {playerMesh=null,onPlayerMesh=()=>{}} = {}) {
  let money = startingMoney;
  let collection = initialCollection({});
  const ledger = new Set(), inventory = new Map(), flags=new Set();
  const store={
    ...memoryVehicleMethods,
    housingPlaytest:true,
    players:new Map([["solo",{stats:{},playerMesh,get money(){return money;},set money(value){money=value;}}]]),
    ledger:new Map(),
    async getResprayReceipt(_playerId,key){return this.ledger.get(key)?.meta??null;},
    sessionHousing:sessionHousing({getMoney:()=>money,
      debit:(_id,amount)=>{if(money<amount)return false;money-=amount;return true;},
      used:(_id,garageId)=>[...store.ownedVehicles.values()].filter(v=>v.garageId===garageId).length,
      onDeed:(id,deed)=>{if(!store.playerGarages.has(id))store.playerGarages.set(id,new Set());store.playerGarages.get(id).add(deed.garageId);},
    }),
    loadOrCreatePlayer: async ({id,username,spawn}) => ({
      id,username,...spawn,money,playerMesh:store.players.get("solo").playerMesh,
      crime:{points:store.players.get("solo").crimePoints??0,counters:store.players.get("solo").crimeCounters??{}},
    }),
    async setPlayerMesh(playerId, look) {
      if (playerId !== "solo") throw Error("Unknown solo player");
      this.players.get("solo").playerMesh=look;
      onPlayerMesh(look);
    },
    async saveCrimeStats(playerId,snapshot){return commitSessionCrimeStats(this,playerId,snapshot);},
    readCollection: () => collection,
    async collectionAction(id,request) {
      const change = spendCollection(collection,Object.fromEntries(inventory),request);
      if (change) {
        collection = change.state;
        for (const [key,n] of Object.entries(change.inventory)) {
          if (n) inventory.set(key,n); else inventory.delete(key);
        }
      }
      return {ok:!!change||collectionReplay(collection,request),collection,bagInventory:await this.getInventory(id)};
    },
    getInventory: async () => [...inventory].map(([itemId,quantity]) => ({itemId,quantity})),
    getPlayerFlags:async(_id,prefix="")=>[...flags].filter(key=>key.startsWith(prefix)),
    async setPlayerFlag(_id,key) {const alreadySet=flags.has(key);flags.add(key);return{ok:true,alreadySet};},
    async claimYardFlamingo(playerId,id,key){
      if(typeof id!=="string"||!id.startsWith("wildfind:")||typeof key!=="string"||!key.startsWith("collectible:")||!key.endsWith(":back"))return{ok:false,error:"UNKNOWN_PICKUP"};
      const itemId="goldenFlamingo",quantity=inventory.get(itemId)??0,prior=this.ledger.get(id);
      if(prior)return prior.playerId===playerId&&prior.itemId===itemId&&prior.reason==="collectible_flamingo"?
        {ok:true,money,collection,itemQuantity:quantity,amount:prior.deltaMoney,rewardFlag:prior.meta.rewarded?key:null}:{ok:false,error:"IDEMPOTENCY_CONFLICT"};
      if(!collectingGrantAllowed([...inventory].map(([itemId,quantity])=>({itemId,quantity})),itemId,1,"pickup_collecting",collection.ranks))return{ok:false,error:"BAG_FULL"};
      const first=!flags.has(key),count=[...flags].filter(flag=>flag.startsWith("collectible:")).length+1;
      const amount=first?COLLECTIBLE_REWARD+(COLLECTIBLE_MILESTONES[count]||0):0;
      if(!validWalletBalance(money)||!validWalletBalance(money+amount)||!validInventoryQuantity(quantity+1))return{ok:false,error:"INVALID_TRANSACTION"};
      const progress=recordFind(collection,itemId,Date.now(),{firstFlamingoMilestone:first});
      if(!progress)return{ok:false,error:"WINDOW_LIMIT"};
      collection=progress;
      if(first){flags.add(key);const p=this.players.get("solo");p.stats??={};p.stats.flamingosCollected=(p.stats.flamingosCollected||0)+1;recordEconomyStats(p,{deltaMoney:amount});}
      money+=amount;inventory.set(itemId,quantity+1);ledger.add(id);
      this.ledger.set(id,{playerId,itemId,reason:"collectible_flamingo",deltaMoney:amount,deltaQty:1,meta:{collectibleId:key,rewarded:first}});
      return{ok:true,money,collection,itemQuantity:quantity+1,amount,rewardFlag:first?key:null};
    },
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
    async applyEconomyTx({playerId="solo",idempotencyKey,deltaMoney=0,itemId=null,deltaQty=0,maxQty=Infinity,playerMesh=null,reason="tx",meta={},includeReceipt=false}) {
      if(!validEconomyRequest({playerId,idempotencyKey,deltaMoney,itemId,deltaQty,maxQty,playerMesh,reason}) || !validWalletBalance(money))
        return {ok:false,error:"INVALID_TRANSACTION"};
      const preparedMeta=prepareEconomyMeta(meta);
      if(!preparedMeta)return {ok:false,error:"INVALID_TRANSACTION"};
      if (ledger.has(idempotencyKey) || this.ledger.has(idempotencyKey)) {
        const existing=this.ledger.get(idempotencyKey);
        if(existing && (existing.playerId!==playerId || (existing.reason!=="tx"&&existing.reason!==reason) || existing.itemId!==itemId))
          return {ok:false,error:"IDEMPOTENCY_CONFLICT"};
        return {ok:true,idempotentReplay:true,money,...((reason==="pickup_fruit"||reason==="pickup_collecting")?{collection,itemQuantity:inventory.get(itemId)??0,grantedQuantity:existing?.deltaQty??1}:{}),...(includeReceipt&&existing?{details:economyReceiptDetails(existing.deltaMoney,existing.meta)}:{})};
      }
      let plan;
      if(reason==="pickup_fruit"||reason==="pickup_collecting"){
        if(deltaQty!==1)return {ok:false,error:"INVALID_TRANSACTION"};
        plan=planCollectionGrant([...inventory].map(([itemId,quantity])=>({itemId,quantity})),collection,itemId,reason);
        if(plan.error)return {ok:false,error:plan.error};
        deltaQty=plan.quantity;
      }
      const nextMoney=money+deltaMoney;
      if(!Number.isSafeInteger(nextMoney))return {ok:false,error:"INVALID_TRANSACTION"};
      if (nextMoney<0) return {ok:false,error:"INSUFFICIENT_FUNDS"};
      const currentQuantity=inventory.get(itemId)??0;
      const quantity = currentQuantity + deltaQty;
      if(!validInventoryQuantity(currentQuantity)||!Number.isSafeInteger(quantity))return {ok:false,error:"INVALID_TRANSACTION"};
      if (quantity>maxQty) return {ok:false,error:"ALREADY_OWNED"};
      if (quantity<0) return {ok:false,error:"INSUFFICIENT_ITEMS"};
      if(!validInventoryQuantity(quantity))return {ok:false,error:"INVALID_TRANSACTION"};
      if(plan)collection=plan.state;
      if (itemId) inventory.set(itemId,quantity);
      if (idempotencyKey) {
        ledger.add(idempotencyKey);
        this.ledger.set(idempotencyKey,{playerId,reason,itemId,deltaMoney,deltaQty,meta:preparedMeta.value});
      }
      money = nextMoney;
      if(playerMesh) await this.setPlayerMesh(playerId,playerMesh);
      recordEconomyStats(this.players.get("solo"),{deltaMoney,resprays:reason==="pay_n_spray"?1:0,
        finesPaid:reason==="police_fine"&&deltaMoney<0?-deltaMoney:0});
      return {ok:true,idempotentReplay:false,money,...((reason==="pickup_fruit"||reason==="pickup_collecting")?{collection,itemQuantity:quantity,grantedQuantity:deltaQty}:{}),...(reason==="pay_n_spray"||reason==="police_fine"?{statsCommitted:true}:{}),
        ...(includeReceipt?{details:economyReceiptDetails(deltaMoney,preparedMeta.value)}:{})};
    },
  };
  store._initVehicles();
  return store;
}
