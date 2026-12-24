import { COLLECTION_BIRDS,COLLECTION_FISH,PHOTO_RANGE,PHOTO_HALF_ANGLE,FISH_RANGE,FISH_CAST_MS,FISH_WINDOW_MS,FISH_COOLDOWN_MS } from "./collection-wildlife-catalog.js";
import { PLAYER_MODE } from "./protocol.js";
import { isOnPier,getPierDefs,onCustomLand,surfaceHeight } from "./island-math.js";
import { pierSeawardSign,nearestPierShore } from "./pier-shore.js";
import { canPlayerMoveTo,isPlayerInWater } from "./player-physics.js";
import { staticColliderCandidates } from "./static-collider-index.js";
import { wildlifeFindHabitats } from "./wildlife-find-habitats.js";
import { beachRoutes } from "./beach-routes.js";
import { collectionBirdMotion } from "./collection-bird-motion.js";

export {PHOTO_RANGE,PHOTO_HALF_ANGLE,FISH_RANGE,FISH_CAST_MS,FISH_WINDOW_MS,FISH_COOLDOWN_MS};
const hash=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const headingTo=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const angleDiff=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
const isActive=(hours,worldTime)=>{
  const h=((worldTime%1+1)%1)*24,[start,end]=hours;
  return start<end?h>=start&&h<end:h>=start||h<end;
};
const onFoot=p=>Boolean(p&&!p.interior&&!p.pendingRespawn&&!p.storyFreeze&&!p.departing&&!p.vehicleId&&p.mode===PLAYER_MODE.ON_FOOT&&[p.x,p.z,p.heading].every(Number.isFinite));

