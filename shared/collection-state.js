import { collectionIds, previewUpgrade, rotationId, upgrades } from "./collection-progression.js";
import { COLLECTING_ITEMS } from "./collecting-items.js";

export function initialCollection(inventory, hasFlag = false) {
  const found = collectionIds.filter(id => inventory[id] > 0 || (hasFlag && id === "goldenFlamingo"));
  return { found, xp: found.length * 25, ranks: {}, revision: 0, windowId: -1, counts: {} };
}

export function recordFind(state, id, now = Date.now()) {
  if (!collectionIds.includes(id)) return null;
  const windowId = rotationId(now);
  const counts = windowId === state.windowId ? state.counts : {};
  const count = (counts[id] ?? 0) + 1;
  const rare = COLLECTING_ITEMS[id].rarity === "rare";
  if (rare && count > 3) return null;
  const known = state.found.includes(id);
  return { ...state, revision: state.revision + 1, windowId, counts: { ...counts, [id]: count },
    found: known ? state.found : [...state.found, id], xp: state.xp + (known ? 0 : 25) };
}

export function spendCollection(state, inventory, request) {
  if (request?.revision !== state.revision || typeof request.key !== "string") return null;
  const { key, action } = request;
  const next = { ...state, revision: state.revision + 1 };
  if (action === "convert") {
    const n = inventory[key];
    if (!collectionIds.includes(key) || !Number.isSafeInteger(n) || n < 1 ||
        n !== request.quantity || (n === 1 && request.confirm !== true)) return null;
    // A vendor purchase must never become repeatable XP.
    next.xp += key === "honeycomb" ? 0 : 5;
    return { state: next, inventory: { ...inventory, [key]: n - 1 } };
  }
  if (action !== "upgrade" || !Object.hasOwn(upgrades,key)) return null;
  const change = previewUpgrade({ranks:state.ranks, inventory}, key, request.rank);
  if (!change) return null;
  return { state: { ...next, ranks:change.ranks }, inventory:change.inventory };
}
