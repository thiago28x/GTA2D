import { collectionIds, collectionEffect, previewUpgrade, rotationId, upgrades, rankOf } from "./collection-progression.js";
import { COLLECTING_ITEMS } from "./collecting-items.js";
import { collectingGrantAllowed, canFitBagQuantity } from "./collecting-bag.js";

export function initialCollection(inventory = {}, hasFlag = false) {
  const found = collectionIds.filter(id => inventory[id] > 0 || (hasFlag && id === "goldenFlamingo"));
  return { found, xp: found.length * 25, ranks: {}, revision: 0, windowId: -1, counts: {}, earnedHoney:0 };
}

export const RARE_WINDOW_LIMIT = 3;
export function recordFind(state, id, now = Date.now(), {firstFlamingoMilestone=false}={}) {
  if (!collectionIds.includes(id)) return null;
  const windowId = Math.max(state.windowId??-1,rotationId(now));
  const counts = windowId === state.windowId ? state.counts : {};
  const count = (counts[id] ?? 0) + 1;
  if (COLLECTING_ITEMS[id].rarity === "rare" && count > RARE_WINDOW_LIMIT && !(id==="goldenFlamingo"&&firstFlamingoMilestone)) return null;
  const known = state.found.includes(id);
  return { ...state, revision: state.revision + 1, windowId, counts: { ...counts, [id]: count },
    found: known ? state.found : [...state.found, id], xp: state.xp + (known ? 0 : 25),
    earnedHoney:(state.earnedHoney ?? 0)+(id==="honeycomb"?1:0) };
}

// Only a successful physical claim can award a personal extra copy. It does
// not alter shared room stock, the flamingo cash receipt, or the per-account cap.
export function planCollectionGrant(rows, state, id, reason, now=Date.now(), random=Math.random) {
  if (!collectingGrantAllowed(rows,id,1,reason,state.ranks)) return {error:"BAG_FULL"};
  let next=recordFind(state,id,now);
  if (!next) return {error:"WINDOW_LIMIT"};
  let quantity=1;
  if (id!=="goldenFlamingo" && COLLECTING_ITEMS[id].rarity==="rare" &&
      canFitBagQuantity(rows,id,2,state.ranks) && random()<collectionEffect(state.ranks,"luck")) {
    const extra=recordFind(next,id,now);
    if (extra) { next=extra; quantity=2; }
  }
  return {state:next,quantity};
}

export const collectionXpValue=id=>({common:5,uncommon:10,rare:20}[COLLECTING_ITEMS[id]?.rarity]??5);
export function actionSignature(request) {
  if (!request || typeof request.requestId!=="string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(request.requestId) ||
      !Number.isSafeInteger(request.revision) || typeof request.key!=="string") return null;
  if (request.action==="convert" && collectionIds.includes(request.key) && Number.isSafeInteger(request.quantity) && request.quantity>0 &&
      Number.isSafeInteger(request.amount??1) && (request.amount??1)>0 && (request.amount??1)<=request.quantity)
    return JSON.stringify([request.action,request.key,request.revision,request.quantity,request.amount??1,request.confirm===true]);
  if (request.action==="upgrade" && Object.hasOwn(upgrades,request.key) && Number.isInteger(request.rank) &&
      Number.isInteger(request.recipe ?? 0))
    return JSON.stringify([request.action,request.key,request.revision,request.rank,request.recipe??0]);
  return null;
}
export function collectionReplay(state, request) {
  const signature=actionSignature(request);
  return Boolean(signature && (state.recentActions??[state.lastAction]).some(r=>r?.id===request.requestId&&r.signature===signature));
}

export function spendCollection(state, inventory, request) {
  const signature=actionSignature(request);
  if (!signature || request.revision !== state.revision || (state.recentActions??[state.lastAction]).some(r=>r?.id===request.requestId)) return null;
  const { key, action } = request;
  const next = { ...state, revision: state.revision + 1, recentActions:[...(state.recentActions??[state.lastAction].filter(Boolean)),{id:request.requestId,signature}].slice(-32) };
  if (action === "convert") {
    const n = inventory[key], amount=request.amount??1;
    if (!Number.isSafeInteger(n) || n < amount || n !== request.quantity || (n === amount && request.confirm !== true)) return null;
    // XP is earned from physical honeycomb only, never the honey vendor.
    if(key==="honeycomb"){
      const earned=Math.min(n,next.earnedHoney??0);
      const consumed=Math.min(earned,amount);next.xp+=collectionXpValue(key)*consumed;next.earnedHoney=earned-consumed;
    }else next.xp+=collectionXpValue(key)*amount;
    return { state: next, inventory: { ...inventory, [key]: n - amount } };
  }
  const change = previewUpgrade({ranks:state.ranks, inventory}, key, request.rank, request.recipe??0);
  if (!change) return null;
  const honeySpent=(inventory.honeycomb??0)-(change.inventory.honeycomb??0);
  if(honeySpent>0)next.earnedHoney=Math.max(0,(next.earnedHoney??0)-honeySpent);
  return { state: { ...next, ranks:change.ranks }, inventory:change.inventory };
}

// JSONB flags from earlier versions can be strings. Validate only known fields;
// never let a malformed rank influence simulation or a corrupt ID affect the UI.
export function sanitizeCollection(value) {
  if(typeof value==="string"){try{value=JSON.parse(value)}catch{return null}}
  if(!value || !Array.isArray(value.found) || !Number.isSafeInteger(value.xp) || value.xp<0 ||
      !Number.isSafeInteger(value.revision) || value.revision<0) return null;
  const counts={};
  for(const id of collectionIds){const n=value.counts?.[id];if(Number.isSafeInteger(n)&&n>=0)counts[id]=n;}
  return {found:[...new Set(value.found.filter(id=>collectionIds.includes(id)))],xp:value.xp,
    ranks:Object.fromEntries(Object.keys(upgrades).map(key=>[key,rankOf(value.ranks,key)])),
    revision:value.revision,windowId:Number.isSafeInteger(value.windowId)?value.windowId:-1,counts,
    earnedHoney:Number.isSafeInteger(value.earnedHoney)&&value.earnedHoney>=0?value.earnedHoney:0,
    recentActions:(Array.isArray(value.recentActions)?value.recentActions:[value.lastAction]).filter(r=>typeof r?.id==="string"&&r.id.length<=64&&typeof r.signature==="string"&&r.signature.length<512).slice(-32)};
}
