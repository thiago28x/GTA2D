// Collection value is earned at world destinations, not by deleting items in
// inventory. Shared catalog offers are authoritative; room code checks access.
import { COLLECTING_ITEMS, getCollectionSinkOffer } from "./collecting-items.js";
import { ITEMS } from "./items-catalog.js";
import { validWalletBalance, validInventoryQuantity } from "./economy-validation.js";

export const COLLECTION_PROGRESS_KEY = "collection:venue-progress:v2";
export const COLLECTION_CASH_DAILY_CAP = 400; // one Alvarez fare, across all sinks/player/regions
export const COLLECTION_SINK_DAILY_CAP = 16;
export const COLLECTION_BEACH_DAILY_CAP = 8;
export const CHARISMA_XP_PER_ACTION = 10;
export const CHARISMA_NPC_DAILY_CAP = 50;
export const COLLECTION_ACTIONS = Object.freeze(["sale","donation","recipe","wardrobe"]);
export const collectionDeliveryKey = ({playerId,nonce}) => "collection-delivery:"+playerId+":"+nonce;
export const deliveryReason = action => "collection_"+action;
export const isCollectionItem = id => typeof id === "string" && Object.hasOwn(COLLECTING_ITEMS,id);
const fail=code=>({ok:false,code,error:code});
const dayAt = now => new Date(now).toISOString().slice(0,10);
const asCount=value=>Number.isSafeInteger(value)&&value>=0?value:0;
const record=value=>value && typeof value==="object"&&!Array.isArray(value)?value:{};
const stringList=value=>Array.isArray(value)?[...new Set(value.filter(isCollectionItem))]:[];
function cleanCharismaDaily(raw) {
  const out = {};
  for (const [npcId, entry] of Object.entries(record(raw))) {
    if (!npcId || typeof entry !== "object" || !entry) continue;
    const xp = asCount(entry.xp);
    const actions = Array.isArray(entry.actions)
      ? [...new Set(entry.actions.filter((a) => typeof a === "string" && a.length > 0))].slice(0, 20)
      : [];
    if (xp > 0 || actions.length > 0) out[npcId] = { xp, actions };
  }
  return out;
}

export function collectionProgressState(raw={},now=Date.now()) {
  if(typeof raw==="string"){try{raw=JSON.parse(raw);}catch{raw={};}}
  raw=record(raw);
  const day=dayAt(now), oldDay=record(raw.daily);
  return {
    collectorXP:asCount(raw.collectorXP),mechanicXP:asCount(raw.mechanicXP),charismaXP:asCount(raw.charismaXP),
    discoveries:stringList(raw.discoveries),ownedClothes:stringList(raw.ownedClothes),
    deliveries:Object.fromEntries(Object.entries(record(raw.deliveries)).filter(([k,v])=>k.includes(":")&&asCount(v)>0)),
    daily:oldDay.day===day?{day,cash:asCount(oldDay.cash),units:{...record(oldDay.units)},completed:{...record(oldDay.completed)},charismaByNpc:cleanCharismaDaily(oldDay.charismaByNpc)}
      :{day,cash:0,units:{},completed:{},charismaByNpc:{}},
  };
}

