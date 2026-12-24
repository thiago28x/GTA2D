import { AMBIENT_ACTIVITIES, ambientHourAllowed, ambientRoleWeight } from "./ambient-life-activities.js";
import { ambientHash } from "./ambient-life-habitats.js";
import { SpatialGrid } from "./spatial-grid.js";
import { vehicleObstacle } from "./player-physics.js";

const INTERVAL = .9;
const MAX_ROOMS_SCENES = 9;
const MAX_NEAR_SCENES = 2;
const VIEW_RADIUS = 52;
const ATTRACTION = 12;
const DRAW_NEAR = 45;
const POCKET_LIMIT = 6;
const POCKET_KINDS = {
  "vice-key-1": ["cafe", "bank", "social", "gear"],
  "mangrove-bay-2": ["gear", "bank", "market", "cafe", "promenade", "social"],
  "rust-harbor-3": ["industrial", "cafe", "social", "industrial", "market", "promenade"],
};

const sq = (a,b) => (a.x-b.x)**2+(a.z-b.z)**2;
const wrap = a=>Math.atan2(Math.sin(a),Math.cos(a));
const face=(npc,heading,dt)=>{npc.heading+=wrap(heading-npc.heading)*Math.min(1,dt*9);};
const walkingActor = npc => npc && (npc.routineId==="stroll"||npc.routineId==="beach") &&
  !npc.authoredPopulation && !npc.nightWorker && !npc.companionClaim && !npc.companionHidden &&
  !npc.dispatched && !npc.armed && !npc.dead && !npc.inVehicle && !npc.ejection && !npc.reaction &&
  !npc.routineState?.talkTimer && !npc.routineState?.chatPartnerId && !npc.socialApproach?.active;

function seeded(seed) {
  let n = seed || 1;
  return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
}
const pick = (list,random) => list[Math.floor(random()*list.length)];

function chooseWeighted(list, random) {
  const sum=list.reduce((n,x)=>n+x.weight,0);
  let dart=random()*sum;
  for(const x of list)if((dart-=x.weight)<0)return x;
  return list.at(-1);
}

function getLocalPath(site, habitat) {
  for(const dir of [-1,1])for(const d of [4,2.8]){
    const a={x:site.x+Math.cos(site.heading)*d*dir,z:site.z-Math.sin(site.heading)*d*dir};
    const b={x:a.x-Math.sin(site.heading)*2.25,z:a.z-Math.cos(site.heading)*2.25};
    const aToB=habitat.routeBetween(a,b,{bends:false}), bToSite=habitat.routeBetween(b,site,{bends:false});
    if(habitat.routeBetween(site,a,{bends:false})&&aToB&&bToSite)return [a,b,site];
  }
  return null;
}

// Reuse a small number of existing unclaimed generic walkers in districts
// that are disconnected from sidewalk spawn paths. This runs once before
// the room admits anyone. No spawn in view; no change to total population.
function useResidents(habitat, npcs, regionId, random) {
  const residents=new Map(), kinds=POCKET_KINDS[regionId]??[];
  if(!kinds.length)return residents;
  const crowd=new SpatialGrid(15);
  const indexes=new Map();
  npcs.forEach((n,i)=>{crowd.upsert(i,n.x,n.z);indexes.set(n.id,i);});
  const eligible=npcs.filter(n=>walkingActor(n)&&n.routineId==="stroll"&&!n.companionId);
  const used=new Set(), occupied=[];
  for(const kind of kinds.slice(0,POCKET_LIMIT)){
    const options=habitat.sites.filter(s=>s.kind===kind && !occupied.some(p=>sq(p,s)<22**2) &&
      !crowd.queryRadius(s.x,s.z,ATTRACTION).some(i=>walkingActor(npcs[i])&&habitat.routeBetween(npcs[i],s,{bends:false})));
    for(const site of options){
      const path=getLocalPath(site,habitat);
      if(!path)continue;
      // Borrow from well-connected walkers, never move a companion or one
      // of the few people already serving a quiet standalone neighborhood.
      let npc=null, best=-Infinity;
      for(const n of eligible){
        if(used.has(n.id)||sq(n,site)<24**2)continue;
        const neighbors=crowd.queryRadius(n.x,n.z,29).length;
        if(neighbors<3)continue;
        const weight=neighbors*2+Math.min(12,Math.sqrt(sq(n,site))*.035)+random();
        if(weight>best){best=weight;npc=n;}
      }
      if(!npc)break;
      used.add(npc.id);
      occupied.push(site);
      const [start]=path;
      npc.x=start.x;npc.z=start.z;
      crowd.upsert(indexes.get(npc.id),npc.x,npc.z);
      npc.heading=Math.atan2(path[1].x-start.x,path[1].z-start.z);
      const looks=kind==="bank" ? ["marina_fisher","sailor_girl","tropical_dad"]
        : kind==="gear" ? ["dock_worker","marina_fisher","trailer_jim"]
        : kind==="industrial" ? ["mechanic_bob","dock_worker","postman_al"]
        : null;
      if(looks)npc.presetId=pick(looks,random);
      residents.set(npc.id,{site,path,index:1,wait:1.6+random()*4,speed:.88+random()*.32});
      break;
    }
  }
  return residents;
}

