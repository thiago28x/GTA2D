import authoredOffsets from "./interior-furniture-offsets-data.js";
import {homePropSpec} from "./home-prop-catalog.js";

export const INTERIOR_FURNITURE_ROUTE="/__save-interior-furniture";
export const INTERIOR_FURNITURE_SOURCE="shared/interior-furniture-offsets-data.js";
export const INTERIOR_FURNITURE_PREFIX="// Shared authored interior furniture translations in metres. Written by Model Editor.\nexport default ";
export const EMPTY_FURNITURE_OFFSET=Object.freeze([0,0]);
export const furnitureRotY=value=>Array.isArray(value)&&Number.isFinite(value[2])?value[2]:0;
export const normalizeFurnitureOffset=(x,z,rotY=0)=>{
  const rx=Math.round(x*100)/100,rz=Math.round(z*100)/100;
  let r=rotY%(Math.PI*2);
  if(r>Math.PI)r-=Math.PI*2;
  if(r<-Math.PI)r+=Math.PI*2;
  r=Math.round(r*100)/100;
  return r===0?[rx,rz]:[rx,rz,r];
};
export const sameFurnitureOffset=(a,b)=>a[0]===b[0]&&a[1]===b[1]&&furnitureRotY(a)===furnitureRotY(b);
export const furnitureOffset=(layout,id,offsets=authoredOffsets[layout])=>
  (offsets&&Object.hasOwn(offsets,id)?offsets[id]:EMPTY_FURNITURE_OFFSET);
export const defaultFurnitureLayout=layout=>authoredOffsets[layout]??{};
export const validFurnitureOffset=value=>Array.isArray(value)&&(value.length===2||value.length===3)&&
  Number.isFinite(value[0])&&Math.abs(value[0])<=32&&Math.round(value[0]*100)/100===value[0]&&
  Number.isFinite(value[1])&&Math.abs(value[1])<=32&&Math.round(value[1]*100)/100===value[1]&&
  (value.length===2||(Number.isFinite(value[2])&&Math.abs(value[2])<=Math.PI*2+.01&&Math.round(value[2]*100)/100===value[2]));
export const FURNITURE_DUP_SEP="__dup";
export function parseFurnitureDupId(id){
  if(typeof id!=="string")return null;
  const idx=id.lastIndexOf(FURNITURE_DUP_SEP);
  if(idx<=0)return null;
  const num=id.slice(idx+FURNITURE_DUP_SEP.length);
  if(!/^[1-9]\d*$/.test(num))return null;
  return {sourceId:id.slice(0,idx),index:Number(num)};
}
export const baseFurnitureId=id=>parseFurnitureDupId(id)?.sourceId??id;
export function nextFurnitureDupId(id,existingIds){
  const sourceId=baseFurnitureId(id);
  let n=1;
  while(existingIds.has(`${sourceId}${FURNITURE_DUP_SEP}${n}`))n++;
  return `${sourceId}${FURNITURE_DUP_SEP}${n}`;
}
export function findFurnitureSource(plan,id){
  if(!id||!plan?.furnitureSource)return null;
  const exact=plan.furnitureSource.find(p=>p.editId===id);
  if(exact)return exact;
  const dup=parseFurnitureDupId(id);
  return dup?plan.furnitureSource.find(p=>p.editId===dup.sourceId)??null:null;
}

const extents=spec=>{
  const a=spec.heading??0,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));
  return [(spec.w*c+spec.d*s)*.5,(spec.w*s+spec.d*c)*.5];
};
const overlaps=(a,b)=>a[0]<b[2]-.012&&a[2]>b[0]+.012&&a[1]<b[3]-.012&&a[3]>b[1]+.012;
const box=(x,z,hw,hd)=>[x-hw,z-hd,x+hw,z+hd];
// Compile once on pointer-down. Neither walls nor other pieces change during
// a drag. The server independently checks the drop against its latest file.
export function furniturePlacementCheck(plan,id,offsets) {
  const original=findFurnitureSource(plan,id);
  if(!id||!original)return ()=>false;
  const isDup=Boolean(parseFurnitureDupId(id));
  const spec=homePropSpec(original),[hw,hd]=extents(spec);
  const floor=[{minX:-plan.width/2,minZ:-plan.depth/2,maxX:plan.width/2,maxZ:plan.depth/2},
    ...(plan.floorExtensions??[])];
  // Adjacent floor patches share an edge. Only actual walls need clearance.
  const onFloor=(x,z)=>floor.some(f=>x>=f.minX&&x<=f.maxX&&z>=f.minZ&&z<=f.maxZ);
  const old=box(spec.x,spec.z,hw,hd);
  // Keep the main entry and the staff doorway traversable.
  const keepClear=[box(plan.exit.x,plan.exit.z,Math.min(.38,plan.entryWidth/2),.36),
    ...(plan.swingDoors??[]).map(d=>box(d.x,d.z,d.w/2-.08,.36))];
  const anchorClear=[...keepClear];
  for(const w of plan.walls) {
    if(w.collision===false||w.elevation)continue;
    const r=[Math.min(w.x1,w.x2)-.045,Math.min(w.z1,w.z2)-.045,Math.max(w.x1,w.x2)+.045,Math.max(w.z1,w.z2)+.045];
    if(isDup||!overlaps(old,r))keepClear.push(r);
    anchorClear.push(r);
  }
  if(spec.solid)for(const p of plan.furnitureSource){
    if(!isDup&&p===original)continue;
    const other=homePropSpec(p);
    if(!other.solid||(other.y??0)>.7)continue;
    const [dx,dz]=furnitureOffset(plan.furnitureLayoutId,p.editId,offsets);
    const [a,b]=extents(other);
    const otherBounds=box(other.x+dx,other.z+dz,a,b);
    if(isDup||!overlaps(old,box(other.x,other.z,a,b)))keepClear.push(otherBounds);
    anchorClear.push(otherBounds);
    for(const [ax,az] of other.editAnchors??[])keepClear.push(box(other.x+dx+ax,other.z+dz+az,.19,.18));
  }
  return offset=>{
    if(!validFurnitureOffset(offset))return false;
    const x=spec.x+offset[0],z=spec.z+offset[1];
    const [rw,rd]=extents({...spec,heading:(spec.heading??0)+furnitureRotY(offset)});
    if(!onFloor(x,z)||!onFloor(x-rw,z-rd)||!onFloor(x-rw,z+rd)||
        !onFloor(x+rw,z-rd)||!onFloor(x+rw,z+rd))return false;
    const bounds=box(x,z,rw,rd);
    if(keepClear.some(r=>overlaps(bounds,r)))return false;
    for(const [ax,az] of spec.editAnchors??[]){
      const a=box(x+ax,z+az,.19,.18);
      if(!onFloor(a[0],a[1])||!onFloor(a[2],a[3])||anchorClear.some(r=>overlaps(a,r)))return false;
    }
    return true;
  };
}
export function canPlaceInteriorFurniture(plan,id,offset,offsets) {
  return furniturePlacementCheck(plan,id,offsets)(offset);
}
