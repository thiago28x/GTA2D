import { hasTerrainGrade, landHeight } from "./island-math.js";
import { createAmbientPlacementLookup } from "./ambient-placement.js";

import { UMBRELLA_TOWEL, UMBRELLA_DRESSING } from "./ambient-furniture-data.js";

export { UMBRELLA_TOWEL };
export const TOWEL_SETTLE_SECONDS=.78;
export const ambientTowelPose=pose=>pose==="life:sunbathe.towel";
const assetId="beach:beachUmbrellaSet";

export function ambientTowelPlacement(object,map){
  if(object?.assetType!==assetId||object.deleted)return null;
  const [x,y,z]=object.pos??[], s=object.scale??1,angle=object.rotY??0;
  if(![x,y,z,s,angle].every(Number.isFinite)||s<.78||s>1.22)return null;
  const c=Math.cos(angle),sine=Math.sin(angle);
  const part=(u,v,r)=>({x:x+(u*c+v*sine)*s,z:z+(-u*sine+v*c)*s,r:r*s});
  const tile=UMBRELLA_TOWEL, center=part(tile.x,tile.z,0), heading=angle+tile.angle;
  const a=Math.sin(heading),b=Math.cos(heading);
  const at=d=>({x:center.x+a*d,z:center.z+b*d});
  return {id:object.id,heading,scale:s,height:y+(hasTerrainGrade(map)?landHeight(x,z,map):0)+(tile.y+tile.thickness*.5)*s,
    center,seat:at(.21),front:at(tile.length*s*.5+.57),
    canopyParts:Object.values(UMBRELLA_DRESSING).map(p=>part(p.x,p.z,p.r))};
}

export const nearestAmbientTowel=createAmbientPlacementLookup(ambientTowelPlacement);
