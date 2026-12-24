import { SpatialGrid } from "./spatial-grid.js";

// Renderer finds the station only when a station pose is first shown.
// Canonical maps are immutable and a new room carries a new map identity.
export function createAmbientPlacementLookup(readPlacement){
  const byMap=new WeakMap();
  return function nearestPlacement(map,npc){
    if(!map?.objects)return null;
    let data=byMap.get(map);
    if(!data){
      const bins=new SpatialGrid(4), byIndex=[];
      for(const o of map.objects){
        const station=readPlacement(o,map);
        if(!station)continue;
        const slots=station.mate?[station,station.mate]:[station];
        for(const slot of slots){
          bins.upsert(byIndex.length,slot.seat.x,slot.seat.z);
          byIndex.push(slot);
        }
      }
      data={bins,byIndex};byMap.set(map,data);
    }
    let closest=null,best=1.65**2;
    for(const i of data.bins.queryRadius(npc.x,npc.z,1.65)){
      const station=data.byIndex[i], dx=station.front.x-station.seat.x,dz=station.front.z-station.seat.z;
      const t=Math.max(0,Math.min(1,((npc.x-station.seat.x)*dx+(npc.z-station.seat.z)*dz)/(dx*dx+dz*dz)));
      const d=(station.seat.x+dx*t-npc.x)**2+(station.seat.z+dz*t-npc.z)**2;
      if(d<best){best=d;closest=station;}
    }
    return closest;
  };
}