// A rotating *named* rare-item request at each rewarding institution. The
// request is fulfilled by a normal in-person delivery; its extra XP can only
// happen once per UTC day and never repeats first-discovery XP.
const stableHash=str=>{let x=2166136261;for(const c of str)x=Math.imul(x^c.charCodeAt(0),16777619);return x>>>0;};
// Both disciplines progress through real delivered items. Rank affects the
// contracts an institution offers, never movement, damage or arbitrary stats.
export const COLLECTION_RANK_THRESHOLDS=Object.freeze({
  collector:Object.freeze([0,100,250,500,1000]),
  mechanic:Object.freeze([0,75,180,350,700]),
  charisma:Object.freeze([0,80,200,400,800]),
});
export function collectionRank(track,xp){
  const levels=COLLECTION_RANK_THRESHOLDS[track]??COLLECTION_RANK_THRESHOLDS.collector;
  let rank=1;for(let i=1;i<levels.length;i++)if(xp>=levels[i])rank=i+1;
  return {rank,nextXP:levels[rank]??null};
}
export function collectionCommissions(state) {
  const offers=new Map();
  for(const [itemId,item] of Object.entries(COLLECTING_ITEMS))for(const offer of item.sinks??[]){
    if(item.retired||item.previewOnly||item.subtype==="birdPhoto"||!["rare","uncommon"].includes(item.rarity)||!(offer.xp>0)||!["sale","donation"].includes(offer.kind))continue;
    const rows=offers.get(offer.id)??[];
    rows.push({itemId,offer});offers.set(offer.id,rows);
  }
  return [...offers.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([sinkId,rows])=>{
    rows.sort((a,b)=>a.offer.xp-b.offer.xp||a.itemId.localeCompare(b.itemId));
    const track=sinkId==="mechanic"?"mechanic":"collector";
    const rank=collectionRank(track,state[track+"XP"]).rank;
    // Higher rank opens the more demanding half of the request pool. Even
    // if a delivery levels the player up, a completed sink stays complete.
    const pool=rows.slice(0,Math.max(1,Math.ceil(rows.length*Math.min(1,.45+.14*rank))));
    const {itemId,offer}=pool[stableHash(state.daily.day+":"+sinkId)%pool.length];
    return {sinkId,itemId,qty:1,bonusXP:Math.max(1,Math.min(30,Math.floor(offer.xp*(1/3+(rank-1)*.04)))),
      complete:Boolean(state.daily.completed[sinkId]),rank};
  });
}

export function planCharismaXpAward(state, { npcId, actionValue, amount = CHARISMA_XP_PER_ACTION } = {}) {
  const cleanNpc = typeof npcId === "string" ? npcId.trim() : "";
  const cleanAction = typeof actionValue === "string" ? actionValue.trim() : "";
  if (!cleanNpc || !cleanAction || !Number.isSafeInteger(amount) || amount <= 0) {
    return { awarded: 0, state };
  }
  const byNpc = state.daily?.charismaByNpc ?? {};
  const entry = byNpc[cleanNpc] ?? { xp: 0, actions: [] };
  if (entry.actions.includes(cleanAction) || entry.xp >= CHARISMA_NPC_DAILY_CAP) {
    return { awarded: 0, state };
  }
  const awarded = Math.min(amount, CHARISMA_NPC_DAILY_CAP - entry.xp);
  const nextState = {
    ...state,
    charismaXP: (state.charismaXP || 0) + awarded,
    daily: {
      ...state.daily,
      charismaByNpc: {
        ...byNpc,
        [cleanNpc]: {
          xp: entry.xp + awarded,
          actions: [...entry.actions, cleanAction],
        },
      },
    },
  };
  return { awarded, state: nextState };
}

export function collectionSnapshot(state,knownItems=[]){
  const {daily,...publicState}=state;
  const collector=collectionRank("collector",state.collectorXP), mechanic=collectionRank("mechanic",state.mechanicXP),
    charisma=collectionRank("charisma",state.charismaXP);
  return {...publicState,collectorRank:collector.rank,collectorNextXP:collector.nextXP,
    mechanicRank:mechanic.rank,mechanicNextXP:mechanic.nextXP,
    charismaRank:charisma.rank,charismaNextXP:charisma.nextXP,
    discoveries:[...new Set([...publicState.discoveries,...knownItems.filter(isCollectionItem)])].sort(),
    dailyCash:daily.cash,dailyCap:COLLECTION_CASH_DAILY_CAP,dailyUnits:{...daily.units},
    day:daily.day,commissions:collectionCommissions(state)};
}

export function validCollectionRequest({playerId,nonce,sinkId,itemId,qty,action}={}){
  return typeof playerId==="string"&&playerId.length>0&&
    typeof nonce==="string"&&/^[A-Za-z0-9_-]{8,80}$/.test(nonce)&&
    typeof sinkId==="string"&&/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(sinkId)&&
    typeof itemId==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(itemId)&&
    Number.isSafeInteger(qty)&&qty>0&&qty<=8&&COLLECTION_ACTIONS.includes(action);
}

