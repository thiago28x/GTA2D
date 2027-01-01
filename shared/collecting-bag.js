import { COLLECTING_ITEMS } from "./collecting-items.js";

export const BAG_ITEM_LIMIT = 99;
// Each physical item type has its own slot; no shared twelve-slot ceiling.
export const BAG_SLOTS = Object.keys(COLLECTING_ITEMS).filter(id => COLLECTING_ITEMS[id].previewOnly !== true && bagPhysicalStackSize(id) > 0).length;
export const COLLECTING_PICKUP_RADIUS = 1.9;
export function bagStackSize(id) {
  const item = Object.hasOwn(COLLECTING_ITEMS, id) ? COLLECTING_ITEMS[id] : null;
  return item?.inventory.kind === "stack" ? (item.subtype === "birdPhoto" ? item.inventory.max : BAG_ITEM_LIMIT) : 0;
}

export function bagPhysicalStackSize(id){
  const item=COLLECTING_ITEMS[id];
  return item?.retired||item?.observationOnly||item?.subtype==="birdPhoto"?0:bagStackSize(id);
}
export function bagSlots(rows) {
  return rows.reduce((total, { itemId, quantity }) => {
    const size = bagPhysicalStackSize(itemId);
    return total + (size && quantity > 0 ? 1 : 0);
  }, 0);
}

export const isCollectingGrantReason = reason => ["pickup_fruit","pickup_collecting","pickup_storage","pickup_wildlife_photo","pickup_fishing","pickup_pirate_treasure"].includes(reason);
// Exact species ownership is permanent; even after selling the print, its
// canonical receipt prevents the same photograph ever being granted again.
export function collectingGrantKey(reason,key,playerId,itemId){
  return reason==="pickup_wildlife_photo" ? "collection-photo:"+playerId+":"+itemId : key;
}
export function collectingGrantAllowed(rows, itemId, deltaQty, reason = "pickup_fruit") {
  const item = Object.hasOwn(COLLECTING_ITEMS, itemId) ? COLLECTING_ITEMS[itemId] : null;
  if (!item || item.previewOnly || item.retired || item.observationOnly || !bagStackSize(itemId) || deltaQty !== 1 || !isCollectingGrantReason(reason)) return false;
  const typeOK=reason==="pickup_fruit" ? item.subtype==="treeFruit" :
    reason==="pickup_storage" ? item.worldSpawn==="storage" :
    reason==="pickup_wildlife_photo" ? item.subtype==="birdPhoto" || itemId.startsWith("birdPhoto-") :
    reason==="pickup_fishing" ? item.subtype==="fish" || itemId.startsWith("fish-") :
    reason==="pickup_pirate_treasure" ? item.family==="treasure" || itemId==="rarePearl" :
    Boolean(item.worldSpawn && item.model && !item.previewOnly && item.family!=="clothing");
  if(!typeOK)return false;
  // Phone photographs are digital records, not physical backpack stacks.
  if(reason==="pickup_wildlife_photo")return true;
  const stack = bagStackSize(itemId);
  const current = rows.find(row => row.itemId === itemId)?.quantity || 0;
  return current + deltaQty <= stack;
}