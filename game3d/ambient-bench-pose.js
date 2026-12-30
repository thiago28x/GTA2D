import {applyFurnitureSeat} from "./furniture-seat-pose.js";

// Outdoor placement keeps the actor root at terrain height, unlike the
// indoor cushion mount. Feed the same contact solver a ground-based root.
export function applyAmbientBenchSeat(built,seatHeight,amount,edge=.16){
  if(!Number.isFinite(seatHeight))return false;
  const rootFloorOffset=.04;
  const height=seatHeight-built.group.position.y+rootFloorOffset;
  if(height<.15||height>.79)return false;
  return applyFurnitureSeat(built.parts,{height,edge},amount,rootFloorOffset);
}
