// Local-only distribution and CPU audit. Never starts a server, opens a
// socket, or reads a save. Run: bun scripts/audit-island-life.mjs [region-id]
import { readFileSync } from "node:fs";
import { createAmbientLife } from "../shared/ambient-life.js";
import { createAmbientHabitats } from "../shared/ambient-life-habitats.js";
import { normalizeIslandMap } from "../shared/island-map-schema.js";
import { buildIslandStaticLayout } from "../shared/island-layout.js";
import { registerStaticCoastline } from "../shared/coastline-index.js";
import { registerStaticPierCollisionMap } from "../shared/island-math.js";
import { registerStaticColliders } from "../shared/static-collider-index.js";
import { deriveDoors } from "../shared/interiors.js";
import { NpcManager } from "../shared/npc-manager.js";
import { isNightTime } from "../shared/night-workers.js";

const regions=["vice-key-1","mangrove-bay-2","rust-harbor-3"];
const phases=[["early",.22],["day",.49],["after-work",.74],["late",.89],["deep-night",.045]];
const seeds=[2027,3421,7719];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const fast=(x)=>Math.round(x*1e3)/1e3;
const frequency=values=>Object.fromEntries([...new Set(values)].sort().map(k=>[k,values.filter(v=>v===k).length]));
const percentile=(data,p)=>fast(data[Math.min(data.length-1,Math.floor(data.length*p))]);
const selected=process.argv[2];
if(selected&&!regions.includes(selected))throw new Error("Unknown ambient region: "+selected);

function createRegion(id){
  const map=normalizeIslandMap(JSON.parse(readFileSync(new URL("../data/island-maps/"+id+".json",import.meta.url),"utf8")));
  registerStaticCoastline(map.terrain,{preserveExisting:true});
  registerStaticPierCollisionMap(map);
  const {colliders,buildingAnchors}=buildIslandStaticLayout({map});
  registerStaticColliders(colliders);
  const doors=deriveDoors(buildingAnchors);
  let habitat;
  function manager(seed,enabled){
    const npcs=new NpcManager({seed,map,colliders});
    npcs.spawnDefaultPopulation({police:3,drivers:0});
    const beaches=npcs.spawnBeachPopulation();
    habitat??=createAmbientHabitats({map,colliders,buildingAnchors,doors,beaches,
      population:npcs.authoredPopulation,authoredPeople:npcs.authoredPlan.people});
    if(enabled)npcs.ambientLife=createAmbientLife(habitat,npcs.npcs,{regionId:id,seed});
    return npcs;
  }
  manager(seeds[0],false);
  return {habitat,manager};
}

function viewersFor(habitat,round){
  // Spread four observers over semantic neighborhoods, then move to
  // fresh sites every 35 simulated seconds. These are survey viewpoints,
  // not an assertion about a particular user's walk or simulated traffic.
  const venues=[...new Set(habitat.sites.map(s=>s.kind))];
  const players=[];
  for(let i=0;i<venues.length&&players.length<4;i++){
    const group=habitat.sites.filter(s=>s.kind===venues[(round+i)%venues.length]);
    const site=group[(round*7+i*5)%group.length];
    for(const radians of [0,Math.PI/2,Math.PI,-Math.PI/2]){
      const view={id:"survey/"+i,mode:"foot",x:site.x+Math.sin(radians)*6.4,z:site.z+Math.cos(radians)*6.4};
      if(!habitat.canWalk(view.x,view.z)||players.some(p=>distance(p,view)<40))continue;
      players.push(view);break;
    }
  }
  return players;
}

function run(manager,habitat,seed,enabled,hour,playersCount=4,ticks=1250){
  const npcs=manager(seed,enabled);
  npcs.syncNightWorkers(isNightTime(hour));
  const times=[], counts=new Map(), sitesById=new Map(habitat.sites.map(s=>[s.id,s]));
  let maxRoom=0, players=[];
  for(let tick=0;tick<ticks;tick++){
    if(tick%700===0)players=playersCount?viewersFor(habitat,Math.floor(tick/700)+seed%11).slice(0,playersCount):[];
    const start=performance.now();
    npcs.update(.05,{players,worldTime:hour});
    if(tick>=120)times.push(performance.now()-start);
    if(!enabled||tick%8)continue;
    const frame=npcs.ambientLife.inspect();
    maxRoom=Math.max(maxRoom,frame.scenes.length);
    for(const scene of frame.scenes){
      const site=sitesById.get(scene.site);
      if(scene.stage!=="perform"||!players.some(p=>distance(p,site)<44))continue;
      counts.set(scene.site+":"+scene.activity+":"+scene.actors.join(","),site.bench?scene.activity+" (seated)":site.towel?scene.activity+" (umbrella towel)":scene.activity);
    }
  }
  times.sort((a,b)=>a-b);
  return {p50:percentile(times,.5),p95:percentile(times,.95),p99:percentile(times,.99),population:npcs.npcs.length,maxRoom,
    activities:[...counts.values()]};
}

for(const id of (selected?[selected]:regions)){
  const {manager,habitat}=createRegion(id), data={region:id,sites:frequency(habitat.sites.map(s=>s.kind)),
    dryWaterEdges:habitat.sites.filter(s=>Number.isFinite(s.waterHeading)).length,distribution:{},timing:[]};
  for(const [phase,hour] of phases){
    const rows=seeds.map(seed=>run(manager,habitat,seed,true,hour));
    data.distribution[phase]={countBySeed:rows.map(r=>r.activities.length),types:frequency(rows.flatMap(r=>r.activities)),
      peakScenes:Math.max(...rows.map(r=>r.maxRoom)),population:rows.map(r=>r.population)};
  }
  for(const players of [0,4])for(const seed of seeds){
    // Alternate measurement order to reduce one-way JIT/GC bias.
    const order=seeds.indexOf(seed)%2?[true,false]:[false,true];
    const byMode=Object.fromEntries(order.map(on=>[on?"with":"without",run(manager,habitat,seed,on,.49,players,1550)]));
    for(const mode of Object.values(byMode))delete mode.activities;
    data.timing.push({players,seed,...byMode});
  }
  console.log(JSON.stringify(data));
}
