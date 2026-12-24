// Scripted movement along actual authored roads in an isolated GameRoom.
// Measures nearby visible *performing* scenes, not a browser FPS/handling
// benchmark. No sockets, live accounts, production DB, or save mutations.
import { readFileSync } from "node:fs";
import { createStore } from "../server/db/store.js";
import { GameRoom } from "../server/world/room.js";
import { createAmbientHabitats } from "../shared/ambient-life-habitats.js";
import { normalizeIslandMap } from "../shared/island-map-schema.js";
import { buildIslandStaticLayout } from "../shared/island-layout.js";
import { registerStaticCoastline } from "../shared/coastline-index.js";
import { registerStaticPierCollisionMap } from "../shared/island-math.js";
import { registerStaticColliders } from "../shared/static-collider-index.js";
import { getRoadTypeSpec, getSidewalkSpec, sampleRoadCurve } from "../shared/road-network.js";
import { PLAYER_MODE, VEHICLE_STATE } from "../shared/protocol.js";
import { REGIONS_BY_ID } from "../shared/regions.js";

const regions=["vice-key-1","mangrove-bay-2","rust-harbor-3"];
const stress=process.argv.includes("--stress");
const mixedSoak=process.argv.includes("--mixed-soak");
const requested=import.meta.main?process.argv.slice(2).find(arg=>!arg.startsWith("--")):null;
if(requested&&!regions.includes(requested))throw Error("Unknown island: "+requested);
const DT=.05;
const modes=[["foot",1.55],["cruise",10],["brisk",16.1]];
const categories=[
  ["waterfront",["beach","bank","gear","towel","promenade"]],
  ["shopping",["market","cafe"]],
  ["locals",["industrial","bench","social"]],
];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const q=(value)=>Math.round(value*100)/100;

export function samplesFor(road,foot){
  const points=sampleRoadCurve(road.points,road.smooth,2.8);
  const sidewalk=getRoadTypeSpec(road.type).width*.5+getSidewalkSpec(road.sidewalk).extraWidth*.31;
  let distance=0;
  return points.map(([x,z],i)=>{
    const a=points[Math.max(0,i-1)], b=points[Math.min(points.length-1,i+1)];
    const heading=Math.atan2(b[0]-a[0],b[1]-a[1]);
    if(i>0)distance+=Math.hypot(x-a[0],z-a[1]);
    return {x:foot?x+Math.cos(heading)*sidewalk:x,z:foot?z-Math.sin(heading)*sidewalk:z,
      heading,distance};
  });
}

export function makeMap(region){
  const map=normalizeIslandMap(JSON.parse(readFileSync(new URL("../data/island-maps/"+region+".json",import.meta.url),"utf8")));
  registerStaticCoastline(map.terrain,{preserveExisting:true});
  registerStaticPierCollisionMap(map);
  const data=buildIslandStaticLayout({map});
  registerStaticColliders(data.colliders);
  return {...data,map};
}

export function makeRoom(region,layout,trafficCount=0){
  const room=new GameRoom({store:createStore({databaseUrl:""}),trafficCount,regionId:region,...layout,
    parkedVehicles:layout.initialParkedVehicles});
  room.getWorldTime=()=>.49;
  return room;
}

export function getHabitat(room){
  const {map,colliders,buildingAnchors,doors}=room;
  const m=room.police.people;
  return createAmbientHabitats({map,colliders,buildingAnchors,doors,
    beaches:m.beachFindRoutes.filter(route=>route.at(-1).distance>=10),
    population:m.authoredPopulation,authoredPeople:m.authoredPlan.people});
}

export function getRoutes(habitat,map){
  const trails=new Map(map.roads.paths.map(road=>[road,samplesFor(road,false)]).filter(([,samples])=>
    samples.length>3&&samples.at(-1).distance>=45));
  const booked=new Set();
  return categories.flatMap(([category,kinds])=>{
    const candidates=[];
    for(const [road,samples] of trails){
      if(booked.has(road.id))continue;
      const possible=habitat.sites.filter(site=>kinds.includes(site.kind)&&samples.some(q=>dist(q,site)<30));
      if(!possible.length)continue;
      let midpoint=null, best=-Infinity;
      for(const p of samples){
        const score=possible.reduce((sum,s)=>sum+Math.max(0,1-dist(p,s)/61),0);
        if(score>best){best=score;midpoint=p;}
      }
      candidates.push({category,road,midpoint,score:best+possible.length*.19,opportunities:possible.length});
    }
    candidates.sort((a,b)=>b.score-a.score||a.road.id.localeCompare(b.road.id));
    if(!candidates.length)return [];
    const picked=candidates[0];booked.add(picked.road.id);
    return [picked];
  });
}

