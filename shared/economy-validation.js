// The canonical cash ledger stores integer credits (BIGINT), inventory uses
// nonnegative PostgreSQL INTEGER quantities. Browser/Memory must reject the
// same malformed arithmetic before writing a receipt or changing a wallet.
export const MAX_INVENTORY_QUANTITY = 2147483647;
const nonemptyString = value => typeof value === "string" && value.trim().length > 0;

export function validEconomyRequest({playerId,idempotencyKey,deltaMoney,itemId,deltaQty,maxQty,playerMesh=null,reason}) {
  return nonemptyString(playerId) && nonemptyString(idempotencyKey) && nonemptyString(reason) &&
    Number.isSafeInteger(deltaMoney) &&
    Number.isSafeInteger(deltaQty) && deltaQty >= -2147483648 && deltaQty <= MAX_INVENTORY_QUANTITY &&
    (itemId === null ? deltaQty === 0 : nonemptyString(itemId)) &&
    (maxQty === Infinity || Number.isSafeInteger(maxQty) && maxQty >= 0) &&
    (playerMesh === null || nonemptyString(playerMesh));
}

export function validWalletBalance(amount) {
  return Number.isSafeInteger(amount) && amount >= 0;
}

export function validInventoryQuantity(quantity) {
  return Number.isSafeInteger(quantity) && quantity >= 0 && quantity <= MAX_INVENTORY_QUANTITY;
}

// Store exactly the same JSON representation in online and offline receipts.
// Validate before any wallet/inventory mutation, including circular input.
export function prepareEconomyMeta(meta) {
  try {
    const json=JSON.stringify(meta);
    if (typeof json !== "string") return null;
    return { json, value: JSON.parse(json) };
  } catch {
    return null;
  }
}
