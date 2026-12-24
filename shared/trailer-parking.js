// World-size pad: a scaled-down trailer must still fit a full-sized car.
export const TRAILER_BAY_WIDTH=2.85, TRAILER_BAY_LENGTH=5.4;
export const GULFSTREAM_PARKING = Object.freeze({x:-2.9,z:6.5,width:3.4,depth:6.4,accessZ:4});
export const isTrailerParkingTarget=entry=> /^house:(?:detailed_)?trailer_/.test(entry?.assetType??"");
export function validTrailerParking(entry) {
  const p=entry?.trailerParking;
  return p==null || isTrailerParkingTarget(entry) && (p===false || typeof p==="object" && !Array.isArray(p) &&
    Object.keys(p).every(k=>["x","z","heading"].includes(k)) &&
    [p.x,p.z,p.heading].every(Number.isFinite) && Math.abs(p.x)<=30 && Math.abs(p.z)<=30 && Math.abs(p.heading)<=2*Math.PI);
}
export function trailerParkingLocal(entry) {
  if(!isTrailerParkingTarget(entry)||entry.trailerParking===false)return null;
  const scale=entry.scale??1;
  const model=entry.assetType.replace(/^house:(?:detailed_)?trailer_/,"");
  const halfD={double_wide:2.4,single_wide:1.5,gulfstream:1.4,airstream:1.45,teardrop:1.35}[model]??1.9;
  const p=validTrailerParking(entry)&&entry.trailerParking;
  return {x:p?.x??0,z:p?.z??(halfD+TRAILER_BAY_WIDTH/(2*scale)+.65/scale),heading:p?.heading??Math.PI/2,
    width:TRAILER_BAY_WIDTH/scale,depth:TRAILER_BAY_LENGTH/scale};
}
export function trailerParkingWorld(entry,override=null) {
  const p=trailerParkingLocal(override?{...entry,trailerParking:override}:entry);
  if(!p)return null;
  const h=entry.rotY??0,k=entry.scale??1,c=Math.cos(h),s=Math.sin(h);
  return {x:entry.pos[0]+k*(p.x*c+p.z*s),z:entry.pos[2]+k*(-p.x*s+p.z*c),heading:h+p.heading,
    width:TRAILER_BAY_WIDTH,length:TRAILER_BAY_LENGTH,source:"trailer-pad"};
}
export function trailerBayPoints(box) {
  const c=Math.cos(box.heading),s=Math.sin(box.heading),points=[];
  for(let a=-1;a<=1;a+=.5)for(let b=-1;b<=1;b+=.5){
    const lx=a*box.width/2,lz=b*box.length/2;
    points.push([box.x+lx*c+lz*s,box.z-lx*s+lz*c]);
  }
  return points;
}
export function homeStorageKind(modelId) {return modelId === "trailer_gulfstream"?"outdoor":"garage";}