export function positionAt(points,dist){
  let i=1;
  while(i<points.length-1&&points[i].distance<dist)i++;
  const a=points[i-1],b=points[i],t=Math.min(1,Math.max(0,(dist-a.distance)/(b.distance-a.distance||1)));
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,heading:Math.atan2(b.x-a.x,b.z-a.z)};
}

async function runRoute(region,layout,habitat,route,[mode,speed],worldHour,reverse){
  const room=makeRoom(region,layout);
  room.getWorldTime=()=>worldHour;
  const wire=[];
  const {player}=await room.addPlayer({id:"local-audit",username:"LocalAudit",sendFn:text=>{
    const packet=JSON.parse(text);if(packet.event==="ambient_life_line")wire.push(packet);
  }});
  const foot=mode==="foot", speedSigned=reverse?-speed:speed;
  const points=samplesFor(route.road,foot);
  const length=points.at(-1).distance, targetSpan=Math.min(length,foot?103:208);
  const low=Math.max(0,Math.min(length-targetSpan,route.midpoint.distance-targetSpan*.5));
  const high=low+targetSpan;
  const start=reverse?high:low, end=reverse?low:high;
  const car=foot?null:room.vehicles.spawnVehicle({modelId:"redHatchback",...positionAt(points,start),state:VEHICLE_STATE.DRIVEN});
  if(car){car.driverId=player.id;player.vehicleId=car.netId;player.mode=PLAYER_MODE.IN_VEHICLE;}
  const rooms=room.police.people;
  const sites=new Map(habitat.sites.map(s=>[s.id,s]));
  const looks=new Map(), seenPeaks=[];
  let traveled=start,ticks=0,peakRoom=0;
  for(;ticks<Math.ceil(targetSpan/speed/DT);ticks++){
    const p=positionAt(points,traveled);
    if(reverse)p.heading+=Math.PI;
    Object.assign(player,p,{speed,inputCredit:0});
    if(car){Object.assign(car,p,{speed});room.vehicles.grid.upsert(car.netId,p.x,p.z);}
    room.step(DT);
    traveled=reverse?Math.max(end,traveled+speedSigned*DT):Math.min(end,traveled+speedSigned*DT);
    if(ticks%4)continue;
    const scenes=rooms.ambientLife.inspect().scenes;
    const visible=[];
    peakRoom=Math.max(peakRoom,scenes.length);
    for(const scene of scenes){
      const site=sites.get(scene.site);
      if(!site||scene.stage!=="perform"||dist(player,site)>24||!room.police.visible(player,site))continue;
      const key=scene.site+":"+scene.activity+":"+scene.actors.join(",");
      const check=looks.get(key)??{activity:scene.activity,kind:site.kind,count:0,first:ticks*DT};
      check.count++;looks.set(key,check);visible.push(key);
    }
    seenPeaks.push(visible.length);
  }
  const seconds=ticks*DT;
  const observed=[...looks.values()].filter(o=>o.count>=4);
  return {road:route.road.name??route.road.id,category:route.category,mode,speed,worldHour,reverse,
    distance:q(targetSpan),seconds:q(seconds),opportunities:route.opportunities,encounters:observed.length,
    perMinute:q(observed.length*60/seconds),kinds:[...new Set(observed.map(o=>o.activity))],
    earliest:observed.length?q(Math.min(...observed.map(o=>o.first))):null,
    peakNear:Math.max(0,...seenPeaks),peakRoom,optionalLines:wire.length};
}

