// Residential interiors are pocket rooms. Keep the exterior shell, driveway,
// door binding and ownership bay count unchanged; make the occupied room usable.
export const RESIDENTIAL_GARAGE_SPACE = Object.freeze({
  single: 5.8, double: 10.2, depth: 9.5, matWidth: 2.65, matDepth: 5.25, matZ: .30,
});
export function garageLocalPoint(part,x,z){
  const h=part.heading??0,c=Math.cos(h),s=Math.sin(h);
  return [part.x+x*c+z*s,part.z-x*s+z*c];
}
export function garageLocalCoordinates(part,x,z){
  const h=part.heading??0,c=Math.cos(h),s=Math.sin(h),dx=x-part.x,dz=z-part.z;
  return [dx*c-dz*s,dx*s+dz*c];
}
export function expandResidentialGarage(part, main){
  const {single,double,depth}=RESIDENTIAL_GARAGE_SPACE;
  const w=Math.max(part.w,part.bays===2?double:single);
  const d=Math.max(part.d,depth);
  const [mainX]=garageLocalCoordinates(part,main.x,main.z);
  // Preserve the house-facing side and original rear edge. The new pocket
  // space extends outwards and toward the front rather than stealing rooms.
  const [x,z]=garageLocalPoint(part,(mainX<=0?1:-1)*(w-part.w)/2,(d-part.d)/2);
  return {...part,x,z,w,d};
}
export function residentialInteriorBays(part){
  const h=part.interiorDoorHeight??(part.bays===2?2.12:2.02);
  if(part.bays!==2)return [{x:0,w:Math.max(3.45,part.doorW??0),h}];
  const x=(part.w-1.0)/4,w=Math.min(3.5,2*x-.55);
  return [{x:-x,w,h},{x,w,h}];
}
