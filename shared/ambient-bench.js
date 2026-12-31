import { hasTerrainGrade, landHeight } from "./island-math.js";
import { createAmbientPlacementLookup } from "./ambient-placement.js";

import { HARBOR_BENCH_SEAT, PICNIC_BENCH_SEAT, MIDNIGHT_BENCH_SEAT, DIVE_BAR_PICNICS } from "./ambient-furniture-data.js";

export { HARBOR_BENCH_SEAT, PICNIC_BENCH_SEAT };
export const BENCH_SETTLE_SECONDS=.68;
export const ambientBenchPose = pose=>pose==="life:doze.seated"||pose==="life:breaktime.seated"||pose==="life:snack.seated"||pose==="life:benchchat.left"||pose==="life:benchchat.right";

export function ambientBenchPlacement(object,map){
  if(!object||object.deleted)return null;
  const midnight=object.assetType==="house:midnightBar";
  const embedded=DIVE_BAR_PICNICS[object.assetType?.replace("house:","")];
  const picnic=object.assetType==="picnic";
  if(!midnight&&!embedded&&!picnic&&object.assetType!=="house:rh-bench")return null;
  const [x,y,z]=object.pos??[], scale=object.scale??1,heading=object.rotY??0;
  // Very short or custom-height benches still decorate the map; this
  // adult rig is only staged where its legs can actually reach the ground.
  if(![x,y,z,scale,heading].every(Number.isFinite)||scale<((midnight||embedded||picnic) ? .80 : .67)||scale>((midnight||embedded) ? 1.15 : picnic ? 1.10 : .92))return null;
  const s=Math.sin(heading),c=Math.cos(heading);
  const local=(u,v)=>({x:x+(u*c+v*s)*scale,z:z+(-u*s+v*c)*scale});
  if(embedded){
    const b=embedded,p=PICNIC_BENCH_SEAT;
    const height=y+(hasTerrainGrade(map)?landHeight(x,z,map):0)+(b.y+p.centerY+p.thickness/2)*scale;
    const slot=side=>{
      const theta=-side*b.angle, ct=Math.cos(theta),st=Math.sin(theta);
      const at=(u,v)=>local(side*b.x+u*ct+v*st,b.z-u*st+v*ct);
      return {id:object.id,heading:heading+theta,height,edge:p.depth/2*scale,seat:at(-.2,p.side),
        front:at(-.2,p.side+.21+.51/scale)};
    };
    return {...slot(-1),mate:slot(1)};
  }
  if(midnight){
    const b=MIDNIGHT_BENCH_SEAT;
    return {id:object.id,heading,height:y+(hasTerrainGrade(map)?landHeight(x,z,map):0)+b.height*scale,
      edge:b.depth*.5*scale,seat:local(b.x,b.z),front:local(b.x,b.frontZ),mate:null};
  }
  // At .80 scale these centers are .976m apart. Narrower slats can
  // seat one, but two broad rigs can touch on the biggest cup gesture.
  // The second seat also remains clear of the bin at the right end.
  const wide=!picnic&&scale>=.80;
  const u=picnic?-.20:wide?-.64:-.41;
  const parts=picnic?PICNIC_BENCH_SEAT:HARBOR_BENCH_SEAT;
  const height=y+(hasTerrainGrade(map)?landHeight(x,z,map):0)+(parts.centerY+parts.thickness*.5)*scale;
  // Sit facing into the open apron, not into the table. One seat per
  // picnic unit is enough to keep the other side of the prop clear.
  const along=picnic?parts.side:.032, apron=(picnic?parts.side+.21:.72)+.51/scale;
  const edge=(picnic?parts.depth*.5:parts.depth*.5-along)*scale;
  const place=u=>({id:object.id,heading,height,edge,seat:local(u,along),front:local(u,apron)});
  return {...place(u),mate:wide?place(.58):null};
}

export const nearestAmbientBench=createAmbientPlacementLookup(ambientBenchPlacement);
