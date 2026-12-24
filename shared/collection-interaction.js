import { interiorRoom, isHomeInterior } from "./interiors.js";
import { homePropSpec } from "./home-prop-catalog.js";
import { COLLECTION_VENUES } from "./collection-venues.js";

// Derive collectors from authored, collision-checked beach routes. No fixed
// coordinates or anonymous street drops: each collector has a persistent role.
const PEOPLE=[{name:"Mara",presetId:"beach_aunt"},{name:"Walter",presetId:"tropical_dad"},{name:"June",presetId:"grandma_hat"}];
export function collectionBeachCollectors(routes=[]){
  const result=[];
  for(const route of [...routes].sort((a,b)=>(b.at(-1)?.distance??0)-(a.at(-1)?.distance??0))){
    if(result.length===PEOPLE.length)break;
    const length=route.at(-1)?.distance??0;if(length<8)continue;
    const center=route.reduce((best,p)=>Math.abs(p.distance-length*.42)<Math.abs(best.distance-length*.42)?p:best,route[0]);
    if(!center||result.some(p=>Math.hypot(p.x-center.x,p.z-center.z)<35))continue;
    const person=PEOPLE[result.length];
    result.push({id:`beach-collector:${result.length}`,sinkId:"beachCollector",label:"Shell collector",actorName:person.name,...person,
      x:center.x,z:center.z,heading:0,radius:2.2});
  }
  return result;
}
export function collectionOutdoorAt(collectors,position){
  if(!position)return null;
  return (collectors??[]).filter(p=>Math.hypot(p.x-position.x,p.z-position.z)<=p.radius)
    .sort((a,b)=>Math.hypot(a.x-position.x,a.z-position.z)-Math.hypot(b.x-position.x,b.z-position.z))[0]??null;
}
export function collectionHomeJuiceAt(type,position){
  if(!isHomeInterior(type)||!position)return null;
  const p=interiorRoom(type).props?.find(p=>p.type==="kitchenRun"||p.type==="trailerGalley");
  if(!p)return null;
  const spec=homePropSpec(p),heading=p.heading??0,x=p.x+Math.sin(heading)*(spec.d/2+.55),z=p.z+Math.cos(heading)*(spec.d/2+.55);
  return Math.hypot(position.x-x,position.z-z)<=1.25?{id:"juice",sinkId:"juice",sinkIds:["juice","cook"],label:"Kitchen",actorName:"Kitchen",x,z,radius:1.25}:null;
}
export function collectionIndoorAt(type,position,requestedId=null){
  if(!position)return null;
  const venues=(COLLECTION_VENUES[type]??[]).map(v=>({...v,sinkId:v.id}));
  const juice=collectionHomeJuiceAt(type,position);if(juice)venues.push(requestedId==="cook"?{...juice,id:"cook",sinkId:"cook"}:juice);
  return venues.filter(v=>(requestedId==null||v.id===requestedId)&&Math.hypot(position.x-v.x,position.z-v.z)<=v.radius)
    .sort((a,b)=>Math.hypot(a.x-position.x,a.z-position.z)-Math.hypot(b.x-position.x,b.z-position.z))[0]??null;
}
