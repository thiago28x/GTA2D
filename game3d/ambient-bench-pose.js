// A real seat uses the existing articulated knee rig. Solve the thigh
// pitch from the chair height so both calves stay near vertical and shoes
// remain down. No second skeleton/mesh blend and no world physics changes.
export function applyAmbientBenchSeat(built,seatHeight,amount){
  const p=built.parts, scale=built.group.scale.y;
  if(!p.leftKnee||!p.rightKnee||!Number.isFinite(seatHeight)||scale<=0)return false;
  const local=(seatHeight-built.group.position.y)/scale+.013;
  const thigh=-p.leftKnee.position.y, shin=p.hipY-thigh;
  if(thigh<=0||local<.19||local>.73)return false;
  const pitch=-Math.acos(Math.max(-.66,Math.min(.70,(local-shin)/thigh)));
  p.bodyPivot.position.y=p.hipY+(local-p.hipY)*amount;
  p.leftLegPivot.rotation.set(pitch*amount,0,.065*amount);
  p.rightLegPivot.rotation.set(pitch*amount,0,-.065*amount);
  p.leftKnee.rotation.x=p.rightKnee.rotation.x=-pitch*amount;
  p.leftArmPivot.rotation.x=p.rightArmPivot.rotation.x=-.28*amount;
  p.leftElbow.rotation.x=p.rightElbow.rotation.x=-.77*amount;
  return true;
}
