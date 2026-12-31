import { BEACH_WALKERS } from "./beach-walkers.js";
import { ambientVehicleForecast, forecastAmbientSite, isAmbientGroundObserver } from "./ambient-observation.js";
import { TOWEL_SETTLE_SECONDS } from "./ambient-towel.js";
import { BENCH_SETTLE_SECONDS } from "./ambient-bench.js";
import { AMBIENT_ACTIVITIES, ambientHourAllowed, ambientPairPose, ambientRoleWeight } from "./ambient-life-activities.js";
import { ambientHash } from "./ambient-life-habitats.js";
import { AMBIENT_LIFE_HEARING } from "./ambient-life-lines.js";
import { isCivilianCompanionPreset } from "./companions.js";
import { npcJobIdForActor } from "./npc-jobs.js";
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
  "vice-key-1": ["market", "cafe", "bank", "social", "gear"],
  "mangrove-bay-2": ["market", "gear", "bank", "cafe", "promenade", "social"],
  "rust-harbor-3": ["industrial", "cafe", "market", "bench", "industrial", "promenade"],
};

const sq = (a,b) => (a.x-b.x)**2+(a.z-b.z)**2;
const wrap = a=>Math.atan2(Math.sin(a),Math.cos(a));
const face=(npc,heading,dt)=>{npc.heading+=wrap(heading-npc.heading)*Math.min(1,dt*9);};
const eligibleViewer = o => !o.interior && !o.pendingRespawn && !o.companionQuiet && !o.ambientQuiet && isAmbientGroundObserver(o);
const footViewer = o => !o.interior && !o.pendingRespawn && (o.mode==null || o.mode==="foot");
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
    if(habitat.inVehicleApron?.(a.x,a.z)||habitat.inVehicleApron?.(b.x,b.z))continue;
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
    // Shop actors on the far side of an apron often have a fleeting route
    // from a straight sidewalk. Reuse one normal walker at an isolated real
    // storefront, not a second queue or a special shopper spawn.
    const sites=kind==="market"?habitat.sites.filter(s=>s.kind===kind)
      .sort((a,b)=>Number(Boolean(b.retailTheme))-Number(Boolean(a.retailTheme))):habitat.sites;
    for(const site of sites){
      const immediate=site.retailTheme?4.5:ATTRACTION;
      if(site.kind!==kind||occupied.some(p=>sq(p,site)<22**2)||
        crowd.queryRadius(site.x,site.z,immediate).some(i=>walkingActor(npcs[i])&&habitat.routeBetween(npcs[i],site,{bends:false})))continue;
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
      if(looks){
        const look=pick(looks,random);
        // A borrowed non-companion walker must not acquire a dateable
        // appearance without the corresponding stable contact identity.
        if(!isCivilianCompanionPreset(look)){
          npc.presetId=look;
          delete npc.jobId;
          npc.jobId=npcJobIdForActor(npc);
        }
      }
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
  const lineRandom=seeded(ambientHash(String(regionId)+":"+seed+":incidental-speech"));
  const residents=initialResidents?useResidents(habitat,npcs,regionId,random):new Map();
  const scenes=new Map(), claims=new Map(), siteCooldown=new Map(), actorCooldown=new WeakMap();
  const actors=new SpatialGrid(13), vehicles=new SpatialGrid(12), obstacles=new Map();
  const actorById=new Map();
  let time=0, nextPick=1.1, clock=.5, nextTraffic=0, trafficReach=0;
  const feet=[];
  const history=new Map();

  function refreshTraffic(traffic){
    if(time<nextTraffic)return;
    nextTraffic=time+.7;
    vehicles.clear();obstacles.clear();trafficReach=0;
    for(let i=0;i<traffic.length;i++){
      const v=traffic[i];
      if(!Number.isFinite(v?.x)||!Number.isFinite(v?.z)||Math.abs(v.speed||0)>2.2)continue;
      if(v.spec?.category==="aircraft"&&v.altitude>2.45)continue;
      // Passing cars are handled by the current collision/dodge code. A
      // parked car or stopped truck blocks the detour and its standing area.
      const barrier=vehicleObstacle(v);
      const reach=Math.hypot(barrier.halfW,barrier.halfD);
      if(!Number.isFinite(reach))continue;
      trafficReach=Math.max(trafficReach,reach);
      vehicles.upsert(i,v.x,v.z);obstacles.set(i,barrier);
    }
  }
  function trafficClear(x,z,r=.43){
    if(!vehicles.size)return true;
    // A moored hull can reach dry ground from beyond a regular car's
    // query radius. Resolve actual footprint after the broad phase.
    for(const i of vehicles.queryRadius(x,z,Math.max(5.3,trafficReach+r))){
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

  function canAdvance(npc,x,z){
    if(!trafficClear(x,z))return false;
    // Don't walk or back onto somebody who stops to watch. If they
    // already overlap the NPC, allow steps away, not steps towards them.
    return !feet.some(p=>{
      const next=(x-p.x)**2+(z-p.z)**2;
      return next<.9**2&&next<sq(p,npc);
    });
  }

  function move(npc,to,speed,dt){
    const dx=to.x-npc.x,dz=to.z-npc.z,d=Math.hypot(dx,dz);
    if(d<.085)return true;
    face(npc,Math.atan2(dx,dz),dt);
    const length=Math.min(d,dt*speed), x=npc.x+dx/d*length,z=npc.z+dz/d*length;
    if(!canAdvance(npc,x,z)) {npc.pose="idle";npc.animPhase+=dt;return null;}
    npc.x=x;npc.z=z;npc.pose="walk";npc.animPhase+=length*5.3;
    return d<length+.085;
  }

  function end(scene, interruption=false) {
    if(!scene||scene.stage==="return")return;
    scene.stage="return";scene.stamp=time;
    scene.carryBag=!interruption&&scene.activity.id==="shop";
    for(const a of scene.actors){
      a.path=null;a.index=0;
      if(typeof a.actor.pose==="string"&&a.actor.pose.startsWith("life:"))a.actor.pose=scene.carryBag?"life:shop.exit":"idle";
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
    scene.carryBag=false;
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
    const viewers=[];
    for(const viewer of observers){
      if(!eligibleViewer(viewer)||!Number.isFinite(viewer.x)||!Number.isFinite(viewer.z))continue;
      const forecast=ambientVehicleForecast(viewer);
      if(!forecast&&Math.abs(viewer.speed||0)>=14)continue;
      viewers.push({viewer,forecast});
    }
    if(!viewers.length)return;
    refreshTraffic(traffic);
    const seenSites=new Map(), saturated=[];
    for(const {viewer,forecast} of viewers) {
      let active=0;
      for(const scene of scenes.values())if(sq(viewer,scene.site)<DRAW_NEAR**2||
        forecast&&forecastAmbientSite(viewer,forecast,scene.site))active++;
      if(active>=MAX_NEAR_SCENES){saturated.push({viewer,forecast});continue;}
      const origin=forecast??viewer;
      for(const i of habitat.spatial.queryRadius(origin.x,origin.z,forecast?.radius??VIEW_RADIUS)){
        const look=forecast?forecastAmbientSite(viewer,forecast,habitat.sites[i]):null;
        if(forecast&&!look)continue;
        const interest=seenSites.get(i)??{foot:false,eta:0,weight:0};
        interest.foot||=!look;
        interest.eta=Math.max(interest.eta,look?.eta??0);
        interest.weight=Math.max(interest.weight,look?.weight??1);
        seenSites.set(i,interest);
      }
    }
    const activeSites=[...scenes.values()].map(s=>s.site);
    const sites=[];
    for(const [i,interest] of seenSites){
      const site=habitat.sites[i];
      const station=site.bench??site.towel;
      if(scenes.has(site.id)||(siteCooldown.get(site.id)??0)>time||!trafficClear(site.x,site.z,.65)||
        (station&&!trafficClear(station.seat.x,station.seat.z,.65)))continue;
      if(observers.some(o=>!o.interior&&!o.pendingRespawn&&isAmbientGroundObserver(o)&&sq(o,site)<2.35**2)||saturated.some(({viewer,forecast})=>
        sq(viewer,site)<DRAW_NEAR**2||forecast&&forecastAmbientSite(viewer,forecast,site))||
        activeSites.some(p=>sq(p,site)<3.6**2))continue;
      sites.push({site,interest});
    }
    if(!sites.length)return;
    actors.clear();actorById.clear();
    for(const npc of npcs){
      if(!walkingActor(npc)||claims.has(npc.id)||(actorCooldown.get(npc)??0)>time)continue;
      actors.upsert(npc.id,npc.x,npc.z);actorById.set(npc.id,npc);
    }
    const options=[];
    for(const {site,interest} of sites){
      // Start a nearby actor. A long walk-up won't read before a driver
      // gets past the block. Leave ordinary foot observers untuned.
      const attraction=interest.foot?ATTRACTION:Math.min(ATTRACTION,3.2+interest.eta*1.25);
      const people=actors.queryRadius(site.x,site.z,attraction)
        .map(id=>actorById.get(id))
        .filter(actor=>!residents.has(actor.id)||sq(residents.get(actor.id).site,site)<8**2)
        .sort((a,b)=>sq(a,site)-sq(b,site)).slice(0,7);
      if(!people.length)continue;
      for(const id of habitat.profile[site.kind]??[]){
        const activity=AMBIENT_ACTIVITIES[id];
        if(!ambientHourAllowed(activity,clock)||(activity.id==="sunbathe"&&!site.long)||
          ((activity.id==="haggle"||activity.id==="pricecheck")&&!site.retailTheme)||
          (activity.id==="fish"&&!Number.isFinite(site.waterHeading))||(activity.id==="doze"&&!site.bench)||
          (activity.id==="benchchat"&&(!site.partnerBench||!trafficClear(site.partnerBench.seat.x,site.partnerBench.seat.z,.58)))||
          (activity.pair&&(!site.pair||people.length<2||!trafficClear(site.pair.x,site.pair.z))))continue;
        const sorted=people.filter(n=>ambientRoleWeight(activity,n)>0&&
            (!site.towel||site.towel.scale>=.90||BEACH_WALKERS.includes(n.presetId)))
          .sort((a,b)=>ambientRoleWeight(activity,b)-ambientRoleWeight(activity,a)||sq(a,site)-sq(b,site));
        if(!sorted.length||activity.pair&&sorted.length<2)continue;
        const novelty=history.get(site.kind)===activity.id ? .36 : 1;
        options.push({site,activity,people:sorted,weight:activity.weight*novelty*interest.weight*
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
        const station=spot===site?(site.bench??site.towel):site.partnerBench;
        const nearby=activity.id==="benchchat"?[...people].sort((a,b)=>sq(a,spot)-sq(b,spot)):people;
        for(const actor of nearby){
          if(roles.some(a=>a.actor===actor))continue;
          const origin={x:actor.x,z:actor.z};
          const path=habitat.routeBetween(origin,spot);
          if(path){roles.push({actor,origin,path,index:0,spot,station,arrived:false,finished:false,seated:0});break;}
        }
      }
      if(roles.length!==(activity.pair?2:1))continue;
      const scene={site,activity,actors:roles,stage:"approach",stamp:time,duration:0};
      siteCooldown.set(site.id,time+36+random()*29);
      scenes.set(site.id,scene);
      for(const role of roles)claims.set(role.actor.id,scene);
      return;
    }
  }

  function tick(dt,{npcs,observers=[],traffic=[],worldTime,lookup}){
    time+=dt;
    if(Number.isFinite(worldTime))clock=worldTime;
    feet.length=0;
    if(residents.size||scenes.size)for(const observer of observers)if(footViewer(observer))feet.push(observer);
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
      !observers.some(o=>{
        if(!eligibleViewer(o))return false;
        if(sq(o,scene.site)<70**2)return true;
        const forecast=ambientVehicleForecast(o);
        return forecast&&forecastAmbientSite(o,forecast,scene.site);
      })||
      !trafficClear(link.spot.x,link.spot.z,.52)))end(scene,true);
    if(scene.stage==="approach"){
      if(!link.arrived){
        const status=move(npc,link.path[link.index],1.29,dt);
        if(status)link.arrived=++link.index>=link.path.length;
      }else{npc.pose="idle";npc.animPhase+=dt;}
      if(scene.actors.every(a=>a.arrived)){
        scene.stage="perform";scene.stamp=time;
        const [a,b]=scene.activity.seconds;scene.duration=a+random()*(b-a);
        scene.lineAt=time+1.7+random()*3.2;
      }
      return true;
    }
    if(scene.stage==="perform"){
      const pair=scene.actors.find(a=>a!==link);
      const coastal=Number.isFinite(scene.site.waterHeading);
      const solo=scene.activity.id==="seasnap"&&coastal?scene.site.waterHeading+Math.PI
        : (scene.activity.waterFacing?scene.site.waterHeading:null)??scene.site.heading;
      const station=link.station;
      const heading=station?.heading??(pair ? Math.atan2(pair.actor.x-npc.x,pair.actor.z-npc.z):solo);
      face(npc,heading,dt);
      const slot=scene.actors[0]===link?0:1;
      // Derive both actors' elapsed time from the same room stamp. The
      // order of NPC updates must not desynchronize the toss/watch cycle.
      const elapsed=Math.max(0,time-scene.stamp);
      const left=scene.duration-elapsed;
      const safeTime=Math.min(elapsed,scene.duration-.61);
      const settle=scene.site.towel?TOWEL_SETTLE_SECONDS:BENCH_SETTLE_SECONDS;
      if(station){
        // The final step and rising motion use the same reserved clear
        // segment. XZ follows the chair for the gameplay hit/talk checks.
        const t=Math.max(0,Math.min(1,elapsed/settle,left/settle));
        const ease=t*t*(3-2*t);
        const x=link.spot.x+(station.seat.x-link.spot.x)*ease;
        const z=link.spot.z+(station.seat.z-link.spot.z)*ease;
        if(!canAdvance(npc,x,z)){end(scene,true);return true;}
        npc.x=x;npc.z=z;link.seated=ease;
      }
      const modifier=scene.site.towel?".towel":scene.site.bench?".seated":"";
      npc.pose=pair?ambientPairPose(scene.activity,slot,safeTime):scene.activity.pose+modifier;
      if(slot===0&&onLine&&scene.lineAt&&time>=scene.lineAt&&left>.7){
        // Don't spend the scene's one chance while the viewer is driving
        // past, down the block, or focused on a mission. This uses an
        // independent random stream so overhearing doesn't steer the world.
        const nearby=observers.some(o=>footViewer(o)&&eligibleViewer(o)&&sq(o,npc)<=AMBIENT_LIFE_HEARING**2);
        const tried=nearby&&onLine(npc,scene.activity.id,scene.site.kind,lineRandom,scene.site.retailTheme)!==false;
        scene.lineAt=tried?0:time+.35;
      }
      // Negative phase encodes easing out using the existing wire tuple.
      const stagger=scene.activity.id==="danceoff"&&slot===1?.62:0;
      npc.animPhase=left>(station?settle:.6)?elapsed+stagger:-Math.max(.01,left);
      if(left<=0)end(scene);
      return true;
    }
    if(!link.path){
      // If a dodge or companion solicitation interrupts the bench clip,
      // leave via its reserved clear apron before rejoining the foot path.
      const b=link.station;
      const stoppedOnBench=b&&link.seated>0&&sq(npc,b.seat)<1.1**2;
      link.path=habitat.routeBetween(stoppedOnBench?link.spot:npc,link.origin);
      if(stoppedOnBench)link.path=[link.spot,...(link.path??[])];
      link.seated=0;
      link.index=0;
      if(!link.path){removeActor(scene,link);return false;}
    }
    const status=move(npc,link.path[link.index],1.42,dt);
    if(scene.carryBag&&status!==null){
      npc.pose="life:shop.exit";
    }
    if(status&&++link.index>=link.path.length){
      if(scene.carryBag)npc.pose="walk";
      removeActor(scene,link);
    }
    return true;
  }

  function stepResident(npc,dt,observers){
    const local=residents.get(npc.id);
    if(!local)return false;
    if(!observers.some(o=>!o.interior&&!o.pendingRespawn&&isAmbientGroundObserver(o)&&sq(o,local.site)<72**2)){
      npc.pose="idle";
      return true;
    } // no idle motion where nobody can see
    if(local.wait>0){
      local.wait-=dt;npc.pose="idle";npc.animPhase+=dt;return true;
    }
    const to=local.path[local.index];
    // Existing danger reactions or a partner may have displaced someone.
    // Never cut blindly through a fence to get back to a local loop.
    if(!local.activeRoute&&(local.needsRoute||sq(npc,to)>24)){
      local.activeRoute=habitat.routeBetween(npc,to);
      local.routeIndex=0;
      local.needsRoute=false;
      if(!local.activeRoute){
        local.index=(local.index+1)%local.path.length;local.wait=1.5;local.needsRoute=true;
        npc.pose="idle";return true;
      }
    }
    const status=move(npc,local.activeRoute?.[local.routeIndex]??to,local.speed,dt);
    if(status){
      if(local.activeRoute&&++local.routeIndex<local.activeRoute.length)return true;
      local.activeRoute=null;
      local.index=(local.index+1)%local.path.length;local.wait=2+random()*5;
    }else if(status===null){
      local.wait=1.6;
      local.activeRoute=null;
      local.needsRoute=true;
    }
    return true;
  }

  return {
    tick,interrupt,
    nightResidents(){
      // Keep the small late-night shift in the existing headcount. Rust
      // gets an industrial/local diner shift; Mangrove keeps one person
      // on the waterfront. Vice's night crowd keeps its usual mix.
      const kinds=regionId==="rust-harbor-3"?["industrial","bench","cafe"]
        :regionId==="mangrove-bay-2"?["gear","bank"]:[];
      if(!kinds.length)return [];
      const locals=[];
      for(const kind of kinds){
        const local=[...residents].find(([,v])=>v.site.kind===kind);
        if(local)locals.push(local[0]);
      }
      return locals.slice(0,regionId==="rust-harbor-3"?2:1);
    },
    isBusy:npc=>claims.has(npc.id)||residents.has(npc.id),
    step(npc,dt,observers,onLine){
      return stepScene(npc,dt,observers,onLine)||stepResident(npc,dt,observers);
    },
    markDisplaced(npc){
      const p=residents.get(npc.id);
      if(p){p.activeRoute=null;p.needsRoute=true;}
    },
    inspect:()=>({residents:[...residents].map(([id,v])=>({id,site:v.site.id})),
      scenes:[...scenes.values()].map(s=>({site:s.site.id,activity:s.activity.id,stage:s.stage,actors:s.actors.map(a=>a.actor.id)}))}),
  };
}
