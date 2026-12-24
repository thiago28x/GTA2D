import { COLLECTING_ITEMS } from "./collecting-items.js";

export const ROTATION_MS = 6 * 60 * 60 * 1000;
export const MAX_RANK = 10;
export const rotationId = serverMs => Math.floor(serverMs / ROTATION_MS);
export const nextRotation = serverMs => (rotationId(serverMs) + 1) * ROTATION_MS;

// Only playable inventory types count toward completion.
export const collectionIds = Object.freeze(Object.keys(COLLECTING_ITEMS).filter(id => {
  const item = COLLECTING_ITEMS[id];
  return item.inventory.kind === "stack" && !item.previewOnly &&
    (item.subtype === "treeFruit" || (item.worldSpawn && item.spawn?.enabled && !item.spawn.window));
}));

// Values are per rank. Probabilities are fractions, distances are multipliers.
export const upgrades = Object.freeze({
  endurance: { step: .05, costs: { mango: 10, honeycomb: 5 } },
  luck: { step: .02, costs: { "conch-blue": 5, rarePearl: 1 } },
  motorhead: { step: .02, costs: { sparkPlug: 5, hubcap: 3 } },
  capacity: { step: 2, costs: { hubcap: 3, goldenFlamingo: 1 } },
  swimming: { step: .05, costs: { freshCoconut: 5, "crab-red": 3 } },
  detection: { step: .10, costs: { seaGlass: 10, doubloon: 2 } },
});

export function upgradeCost(key, rank) {
  if (!Object.hasOwn(upgrades, key) || !Number.isInteger(rank) || rank < 0 || rank >= MAX_RANK) return null;
  return Object.fromEntries(Object.entries(upgrades[key].costs).map(([id, base]) =>
    [id, id === "goldenFlamingo" ? 1 : Math.ceil(base * (1 + rank / 2))]));
}

export function collectionLevel(xp) {
  if (!Number.isSafeInteger(xp) || xp < 0) throw new RangeError("Invalid collection XP");
  return 1 + Math.floor(Math.sqrt(xp / 100));
}

// A pure spending preview. The server must recompute from locked account state.
export function previewUpgrade({ ranks, inventory }, key, expectedRank) {
  const cost = upgradeCost(key, expectedRank);
  if (!cost || (ranks[key] ?? 0) !== expectedRank) return null;
  const remaining = { ...inventory };
  for (const [id, amount] of Object.entries(cost)) {
    if (!Number.isSafeInteger(remaining[id]) || remaining[id] < amount) return null;
    remaining[id] -= amount;
  }
  return { ranks: { ...ranks, [key]: expectedRank + 1 }, inventory: remaining };
}
