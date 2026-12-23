// Test helper: find a current authored road approach rather than freezing map coordinates.
import {getRoadLayout} from "../../shared/road-furniture.js";
import {closestPointOnSegment2D} from "../../shared/road-network.js";
import {canMoveTo} from "../../shared/vehicle-physics.js";

export function clearRoadApproach(map, target, colliders, radius, maxDistance=22) {
  const [x,z]=target;
  const candidates=[];
  for(const road of getRoadLayout(map).sampledRoads) {
    for(let i=1;i<road.samples.length;i++) {
      const a=road.samples[i-1],b=road.samples[i];
      const p=closestPointOnSegment2D(x,z,...a,...b);
      for(const [px,pz] of [[p.x,p.z],a,b]) {
        const d=Math.hypot(px-x,pz-z);
        if(d<=maxDistance)candidates.push({d,point:[px,pz]});
      }
    }
  }
  candidates.sort((a,b)=>a.d-b.d);
  return candidates.find(({point:[px,pz]})=>Array.from({length:31},(_,i)=>
    canMoveTo(px+(x-px)*i/30,pz+(z-pz)*i/30,colliders,radius,.1,map)).every(Boolean))?.point ?? null;
}
