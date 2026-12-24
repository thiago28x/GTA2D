import { hasTerrainGrade, landHeight } from "./island-math.js";
import { createAmbientPlacementLookup } from "./ambient-placement.js";

import { HARBOR_BENCH_SEAT, PICNIC_BENCH_SEAT } from "./ambient-furniture-data.js";

export { HARBOR_BENCH_SEAT, PICNIC_BENCH_SEAT };
export const BENCH_SETTLE_SECONDS=.68;
export const ambientBenchPose = pose=>pose==="life:doze.seated"||pose==="life:breaktime.seated"||pose==="life:snack.seated";

export function ambientBenchPlacement(object,map){
  if(!object||object.deleted)return null;
  const picnic=object.assetType==="picnic";
  if(!picnic&&object.assetType!=="house:rh-bench")return null;
  const [x,y,z]=object.pos??[], scale=object.scale??1,heading=object.rotY??0;
  // Very short or custom-height benches still decorate the map; this
  // adult rig is only staged where its legs can actually reach the ground.
  if(![x,y,z,scale,heading].every(Number.isFinite)||scale<(picnic?.80:.67)||scale>(picnic?1.10:.92))return null;
  const s=Math.sin(heading),c=Math.cos(heading), u=(picnic?-.20:-.41)*scale;
  const local=v=>({x:x+u*c+v*s,z:z-u*s+v*c});
  const parts=picnic?PICNIC_BENCH_SEAT:HARBOR_BENCH_SEAT;
  const height=y+(hasTerrainGrade(map)?landHeight(x,z,map):0)+(parts.centerY+parts.thickness*.5)*scale;
  // Sit facing into the open apron, not into the table. One seat per
  // picnic unit is enough to keep the other side of the prop clear.
  return {id:object.id,heading,height,seat:local((picnic?parts.side:.032)*scale),
    front:local((picnic?parts.side+.21:.72)*scale+.51)};
}

export const nearestAmbientBench=createAmbientPlacementLookup(ambientBenchPlacement);
