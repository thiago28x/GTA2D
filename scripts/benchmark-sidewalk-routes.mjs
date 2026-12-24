// CPU-only sampling of authored route setup. The baseline is the exact
// unindexed fallback; indexed tests reuse/cold-build only collider geometry.
import { loadRegionMap } from "../server/world/map-loader.js";
import { buildIslandStaticLayout } from "../shared/island-layout.js";
import { registerStaticCoastline } from "../shared/coastline-index.js";
import { registerStaticPierCollisionMap } from "../shared/island-math.js";
import { registerStaticColliders } from "../shared/static-collider-index.js";
import { sidewalkRoutes } from "../shared/sidewalk-routes.js";
import { createPedestrianNetwork } from "../shared/npc-manager.js";

const ids=["vice-key-1","mangrove-bay-2","rust-harbor-3"];
const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
const round=n=>Math.round(n*100)/100;
for(const id of ids){
  const map=loadRegionMap(id,{strict:true});
  registerStaticCoastline(map.terrain,{preserveExisting:true});
  registerStaticPierCollisionMap(map);
  const {colliders}=buildIslandStaticLayout({map});
  const indexed=registerStaticColliders(colliders.slice());
  const plain=sidewalkRoutes(map,colliders);
  if(JSON.stringify(plain)!==JSON.stringify(sidewalkRoutes(map,indexed)))throw Error(id+" indexed output changed");
  const runs={scan:[],coldIndex:[],warmIndex:[]};
  const order=Object.keys(runs);
  for(let i=0;i<10;i++){
    for(const mode of i%2===0?order:[...order].reverse()){
      const sample=mode==="scan"?colliders:mode==="warmIndex"?indexed:registerStaticColliders(colliders.slice());
      const t=performance.now();
      sidewalkRoutes(map,sample);
      runs[mode].push(performance.now()-t);
    }
  }
  const network=createPedestrianNetwork(map,indexed);
  const probes=Array.from({length:400},(_,i)=>network.spawnNodes[Math.floor((i+.5)*network.spawnNodes.length/400)]);
  const linear=p=>{
    let nearest=null,best=Infinity;
    for(const n of network.nodes){
      const d=Math.hypot(n.x-p.x,n.z-p.z);
      if(d<best){nearest=n;best=d;}
    }
    return nearest;
  };
  const early=p=>network.findNearestNode(p.x,p.z);
  for(const p of probes)if(linear(p)!==early(p))throw Error(id+" exact spawn tie changed");
  const lookups={linear:[],early:[]};
  for(let i=0;i<10;i++){
    for(const [key,find] of i%2===0?[["linear",linear],["early",early]]:[["early",early],["linear",linear]]){
      const t=performance.now();
      for(const p of probes)find(p);
      lookups[key].push(performance.now()-t);
    }
  }
  console.log(JSON.stringify({id,colliders:colliders.length,routes:plain.length,
    nodes:plain.reduce((n,r)=>n+r.points.length,0),
    routeMedianMs:Object.fromEntries(Object.entries(runs).map(([key,values])=>[key,round(median(values))])),
    exactSpawnQueries:probes.length,
    spawnMedianMs:Object.fromEntries(Object.entries(lookups).map(([key,values])=>[key,round(median(values))]))}));
}
