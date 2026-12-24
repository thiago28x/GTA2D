// Longer, continuous visibility audit against the actual shared GameRoom.
// Scripted sidewalk/road positions, not driving physics or browser FPS.
// Run: bun scripts/audit-ambient-cadence.mjs [region-id] [--minutes=3]
import { makeMap, makeRoom, getHabitat, getRoutes, samplesFor, positionAt } from "./audit-travel-ambient-life.mjs";
import { AMBIENT_ACTIVITIES, ambientHourAllowed } from "../shared/ambient-life-activities.js";
import { isNightTime } from "../shared/night-workers.js";
import { REGIONS_BY_ID } from "../shared/regions.js";
import { PLAYER_MODE, VEHICLE_STATE } from "../shared/protocol.js";

const REGIONS=["vice-key-1","mangrove-bay-2","rust-harbor-3"];
const argv=process.argv.slice(2);
const selected=argv.find(a=>!a.startsWith("--"));
const onlyStops=argv.includes("--linger");
const minutes=Number(argv.find(a=>a.startsWith("--minutes="))?.split("=")[1]??3);
if(selected&&!REGIONS.includes(selected))throw Error("Unsupported region: "+selected);
if(!Number.isFinite(minutes)||minutes<.25||minutes>20)throw Error("Set --minutes from .25 to 20");
const STEP=.05, SAMPLE=4, RADIUS=24, MIN_STREAK=4;
const MODES=[["foot",1.55],["cruise",10],["brisk",16.1]];
const PHASES=[["day",.49],["dusk",.77],["night",.91],["after-midnight",.055]];
const q=n=>Math.round(n*100)/100;
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

function trackFor(route,foot){
  const samples=samplesFor(route.road,foot);
  const length=samples.at(-1).distance, span=Math.min(length,foot?125:224);
  const low=Math.max(0,Math.min(length-span,route.midpoint.distance-span*.5));
  return {samples,low,span,category:route.category};
}

function visibleStoppingPoints(room,habitat){
  const groups=["towel beach bank gear promenade","market cafe","industrial bench social"];
  const chosen=[];
  for(const group of groups){
    const kinds=group.split(" ");
    const candidates=habitat.sites.filter(s=>kinds.includes(s.kind));
    // Select an existing publicly accessible pocket where people already
    // walk. This changes only the test observer, never the scene actors.
    const locals=site=>room.police.people.npcs.filter(n=>n.routineId!=="police_patrol"&&range(n,site)<12).length;
    candidates.sort((a,b)=>locals(b)-locals(a));
    outer:for(const site of candidates){
      for(const a of [site.heading,site.heading+Math.PI*.5,site.heading-Math.PI*.5,site.heading+Math.PI]){
        const point={x:site.x+Math.sin(a)*5.25,z:site.z+Math.cos(a)*5.25,heading:a+Math.PI};
        if(chosen.some(other=>range(other,point)<30)||!habitat.canWalk(point.x,point.z)||!room.police.visible(point,site))continue;
        chosen.push(point);break outer;
      }
    }
  }
  return chosen;
}

function sampleEpisode(scene,site,known,i,viewable){
  const key=scene.site+"/"+scene.activity+"/"+scene.actors.join("/");
  let record=known.get(key);
  if(!record){
    record={activity:scene.activity,site:site.id,kind:site.kind,streak:0,peak:0,first:null};
    known.set(key,record);
  }
  if(viewable){
    record.streak=record.last===i-1?record.streak+1:1;
    record.last=i;
    record.peak=Math.max(record.peak,record.streak);
    if(record.first===null&&record.peak>=MIN_STREAK)record.first=(i-MIN_STREAK+1)*SAMPLE*STEP;
  }else record.streak=0;
  return key;
}