/**
 * Reserved mini-stops layered on the actual simulation, not an independent
 * population. Existing combat, authored behavior, passenger and mission
 * ownership always win. The primary routine state is never overwritten.
 */
export function createAmbientLife(habitat,npcs,{regionId,seed=2027,initialResidents=true}={}){
  if(!habitat?.sites.length)return null;
  const random=seeded(ambientHash(String(regionId)+":"+seed));
  const residents=initialResidents?useResidents(habitat,npcs,regionId,random):new Map();
  const scenes=new Map(), claims=new Map(), siteCooldown=new Map(), actorCooldown=new WeakMap();
  const actors=new SpatialGrid(13), vehicles=new SpatialGrid(12), obstacles=new Map();
  const actorById=new Map();
  let time=0, nextPick=1.1, clock=.5, nextTraffic=0, trafficPresent=false;
  const history=new Map();

  function refreshTraffic(traffic){
    if(time<nextTraffic)return;
    nextTraffic=time+.7;
    vehicles.clear();obstacles.clear();
    for(let i=0;i<traffic.length;i++){
      const v=traffic[i];
      if(!Number.isFinite(v?.x)||!Number.isFinite(v?.z)||Math.abs(v.speed||0)>2.2)continue;
      // Passing cars are handled by the current collision/dodge code. A
      // parked car or stopped truck blocks the detour and its standing area.
      const barrier=vehicleObstacle(v);
      vehicles.upsert(i,v.x,v.z);obstacles.set(i,barrier);
    }
    trafficPresent=vehicles.size>0;
  }
  function trafficClear(x,z,r=.43){
    if(!trafficPresent)return true;
    for(const i of vehicles.queryRadius(x,z,5.3)){
      const b=obstacles.get(i);
      if(!b)continue;
      const dx=x-b.x,dz=z-b.z;
      const c=Math.cos(b.heading||0),s=Math.sin(b.heading||0);
      const ox=Math.max(0,Math.abs(dx*c-dz*s)-b.halfW);
      const oz=Math.max(0,Math.abs(dx*s+dz*c)-b.halfD);
      if(ox*ox+oz*oz<r*r)return false;
    }
    return true;
  }

  function move(npc,to,speed,dt){
    const dx=to.x-npc.x,dz=to.z-npc.z,d=Math.hypot(dx,dz);
    if(d<.085)return true;
    face(npc,Math.atan2(dx,dz),dt);
    const length=Math.min(d,dt*speed), x=npc.x+dx/d*length,z=npc.z+dz/d*length;
    if(!trafficClear(x,z)) {npc.pose="idle";npc.animPhase+=dt;return null;}
    npc.x=x;npc.z=z;npc.pose="walk";npc.animPhase+=length*5.3;
    return d<length+.085;
  }

  function end(scene, interruption=false) {
    if(!scene||scene.stage==="return")return;
    scene.stage="return";scene.stamp=time;
    for(const a of scene.actors){
      a.path=null;a.index=0;
      if(typeof a.actor.pose==="string"&&a.actor.pose.startsWith("life:"))a.actor.pose="idle";
      actorCooldown.set(a.actor,time+(interruption?18:32)+random()*31);
    }
    history.set(scene.site.kind,scene.activity.id);
  }

  function removeActor(scene, link) {
    if(claims.get(link.actor.id)===scene)claims.delete(link.actor.id);
    link.finished=true;
  }

  function interrupt(npc, skipReturn=false) {
    const scene=claims.get(npc.id);
    if(!scene)return;
    end(scene,true);
    if(skipReturn) {
      const link=scene.actors.find(a=>a.actor===npc);
      if(link)removeActor(scene,link);
    }
  }

  function prune(getById) {
    for(const scene of scenes.values()){
      for(const link of scene.actors) {
        const n=link.actor;
        if(link.finished)continue;
        if(getById(n.id)!==n||n.dead||n.companionClaim||n.companionHidden||n.inVehicle||n.ejection||n.dispatched){
          end(scene,true);removeActor(scene,link);
        }
      }
      if(scene.actors.every(a=>a.finished))scenes.delete(scene.site.id);
      else if(scene.stage!=="return"&&time-scene.stamp>20&&scene.stage==="approach")end(scene,true);
      else if(scene.stage==="return"&&time-scene.stamp>16)
        for(const a of scene.actors)removeActor(scene,a);
    }
  }

  function plan(npcs, observers, traffic){
    if(!observers.length||scenes.size>=MAX_ROOMS_SCENES)return;
    // At most one reservation attempt per interval. Build candidate
    // positions on this coarse cadence only, not the 20 Hz movement loop.
    const viewers=observers.filter(o=>!o.interior&&!o.pendingRespawn&&!o.companionQuiet&&!o.ambientQuiet&&
      Number.isFinite(o.x)&&Number.isFinite(o.z)&&(Math.abs(o.speed||0)<14));
    if(!viewers.length)return;
    refreshTraffic(traffic);
    const siteIds=new Set();
    for(const viewer of viewers) {
      let active=0;
      for(const scene of scenes.values())if(sq(viewer,scene.site)<DRAW_NEAR**2)active++;
      if(active>=MAX_NEAR_SCENES)continue;
      for(const i of habitat.spatial.queryRadius(viewer.x,viewer.z,VIEW_RADIUS))siteIds.add(i);
    }
    if(!siteIds.size)return;
    actors.clear();actorById.clear();
    for(const npc of npcs){
      if(!walkingActor(npc)||claims.has(npc.id)||(actorCooldown.get(npc)??0)>time)continue;
      actors.upsert(npc.id,npc.x,npc.z);actorById.set(npc.id,npc);
    }
    const options=[];
    for(const i of siteIds){
      const site=habitat.sites[i];
      if(scenes.has(site.id)||(siteCooldown.get(site.id)??0)>time||!trafficClear(site.x,site.z,.65))continue;
      if(observers.some(o=>sq(o,site)<2.35**2)||[...scenes.values()].some(s=>sq(s.site,site)<3.6**2))continue;
      const people=actors.queryRadius(site.x,site.z,ATTRACTION)
        .map(id=>actorById.get(id))
        .filter(actor=>!residents.has(actor.id)||sq(residents.get(actor.id).site,site)<8**2)
        .sort((a,b)=>sq(a,site)-sq(b,site)).slice(0,7);
      if(!people.length)continue;
      for(const id of habitat.profile[site.kind]??[]){
        const activity=AMBIENT_ACTIVITIES[id];
        if(!ambientHourAllowed(activity,clock)||(activity.id==="sunbathe"&&!site.long)||
          (activity.pair&&(!site.pair||people.length<2||!trafficClear(site.pair.x,site.pair.z))))continue;
        const sorted=people.filter(n=>ambientRoleWeight(activity,n)>0)
          .sort((a,b)=>ambientRoleWeight(activity,b)-ambientRoleWeight(activity,a)||sq(a,site)-sq(b,site));
        if(!sorted.length||activity.pair&&sorted.length<2)continue;
        const novelty=history.get(site.kind)===activity.id ? .36 : 1;
        options.push({site,activity,people:sorted,weight:activity.weight*novelty*
          (1+ambientRoleWeight(activity,sorted[0]))});
      }
    }
    // Try a few weighted combinations rather than exhaustive pathfinding on
    // a full island or repeatedly trying a crowded sidewalk's closest site.
    for(let attempt=0;attempt<7&&options.length;attempt++){
      const choice=chooseWeighted(options,random);
      options.splice(options.indexOf(choice),1);
      const {site,activity,people}=choice, roles=[];
      for(const spot of activity.pair?[site,site.pair]:[site]){
        for(const actor of people){
          if(roles.some(a=>a.actor===actor))continue;
          const origin={x:actor.x,z:actor.z};
          const path=habitat.routeBetween(origin,spot);
          if(path){roles.push({actor,origin,path,index:0,spot,arrived:false,finished:false,turn:0});break;}
        }
      }
      if(roles.length!==(activity.pair?2:1))continue;
      const scene={site,activity,actors:roles,stage:"approach",stamp:time,remaining:0,duration:0};
      siteCooldown.set(site.id,time+36+random()*29);
      scenes.set(site.id,scene);
      for(const role of roles)claims.set(role.actor.id,scene);
      return;
    }
  }

  function tick(dt,{npcs,observers=[],traffic=[],worldTime,lookup}){
    time+=dt;
    if(Number.isFinite(worldTime))clock=worldTime;
    // Only active or locally roaming NPCs use dynamic obstacles. Keeping
    // this on the same coarse clock avoids work in every ordinary NPC step.
    if(observers.length&&(residents.size||scenes.size))refreshTraffic(traffic);
    if(scenes.size)prune(lookup);
    if(time>=nextPick){
      nextPick=time+INTERVAL+random()*.6;
      plan(npcs,observers,traffic);
    }
  }

  function stepScene(npc,dt,observers,onLine){
    const scene=claims.get(npc.id);
    if(!scene)return false;
    const link=scene.actors.find(x=>x.actor===npc);
    if(!link||link.finished)return false;
    if(scene.stage!=="return"&&(!ambientHourAllowed(scene.activity,clock)||
      !observers.some(o=>!o.companionQuiet&&!o.ambientQuiet&&sq(o,scene.site)<70**2)||
      !trafficClear(link.spot.x,link.spot.z,.52)))end(scene,true);
    if(scene.stage==="approach"){
      if(!link.arrived){
        const status=move(npc,link.path[link.index],1.29,dt);
        if(status)link.arrived=++link.index>=link.path.length;
      }else{npc.pose="idle";npc.animPhase+=dt;}
      if(scene.actors.every(a=>a.arrived)){
        scene.stage="perform";scene.stamp=time;
        const [a,b]=scene.activity.seconds;scene.remaining=scene.duration=a+random()*(b-a);
        scene.lineAt=time+1.7+random()*3.2;
      }
      return true;
    }
    if(scene.stage==="perform"){
      const pair=scene.actors.find(a=>a!==link);
      const heading=pair ? Math.atan2(pair.actor.x-npc.x,pair.actor.z-npc.z):scene.site.heading;
      face(npc,heading,dt);
      if(scene.actors[0]===link){
        scene.remaining-=dt;
        if(scene.lineAt&&time>=scene.lineAt){scene.lineAt=0;onLine?.(npc,scene.activity.id,scene.site.kind,random);}
      }
      const elapsed=Math.max(0,scene.duration-scene.remaining);
      npc.pose=scene.activity.pose;
      // Negative phase encodes easing out using the existing wire tuple.
      npc.animPhase=scene.remaining>.6?elapsed+(pair && scene.actors[1]===link ? .62 : 0):-Math.max(.01,scene.remaining);
      if(scene.remaining<=0)end(scene);
      return true;
    }
    if(!link.path){
      link.path=habitat.routeBetween(npc,link.origin);
      link.index=0;
      if(!link.path){removeActor(scene,link);return false;}
    }
    const status=move(npc,link.path[link.index],1.42,dt);
    if(status&&++link.index>=link.path.length)removeActor(scene,link);
    return true;
  }

  function stepResident(npc,dt,observers){
    const local=residents.get(npc.id);
    if(!local)return false;
    if(!observers.some(o=>sq(o,local.site)<72**2))return true; // no idle motion where nobody can see
    if(local.wait>0){
      local.wait-=dt;npc.pose="idle";npc.animPhase+=dt;return true;
    }
    const to=local.path[local.index];
    // Existing danger reactions or a partner may have displaced someone.
    // Never cut blindly through a fence to get back to a local loop.
    if(local.redirect||sq(npc,to)>24){
      const route=habitat.routeBetween(npc,to);
      if(!route){
        local.index=(local.index+1)%local.path.length;local.wait=1.5;
        npc.pose="idle";return true;
      }
      local.redirect=route.length>1?route[0]:null;
    }
    const status=move(npc,local.redirect??to,local.speed,dt);
    if(status){
      if(local.redirect)local.redirect=null;
      else {local.index=(local.index+1)%local.path.length;local.wait=2+random()*5;}
    }else if(status===null){
      local.index=(local.index+1)%local.path.length;local.wait=2;local.redirect=null;
    }
    return true;
  }

  return {
    tick,interrupt,
    isBusy:npc=>claims.has(npc.id)||residents.has(npc.id),
    step(npc,dt,observers,onLine){
      return stepScene(npc,dt,observers,onLine)||stepResident(npc,dt,observers);
    },
    markDisplaced(npc){
      const p=residents.get(npc.id);
      if(p)p.redirect={x:npc.x,z:npc.z};
    },
    inspect:()=>({residents:[...residents].map(([id,v])=>({id,site:v.site.id})),
      scenes:[...scenes.values()].map(s=>({site:s.site.id,activity:s.activity.id,stage:s.stage,actors:s.actors.map(a=>a.actor.id)}))}),
  };
}