// The point in front of buildings cannot be photographed from behind walls.
// Use the existing collider structure, but don't reject a low decorative curb.
function lineClear(a,b,colliders) {
  const length=dist(a,b);
  for(let d=.7;d<length-.35;d+=.55){
    const t=d/length,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;
    const indices=staticColliderCandidates(colliders,x,z,.12);
    const list=indices?indices.map(i=>colliders[i]):colliders;
    for(const c of list){
      if(!c||c.platform||c.halfW<.16&&c.halfD<.16||(c.height??c.h??2)<.75)continue;
      const angle=c.rotY??c.heading??0,dx=x-c.x,dz=z-c.z,cs=Math.cos(angle),sn=Math.sin(angle);
      if(c.body){
        if(Math.abs(dx*cs-dz*sn)<c.body.halfW+.06&&Math.abs(dx*sn+dz*cs-(c.body.offsetZ??0))<c.body.halfD+.06)return false;
      }else if(Math.abs(dx)<c.halfW+.04&&Math.abs(dz)<c.halfD+.04)return false;
    }
  }
  return true;
}
function distributed(candidates,max,spacing,seed) {
  const sorted=candidates.filter(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.z)).sort((a,b)=>hash(seed+":"+Math.round(a.x*10)+":"+Math.round(a.z*10))-hash(seed+":"+Math.round(b.x*10)+":"+Math.round(b.z*10)));
  const result=[];
  for(const p of sorted){if(result.every(q=>dist(p,q)>=spacing))result.push(p);if(result.length>=max)break;}
  return result;
}
function habitatPoints(beaches,habitats){
  const coast=beaches.flatMap(route=>route.flatMap((p,i)=>{
    if(i%7!==0)return [];
    const lane=route.slice(i,i+4);
    // Begin at the selected point and stay on consecutive cleared beach samples.
    const path=lane.length>=2?lane:route.slice(Math.max(0,i-3),i+1).reverse();
    return [{...p,path}];
  }));
  const from=habitat=>(habitats[habitat]??[]).flatMap(slot=>slot.map(path=>({...path[0],path})));
  return {
    coast:distributed(coast,13,12,"coast"),
    wetland:distributed(from("wetland"),11,14,"wetland"),
    grove:distributed(from("grove"),12,15,"grove"),
  };
}
function makeBirdSites(map,source){
  const sites=[];
  for(const [habitat,points] of Object.entries(source)){
    if(!points.length)continue;
    const species=Object.entries(COLLECTION_BIRDS).filter(([,b])=>b.habitat===habitat);
    // Guarantee that each guide entry has its own valid point. Small habitats
    // can share a point only at separated offsets/active times; actual Map 1
    // has more suitable points than species in each habitat.
    const count=Math.max(points.length,species.length);
    for(let i=0;i<count;i++){
      const p=points[i%points.length], [speciesId,def]=species[i%species.length];
      const id=habitat+":"+speciesId+":"+i;
      let d=0;
      const path=(p.path??[p]).map((point,j,all)=>{if(j)d+=dist(point,all[j-1]);return {x:point.x,z:point.z,y:surfaceHeight(point.x,point.z,map),d};});
      sites.push({id:"bird:"+id,speciesId,itemId:"birdPhoto-"+speciesId,habitat,
        x:p.x,z:p.z,y:surfaceHeight(p.x,p.z,map),heading:(hash(id)%360)*Math.PI/180,hours:def.hours,path,phase:hash(id+":gait")%5500/1000});
    }
  }
  return sites;
}
function makeFishingSpots(map,beaches,habitats,colliders){
  const spots=[];
  const walk=(x,z)=>!isPlayerInWater(x,z,.42,map)&&canPlayerMoveTo(x,z,colliders,[],.42,undefined,{map});
  const openWater=(x,z)=>!onCustomLand(x,z,0,map.terrain)&&!isOnPier(x,z,.05,map)&&isPlayerInWater(x,z,0,map);
  function add(id,label,habitat,x,z,heading,castDistance=4){
    if(!walk(x,z)||spots.some(p=>Math.hypot(p.x-x,p.z-z)<4))return false;
    const tx=x+Math.sin(heading)*castDistance,tz=z+Math.cos(heading)*castDistance;
    if(!openWater(tx,tz))return false;
    spots.push({id:"fishsite:"+id,label,habitat,x,z,y:surfaceHeight(x,z,map),heading,waterX:tx,waterZ:tz});
    return true;
  }
  for(const p of getPierDefs(map,true)){
    const sign=pierSeawardSign(p,map),heading=p.rotY+(sign<0?Math.PI:0),
      cs=Math.cos(heading),sn=Math.sin(heading);
    for(const offset of [0,p.width*.23,-p.width*.23]){
      const forward=p.length*.5-1.0,x=p.x+sn*forward+cs*offset,z=p.zCenter+cs*forward-sn*offset;
      if(add("pier:"+p.id,p.name||"Fishing pier","pier",x,z,heading))break;
    }
  }
  function bankSpot(p,habitat,i){
    const shore=nearestPierShore(p.x,p.z,map,8);
    if(!shore)return;
    const heading=Math.atan2(shore.nx,shore.nz);
    for(const step of [1.2,1.8,2.5]){
      const x=shore.x-shore.nx*step,z=shore.z-shore.nz*step;
      if(add(habitat+":"+i,habitat==="shore"?"Beach fishing":"Sheltered fishing bank",habitat,x,z,heading,step+3.0))break;
    }
  }
  const shorePoints=distributed(beaches.flatMap(route=>route.filter((_,i)=>i%8===0)),10,24,"shore-fishing");
  shorePoints.forEach((p,i)=>bankSpot(p,"shore",i));
  const wetPoints=distributed((habitats.wetland??[]).flatMap(slot=>slot.map(path=>path[0])),10,23,"backwater-fishing");
  wetPoints.forEach((p,i)=>bankSpot(p,"backwater",i));
  return spots;
}
function pickFish(spot,random) {
  const candidates=Object.entries(COLLECTION_FISH).filter(([,f])=>f.habitat===spot.habitat);
  const weight={common:7,uncommon:3,rare:1};
  let n=random()*candidates.reduce((sum,[,f])=>sum+weight[f.rarity],0);
  for(const [id,f] of candidates){n-=weight[f.rarity];if(n<0)return "fish-"+id;}
  return "fish-"+candidates.at(-1)[0];
}

