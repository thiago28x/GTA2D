import { BEACH_WALKERS, BEACH_FASHION } from "./beach-walkers.js";
// Authored scenery population. People and wildlife never share a painted layer.
import { NPC_PRESETS, NPC_PRESETS_BY_ID } from "../npcs3d/presets.js";

export const POPULATION_CELL = 16;
export const MAX_POPULATION_CELLS = 1600;
export const MAX_POPULATION_ANCHORS = 120;
export const MAX_AUTHORED_PEOPLE = 120;
export const MAX_WILDLIFE = 48;
export const WILDLIFE = Object.freeze({
  wildlife_alligator: { name: "American Alligator", file: "American_Alligator.glb", color: "#92bf61", speed: .55 },
  wildlife_dog: { name: "Dog", file: "Coastal_Mutt.glb", color: "#e7b573", speed: 1.35 },
  wildlife_deer: { name: "White-tailed Deer", file: "White_Tailed_Deer.glb", color: "#d7a183", speed: 1.1 },
});
export const POPULATION_MIXES = Object.freeze({
  mix_beach: { name: "Bikini beachgoers", ids: BEACH_WALKERS },
  mix_club: { name: "Nightclub crowd", ids: ["night_clubber","neon_club","diva_noite","landmark_neon_satin","y2k_party","rave_girl","miami_glam","goth_baddie"] },
  mix_docks: { name: "Dock workers", ids: ["dock_worker","marina_fisher","mechanic_bob","sailor_girl"] },
  mix_tourists: { name: "Coastal tourists", ids: ["heavy_tourist","resort_sunhat","beach_surfer","tropical_dad","lucia_casual"] },
});
// These adult studio/venue looks are available for hand-authored nightlife
// placements only; do not inject them into the ordinary street roster.
const nightlifeLooks=["fishnet_clubber","goth_baddie","y2k_party","miami_glam","rave_girl",
  "landmark_neon_dancer","landmark_neon_satin","landmark_marea_dancer","landmark_velvet_guest","landmark_jade_guest","landmark_rose_barmaid",
  "casino_dress_velvet_emerald","casino_dress_velvet_ruby","casino_dress_deco_gold","casino_dress_wrap_amethyst","casino_dress_wrap_gold","casino_emerald_silk"];
export const POPULATION_PRESETS = [...NPC_PRESETS,...[...nightlifeLooks, ...BEACH_FASHION].map(id=>NPC_PRESETS_BY_ID[id]).filter(Boolean)]
  .filter(p => !p.storyline && !p.id.startsWith("police_") && !p.id.startsWith("hooker_"));
