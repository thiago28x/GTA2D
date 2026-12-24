import { collectionEffect } from "./collection-progression.js";
import { COLLECTING_ITEMS } from "./collecting-items.js";

export const BAG_SLOTS = 12;
export const COLLECTING_PICKUP_RADIUS = 1.9;
export function bagStackSize(id) {
  const item = Object.hasOwn(COLLECTING_ITEMS, id) ? COLLECTING_ITEMS[id] : null;
  return item?.inventory.kind === "stack" ? item.inventory.max : 0;
}

export function bagSlots(rows) {
  return rows.reduce((total, { itemId, quantity }) => {
    const size = bagStackSize(itemId);
    return total + (size && quantity > 0 ? Math.ceil(quantity / size) : 0);
  }, 0);
}

export const bagCapacity = ranks => BAG_SLOTS + collectionEffect(ranks,"capacity");
export function canFitBagQuantity(rows, itemId, deltaQty, ranks={}) {
  const stack=bagStackSize(itemId);
  if(!stack || !Number.isSafeInteger(deltaQty) || deltaQty<1)return false;
  const current=rows.find(row=>row.itemId===itemId)?.quantity||0;
  return bagSlots(rows)-Math.ceil(current/stack)+Math.ceil((current+deltaQty)/stack)<=bagCapacity(ranks);
}
export function collectingGrantAllowed(rows, itemId, deltaQty, reason = "pickup_fruit", ranks = {}) {
  const item = Object.hasOwn(COLLECTING_ITEMS, itemId) ? COLLECTING_ITEMS[itemId] : null;
  if (!item || !bagStackSize(itemId) || deltaQty !== 1 || !(reason === "pickup_fruit" ? item.subtype === "treeFruit" : Boolean(item.worldSpawn && item.model))) return false;
  return canFitBagQuantity(rows,itemId,deltaQty,ranks);
}