export function collectionReceiptMatches(saved,request){
  let meta=saved?.meta;
  if(typeof meta==="string"){try{meta=JSON.parse(meta);}catch{return null;}}
  const r=meta?.receipt;
  return saved?.playerId===request.playerId && saved?.reason===deliveryReason(request.action) &&
    r?.sinkId===request.sinkId && r?.itemId===request.itemId && r?.action===request.action && r?.qty===request.qty?r:null;
}

export function planCollectionDelivery(request,state,money,quantity){
  if(!validCollectionRequest(request)||!validWalletBalance(money)||!validInventoryQuantity(quantity))return fail("INVALID_TRANSACTION");
  const {itemId,sinkId,qty,action}=request;
  const item=COLLECTING_ITEMS[itemId], offer=getCollectionSinkOffer(itemId,sinkId);
  if(!item||item.previewOnly||item.retired||item.observationOnly||!offer||offer.kind!==action||!Number.isSafeInteger(offer.price)||offer.price<0||
    !Number.isSafeInteger(offer.xp)||offer.xp<0)return fail("UNKNOWN_COLLECTION_OFFER");

  const next=collectionProgressState(state,Date.parse(state.daily.day+"T12:00:00Z"));
  let cash=0,xp=0,output=null,heal=0,deltaQty=-qty,track=sinkId==="mechanic"?"mechanic":"collector";
  if(action==="wardrobe"){
    if(sinkId!=="clothes"||qty!==1||item.inventory?.kind!=="wardrobe"||!item.buyFrom?.includes("clothes"))return fail("INVALID_TRANSACTION");
    if(next.ownedClothes.includes(itemId))return fail("ALREADY_OWNED");
    cash=-offer.price;
    deltaQty=Math.max(0,1-quantity); // legacy street-find copies are NOT ownership
    next.ownedClothes.push(itemId);
  }else{
    if(quantity<qty)return fail("INSUFFICIENT_ITEMS");
    if(action==="recipe"){
      const inputQty=offer.inputQty??(item.family==="fruit"?2:1);
      if(!Number.isSafeInteger(inputQty)||qty!==inputQty)return fail("INVALID_RECIPE_QUANTITY");
      output=offer.output;
      heal=ITEMS[output]?.heal??0;
      if(typeof output!=="string"||!heal)return fail("INVALID_RECIPE");
    }else{
      cash=offer.price*qty;
      const sinkCap=sinkId==="beachCollector"?COLLECTION_BEACH_DAILY_CAP:COLLECTION_SINK_DAILY_CAP;
      const units=asCount(next.daily.units[sinkId]);
      if(units+qty>sinkCap)return fail("COLLECTION_SINK_DAILY_LIMIT");
      if(next.daily.cash+cash>COLLECTION_CASH_DAILY_CAP)return fail("COLLECTION_CASH_DAILY_LIMIT");
      const key=sinkId+":"+itemId;
      const first=!next.deliveries[key];
      const commission=collectionCommissions(next).find(c=>c.sinkId===sinkId&&c.itemId===itemId&&!c.complete);
      xp=first?offer.xp:commission?.bonusXP??0;
      if(commission)next.daily.completed[sinkId]=itemId;
      next.deliveries[key]=asCount(next.deliveries[key])+qty;
      next.daily.cash+=cash;
      next.daily.units[sinkId]=units+qty;
      next[track+"XP"]+=xp;
      if(!Number.isSafeInteger(next[track+"XP"])||!Number.isSafeInteger(next.deliveries[key]))return fail("INVALID_TRANSACTION");
    }
  }
  if(!validWalletBalance(money+cash))return fail(money+cash<0?"INSUFFICIENT_FUNDS":"INVALID_TRANSACTION");
  if(!validInventoryQuantity(quantity+deltaQty))return fail("INVALID_TRANSACTION");
  if(!next.discoveries.includes(itemId))next.discoveries.push(itemId);
  return {ok:true,money:money+cash,itemQuantity:quantity+deltaQty,deltaQty,state:next,
    receipt:{action,sinkId,itemId,qty,cash,xp,track,output,heal}};
}

export function deliveryResult(request,plan,knownItems,idempotentReplay=false){
  return {ok:true,money:plan.money,itemId:request.itemId,itemQuantity:plan.itemQuantity,
    collection:collectionSnapshot(plan.state,knownItems),receipt:plan.receipt,idempotentReplay};
}
