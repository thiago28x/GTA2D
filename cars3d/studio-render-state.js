// Keep physics ticking in the developer test track, but don't submit the
// expensive multi-pass GPU frame when a closed, undamaged car is settled.
const VISUAL_EPS=.0002;
const SPRING_FIELDS=["pitch","pitchVel","roll","rollVel","bounceY","bounceVel","steerVisual","wheelie","wheelieVel","stoppie","stoppieVel"];
export function studioNeedsContinuousFrame(entry,{keys={},rider=false,vfx=false,target,targetY}={}){
  if(!entry)return Boolean(vfx);
  if(rider||vfx||entry.carId==="helicopter"||Object.values(keys).some(Boolean)||Math.abs(entry.speed??0)>.001)return true;
  if((entry.doors??[]).some(d=>d.open!==d.target||d.damageStatus==="loose"||d.damageStatus==="detached"))return true;
  // Keep damaged cars fully animated, even when apparently stationary: their
  // deformation rig has additional independent swinging/flapping parts.
  const damage=entry.deformation?.getState?.();
  if(damage&&(damage.hoodStatus!=="intact"||damage.looseDoors||damage.detachedDoors))return true;
  if(SPRING_FIELDS.some(k=>Math.abs(entry.suspension?.[k]??0)>VISUAL_EPS))return true;
  if(target&&(Math.abs(target.x-entry.x)>VISUAL_EPS||Math.abs(target.z-entry.z)>VISUAL_EPS||
    Math.abs(target.y-targetY)>VISUAL_EPS))return true;
  return false;
}
export function createStudioRenderGate(){
  let dirty=true,wasMoving=false,lastEntry=null;
  return {
    invalidate(){dirty=true;},
    shouldRender(entry,moving){
      const render=dirty||entry!==lastEntry||moving||wasMoving;
      dirty=false;wasMoving=moving;lastEntry=entry;return render;
    }
  };
}
