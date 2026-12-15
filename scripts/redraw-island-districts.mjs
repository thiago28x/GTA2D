// One intentional macro-zoning redraw, not a gameplay generator. Existing
// objects, roads, coast and protected site masks survive.
import {readFileSync,writeFileSync} from "node:fs";
import {REGIONS} from "../shared/regions.js";
import {getIslandPolygon,onCustomLand,getIslandBoundsZ} from "../shared/island-math.js";
import {getRoadLayout} from "../shared/road-furniture.js";
import {closestPointOnSegment2D} from "../shared/road-network.js";
import {normalizeIslandMap} from "../shared/island-map-schema.js";
import {normalizeZones,zoneCellKey} from "../shared/island-zones.js";
import {formatNeighborhoodMap} from "./build-island-neighborhoods.mjs";

export const ORDER=["commercial-budget","commercial-premium","housing-budget","housing-rich"];
// Seed points are intersections and neighborhood centers, not circles to
// paint. Balance a continuous partition around them; coast and keep-clear
// cells carve its edges without scattering tiny disconnected lots.
export const CENTERS={
  "vice-key-1":[[-4,10],[68,14],[-67,8],[5,-25]],
  "mangrove-bay-2":[[-59,7],[81,12],[-22,38],[50,-38]],
  "rust-harbor-3":[[-108,10],[241,184],[-285,275],[160,358]],
  "pelican-strip-4":[[5,-58],[50,5],[-34,44],[28,116]],
  "coral-heights-5":[[-17,-23],[124,-39],[-87,41],[83,101]],
  "neon-marina-6":[[-28,13],[66,19],[-68,-22],[55,-23]],
  "sunset-blvd-7":[[-39,5],[41,22],[-87,-14],[22,-24]],
  "starlight-isle-8":[[-17,-3],[56,-3],[-64,16],[74,-25]],
  "emerald-keys-9":[[6,14],[52,14],[-47,26],[35,-19]],
  "miami-core-10":[[-83,2],[69,7],[-38,19],[48,-23]],
};
const TARGET=[.245,.11,.365,.28];
const N4=[[1,0],[-1,0],[0,1],[0,-1]];
const dist2=(x,z)=>x*x+z*z;

function connectedParts(grid){
  const seen=new Set(),out=[];
  for(const [key,cell] of grid){
    if(seen.has(key))continue;
    const queue=[cell];seen.add(key);
    for(let i=0;i<queue.length;i++){
      const here=queue[i];
      for(const [u,v] of N4){
        const k=zoneCellKey(here.cx+u,here.cz+v);
        if(!seen.has(k)&&grid.has(k)){seen.add(k);queue.push(grid.get(k));}
      }
    }
    out.push(queue);
  }
  return out;
}

function cleanEdges(records){
  // Rejoin a stray cell or tiny coast fragment with its immediate neighbor.
  // Larger water-separated boroughs are not joined artificially.
  const pending=new Map();
  for(const id of ORDER){
    const same=new Map([...records].filter(([,c])=>c.id===id));
    for(const part of connectedParts(same)){
      if(part.length>=7)continue;
      const touches=new Map();
      for(const c of part)for(const [u,v] of N4){
        const next=records.get(zoneCellKey(c.cx+u,c.cz+v));
        if(next&&next.id!==id)touches.set(next.id,(touches.get(next.id)||0)+1);
      }
      const winner=[...touches].sort((a,b)=>b[1]-a[1])[0]?.[0];
      if(winner)for(const c of part)pending.set(c,winner);
    }
  }
  for(const [c,id] of pending)c.id=id;
}

function onePremiumPocket(records, target, seed){
  const id="commercial-premium";
  const parts=connectedParts(new Map([...records].filter(([,c])=>c.id===id)));
  const near=c=>dist2(c.x-seed[0],c.z-seed[1]);
  const closest=part=>Math.min(...part.map(near));
  parts.sort((a,b)=>closest(a)-closest(b));
  if(!parts[0])return;
  const kept=new Set(parts[0]);
  for(const part of parts.slice(1))for(const c of part){
    // Recolor the small patch across the channel to its best surrounding use.
    const choice=[0,2,3].sort((i,j)=>c.power[i]-c.power[j])[0];
    c.id=ORDER[choice];
  }
  while(kept.size<target){
    const rim=new Set();
    for(const c of kept)for(const [u,v] of N4){
      const q=records.get(zoneCellKey(c.cx+u,c.cz+v));
      if(q&&!kept.has(q))rim.add(q);
    }
    const next=[...rim].sort((a,b)=>near(a)-near(b))[0];
    if(!next)break;
    kept.add(next);next.id=id;
  }
}

