import authoredOffsets from "./interior-furniture-offsets-data.js";
import {homePropSpec} from "./home-prop-catalog.js";

export const INTERIOR_FURNITURE_ROUTE="/__save-interior-furniture";
export const INTERIOR_FURNITURE_SOURCE="shared/interior-furniture-offsets-data.js";
export const INTERIOR_FURNITURE_PREFIX="// Shared authored interior furniture translations in metres. Written by Model Editor.\nexport default ";
export const EMPTY_FURNITURE_OFFSET=Object.freeze([0,0]);
export const sameFurnitureOffset=(a,b)=>a[0]===b[0]&&a[1]===b[1];
export const furnitureOffset=(layout,id,offsets=authoredOffsets[layout])=>
  (offsets&&Object.hasOwn(offsets,id)?offsets[id]:EMPTY_FURNITURE_OFFSET);
export const defaultFurnitureLayout=layout=>authoredOffsets[layout]??{};
export const validFurnitureOffset=value=>Array.isArray(value)&&value.length===2&&
  value.every(n=>Number.isFinite(n)&&Math.abs(n)<=32&&Math.round(n*100)/100===n);

const extents=spec=>{
  const a=spec.heading??0,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));
  return [(spec.w*c+spec.d*s)*.5,(spec.w*s+spec.d*c)*.5];
};
const overlaps=(a,b)=>a[0]<b[2]-.012&&a[2]>b[0]+.012&&a[1]<b[3]-.012&&a[3]>b[1]+.012;
const box=(x,z,hw,hd)=>[x-hw,z-hd,x+hw,z+hd];
export function canPlaceInteriorFurniture(plan,id,offset,offsets) {
  const original=plan.furnitureSource?.find(p=>p.editId===id);
  if(!original||!validFurnitureOffset(offset))return false;
  if(sameFurnitureOffset(offset,EMPTY_FURNITURE_OFFSET))return true;
  const spec=homePropSpec(original),[hw,hd]=extents(spec),x=spec.x+offset[0],z=spec.z+offset[1];
  const floor=[{minX:-plan.width/2,minZ:-plan.depth/2,maxX:plan.width/2,maxZ:plan.depth/2},
    ...(plan.floorExtensions??[])];
  const onFloor=(x,z)=>floor.some(f=>x>=f.minX+.007&&x<=f.maxX-.007&&z>=f.minZ+.007&&z<=f.maxZ-.007);
  if(!onFloor(x,z)||![-hw,hw].every(dx=>[-hd,hd].every(dz=>onFloor(x+dx,z+dz))))return false;
  const bounds=box(x,z,hw,hd);
  const old=box(spec.x,spec.z,hw,hd);
  // Keep the main entry and the staff doorway traversable.
  const keepClear=[box(plan.exit.x,plan.exit.z,Math.min(.38,plan.entryWidth/2),.36),
    ...(plan.swingDoors??[]).map(d=>box(d.x,d.z,d.w/2-.08,.36))];
  if(keepClear.some(r=>overlaps(bounds,r)))return false;
  const anchors=(spec.editAnchors??[]).map(([ax,az])=>box(x+ax,z+az,.19,.18));
  if(anchors.some(a=>!onFloor(a[0],a[1])||!onFloor(a[2],a[3])||keepClear.some(r=>overlaps(a,r))))return false;
  for(const w of plan.walls) {
    if(w.collision===false||w.elevation)continue;
    const r=[Math.min(w.x1,w.x2)-.045,Math.min(w.z1,w.z2)-.045,Math.max(w.x1,w.x2)+.045,Math.max(w.z1,w.z2)+.045];
    if((overlaps(bounds,r)&&!overlaps(old,r))||anchors.some(a=>overlaps(a,r)))return false;
  }
  if(spec.solid)for(const p of plan.furnitureSource){
    if(p===original)continue;
    const other=homePropSpec(p);
    if(!other.solid||(other.y??0)>.7)continue;
    const [dx,dz]=furnitureOffset(plan.furnitureLayoutId,p.editId,offsets);
    const [a,b]=extents(other);
    const otherBounds=box(other.x+dx,other.z+dz,a,b);
    if((overlaps(bounds,otherBounds)&&!overlaps(old,box(other.x,other.z,a,b)))||anchors.some(a=>overlaps(a,otherBounds)))return false;
  }
  return true;
}
