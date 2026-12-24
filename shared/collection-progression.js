import { COLLECTING_ITEMS } from "./collecting-items.js";

export const ROTATION_MS = 6 * 60 * 60 * 1000;
export const MAX_RANK = 10;
export const rotationId = serverMs => Math.floor(serverMs / ROTATION_MS);
export const nextRotation = serverMs => (rotationId(serverMs) + 1) * ROTATION_MS;

export const collectionIds = Object.freeze(Object.keys(COLLECTING_ITEMS).filter(id => {
  const item = COLLECTING_ITEMS[id];
  return item.inventory.kind === "stack" && !item.previewOnly &&
    (item.subtype === "treeFruit" || (item.worldSpawn && item.model && item.spawn?.enabled && !item.spawn.window));
}));

// All effects are permanent and stack additively to a bounded rank cap.
// Alternate recipes compete for the same materials, with no paid or seasonal prerequisites.
const rule = (step, ...recipes) => Object.freeze({ step, costs: Object.freeze(recipes[0]), recipes: Object.freeze(recipes.map(Object.freeze)) });
export const upgrades = Object.freeze({
  endurance: rule(.03, {mango:10,honeycomb:5}, {keyLime:8,banana:8}, {guava:8,papaya:4}),
  luck: rule(.02, {"conch-blue":5,rarePearl:1}, {"conch-white":8,vintagePostcard:4}, {"conch-orange":8,vintage45:3}),
  motorhead: rule(.02, {sparkPlug:5,hubcap:3}, {chromeTrim:4,sparkPlug:4}, {hubcap:5,seaGlass:5}),
  capacity: rule(2, {hubcap:3,seaGlass:5}, {sparkPlug:3,goldenFlamingo:1}, {chromeTrim:3,vintageDress:1}),
  swimming: rule(.05, {freshCoconut:5,"crab-red":3}, {"crab-yellow":4,"frog-marsh":4}, {"crab-blue":4,"frog-green":4}),
  detection: rule(.10, {seaGlass:8,doubloon:1}, {"lizard-green":6,vintagePostcard:3}, {"lizard-blue-tail":6,vintage45:2}),
});

export function rankOf(ranks, key) {
  const rank = ranks && Object.hasOwn(ranks,key) ? ranks[key] : 0;
  return Number.isInteger(rank) ? Math.max(0, Math.min(MAX_RANK,rank)) : 0;
}
export function collectionEffect(ranks, key) {
  return Object.hasOwn(upgrades,key) ? rankOf(ranks,key)*upgrades[key].step : 0;
}

export function upgradeCost(key, rank, recipe = 0) {
  if (!Object.hasOwn(upgrades, key) || !Number.isInteger(rank) || rank < 0 || rank >= MAX_RANK ||
      !Number.isInteger(recipe) || !upgrades[key].recipes[recipe]) return null;
  return Object.fromEntries(Object.entries(upgrades[key].recipes[recipe]).map(([id, base]) =>
    [id, id === "goldenFlamingo" || id === "vintageDress" ? 1 : Math.ceil(base * (1 + rank * .24))]));
}
export function collectionLevel(xp) {
  if (!Number.isSafeInteger(xp) || xp < 0) throw new RangeError("Invalid collection XP");
  return 1 + Math.floor(Math.sqrt(xp / 100));
}
export const collectionLevelFloor = level => 100 * (level - 1)**2;

export function previewUpgrade({ ranks, inventory }, key, expectedRank, recipe = 0) {
  const cost = upgradeCost(key, expectedRank, recipe);
  if (!cost || rankOf(ranks,key) !== expectedRank) return null;
  const remaining = { ...inventory };
  for (const [id, amount] of Object.entries(cost)) {
    if (!Number.isSafeInteger(remaining[id]) || remaining[id] < amount) return null;
    remaining[id] -= amount;
  }
  return { ranks: { ...ranks, [key]: expectedRank + 1 }, inventory: remaining };
}