async function stressRoom(region,layout,habitat,routes,withRoutines,{mixed=false}={}){
  const room=makeRoom(region,layout,mixed?REGIONS_BY_ID[region].trafficCount:0), people=room.police.people;
  const participants=[];
  const director=people.ambientLife;
  if(!withRoutines)people.ambientLife=null;
  let sends=0, incidental=0, allQuiet=false, worldTime=.49, priorLine=new Map();
  const prohibited=[];
  room.getWorldTime=()=>worldTime;
  for(let i=0;i<30;i++){
    const track=samplesFor(routes[(i*7)%routes.length].road,i%3===0);
    const inactive=i%8===0, quiet=i%8===1;
    const party=mixed&&i%8===2;
    const nominalDriver=!inactive&&i%3!==0;
    const {player}=await room.addPlayer({id:"stress"+i,username:"Stress"+i,sendFn:value=>{
      sends++;
      if(!mixed)return;
      const packet=JSON.parse(value);
      if(packet.event!=="ambient_life_line")return;
      incidental++;
      if(inactive||quiet||party||room.players.get("stress"+i)?.mode===PLAYER_MODE.IN_VEHICLE||allQuiet)prohibited.push(i);
      if(room.tickCount-(priorLine.get(i)??-Infinity)<room.tickRate*31)prohibited.push(i);
      priorLine.set(i,room.tickCount);
    }});
    if(inactive)player.interior={roomId:"private-"+i,type:"diner",cast:[]};
    if(quiet)player.storyFreeze=true;
    if(party)player.companionQuietUntil=Date.now()+3600000;
    const car=!nominalDriver?null:room.vehicles.spawnVehicle({modelId:"redHatchback",
      ...track[0],state:VEHICLE_STATE.DRIVEN});
    if(car){car.driverId=player.id;player.vehicleId=car.netId;player.mode=PLAYER_MODE.IN_VEHICLE;}
    participants.push({player,car,track,quiet,length:track.at(-1).distance,offset:(i/30)*track.at(-1).distance,
      speed:car?7+(i%4)*2.75:1.55});
  }
  const timings=[];let peakRoom=0,peakReserved=0,peakAfterQuiet=0,quietDrained=false;
  for(let tick=0;tick<(mixed?3600:1000);tick++){
    if(mixed){
      worldTime=tick<1200?.49:tick<2250?.77:.91;
      allQuiet=tick>=1750&&tick<2250;
    }
    for(const {player,car,track,quiet,length,offset,speed} of participants){
      if(player.interior)continue;
      if(mixed)player.storyFreeze=quiet||allQuiet;
      // Reverse at endpoints; don't teleport an observer to the other
      // end of a road while measuring the scene concurrency budget.
      const progress=(offset+tick*DT*speed)%(length*2);
      const back=progress>length;
      const p=positionAt(track,back?2*length-progress:progress);
      if(back)p.heading+=Math.PI;
      Object.assign(player,p,{speed,inputCredit:0});
      if(car){Object.assign(car,p,{speed});room.vehicles.grid.upsert(car.netId,p.x,p.z);}
    }
    const start=performance.now();room.step(DT);
    if(tick>160)timings.push(performance.now()-start);
    if(tick%4||!withRoutines)continue;
    const s=director.inspect().scenes, ids=s.flatMap(scene=>scene.actors);
    peakRoom=Math.max(peakRoom,s.length);peakReserved=Math.max(peakReserved,ids.length);
    if(s.length>9||new Set(ids).size!==ids.length)throw Error(region+" exceeded room capacity or double-booked an NPC");
    if(mixed&&tick>=2120&&allQuiet){
      if(s.length)throw Error(region+" retained choreography after leaving only quiet observers");
      quietDrained=true;
    }
    if(mixed&&tick>=2250)peakAfterQuiet=Math.max(peakAfterQuiet,s.length);
  }
  if(prohibited.length)throw Error(region+" incidental line reached an ineligible listener");
  const data=timings.sort((a,b)=>a-b);
  return {peakRoom,peakReserved,p50:q(data[Math.floor(data.length*.5)]),p95:q(data[Math.floor(data.length*.95)]),
    p99:q(data[Math.floor(data.length*.99)]),sends,
    ...(mixed?{minutes:3,traffic:REGIONS_BY_ID[region].trafficCount,incidental,quietDrained,peakAfterQuiet}:{})};
}

if(import.meta.main)for(const region of requested?[requested]:regions){
  const layout=makeMap(region),room=makeRoom(region,layout),habitat=getHabitat(room);
  const routes=getRoutes(habitat,layout.map);
  if(stress||mixedSoak){
    const without=await stressRoom(region,layout,habitat,routes,false,{mixed:mixedSoak});
    const withRoutines=await stressRoom(region,layout,habitat,routes,true,{mixed:mixedSoak});
    console.log(JSON.stringify({region,thirtyPlayers:{without,withRoutines}}));
    continue;
  }
  const rows=[];
  for(const route of routes){
    for(const mode of modes){
      rows.push(await runRoute(region,layout,habitat,route,mode,.49,false));
      rows.push(await runRoute(region,layout,habitat,route,mode,.73,true));
    }
  }
  const summary=modes.map(([mode])=>{
    const group=rows.filter(r=>r.mode===mode), encountered=group.reduce((n,r)=>n+r.encounters,0),
      seconds=group.reduce((n,r)=>n+r.seconds,0);
    return {mode,travelLegs:group.length,withEncounters:group.filter(r=>r.encounters).length,encountered,perMinute:q(encountered*60/seconds),seconds:q(seconds)};
  });
  console.log(JSON.stringify({region,summary,rows}));
}
