import { resolveMapGround, resolveGround, pointInParts } from "./ground-resolver.js";
import { createCollectibleRoadGuard } from "./collectible-road-guard.js";
import { onCustomLand } from "./island-math.js";

export const FLAMINGO_FIND_LIMIT=6;
const around=Array.from({length:4},(_,i)=>[Math.cos(i*Math.PI/2)*.48,Math.sin(i*Math.PI/2)*.48]);

export function flamingoYardHabitats(map,colliders=[],anchors=null){
  if(!map?.terrain?.polygon?.length)return [];
  // Some islands do not render automatic lots. Derive tight, read-only lot
  // bounds for their explicitly classified homes; do not alter map ground.
  if(anchors&&!anchors.some(a=>["family","rich"].includes(a.category)))return [];
  const ground=resolveMapGround(map)??resolveGround(map,{autoFence:false,lotPadding:5,maxLotRadius:16});
  if(!ground)return [];
  const road=createCollectibleRoadGuard(map);
  const obstacles=(map.objects??[]).filter(o=>!o.deleted&&o.pos?.length>=3&&["foliage","prop","car","fence","beach"].includes(o.category));
  const slots=[];
  const homes=ground.owners.filter(o=>o.type==="building" && ["family","rich"].includes(o.fp.recipe?.category) && o.lot?.length)
    .sort((a,b)=>a.id.localeCompare(b.id));
  for(const home of homes){
    const paths=[];
    const valid=(x,z)=>pointInParts(x,z,home.lot)&&around.every(([dx,dz])=>pointInParts(x+dx,z+dz,home.lot)) &&
      onCustomLand(x,z,.8,map.terrain)&&!road(x,z) &&
      !colliders.some(c=>Math.abs(x-c.x)<c.halfW+.55&&Math.abs(z-c.z)<c.halfD+.55)&&
      !ground.patches.some(p=>p.material!=="grass"&&pointInParts(x,z,p.parts,.35))&&
      !obstacles.some(o=>Math.hypot(x-o.pos[0],z-o.pos[2])<(o.category==="car"?2.4:.75)*(o.scale??1));
    const sin=Math.sin(home.rotY),cos=Math.cos(home.rotY);
    // Test the lawn just beyond each wall, including front corners, then
    // the sides/back if the driveway or another authored object intervenes.
    for(const gap of [1.1,2.1,3.2]){
      const w=home.halfW,d=home.halfD;
      const candidates=[
        [-w*.6,d+gap],[w*.6,d+gap],[0,d+gap],
        [-w-gap,d*.35],[w+gap,d*.35],[-w-gap,-d*.35],[w+gap,-d*.35],
        [-w*.6,-d-gap],[w*.6,-d-gap],[0,-d-gap],
      ];
      for(const [lx,lz] of candidates){
        const x=home.x+lx*cos+lz*sin,z=home.z-lx*sin+lz*cos;
        if(!valid(x,z))continue;
        const path=[{x,z,d:0}];
        // Same historical house/back collectible flag if already awarded.
        // Property on array is server-only; JSON arrays omit named fields.
        path.rewardFlag="collectible:"+home.id+":back";
        paths.push(path);
        if(paths.length>=4)break;
      }
      if(paths.length>=4)break;
    }
    if(paths.length)slots.push(paths);
  }
  return slots;
}