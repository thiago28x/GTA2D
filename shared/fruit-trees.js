import { COLLECTING_ITEMS } from "./collecting-items.js";
import { PALM_FOLIAGE_PRESETS } from "../game3d/palm-foliage-presets.js";

const palms = new Set(["palm", ...PALM_FOLIAGE_PRESETS.map(p => p.type)]);
export const FRUIT_IDS = Object.freeze(Object.keys(COLLECTING_ITEMS).filter(id => COLLECTING_ITEMS[id].subtype === "treeFruit"));
const leafy = Object.freeze(FRUIT_IDS.filter(id => id !== "freshCoconut"));
export const FRUIT_TREE_EVENT = "fruit_tree_hit";
export function fruitChoices(entry) {
  if (entry?.source !== "added" || entry.category !== "foliage") return [];
  if (palms.has(entry.assetType)) return ["freshCoconut"];
  return entry.assetType === "leafy" ? leafy : [];
}
export function validTreeFruit(entry, fruit) {
  return fruitChoices(entry).length > 0 && (fruit === "none" || fruitChoices(entry).includes(fruit));
}
function hash(id) {
  let h=2166136261;
  for(const c of id) h=Math.imul(h^c.charCodeAt(0),16777619);
  return h>>>0;
}
export function fruitForTree(entry) {
  const choices=fruitChoices(entry);
  if(!choices.length || entry.deleted)return null;
  if(entry.fruit==="none")return null;
  if(choices.includes(entry.fruit))return entry.fruit;
  // Sparse stable defaults are not written into the authored map. A manual
  // choice or None always wins over the default.
  const h=hash(entry.id);
  return h%8===0?choices[(h>>>8)%choices.length]:null;
}
export function canShakeTree(weaponId) { return weaponId==="fists"||weaponId==="bat"; }
export function createFruitTrees(map) {
  const cells=new Map(), entries=new Map(), harvests=new Map();
  const key=(x,z)=>Math.floor(x/8)+":"+Math.floor(z/8);
  for(const entry of map?.objects??[]){
    const fruit=fruitForTree(entry);
    if(!fruit)continue;
    const [x,,z]=entry.pos, tree={id:entry.id,type:"fruitTree",fruit,x,z,radius:Math.max(.15,.28*(entry.scale||1))};
    tree.ref=tree; entries.set(tree.id,tree);
    const k=key(x,z);
    if(!cells.has(k))cells.set(k,[]);
    cells.get(k).push(tree);
  }
  return {
    entries,
    snapshot(now) {
      return [...harvests].filter(([,s])=>s.remaining<6&&s.resetAt>now)
        .map(([treeId,s])=>({treeId,remaining:s.remaining,refillMs:s.resetAt-now}));
    },
    near(x,z) {
      const found=[];
      for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
        for(const tree of cells.get(key(x+dx*8,z+dz*8))??[])if(Math.hypot(tree.x-x,tree.z-z)<7)found.push(tree);
      }
      return found;
    },
    hit(id,weaponId,now) {
      const tree=entries.get(id);
      if(!tree||!canShakeTree(weaponId))return null;
      let state=harvests.get(id);
      if(!state||now>=state.resetAt){
        state={remaining:6,last:-Infinity,resetAt:now+45000};harvests.set(id,state);
      }
      if(now-state.last<320)return null;
      state.last=now;
      const count=Math.min(state.remaining,weaponId==="bat"?3:2);
      state.remaining-=count;
      return {event:FRUIT_TREE_EVENT,treeId:id,fruit:tree.fruit,count,remaining:state.remaining,refillMs:state.resetAt-now,x:tree.x,z:tree.z};
    },
  };
}