/** Server builds from the current map, never from a client-supplied spawn. */
export function createCollectionWildlife(map,{colliders=[],beaches=null,habitats=null,random=Math.random}={}){
  if(!map?.terrain?.polygon?.length)return createEmptyWildlife();
  beaches??=beachRoutes(map,colliders);
  habitats??=wildlifeFindHabitats(map,colliders);
  const birdSites=makeBirdSites(map,habitatPoints(beaches,habitats));
  const fishingSpots=makeFishingSpots(map,beaches,habitats,colliders);
  const byBird=new Map(birdSites.map(b=>[b.id,b]));
  const byFish=new Map(fishingSpots.map(s=>[s.id,s]));
  const pendingFishing=new Map(),photoTimes=new Map();
  const birds=(worldTime,motionMs=0)=>birdSites.filter(b=>isActive(b.hours,worldTime)).map(({hours,...b})=>({...b,...collectionBirdMotion(b,motionMs)}));
  function photoTarget(id,player,worldTime,now=Date.now(),motionMs=0){
    const bird=byBird.get(id);
    if(!bird||!onFoot(player)||!isActive(bird.hours,worldTime))return null;
    const pose=collectionBirdMotion(bird,motionMs),d=dist(player,pose);
    if(d<.65||d>PHOTO_RANGE||angleDiff(player.heading,headingTo(player,pose))>PHOTO_HALF_ANGLE||!lineClear(player,pose,colliders))return null;
    const key=player.id??player.netId;
    if(key==null)return null;
    const prior=photoTimes.get(key);
    if(prior&&now-prior.at<1100)return prior.id===id?prior.target:null;
    const target={...bird,...pose,nonce:crypto.randomUUID()};
    photoTimes.set(key,{at:now,id,target});
    return target;
  }
  function fishingTarget(id,player){
    const spot=byFish.get(id);
    return spot&&onFoot(player)&&dist(player,spot)<=FISH_RANGE?spot:null;
  }
  function startFishing(player,id,now=Date.now()){
    const spot=fishingTarget(id,player),key=player?.id??player?.netId;
    if(!spot||key==null)return {ok:false,code:"UNAVAILABLE"};
    const prior=pendingFishing.get(key);
    if(prior&&now<prior.nextStart){
      if(!prior.finished&&prior.spotId===id)return {ok:true,token:prior.token,readyAt:prior.readyAt,expiresAt:prior.expiresAt};
      return {ok:false,code:"WAIT"};
    }
    const session={token:crypto.randomUUID(),spotId:id,itemId:pickFish(spot,random),readyAt:now+FISH_CAST_MS,expiresAt:now+FISH_CAST_MS+FISH_WINDOW_MS,nextStart:now+FISH_CAST_MS+FISH_WINDOW_MS+FISH_COOLDOWN_MS,finished:false};
    pendingFishing.set(key,session);
    return {ok:true,token:session.token,readyAt:session.readyAt,expiresAt:session.expiresAt};
  }
  function finishFishing(player,token,now=Date.now()){
    const key=player?.id??player?.netId,session=pendingFishing.get(key);
    if(!session||session.token!==token||!fishingTarget(session.spotId,player))return {ok:false,code:"UNAVAILABLE"};
    if(now<session.readyAt)return {ok:false,code:"WAIT"};
    if(now>session.expiresAt)return {ok:false,code:"MISSED"};
    if(!session.finished){session.finished=true;session.nextStart=now+FISH_COOLDOWN_MS;}
    // Exact repeat can be safely reconciled by the existing economy nonce.
    return {ok:true,itemId:session.itemId,nonce:session.token};
  }
  function forgetPlayer(playerId){pendingFishing.delete(playerId);photoTimes.delete(playerId);}
  return {birds,fishingSpots,photoTarget,fishingTarget,startFishing,finishFishing,forgetPlayer,snapshot:()=>({birds:birdSites,fishingSpots})};
}
function createEmptyWildlife(){
  const fail=()=>({ok:false,code:"UNAVAILABLE"});
  return {birds:()=>[],fishingSpots:[],photoTarget:()=>null,fishingTarget:()=>null,startFishing:fail,finishFishing:fail,forgetPlayer(){},snapshot:()=>({birds:[],fishingSpots:[]})};
}