const humanIds = new Set(POPULATION_PRESETS.map(p=>p.id));
export const isWildlife = id => Object.hasOwn(WILDLIFE,id);
export const isPopulationHuman = id => humanIds.has(id) || Object.hasOwn(POPULATION_MIXES,id);
export const populationName=id=>WILDLIFE[id]?.name??POPULATION_MIXES[id]?.name??NPC_PRESETS_BY_ID[id]?.name??id;
export const emptyPopulation=()=>({anchors:[],humans:{},wildlife:{}});
export const populationCellKey=(x,z)=>Math.floor(x/POPULATION_CELL)+","+Math.floor(z/POPULATION_CELL);
export const populationCellCenter=key=>key.split(",").map(n=>(Number(n)+.5)*POPULATION_CELL);
export const activePopulationSchedule=(schedule,night)=>schedule==="always" || schedule===(night?"night":"day");
const schedules=new Set(["always","day","night"]);
const behaviors=new Set(["stand","wander","sit","chat","smoke"]);
const basicBehaviors=new Set(["stand","wander"]);
const validCoord=n=>Number.isFinite(n)&&Math.abs(n)<=3200;
const cleanKey=key=>/^-?\d{1,3},-?\d{1,3}$/.test(key)&&key.split(",").every(n=>Math.abs(+n)<=200&&String(+n)===n);
const validPreset=(id,layer)=>typeof id==="string"&&(layer==="wildlife"?isWildlife(id):layer==="humans"?isPopulationHuman(id):isPopulationHuman(id)||isWildlife(id));
function validStyle(v,layer){
  return v && typeof v==="object" && validPreset(v.preset,layer) && schedules.has(v.schedule) &&
    (layer || isWildlife(v.preset) ? basicBehaviors.has(v.behavior) : behaviors.has(v.behavior));
}
export function normalizePopulation(raw){
  if(!raw||typeof raw!=="object")return null;
  const out=emptyPopulation(),ids=new Set();
  for(const a of Array.isArray(raw.anchors)?raw.anchors:[]){
    if(out.anchors.length>=MAX_POPULATION_ANCHORS)break;
    if(!validStyle(a)||typeof a.id!=="string"||!/^[-\w]{1,64}$/.test(a.id)||ids.has(a.id)||!validCoord(a.x)||!validCoord(a.z)||!Number.isFinite(a.heading))continue;
    ids.add(a.id);
    out.anchors.push({id:a.id,x:Math.round(a.x*100)/100,z:Math.round(a.z*100)/100,heading:Math.atan2(Math.sin(a.heading),Math.cos(a.heading)),preset:a.preset,schedule:a.schedule,behavior:a.behavior});
  }
  for(const layer of ["humans","wildlife"]){
    let count=0;
    for(const [key,v] of Object.entries(raw[layer]??{})){
      if(count>=MAX_POPULATION_CELLS)break;
      if(cleanKey(key)&&validStyle(v,layer)&&Number.isInteger(v.count)&&v.count>=0&&v.count<=4)
        {out[layer][key]={preset:v.preset,count:v.count,schedule:v.schedule,behavior:v.behavior};count++;}
    }
  }
  return out.anchors.length||Object.keys(out.humans).length||Object.keys(out.wildlife).length?out:null;
}
export function validPopulation(raw){
  if(!raw||typeof raw!=="object"||Array.isArray(raw)||!Array.isArray(raw.anchors)||raw.anchors.length>MAX_POPULATION_ANCHORS)return false;
  if(!raw.humans||!raw.wildlife||typeof raw.humans!=="object"||typeof raw.wildlife!=="object"||Array.isArray(raw.humans)||Array.isArray(raw.wildlife))return false;
  const norm=normalizePopulation(raw)??emptyPopulation();
  return norm.anchors.length===raw.anchors.length&&["humans","wildlife"].every(k=>Object.keys(raw[k]).length===Object.keys(norm[k]).length);
}
export function hasHumanOverride(pop,x,z){
  return !!pop && Object.hasOwn(pop.humans,populationCellKey(x,z));
}
export function paintPopulation(pop,x,z,radius,layer,style){
  if(!["humans","wildlife"].includes(layer)||!validCoord(x)||!validCoord(z)||!Number.isFinite(radius))return false;
  const target=pop[layer];radius=Math.max(POPULATION_CELL/2,Math.min(128,radius));
  let changed=false, count=Object.keys(target).length;
  for(let cx=Math.floor((x-radius)/POPULATION_CELL);cx<=Math.floor((x+radius)/POPULATION_CELL);cx++){
    for(let cz=Math.floor((z-radius)/POPULATION_CELL);cz<=Math.floor((z+radius)/POPULATION_CELL);cz++){
      const key=cx+","+cz;
      if(!cleanKey(key)||(key!==populationCellKey(x,z)&&Math.hypot((cx+.5)*POPULATION_CELL-x,(cz+.5)*POPULATION_CELL-z)>radius))continue;
      if(!style){if(Object.hasOwn(target,key)){delete target[key];changed=true;count--;}}
      else if((Object.hasOwn(target,key)||count<MAX_POPULATION_CELLS)&&JSON.stringify(target[key])!==JSON.stringify(style)){
        if(!Object.hasOwn(target,key))count++;
        target[key]={...style};changed=true;
      }
    }
  }
  return changed;
}
function seedFor(s){let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;}
function rngFor(id){let s=seedFor(id);return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);}
function actualPreset(id,rng){const mix=POPULATION_MIXES[id];return mix?mix.ids[Math.floor(rng()*mix.ids.length)]:id;}
// Resolve a fixed plan once per map. Anchors take priority; painted cells are
// stably ordered. Rejected sites never teleport to unrelated streets.
export function planPopulation(raw,validSite=()=>true){
  const pop=normalizePopulation(raw),people=[],wildlife=[];
  if(!pop)return {people,wildlife,rejected:0,capped:0};
  let rejected=0,capped=0;
  const add=(spec,id,attempt,extent)=>{
    const rng=rngFor(id),preset=actualPreset(spec.preset,rng),animal=isWildlife(preset);
    const list=animal?wildlife:people,cap=animal?MAX_WILDLIFE:MAX_AUTHORED_PEOPLE;
    if(list.length>=cap){capped++;return;}
    for(let i=0;i<attempt;i++){
      const pos=extent?{x:extent[0]+(rng()-.5)*POPULATION_CELL*.8,z:extent[1]+(rng()-.5)*POPULATION_CELL*.8}:{x:spec.x,z:spec.z};
      if(!validSite(pos.x,pos.z,preset)||list.some(p=>Math.hypot(p.x-pos.x,p.z-pos.z)<(animal?2.2:1.2)))continue;
      list.push({...pos,id,preset,schedule:spec.schedule,behavior:spec.behavior,heading:spec.heading??rng()*Math.PI*2,
        bounds:extent?{x:extent[0],z:extent[1],half:POPULATION_CELL/2-.4}:{x:pos.x,z:pos.z,half:3}});
      return;
    }
    rejected++;
  };
  for(const a of pop.anchors)add(a,"anchor:"+a.id,1,null);
  for(const layer of ["humans","wildlife"]){
    for(const key of Object.keys(pop[layer]).sort()){
      const cell=pop[layer][key],center=populationCellCenter(key);
      for(let i=0;i<cell.count;i++)add(cell,layer+":"+key+":"+i,12,center);
    }
  }
  return {people,wildlife,rejected,capped};
}
