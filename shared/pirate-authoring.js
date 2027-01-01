/** Small, bounded authored data shared by Map Editor and the room. */
const GANGS = [
  ["vice-key-1", "Bilge Rats", "runner", "#f07532", "pistol"],
  ["mangrove-bay-2", "Mud Vipers", "skiff", "#b5c946", "revolver"],
  ["rust-harbor-3", "Iron Wake", "rib", "#d6554d", "smg"],
  ["pelican-strip-4", "Night Fins", "runner", "#d766b9", "revolver"],
  ["coral-heights-5", "Reef Wreckers", "rib", "#ffd260", "smg"],
  ["neon-marina-6", "Voltage Crew", "runner", "#48bbf3", "revolver"],
  ["sunset-blvd-7", "Redline Smugglers", "runner", "#f0575f", "smg"],
  ["starlight-isle-8", "Blackwater Crew", "rib", "#ba9bed", "smg"],
  ["emerald-keys-9", "Jade Runners", "skiff", "#56d59b", "revolver"],
  ["miami-core-10", "Channel Kings", "rib", "#f0ba55", "smg"],
];
export const PIRATE_GANGS = Object.freeze(Object.fromEntries(GANGS.map(([id,name,hull,color,weapon])=>
  [id,Object.freeze({name,hull,color,weapon})])));
export const PIRATE_HULLS = Object.freeze(["runner","rib","skiff"]);
export const PIRATE_TREASURES = Object.freeze(["doubloon","brassCompass","rarePearl","goldIngotFragment","pearlPendant"]);
export const PIRATE_LIMITS = Object.freeze({ zones:8, chests:12, minRadius:36, maxRadius:120 });
export const EMPTY_PIRATE_MAP = Object.freeze({zones:Object.freeze([]),chests:Object.freeze([])});
export const PIRATE_CHEST_PREFIX = "pirate-chest:";
export const PIRATE_DROP_PREFIX = "pirate-drop:";
export const pirateChestId = (region,id) => PIRATE_CHEST_PREFIX + region + ":" + id;
export function pirateGang(regionId,raw=null) {
  const base=PIRATE_GANGS[regionId] ?? PIRATE_GANGS["vice-key-1"];
  return raw?.gang?{...base,...raw.gang}:base;
}
export const PIRATE_WEAPONS=Object.freeze(["pistol","revolver","smg"]);
const gangOK=g=>g && typeof g==="object" && !Array.isArray(g) &&
  (g.name===undefined || typeof g.name==="string" && g.name.trim().length>0 &&
    g.name.length<=36 && !/[<>\x00-\x1f]/.test(g.name)) &&
  (g.color===undefined || typeof g.color==="string" && /^#[a-f0-9]{6}$/i.test(g.color)) &&
  (g.weapon===undefined || PIRATE_WEAPONS.includes(g.weapon));
const validId = id => typeof id==="string" && /^[a-z0-9][a-z0-9_-]{0,39}$/.test(id);
const coord = n => Number.isFinite(n) && Math.abs(n)<=5000;
const between = (n,min,max) => Number.isFinite(n) && n>=min && n<=max;
const fix = n => Math.round(n*1000)/1000;
const present = (v,accept) => v === undefined || accept(v);
const point = p => p && validId(p.id) && coord(p.x) && coord(p.z);
const zoneOK = z => point(z) && between(z.radius,PIRATE_LIMITS.minRadius,PIRATE_LIMITS.maxRadius) &&
  present(z.chance,n=>between(n,0,0.6)) && present(z.crew,n=>n===1||n===2) &&
  present(z.cooldown,n=>between(n,80,600)) && present(z.hull,h=>PIRATE_HULLS.includes(h)) &&
  present(z.enabled,b=>typeof b==="boolean");
const chestOK = c => point(c) && PIRATE_TREASURES.includes(c.itemId) &&
  present(c.yaw,y=>between(y,-Math.PI*2,Math.PI*2)) && present(c.enabled,b=>typeof b==="boolean");

function checked(rows,max,check) {
  if(!Array.isArray(rows)||rows.length>max)return false;
  const ids=new Set();
  return rows.every(row=>{
    if(!check(row)||ids.has(row.id))return false;
    ids.add(row.id);return true;
  });
}
export function validPirates(raw) {
  return Boolean(raw && typeof raw==="object" && !Array.isArray(raw) &&
    present(raw.enabled,b=>typeof b==="boolean") && present(raw.gang,gangOK) &&
    checked(raw.zones??[],PIRATE_LIMITS.zones,zoneOK) &&
    checked(raw.chests??[],PIRATE_LIMITS.chests,chestOK) &&
    !(raw.chests??[]).some(c=>(raw.zones??[]).some(z=>z.id===c.id)));
}
export function normalizePirates(raw) {
  if(!validPirates(raw))return null;
  const zones=(raw.zones??[]).map(z=>({id:z.id,x:fix(z.x),z:fix(z.z),radius:fix(z.radius),
    chance:fix(z.chance??.26),crew:z.crew??1,cooldown:Math.round(z.cooldown??140),
    ...(z.hull?{hull:z.hull}:{}),...(z.enabled===false?{enabled:false}:{})}));
  const chests=(raw.chests??[]).map(c=>({id:c.id,x:fix(c.x),z:fix(c.z),yaw:fix(c.yaw??0),
    itemId:c.itemId,...(c.enabled===false?{enabled:false}:{})}));
  const gang=raw.gang?Object.fromEntries(Object.entries({
    name:raw.gang.name?.trim(),color:raw.gang.color?.toLowerCase(),weapon:raw.gang.weapon
  }).filter(([,value])=>value!=null)):null;
  return zones.length||chests.length||raw.enabled===false||gang?{zones,chests,
    ...(raw.enabled===false?{enabled:false}:{}),...(gang?{gang}:{})}:null;
}

export const isPiratePickup = id => id.startsWith(PIRATE_CHEST_PREFIX)||id.startsWith(PIRATE_DROP_PREFIX);