async function soak(region,layout,habitat,routes,[mode,speed],[phase,hour],quiet=null){
  const room=makeRoom(region,layout,REGIONS_BY_ID[region].trafficCount);
  room.getWorldTime=()=>hour;
  const people=room.police.people, active=people.ambientLife;
  const siteById=new Map(habitat.sites.map(site=>[site.id,site]));
  const pause=mode==="pause", foot=mode==="foot"||pause;
  people.syncNightWorkers(isNightTime(hour));
  const ranges=pause?visibleStoppingPoints(room,habitat):routes.map(route=>trackFor(route,foot));
  if(!ranges.length)throw Error(region+" has no stopping position for this audit");
  const shots=[], seenByKind={}, lineIds=new Set(), activeEpisodes=new Map();
  const lineTimes=[];
  const {player}=await room.addPlayer({id:"cadence-audit",username:"CadenceAudit",sendFn:data=>{
    const m=JSON.parse(data);
    if(m.event==="ambient_life_line"){lineTimes.push(room.tickCount/room.tickRate);lineIds.add(m.activity);}
  }});
  // Exercise the actual room's quiet observer paths without starting an
  // unrelated story, reserving a companion or touching any account save.
  if(quiet==="mission")player.storyFreeze=true;
  if(quiet==="party")player.companionQuietUntil=Date.now()+3600000;
  const initial=pause?ranges[0]:positionAt(ranges[0].samples,ranges[0].low);
  const car=foot?null:room.vehicles.spawnVehicle({modelId:"redHatchback",...initial,state:VEHICLE_STATE.DRIVEN});
  if(car){
    car.driverId=player.id;player.vehicleId=car.netId;player.mode=PLAYER_MODE.IN_VEHICLE;
  }
  const ticks=Math.ceil(minutes*60/STEP), legTicks=Math.ceil(ticks/ranges.length);
  let samples=0, visibleSamples=0, maxNear=0, maxRoom=0, maxReserved=0;
  let quietStreak=0, longestQuiet=0, longestVisible=0, visibleStreak=0;
  for(let tick=0;tick<ticks;tick++){
    const leg=Math.min(ranges.length-1,Math.floor(tick/legTicks)), track=ranges[leg];
    let point=track;
    if(!pause){
      const progress=((tick%legTicks)*STEP*speed)%(2*track.span);
      const back=progress>track.span;
      point=positionAt(track.samples,track.low+(back?2*track.span-progress:progress));
      if(back)point.heading+=Math.PI;
    }
    Object.assign(player,point,{speed,inputCredit:0});
    if(car){Object.assign(car,point,{speed});room.vehicles.grid.upsert(car.netId,point.x,point.z);}
    room.step(STEP);
    if(tick%SAMPLE)continue;
    const scenes=active.inspect().scenes;
    const reservations=scenes.flatMap(s=>s.actors);
    if(scenes.length>9||new Set(reservations).size!==reservations.length)throw Error(region+" reservation/budget regression");
    if(quiet&&scenes.length)throw Error(region+" quiet viewer opened a scene");
    maxRoom=Math.max(maxRoom,scenes.length);
    maxReserved=Math.max(maxReserved,reservations.length);
    const present=new Set();
    let near=0;
    for(const scene of scenes){
      if(scene.stage!=="perform")continue;
      const site=siteById.get(scene.site);
      if(!site)continue;
      if(!ambientHourAllowed(AMBIENT_ACTIVITIES[scene.activity],hour))throw Error(region+" scene out of its scheduled hours");
      const visual=range(player,site)<=RADIUS&&room.police.visible(player,site);
      if(visual)near++;
      present.add(sampleEpisode(scene,site,activeEpisodes,samples,visual));
    }
    for(const [key,record] of activeEpisodes){
      if(present.has(key))continue;
      if(record.first!==null)shots.push(record);
      activeEpisodes.delete(key);
    }
    if(near){
      visibleSamples++;visibleStreak++;quietStreak=0;
      longestVisible=Math.max(longestVisible,visibleStreak);
    }else{
      quietStreak++;visibleStreak=0;
      longestQuiet=Math.max(longestQuiet,quietStreak);
    }
    maxNear=Math.max(maxNear,near);samples++;
  }
  for(const r of activeEpisodes.values())if(r.first!==null)shots.push(r);
  for(const r of shots)seenByKind[r.activity]=(seenByKind[r.activity]??0)+1;
  if((quiet||car)&&lineTimes.length)throw Error(region+" emitted an incidental line to a driver or quiet observer");
  if(lineTimes.some((t,i)=>i>0&&t-lineTimes[i-1]<30.99))throw Error(region+" replayed scenery talk inside the cooldown");
  const starts=shots.map(r=>r.first).sort((a,b)=>a-b);
  const retailExamples=shots.filter(r=>r.activity==="pricecheck"||r.activity==="haggle")
    .map(({activity,site,first})=>({activity,site,at:q(first)}));
  return {mode,phase,hour,minutes,traffic:REGIONS_BY_ID[region].trafficCount,quiet,
    encounters:shots.length,perMinute:q(shots.length/minutes),seenByKind,optionalLines:lineTimes.length,
    lineTimes:lineTimes.map(q),lineIds:[...lineIds].sort(),
    first:starts.length?q(starts[0]):null,maxNear,maxRoom,maxReserved,retailExamples,
    visiblePercent:q(visibleSamples*100/samples),longestQuiet:q(longestQuiet*SAMPLE*STEP),
    longestVisible:q(longestVisible*SAMPLE*STEP)};
}

for(const region of selected?[selected]:REGIONS){
  const layout=makeMap(region), initial=makeRoom(region,layout), habitat=getHabitat(initial);
  const routes=getRoutes(habitat,layout.map);
  if(!routes.length)throw Error(region+" has no usable authored audit routes");
  const rows=[];
  if(onlyStops){
    for(const phase of [PHASES[0],PHASES[2]])rows.push(await soak(region,layout,habitat,routes,["pause",0],phase));
  }else{
    for(const phase of PHASES)for(const mode of MODES)rows.push(await soak(region,layout,habitat,routes,mode,phase));
  }
  const quiet=[];
  for(const condition of ["mission","party"])quiet.push(await soak(region,layout,habitat,routes,MODES[0],PHASES[0],condition));
  console.log(JSON.stringify({region,roads:routes.map(r=>r.road.name??r.road.id),rows,quiet}));
}
