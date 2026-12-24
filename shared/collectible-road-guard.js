import { getRoadLayout } from "./road-furniture.js";
import { getSidewalkSpec, closestPointOnSegment2D } from "./road-network.js";
import { resolveMapGround, resolveStandaloneFences, pointInParts } from "./ground-resolver.js";

// A collectible is not allowed anywhere inside the actual road corridor,
// even if the renderer uses grass for a planted median. Use canonical road
// samples, actual widths/sidewalks, junctions and the ground reserve, with
// conservative caps for turnaround bulbs (which extend past endpoints).
const cache=new WeakMap();
export function createCollectibleRoadGuard(map){
  if(!map?.terrain)return ()=>false;
  if(cache.has(map))return cache.get(map);
  const layout=getRoadLayout(map), ground=resolveMapGround(map)??resolveStandaloneFences(map);
  const CELL=16, grid=new Map();
  function add(ax,az,bx,bz,r){
    const entry={ax,az,bx,bz,r};
    for(let x=Math.floor((Math.min(ax,bx)-r)/CELL);x<=Math.floor((Math.max(ax,bx)+r)/CELL);x++)
      for(let z=Math.floor((Math.min(az,bz)-r)/CELL);z<=Math.floor((Math.max(az,bz)+r)/CELL);z++){
        const key=x+","+z;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(entry);
      }
  }
  for(const {samples,width,road,spec} of layout.sampledRoads){
    const walk=(getSidewalkSpec(road.sidewalk??spec.defaultSidewalk).extraWidth??0)/2;
    const r=width/2+walk+1;
    for(let i=1;i<samples.length;i++)add(...samples[i-1],...samples[i],r);
    for(const start of [true,false]){
      if(!(start?road.culDeSacStart:road.culDeSacEnd))continue;
      const a=samples[start?0:samples.length-1],b=samples[start?1:samples.length-2];
      const d=Math.hypot(a[0]-b[0],a[1]-b[1])||1;
      const radius=width*.9,flare=Math.max(walk+.9,width*.42);
      const angle=Math.acos((width/2+flare)/(radius+flare)),center=(radius+flare)*Math.sin(angle);
      const x=a[0]+(a[0]-b[0])/d*center,z=a[1]+(a[1]-b[1])/d*center;
      add(a[0],a[1],x,z,radius+walk+1);
    }
  }
  for(const j of layout.junctions)add(j.x,j.z,j.x,j.z,j.radius+1.5);
  const guard=(x,z)=>{
    const entries=grid.get(Math.floor(x/CELL)+","+Math.floor(z/CELL))??[];
    if(entries.some(e=>closestPointOnSegment2D(x,z,e.ax,e.az,e.bx,e.bz).dist<=e.r))return true;
    // Includes the exact polygon join/curb geometry, not just samples.
    return pointInParts(x,z,ground?.roadReserve??[],.45);
  };
  // Only room-map snapshots use this helper, not mutable live editor maps.
  cache.set(map,guard);
  return guard;
}