import { COLLECTION_BIRDS } from "./collection-wildlife-catalog.js";

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const lerp=(a,b,t)=>a+(b-a)*t;
const mixAngle=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;

// Both the camera and the authoritative photo check use this same clocked,
// bounded lane. No new simulation loop or per-bird network packets.
export function collectionBirdMotion(bird,timeMs=0){
  const def=COLLECTION_BIRDS[bird.speciesId],path=bird.path;
  const phaseOffset=bird.phase??0;
  if(!def||!path?.length||path.length<2||!(path.at(-1).d>.05)){
    const phase=timeMs*.001+phaseOffset;
    return {x:bird.x,y:bird.y,z:bird.z,heading:bird.heading,gait:0,stepPhase:phase,hop:0,bob:.012*Math.sin(phase*3),peck:0,wing:0};
  }
  const song=def.shape==="songbird",wader=def.shape==="wader",length=path.at(-1).d;
  const count=Math.max(2,Math.ceil(length/(song?.26:wader?.36:.29)));
  const stepSeconds=song?.37:wader?.50:.40,travel=count*stepSeconds,pause=song?1.05:1.45,half=travel+pause;
  const t=((timeMs*.001+phaseOffset)%(half*2)+half*2)%(half*2),forward=t<half;
  const local=t%half,walking=local<travel,step=Math.floor(Math.min(local,travel-.00001)/stepSeconds),u=(local-step*stepSeconds)/stepSeconds;
  const hop=song&&walking?Math.sin(Math.PI*clamp(u/.76,0,1))*.095:0;
  const stepFraction=walking?(song?smooth(u/.8):u):1;
  const progress=walking?(step+stepFraction)/count:1;
  const distance=length*(forward?progress:1-progress);
  let i=1;while(i<path.length-1&&path[i].d<distance)i++;
  const a=path[i-1],b=path[i],alpha=clamp((distance-a.d)/Math.max(.001,b.d-a.d),0,1);
  const heading=Math.atan2(b.x-a.x,b.z-a.z)+(forward?0:Math.PI);
  const rest=Math.max(0,local-travel),turn=smooth((rest-(pause-.44))/.44);
  const peck=walking?0:Math.pow(Math.max(0,Math.sin(rest/pause*Math.PI*2)),4);
  const gait=walking?1:0,stepPhase=(step+clamp(u,0,1))*Math.PI;
  return {x:lerp(a.x,b.x,alpha),z:lerp(a.z,b.z,alpha),y:lerp(a.y,b.y,alpha),heading:mixAngle(heading,heading+Math.PI,turn),gait,stepPhase,hop,bob:walking?(song?.013:wader?.018:.032)*Math.abs(Math.sin(stepPhase)):.009*Math.sin(t*4),peck,wing:song?hop*.85:0};
}