export function fourDistrictPaint(map) {
  const seed=CENTERS[map.regionId];
  if(!seed)throw Error("No district centers for "+map.regionId);
  const terrain=map.terrain, previous=normalizeZones(map.zones), size=previous?.cell??8;
  const ring=terrain.polygon??getIslandPolygon(map);
  const points=[...ring,...(terrain.islets??[]).flatMap(([outer])=>outer)];
  const x0=Math.min(...points.map(p=>p[0])),x1=Math.max(...points.map(p=>p[0]));
  const z0=Math.min(...points.map(p=>p[1])),z1=Math.max(...points.map(p=>p[1]));
  const water=terrain.polygon?((x,z)=>onCustomLand(x,z,.25,terrain)):((x,z)=>{
    const b=getIslandBoundsZ(x,map);return !!b&&z>b.northZ+.15&&z<b.southZ-.15;
  });
  const roadSegments=getRoadLayout(map).sampledRoads.flatMap(({road,samples})=>
    road.type==="dirt"?[]:samples.slice(1).map((p,i)=>[samples[i],p]));
  let total=0;
  const grid=new Map();
  for(let x=Math.floor(x0/size);x<=Math.floor(x1/size);x++)for(let z=Math.floor(z0/size);z<=Math.floor(z1/size);z++){
    const u=(x+.5)*size,v=(z+.5)*size;
    if(water(u,v))grid.set(zoneCellKey(x,z),{cx:x,cz:z,x:u,z:v});
  }
  const protectedCells={},records=new Map();
  const quay=map.regionId==="mangrove-bay-2";
  for(const group of connectedParts(grid)){
    const served=group.length>=19||group.some(c=>roadSegments.some(([a,b])=>
      closestPointOnSegment2D(c.x,c.z,...a,...b).dist<9));
    for(const c of group){
      const key=zoneCellKey(c.cx,c.cz), existing=previous?.protected?.[key];
      if(existing){protectedCells[key]=existing;continue;}
      if(quay&&c.x< -68&&c.x> -99&&c.z>39&&c.z<57){
        protectedCells[key]="industrial";continue;
      }
      if(!served){protectedCells[key]="greenbelt";continue;}
      records.set(key,c);total++;
    }
  }
  // Relative weights offset squared distances. Scale normalization follows
  // geography (Pelican is long north-south, Miami is long east-west).
  const scales=[Math.max(67,(x1-x0)*.69),Math.max(57,(z1-z0)*.69)];
  for(const c of records.values()){
    c.power=seed.map(([x,z])=>dist2((c.x-x)/scales[0],(c.z-z)/scales[1]));
  }
  const bias=[0,0,0,0];
  for(let i=0;i<55;i++){
    const counts=[0,0,0,0];
    for(const c of records.values()){
      let normal=0;
      for(let j=1;j<4;j++)if(c.power[j]+bias[j]<c.power[normal]+bias[normal])normal=j;
      c.id=ORDER[normal];counts[normal]++;
    }
    for(let j=0;j<4;j++)bias[j]+=(counts[j]/total-TARGET[j])*(i<35?.44:.21);
  }
  cleanEdges(records);
  onePremiumPocket(records,Math.round(total*TARGET[1]),seed[1]);
  const cells={};
  for(const [key,c] of records)cells[key]=c.id;
  return {cell:size,cells,protected:protectedCells};
}

function run(){
 const dirs=process.argv.slice(2),base=new URL("../data/island-maps/",import.meta.url);
 for(const r of REGIONS){
   if(dirs.length&&!dirs.includes(r.id))continue;
   const url=new URL(r.id+".json",base);
   const raw=JSON.parse(readFileSync(url,"utf8")),map=normalizeIslandMap(raw,r.id);
   raw.zones=fourDistrictPaint(map);
   const counts=Object.values(raw.zones.cells).reduce((acc,id)=>(acc[id]=(acc[id]||0)+1,acc),{});
   writeFileSync(url,formatNeighborhoodMap(raw));
   console.log(r.id,JSON.stringify(counts),"protected",Object.keys(raw.zones.protected).length);
 }
}
if(import.meta.url===new URL(process.argv[1],"file:").href)run();
