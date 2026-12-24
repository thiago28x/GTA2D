import { COLLECTING_ITEMS } from "./collecting-items.js";
import { PALM_FOLIAGE_PRESETS } from "../game3d/palm-foliage-presets.js";

// These policies are shared by map validation, editor, preview and gameplay.
// An item ID identifies the fruit; a tree's stable map ID identifies its crop.
const palmAssets = new Set(["palm", ...PALM_FOLIAGE_PRESETS.map(preset => preset.type)]);
const noFruit = Object.freeze([]);
const cropChoices = kind => Object.freeze(Object.keys(COLLECTING_ITEMS)
  .filter(id => (COLLECTING_ITEMS[id].subtype === "treeFruit" && COLLECTING_ITEMS[id].treeKind === kind)));
const palms = cropChoices("palm");
const leafy = cropChoices("leafy");

export const TREE_CROP_SIZE = 6;
export const TREE_REFILL_MS = 45_000;
export const TREE_HIT_INTERVAL_MS = 320;

export function fruitChoices(entry) {
  if (entry?.source !== "added" || entry.category !== "foliage") return noFruit;
  if (palmAssets.has(entry.assetType)) return palms;
  return entry.assetType === "leafy" ? leafy : noFruit;
}

export function validTreeFruit(entry, fruit) {
  const choices = fruitChoices(entry);
  return choices.length > 0 && (fruit === "none" || choices.includes(fruit));
}

function stableHash(id) {
  let hash = 2166136261;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

export function fruitForTree(entry) {
  const choices = fruitChoices(entry);
  if (!choices.length || entry.deleted || entry.fruit === "none") return null;
  if (choices.includes(entry.fruit)) return entry.fruit;
  // Sparse stable defaults are not written back to authored maps.
  if (typeof entry.id !== "string") return null;
  const hash = stableHash(entry.id);
  return hash % 8 === 0 ? choices[(hash >>> 8) % choices.length] : null;
}
// Auto fruit assignments must keep collection completion possible when the
// current authored map has enough compatible trees. Preserve every explicit
// fruit/none choice and every previous sparse auto crop; only supplement
// genuinely unassigned auto trees. IDs, not object ordering, choose the trees.
export function resolveFruitAssignments(records, minimum=2) {
  const candidates=[], result=new Map(), counts=new Map();
  for(const entry of records ?? []){
    if(!fruitChoices(entry).length || entry.deleted || typeof entry.id!=="string")continue;
    const fruit=fruitForTree(entry);
    if(fruit){result.set(entry.id,fruit);counts.set(fruit,(counts.get(fruit)??0)+1);}
    else if(entry.fruit==null)candidates.push(entry);
  }
  candidates.sort((a,b)=>stableHash(a.id)-stableHash(b.id)||a.id.localeCompare(b.id));
  for(const fruit of [...palms,...leafy]){
    for(const entry of candidates){
      if((counts.get(fruit)??0)>=minimum)break;
      if(result.has(entry.id)||!fruitChoices(entry).includes(fruit))continue;
      result.set(entry.id,fruit);counts.set(fruit,(counts.get(fruit)??0)+1);
    }
  }
  return result;
}
