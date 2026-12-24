import { hasTerrainGrade, landHeight } from "./island-math.js";
import { SpatialGrid } from "./spatial-grid.js";

// Shared with the Harbor mesh: the NPC sits on the upper slat surface, not
// the asset's 1.2m bounding box or an arbitrary per-island floor offset.
export const HARBOR_BENCH_SEAT = Object.freeze({ centerY:.49, thickness:.082, depth:.48, widthRatio:.68 });
export const BENCH_SETTLE_SECONDS=.68;
export const ambientBenchPose = pose=>pose==="life:doze.seated"||pose==="life:breaktime.seated";
const benchesByMap=new WeakMap();

export function ambientBenchPlacement(object,map){
  if(object?.assetType!=="house:rh-bench"||object.deleted)return null;
  const [x,y,z]=object.pos??[], scale=object.scale??1,heading=object.rotY??0;
  // Very short or custom-height benches still decorate the map; this
  // adult rig is only staged where its legs can actually reach the ground.
  if(![x,y,z,scale,heading].every(Number.isFinite)||scale<.67||scale>.92)return null;
  const s=Math.sin(heading),c=Math.cos(heading), u=-.41*scale;
  const local=v=>({x:x+u*c+v*s,z:z-u*s+v*c});
  const height=y+(hasTerrainGrade(map)?landHeight(x,z,map):0)+
    (HARBOR_BENCH_SEAT.centerY+HARBOR_BENCH_SEAT.thickness*.5)*scale;
  return {id:object.id,heading,height,seat:local(.032*scale),front:local(.72*scale+.51)};
}

export function nearestAmbientBench(map,npc){
  if(!map?.objects||map.regionId!=="rust-harbor-3")return null;
  let data=benchesByMap.get(map);
  if(!data){
    const bins=new SpatialGrid(4), byIndex=[];
    for(const o of map.objects){
      const b=ambientBenchPlacement(o,map);
      if(!b)continue;
      bins.upsert(byIndex.length,b.seat.x,b.seat.z);
      byIndex.push(b);
    }
    data={bins,byIndex};benchesByMap.set(map,data);
  }
  let closest=null,best=1.42**2;
  for(const i of data.bins.queryRadius(npc.x,npc.z,1.42)){
    const bench=data.byIndex[i],dx=bench.front.x-bench.seat.x,dz=bench.front.z-bench.seat.z;
    const t=Math.max(0,Math.min(1,((npc.x-bench.seat.x)*dx+(npc.z-bench.seat.z)*dz)/(dx*dx+dz*dz)));
    const d=(bench.seat.x+dx*t-npc.x)**2+(bench.seat.z+dz*t-npc.z)**2;
    if(d<best){best=d;closest=bench;}
  }
  return closest;
}
