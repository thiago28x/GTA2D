import {COLLECTING_ITEMS} from "./collecting-items.js";
import {BAG_SLOTS,bagSlots,bagStackSize,bagPhysicalStackSize} from "./collecting-bag.js";
import {validInventoryQuantity} from "./economy-validation.js";

export const HOME_FRIDGE_ACTION="home_fridge";
export const HOME_FRIDGE_SLOTS=8;
const deny=code=>({ok:false,code});

// Reuse catalog stacks and ids. Instant-use shop meals/drinks are not bag
// items. Carryable drinks can opt in through the same catalog contract.
export function fridgeStackSize(id) {
  const item=typeof id==="string" && Object.hasOwn(COLLECTING_ITEMS,id) ? COLLECTING_ITEMS[id] : null;
  return item && (["fruit","pantry","drink","beverage"].includes(item.family) ||
    item.subtype==="treeFruit" || item.subtype==="drink" || item.subtype==="fish") && item.inventory.kind==="stack" ? item.inventory.max : 0;
}
const storableId=(id,op)=>typeof id==="string" && (op==="put"?fridgeStackSize(id):op==="take"?bagStackSize(id):0)>0;
export const validFridgeOperation=({op,itemId,txId})=>typeof txId==="string" && /^[\w-]{8,64}$/.test(txId) &&
  (op==="list" ? itemId==null : storableId(itemId,op));
export const fridgeReceiptKey=({playerId,txId})=>"home-fridge:"+playerId+":"+txId;
export const fridgeReason=op=>"home_fridge_"+op;
export function fridgeReceiptMatches(saved,{playerId,itemId,op},deedId) {
  let meta=saved.meta;
  if(typeof meta==="string"){try{meta=JSON.parse(meta);}catch{return false;}}
  return saved.playerId===playerId && saved.itemId===itemId && saved.reason===fridgeReason(op) && meta?.deedId===deedId;
}

const quantity=(rows,id)=>rows.find(r=>r.itemId===id)?.quantity??0;
const rowsWith=(rows,itemId,q)=>[...rows.filter(r=>r.itemId!==itemId),...(q>0?[{itemId,quantity:q}]:[])];
const profile=(rows,eligible)=>rows.filter(row=>row.quantity>0 && eligible(row.itemId))
  .sort((a,b)=>a.itemId.localeCompare(b.itemId));
// Retired rows are kept so a later restored id can be retrieved. Their
// former stack max is not known; each row reserves at least one slot.
const countRetired=rows=>rows.reduce((count,row)=>count+Number(row.quantity>0&&!bagStackSize(row.itemId)),0);
// The fridge keeps its existing catalog-sized stacks, independently of bag capacity.
const coldSlots=rows=>rows.reduce((count,row)=>{
  const size=bagPhysicalStackSize(row.itemId)?COLLECTING_ITEMS[row.itemId].inventory.max:0;
  return count+(size&&row.quantity>0?Math.ceil(row.quantity/size):0);
},0)+countRetired(rows);
export function homeFridgeSnapshot(bag,stored,itemId=null,replay=false) {
  return {ok:true,bag:profile(bag,fridgeStackSize),stored:profile(stored,bagStackSize),bagSlots:bagSlots(bag),bagCapacity:BAG_SLOTS,
    unavailableStored:countRetired(stored),fridgeSlots:coldSlots(stored),fridgeCapacity:HOME_FRIDGE_SLOTS,
    ...(itemId?{itemId,itemQuantity:quantity(bag,itemId),idempotentReplay:replay}:{})};
}
export function planFridgeTransfer(bag,stored,{op,itemId}) {
  if(!storableId(itemId,op))return deny("INVALID_TRANSACTION");
  const priorBag=quantity(bag,itemId),priorStored=quantity(stored,itemId);
  if(!validInventoryQuantity(priorBag) || !validInventoryQuantity(priorStored))return deny("INVALID_TRANSACTION");
  const deltaQty=op==="put"?-1:1, bagQty=priorBag+deltaQty, storedQty=priorStored-deltaQty;
  if(bagQty<0 || storedQty<0)return deny("FRIDGE_MISSING_ITEM");
  if(!validInventoryQuantity(bagQty) || !validInventoryQuantity(storedQty))return deny("INVALID_TRANSACTION");
  const nextBag=rowsWith(bag,itemId,bagQty),nextStored=rowsWith(stored,itemId,storedQty);
  if(op==="take" && bagQty>bagStackSize(itemId))return deny("BAG_FULL");
  if(op==="put" && coldSlots(nextStored)>HOME_FRIDGE_SLOTS)return deny("FRIDGE_FULL");
  return {ok:true,deltaQty,bagQty,storedQty,nextBag,nextStored};
}

const rowsFrom=map=>[...map].map(([itemId,quantity])=>({itemId,quantity}));
function setAmount(map,id,amount){if(amount>0)map.set(id,amount);else map.delete(id);}
export const memoryFridgeMethods={
  async transactHomeFridge(request) {
    if(!validFridgeOperation(request))return deny("INVALID_TRANSACTION");
    const {playerId,propertyId,op,itemId}=request;
    if(!this.players.has(playerId))return deny("FRIDGE_OWNERS_ONLY");
    const deed=this.sessionHousing?.deeds(playerId).find(deed=>deed.propertyId===propertyId);
    const bagMap=this.inventory.get(playerId);
    if(!deed || !bagMap)return deny("FRIDGE_OWNERS_ONLY");

    // Synchronous on one JS event loop; write the two sides and the same
    // economy ledger entry without an await. Session-only like Solo deeds.
    this.homeFridges??=new Map();
    let storedMap=this.homeFridges.get(deed.id);
    const bag=rowsFrom(bagMap),stored=storedMap?rowsFrom(storedMap):[];
    if(op==="list")return homeFridgeSnapshot(bag,stored);
    const key=fridgeReceiptKey(request),saved=this.ledger.get(key);
    if(saved)return fridgeReceiptMatches(saved,request,deed.id) ? homeFridgeSnapshot(bag,stored,itemId,true) : deny("IDEMPOTENCY_CONFLICT");
    const plan=planFridgeTransfer(bag,stored,request);
    if(!plan.ok)return plan;
    if(!storedMap)this.homeFridges.set(deed.id,storedMap=new Map());
    setAmount(bagMap,itemId,plan.bagQty);
    setAmount(storedMap,itemId,plan.storedQty);
    this.ledger.set(key,{playerId,itemId,idempotencyKey:key,deltaMoney:0,deltaQty:plan.deltaQty,
      reason:fridgeReason(op),meta:{deedId:deed.id,propertyId},createdAt:Date.now()});
    return homeFridgeSnapshot(plan.nextBag,plan.nextStored,itemId);
  },
};
