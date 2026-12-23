import { COLLECTING_ITEMS } from "./collecting-items.js";

export const BAG_SLOTS = 12;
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

export function fruitGrantAllowed(rows, itemId, deltaQty) {
  if (!Object.hasOwn(COLLECTING_ITEMS, itemId) || COLLECTING_ITEMS[itemId].subtype !== "treeFruit" || deltaQty !== 1) return false;
  const stack = bagStackSize(itemId);
  const current = rows.find(row => row.itemId === itemId)?.quantity || 0;
  return bagSlots(rows) - Math.ceil(current / stack) + Math.ceil((current + 1) / stack) <= BAG_SLOTS;
}