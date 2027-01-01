import { NET_DEFAULTS } from "./protocol.js";

const DEG=Math.PI/180;
const offset=(p,h,length)=>({x:p.x+Math.sin(h)*length,z:p.z+Math.cos(h)*length});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const snap=n=>Math.round(n/12)*12;
export const MAP_ONE_OFFSHORE_LIMIT=26;
const SEA_INTEREST=NET_DEFAULTS.INTEREST_RADIUS;

/**
 * A through-route across an active sea area, not a follower. Choose a
 * coarse world-space crossing ahead of the water traveler, and alternate
 * its direction. No endpoint is added to the pier or parking catalogue.
 */
export function* mapOneSeaCrossing(navigator,observer,observers,rng,available=()=>true) {
  const heading=Number.isFinite(observer.heading)?observer.heading:0;
  const side=rng()<.5?-1:1;
  const angles=[0,25,-25,50,-50,85,-85,125,-125,170];
  const start=Math.floor(rng()*4);
  for(const angle of [...angles.slice(start),...angles.slice(0,start)]){
    const fore=heading+angle*DEG;
    const point=offset(observer,fore,25+rng()*19+Math.min(13,Math.abs(observer.speed||0)));
    const mid={x:snap(point.x),z:snap(point.z)};
    if(distance(observer,mid)<22||!navigator.clear(mid.x,mid.z))continue;
    for(const direction of [side,-side]){
      const yaw=Math.round((fore+direction*Math.PI/2)/(Math.PI/8))*(Math.PI/8);
      for(const width of [78,91]){
        const a=offset(mid,yaw,-width),b=offset(mid,yaw,width);
        // Prefer a short lead-in but never pop a hull into anyone’s view.
        if(observers.some(p=>distance(p,a)<=SEA_INTEREST+2)||!available(a))continue;
        yield;
        if(navigator.clearLeg(a,b))return {origin:a,path:[a,b],heading:yaw};
        if(!navigator.clearLeg(a,mid))continue;
        for(const bend of [.73,-.73,1.14,-1.14]){
          const end=offset(mid,yaw+bend,width);
          if(navigator.clearLeg(mid,end))return {origin:a,path:[a,mid,end],heading:yaw};
        }
      }
    }
  }
  return null;
}
